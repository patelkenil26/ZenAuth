import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { effectiveRole, scopedProfile } from "../oidc/app-claims";
import { signPayload } from "./webhook.signature";
import { isPrivateAddress, publicLookup, webhookUrlProblem } from "./webhook.url";

describe("webhook URLs (SSRF protection)", () => {
  test("private, loopback, link-local and mapped addresses are refused", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.9", "192.168.1.1", "169.254.169.254", "0.0.0.0", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      assert.equal(isPrivateAddress(ip), true, ip);
    }
    for (const ip of ["93.184.216.34", "8.8.8.8", "2606:4700::1111"]) assert.equal(isPrivateAddress(ip), false, ip);
  });

  test("production accepts only public https URLs without credentials", () => {
    assert.equal(webhookUrlProblem("https://api.example.com/hook", false), null);
    for (const url of [
      "http://api.example.com/hook",
      "https://localhost/hook",
      "https://127.0.0.1/hook",
      "https://2130706433/hook",
      "https://[::1]/hook",
      "https://user:pass@api.example.com/hook",
      "ftp://api.example.com",
      "not a url",
    ]) {
      assert.notEqual(webhookUrlProblem(url, false), null, url);
    }
    assert.equal(webhookUrlProblem("http://localhost:4000/hook", true), null);
  });

  test("a name that resolves to a private address fails at connect time", async () => {
    const error = await new Promise<Error | null>((resolve) => publicLookup("localhost", {}, (err) => resolve(err)));
    assert.match(error!.message, /private address/);
  });

  test("signature covers the timestamp and the body", () => {
    const signature = signPayload("secret", "{}", 100);
    assert.match(signature, /^t=100,v1=[0-9a-f]{64}$/);
    assert.notEqual(signature.slice(-64), signPayload("secret", "{}", 101).slice(-64));
  });
});

describe("what an app is told about a user", () => {
  const client = { roles: ["admin", "member"], defaultRole: "member" };

  test("assigned role, else the default, and never a role the app no longer has", () => {
    assert.equal(effectiveRole(client, "admin"), "admin");
    assert.equal(effectiveRole(client, null), "member");
    assert.equal(effectiveRole(client, "removed"), "member");
    assert.equal(effectiveRole({ roles: [], defaultRole: "member" }, "admin"), undefined);
  });

  test("profile fields follow the granted scopes", () => {
    const user = { id: "u", name: "N", email: "e@x.com", isVerified: true };
    assert.deepEqual(scopedProfile(user, "openid"), { sub: "u" });
    assert.deepEqual(scopedProfile(user, "openid email"), { sub: "u", email: "e@x.com", email_verified: true });
  });
});
