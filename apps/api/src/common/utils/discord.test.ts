import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { isDiscordConfigured, redactSensitive, sendDiscordAlert } from "./discord";

describe("redactSensitive", () => {
  test("hides SQL params, bearer tokens, and secret keys", () => {
    const input =
      'Error with Bearer abc.def.ghi and password="mySecret123" token: xyz999 params: [1, "secret"]';
    const redacted = redactSensitive(input);
    assert.ok(!redacted.includes("abc.def.ghi"));
    assert.ok(!redacted.includes("mySecret123"));
    assert.ok(!redacted.includes("xyz999"));
    assert.ok(redacted.includes("params: [hidden]"));
  });
});

describe("sendDiscordAlert", () => {
  test("does not throw when Discord webhook is unconfigured", async () => {
    assert.equal(typeof isDiscordConfigured(), "boolean");
    await assert.doesNotReject(() =>
      sendDiscordAlert({
        title: "Test alert",
        level: "info",
        fields: [{ name: "Where", value: "unit-test", inline: true }],
      }),
    );
  });
});
