import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { Request } from "express";

// Provide minimal required env vars before importing env.config / discord so the test runs standalone
process.env.DATA_ENCRYPTION_KEY ??= "0".repeat(64);
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-at-least-32-chars!!";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-at-least-32-chars!";
process.env.DISCORD_WEBHOOK_URL =
  "https://discord.com/api/webhooks/123456789012345678/test-webhook-token";

const fakeReq = {
  ip: "::ffff:8.8.8.8",
  headers: {
    origin: "https://zenauth.kenilpatel.in",
    "user-agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "accept-language": "en-IN,en;q=0.9",
  },
  socket: {},
  user: { id: "user-123", role: "admin", name: "Kenil", email: "kenil@example.com" },
} as unknown as Request;

describe("discord alerts", async () => {
  const {
    isDiscordConfigured,
    notifySecurityEvent,
    notifyServerError,
    notifyUserAuth,
    redactSensitive,
  } = await import("./discord");

  const originalFetch = globalThis.fetch;
  let capturedBodies: Array<Record<string, unknown>> = [];

  beforeEach(() => {
    capturedBodies = [];
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      if (init?.body && typeof init.body === "string") {
        capturedBodies.push(JSON.parse(init.body));
      }
      return new Response(null, { status: 204 });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("redactSensitive hides SQL params, bearer tokens, and secret keys", () => {
    const input =
      'Error with Bearer abc.def.ghi and password="mySecret123" token: xyz999 params: [1, "secret"]';
    const redacted = redactSensitive(input);
    assert.ok(!redacted.includes("abc.def.ghi"));
    assert.ok(!redacted.includes("mySecret123"));
    assert.ok(!redacted.includes("xyz999"));
    assert.ok(redacted.includes("params: [hidden]"));
  });

  test("notifyUserAuth includes User ID, IP, Origin, Device+Version, Location, Language, and Role", async () => {
    assert.equal(isDiscordConfigured(), true);

    notifyUserAuth({
      action: "login",
      userId: "user-123",
      name: "Kenil",
      email: "kenil@example.com",
      role: "admin",
      method: "Email & Password",
      req: fakeReq,
    });

    await new Promise((r) => setTimeout(r, 20));
    assert.equal(capturedBodies.length, 1);

    const embed = (capturedBodies[0] as { embeds: Array<{ fields: Array<{ name: string; value: string }> }> }).embeds[0]!;
    const fieldMap = new Map(embed.fields.map((f) => [f.name, f.value]));

    assert.equal(fieldMap.get("User ID"), "user-123");
    assert.equal(fieldMap.get("Role"), "admin");
    assert.equal(fieldMap.get("Origin"), "https://zenauth.kenilpatel.in");
    assert.equal(fieldMap.get("IP"), "8.8.8.8");
    assert.equal(fieldMap.get("Language"), "en-IN");
    assert.match(fieldMap.get("Device") ?? "", /Desktop · Chrome 131 on Windows 10/);
    assert.ok(fieldMap.has("Location"));
  });

  test("notifyServerError and notifySecurityEvent include request context without throwing", async () => {
    notifyServerError({ where: "POST /api/auth/login", error: new Error("Boom"), req: fakeReq });
    notifySecurityEvent({ title: "MFA disabled", level: "warning", req: fakeReq });

    await new Promise((r) => setTimeout(r, 20));
    assert.equal(capturedBodies.length, 2);
  });
});
