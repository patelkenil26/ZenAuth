import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { ZenAuthWebhookError, verifyWebhook } from "./index";

const secret = "whsec_test";
const body = JSON.stringify({ id: "1", type: "user.created", client_id: "c", created_at: "now", data: { sub: "u" } });
const header = (payload: string, key = secret, t = Math.floor(Date.now() / 1000)) =>
  `t=${t},v1=${createHmac("sha256", key).update(`${t}.${payload}`).digest("hex")}`;

describe("verifyWebhook", () => {
  it("returns the event for a genuine delivery, from a string or raw bytes", () => {
    for (const payload of [body, Buffer.from(body)]) {
      assert.equal(verifyWebhook({ payload, signature: header(body), secret }).type, "user.created");
    }
  });

  it("rejects a changed body, a wrong secret, an old signature and a missing header", () => {
    const bad = [
      { payload: body.replace('"u"', '"x"'), signature: header(body) },
      { payload: body, signature: header(body, "whsec_other") },
      { payload: body, signature: header(body, secret, Math.floor(Date.now() / 1000) - 3600) },
      { payload: body, signature: undefined },
    ];
    for (const input of bad) {
      assert.throws(() => verifyWebhook({ ...input, secret }), ZenAuthWebhookError);
    }
  });
});
