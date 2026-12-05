import type { NextRequest } from "next/server";
import { resolveConfig, type ResolvedConfig, type ZenAuthNextConfig } from "./config";
import { parseCookieHeader, readChunked, seal, unseal, writeChunked, type CookieReader } from "./cookies";
import { codeChallenge, createOidc, InvalidGrantError, randomString, type StoredSession, type User } from "./oidc";

export type { ZenAuthNextConfig } from "./config";
export type { Organization, User } from "./oidc";

export interface Session {
  user: User;
  /** Send as `Authorization: Bearer <token>` to your own API. Keep it on the server. */
  accessToken: string;
  /** Epoch seconds. */
  expiresAt: number;
}

export interface ProxyOptions {
  /** Path prefixes that need a signed-in user, e.g. `["/dashboard"]`. `/` means exactly the home page. */
  protect?: string[];
}

const SESSION_COOKIE = "zenauth_session";
const LOGIN_COOKIE = "zenauth_login";
const LOGIN_TTL_SEC = 600;
/** Refresh this long before expiry, so a token does not die in the middle of a request. */
const REFRESH_MARGIN_SEC = 60;

interface PendingLogin {
  state: string;
  verifier: string;
  nonce: string;
  returnTo: string;
}

const now = () => Math.floor(Date.now() / 1000);

/** Only paths on this site are honoured, so `returnTo` can never become an open redirect. */
const safePath = (value: string | null | undefined) => (value && /^\/(?![/\\])/.test(value) ? value : "/");

const toPublic = ({ user, accessToken, expiresAt }: StoredSession): Session => ({ user, accessToken, expiresAt });

const redirect = (location: string, cookies: { header: string }[] = []) => {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie.header);
  return new Response(null, { status: 302, headers });
};

export function createZenAuth(input: ZenAuthNextConfig = {}) {
  let resolved: ResolvedConfig | undefined;
  const config = () => (resolved ??= resolveConfig(input));
  const oidc = createOidc(config);

  const readSession = (read: CookieReader) =>
    unseal<StoredSession>(readChunked(read, SESSION_COOKIE), config().cookieSecret);

  const sessionCookies = async (read: CookieReader, session: StoredSession | null) => {
    const { cookieSecret, sessionTtlSec, secureCookies } = config();
    const value = session ? await seal(session, cookieSecret, sessionTtlSec) : "";
    return writeChunked(read, SESSION_COOKIE, value, { secure: secureCookies, maxAge: session ? sessionTtlSec : 0 });
  };

  // ── Route handlers: app/api/auth/[zenauth]/route.ts ───────
  async function login(request: Request): Promise<Response> {
    const { clientId, redirectUri, scope, cookieSecret, secureCookies } = config();
    const { authorization_endpoint } = await oidc.discover();
    const pending: PendingLogin = {
      state: randomString(16),
      verifier: randomString(32),
      nonce: randomString(16),
      returnTo: safePath(new URL(request.url).searchParams.get("returnTo")),
    };

    const url = new URL(authorization_endpoint);
    url.search = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      scope,
      state: pending.state,
      nonce: pending.nonce,
      code_challenge: await codeChallenge(pending.verifier),
      code_challenge_method: "S256",
    }).toString();

    const read = parseCookieHeader(request.headers.get("cookie"));
    const sealed = await seal(pending, cookieSecret, LOGIN_TTL_SEC);
    return redirect(url.toString(), writeChunked(read, LOGIN_COOKIE, sealed, { secure: secureCookies, maxAge: LOGIN_TTL_SEC }));
  }

  async function callback(request: Request): Promise<Response> {
    const { cookieSecret, secureCookies, redirectUri, baseUrl } = config();
    const params = new URL(request.url).searchParams;
    const read = parseCookieHeader(request.headers.get("cookie"));
    const pending = await unseal<PendingLogin>(readChunked(read, LOGIN_COOKIE), cookieSecret);
    const clearLogin = writeChunked(read, LOGIN_COOKIE, "", { secure: secureCookies, maxAge: 0 });

    const fail = (message: string, status = 400) => {
      const headers = new Headers({ "Content-Type": "text/plain; charset=utf-8" });
      for (const cookie of clearLogin) headers.append("Set-Cookie", cookie.header);
      return new Response(`Sign-in failed: ${message}\n`, { status, headers });
    };

    if (!pending || params.get("state") !== pending.state) return fail("this link is stale. Start signing in again.");
    if (params.get("error")) return redirect(new URL(`/?error=${encodeURIComponent(params.get("error")!)}`, baseUrl).toString(), clearLogin);
    const code = params.get("code");
    if (!code) return fail("no authorization code.");

    try {
      const session = await oidc.exchangeCode(code, pending.verifier, redirectUri, pending.nonce);
      const cookies = [...clearLogin, ...(await sessionCookies(read, session))];
      return redirect(new URL(pending.returnTo, baseUrl).toString(), cookies);
    } catch (err) {
      console.error(err);
      return fail("could not complete the sign-in with ZenAuth.", 502);
    }
  }

  async function logout(request: Request): Promise<Response> {
    // A link on another site must not be able to sign people out of this one
    if (request.headers.get("sec-fetch-site") === "cross-site") return new Response("Forbidden", { status: 403 });

    const { clientId, postLogoutRedirectUri, baseUrl } = config();
    const read = parseCookieHeader(request.headers.get("cookie"));
    const session = await readSession(read);
    const cookies = await sessionCookies(read, null);
    if (!session) return redirect(new URL("/", baseUrl).toString(), cookies);

    await oidc.revoke(session.refreshToken);
    const { end_session_endpoint } = await oidc.discover();
    if (!end_session_endpoint) return redirect(new URL("/", baseUrl).toString(), cookies);

    const url = new URL(end_session_endpoint);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("id_token_hint", session.idToken);
    url.searchParams.set("post_logout_redirect_uri", postLogoutRedirectUri);
    return redirect(url.toString(), cookies);
  }

  async function handle(request: Request): Promise<Response> {
    const action = new URL(request.url).pathname.split("/").filter(Boolean).pop();
    if (action === "login") return login(request);
    if (action === "callback") return callback(request);
    if (action === "logout") return logout(request);
    return new Response("Not found", { status: 404 });
  }

  // ── Proxy: proxy.ts (`middleware.ts` before Next.js 16) ───
  /** Keeps the session fresh and sends signed-out visitors of protected paths to sign in. */
  function proxy(options: ProxyOptions = {}) {
    return async (request: NextRequest) => {
      const { NextResponse } = await import("next/server.js");
      const read: CookieReader = (name) => request.cookies.get(name)?.value;
      let session = await readSession(read);
      let changed: Awaited<ReturnType<typeof sessionCookies>> = [];

      if (session && session.expiresAt - REFRESH_MARGIN_SEC <= now()) {
        try {
          session = await oidc.refresh(session.refreshToken);
          changed = await sessionCookies(read, session);
        } catch (err) {
          if (err instanceof InvalidGrantError) {
            // Revoked, blocked or expired: the sign-in is over
            session = null;
            changed = await sessionCookies(read, null);
          } else if (session.expiresAt <= now()) {
            session = null; // ZenAuth unreachable and the token is dead; keep the cookie for a later retry
          }
        }
      }

      const { pathname, search } = request.nextUrl;
      const guarded = (options.protect ?? []).some((path) =>
        path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path.replace(/\/$/, "")}/`),
      );

      let response: InstanceType<typeof NextResponse>;
      if (guarded && !session) {
        const url = new URL("/api/auth/login", config().baseUrl);
        url.searchParams.set("returnTo", `${pathname}${search}`);
        response = NextResponse.redirect(url);
      } else {
        // The page being rendered right now must see the new cookie, not the one the browser sent
        const headers = new Headers(request.headers);
        if (changed.length) {
          for (const cookie of changed) {
            if (cookie.value) request.cookies.set(cookie.name, cookie.value);
            else request.cookies.delete(cookie.name);
          }
          headers.set("cookie", request.cookies.toString());
        }
        response = NextResponse.next({ request: { headers } });
      }
      for (const cookie of changed) response.headers.append("Set-Cookie", cookie.header);
      return response;
    };
  }

  // ── Server components, route handlers and server actions ──
  /** The signed-in user, or null. Needs `proxy()` to refresh expired sessions. */
  async function auth(): Promise<Session | null> {
    const { cookies } = await import("next/headers.js");
    const jar = await cookies();
    const session = await readSession((name) => jar.get(name)?.value);
    return session && session.expiresAt > now() ? toPublic(session) : null;
  }

  /**
   * `auth()` that never returns null: signed-out users are sent to sign in. With `role` (one or several),
   * users without it get a 404, so the page's existence is not revealed.
   */
  async function requireAuth(options: { returnTo?: string; role?: string | string[] } = {}): Promise<Session> {
    const session = await auth();
    const { redirect: goTo, notFound } = await import("next/navigation.js");
    if (!session) return goTo(`/api/auth/login?returnTo=${encodeURIComponent(safePath(options.returnTo))}`);
    const allowed = options.role === undefined ? null : [options.role].flat();
    if (allowed && !(session.user.role && allowed.includes(session.user.role))) return notFound();
    return session;
  }

  return { handlers: { GET: handle }, proxy, auth, requireAuth };
}
