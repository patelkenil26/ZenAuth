import crypto from "node:crypto";

/**
 * Header: `ZenAuth-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`.
 * The timestamp is signed, so receivers can reject replays of an old delivery.
 */
export const signPayload = (secret: string, body: string, timestamp: number): string =>
  `t=${timestamp},v1=${crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
