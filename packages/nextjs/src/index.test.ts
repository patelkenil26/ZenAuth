import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet, type CryptoKey, type JWTVerifyGetKey } from "jose";
import { NextRequest } from "next/server.js";
import { parseCookieHeader, readChunked, seal, unseal, writeChunked } from "./cookies";
import { createZenAuth } from "./index";

const ISSUER = "https://api.zenauth.test";
const BASE = "https://app.test";
const CLIENT = "client-1";
const SECRET = "x".repeat(40);

let privateKey: CryptoKey;
let keys: JWTVerifyGetKey;

before(async () => {
  const pair = await generateKeyPair("RS256", { extractable: true });
  privateKey = pair.privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), alg: "RS256" }] });
});

/** A fake ZenAuth: records token requests and answers like the real one. */
function setup(overrides: { expiresIn?: number } = {}) {
  const requests: URLSearchParams[] = [];
  const revoked: string[] = [];
  const state = { nonce: "", refreshFails: false, refreshes: 0 };

  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/.well-known/openid-configuration")) {
      return Response.json({
        authorization_endpoint: "https://zenauth.test/authorize",
        token_endpoint: `${ISSUER}/o/token`,
        userinfo_endpoint: `${ISSUER}/o/userinfo`,
        revocation_endpoint: `${ISSUER}/o/revoke`,
        end_session_endpoint: "https://zenauth.test/logout",
        jwks_uri: `${ISSUER}/.well-known/jwks.json`,
      });
    }
    if (url.endsWith("/o/userinfo")) {
      return Response.json({ sub: "user-1", name: "Asha", email: "asha@example.com", role: "admin" });
    }
    const body = new URLSearchParams(String(init?.body));
    if (url.endsWith("/o/revoke")) {
      revoked.push(body.get("token")!);
      return new Response(null, { status: 200 });
    }
    requests.push(body);
    const refresh = body.get("grant_type") === "refresh_token";
    if (refresh && state.refreshFails) return Response.json({ error: "invalid_grant" }, { status: 400 });
    if (refresh) state.refreshes++;
    const idToken = await new SignJWT({ ...(!refresh && { nonce: state.nonce }) })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(ISSUER)
      .setAudience(CLIENT)
      .setSubject("user-1")
      .setExpirationTime("1h")
      .sign(privateKey);
    return Response.json({
      id_token: idToken,
      access_token: refresh ? "access-2" : "access-1",
      refresh_token: refresh ? "refresh-2" : "refresh-1",
      expires_in: refresh ? 3600 : (overrides.expiresIn ?? 3600),
    });
  };

  const zenauth = createZenAuth({
    issuer: ISSUER, clientId: CLIENT, clientSecret: "secret", baseUrl: BASE, cookieSecret: SECRET,
    fetch: fetchFn, keys,
  });
  return { zenauth, requests, revoked, state };
}

/** `name=value` pairs a browser would send back after receiving these responses. */
const jarOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .filter((c) => !c.includes("Max-Age=0"))
    .map((c) => c.split(";")[0])
    .join("; ");

async function signIn(h: ReturnType<typeof setup>, returnTo = "/dashboard") {
  const start = await h.zenauth.handlers.GET(new Request(`${BASE}/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`));
  const authorize = new URL(start.headers.get("location")!);
  h.state.nonce = authorize.searchParams.get("nonce")!;
  const done = await h.zenauth.handlers.GET(
    new Request(`${BASE}/api/auth/callback?code=abc&state=${authorize.searchParams.get("state")}`, {
      headers: { cookie: jarOf(start) },
    }),
  );
  return { start, authorize, done, cookie: jarOf(done) };
}

describe("cookies", () => {
  test("sealed values cannot be read with another secret or after changes", async () => {
    const sealed = await seal({ a: 1 }, SECRET, 60);
    assert.deepEqual(await unseal(sealed, SECRET), { a: 1 });
    assert.equal(await unseal(sealed, "y".repeat(40)), null);
    assert.equal(await unseal(sealed.slice(0, -4) + "AAAA", SECRET), null);
    assert.ok(!sealed.includes("eyJhIjox"));
  });

  test("long values are split and joined, and leftover chunks are removed", () => {
    const long = "v".repeat(8000);
    const writes = writeChunked(() => undefined, "s", long, { secure: true, maxAge: 10 });
    assert.equal(writes.length, 3);
    const read = parseCookieHeader(writes.map((w) => `${w.name}=${w.value}`).join("; "));
    assert.equal(readChunked(read, "s"), long);

    const shorter = writeChunked(read, "s", "short", { secure: true, maxAge: 10 });
    assert.deepEqual(shorter.map((w) => [w.name, w.value]), [["s.0", "short"], ["s.1", ""], ["s.2", ""]]);
  });
});

describe("sign-in routes", () => {
  test("login sends the browser to ZenAuth with PKCE, state and nonce", async () => {
    const h = setup();
    const { authorize, start } = await signIn(h);
    assert.equal(authorize.searchParams.get("redirect_uri"), `${BASE}/api/auth/callback`);
    assert.equal(authorize.searchParams.get("code_challenge_method"), "S256");
    assert.match(start.headers.getSetCookie()[0]!, /HttpOnly; SameSite=Lax; Max-Age=600; Secure/);
  });

  test("callback exchanges the code with the secret and verifier, then sets an encrypted session", async () => {
    const h = setup();
    const { done, cookie } = await signIn(h);
    assert.equal(done.headers.get("location"), `${BASE}/dashboard`);
    assert.equal(h.requests[0]!.get("client_secret"), "secret");
    assert.ok(h.requests[0]!.get("code_verifier"));
    assert.match(cookie, /zenauth_session\.0=/);
    assert.ok(!cookie.includes("access-1"));
  });

  test("an external returnTo is ignored and a wrong state is refused", async () => {
    const h = setup();
    const { done } = await signIn(h, "//evil.example");
    assert.equal(done.headers.get("location"), `${BASE}/`);

    const start = await h.zenauth.handlers.GET(new Request(`${BASE}/api/auth/login`));
    const forged = await h.zenauth.handlers.GET(
      new Request(`${BASE}/api/auth/callback?code=abc&state=forged`, { headers: { cookie: jarOf(start) } }),
    );
    assert.equal(forged.status, 400);
    assert.equal(h.requests.length, 1);
  });

  test("logout revokes the token, clears the cookie and goes to ZenAuth's logout", async () => {
    const h = setup();
    const { cookie } = await signIn(h);
    const out = await h.zenauth.handlers.GET(new Request(`${BASE}/api/auth/logout`, { headers: { cookie } }));
    const url = new URL(out.headers.get("location")!);
    assert.equal(url.pathname, "/logout");
    assert.equal(url.searchParams.get("post_logout_redirect_uri"), `${BASE}/`);
    assert.ok(url.searchParams.get("id_token_hint"));
    assert.deepEqual(h.revoked, ["refresh-1"]);
    assert.ok(out.headers.getSetCookie().every((c) => c.includes("Max-Age=0")));
  });

  test("another site cannot trigger logout", async () => {
    const h = setup();
    const res = await h.zenauth.handlers.GET(new Request(`${BASE}/api/auth/logout`, { headers: { "sec-fetch-site": "cross-site" } }));
    assert.equal(res.status, 403);
  });
});

describe("proxy", () => {
  const request = (path: string, cookie = "") => new NextRequest(`${BASE}${path}`, { headers: { cookie } });

  test("sends signed-out visitors of protected paths to sign in, and lets others through", async () => {
    const guard = setup().zenauth.proxy({ protect: ["/dashboard"] });
    const blocked = await guard(request("/dashboard/billing?tab=1"));
    const url = new URL(blocked.headers.get("location")!);
    assert.equal(url.pathname, "/api/auth/login");
    assert.equal(url.searchParams.get("returnTo"), "/dashboard/billing?tab=1");

    for (const open of ["/", "/dashboards"]) {
      assert.equal((await guard(request(open))).headers.get("location"), null);
    }
  });

  test("lets a signed-in user through without contacting ZenAuth", async () => {
    const h = setup();
    const { cookie } = await signIn(h);
    const res = await h.zenauth.proxy({ protect: ["/dashboard"] })(request("/dashboard", cookie));
    assert.equal(res.headers.get("location"), null);
    assert.equal(h.requests.length, 1);
  });

  test("refreshes an expiring session once, even for parallel requests", async () => {
    const h = setup({ expiresIn: 5 });
    const { cookie } = await signIn(h);
    const guard = h.zenauth.proxy({ protect: ["/dashboard"] });
    const [a, b] = await Promise.all([guard(request("/dashboard", cookie)), guard(request("/dashboard", cookie))]);
    assert.equal(h.state.refreshes, 1);
    assert.ok(a.headers.getSetCookie().length > 0 && b.headers.getSetCookie().length > 0);
    assert.equal(a.headers.get("location"), null);
  });

  test("ends the session when the refresh token is rejected", async () => {
    const h = setup({ expiresIn: 5 });
    const { cookie } = await signIn(h);
    h.state.refreshFails = true;
    const res = await h.zenauth.proxy({ protect: ["/dashboard"] })(request("/dashboard", cookie));
    assert.equal(new URL(res.headers.get("location")!).pathname, "/api/auth/login");
    assert.ok(res.headers.getSetCookie().some((c) => c.startsWith("zenauth_session.0=;")));
  });
});
