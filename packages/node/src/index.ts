import { createHmac, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTVerifyGetKey } from "jose";

export interface ZenAuthVerifierOptions {
  /** Base URL of the ZenAuth API, e.g. `https://api.zenauth.example.com`. Must match the token `iss`. */
  issuer: string;
  /**
   * Your application's client ID. When set, tokens issued to any other application are rejected.
   * Strongly recommended: without it, a token minted for a different app would be accepted.
   */
  clientId?: string;
  /** Allowed clock drift in seconds when checking `exp` / `nbf`. Default 5. */
  clockToleranceSec?: number;
  /** Advanced: custom key resolver (used by tests). Defaults to the issuer's JWKS endpoint. */
  keys?: JWTVerifyGetKey;
}

export interface Organization {
  id: string;
  slug: string;
  name: string;
  role: "owner" | "admin" | "member";
}

export interface VerifiedToken {
  /** The user's role in your app, if one applies. */
  role?: string;
  /** The user's teams. Present when the `organizations` scope was granted. */
  orgs?: Organization[];
  /** ZenAuth user id. Stable: use it as the foreign key to your own user row. */
  userId: string;
  /** Client ID the token was issued to. */
  clientId: string;
  /** Granted scopes, e.g. `["openid", "profile", "email"]`. */
  scopes: string[];
  /** Expiry as a Unix timestamp (seconds). */
  expiresAt: number;
  /** All claims in the token. */
  claims: Record<string, unknown>;
}

export interface UserInfo {
  sub: string;
  /** Present when the `profile` scope was granted. */
  name?: string;
  /** Present when the `email` scope was granted. */
  email?: string;
  email_verified?: boolean;
  role?: string;
  orgs?: Organization[];
}

export type TokenErrorCode =
  | "missing_token"
  | "invalid_token"
  | "token_expired"
  | "wrong_client"
  | "userinfo_failed";

export class ZenAuthTokenError extends Error {
  readonly code: TokenErrorCode;
  constructor(code: TokenErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ZenAuthTokenError";
    this.code = code;
  }
}

const stripTrailingSlash = (url: string) => url.replace(/\/+$/, "");

/**
 * Extracts the token from an `Authorization: Bearer <token>` header value.
 * Returns `null` if the header is absent or not a Bearer credential.
 */
export function getBearerToken(authorizationHeader: string | null | undefined): string | null {
  if (!authorizationHeader) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  return match?.[1] ?? null;
}

/**
 * Creates a reusable verifier. Create it ONCE at startup: it caches the issuer's public keys
 * (and refreshes them automatically when ZenAuth rotates its signing key).
 *
 * ```ts
 * const zenauth = createZenAuth({ issuer: process.env.ZENAUTH_ISSUER!, clientId: process.env.ZENAUTH_CLIENT_ID! });
 * const { userId } = await zenauth.verifyToken(getBearerToken(req.headers.authorization));
 * ```
 */
export function createZenAuth(options: ZenAuthVerifierOptions) {
  const issuer = stripTrailingSlash(options.issuer);
  const keys = options.keys ?? createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

  /**
   * Verifies signature (RS256 only), issuer and expiry, and that the token was issued to your app.
   * Throws {@link ZenAuthTokenError} on any failure. Never trusts an unverified token.
   */
  async function verifyToken(token: string | null | undefined): Promise<VerifiedToken> {
    if (!token) throw new ZenAuthTokenError("missing_token", "No access token provided");

    let claims: Record<string, unknown>;
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        algorithms: ["RS256"],
        clockTolerance: options.clockToleranceSec ?? 5,
      });
      claims = payload as Record<string, unknown>;
    } catch (err) {
      if (err instanceof joseErrors.JWTExpired) {
        throw new ZenAuthTokenError("token_expired", "Access token has expired", { cause: err });
      }
      throw new ZenAuthTokenError("invalid_token", "Access token is invalid", { cause: err });
    }

    const sub = typeof claims.sub === "string" ? claims.sub : "";
    // Access tokens carry `client_id`; ID tokens carry `aud`. Accept either.
    const aud = Array.isArray(claims.aud) ? claims.aud[0] : claims.aud;
    const tokenClient =
      typeof claims.client_id === "string" ? claims.client_id : typeof aud === "string" ? aud : "";

    if (!sub || !tokenClient) {
      throw new ZenAuthTokenError("invalid_token", "Token is missing required claims");
    }
    if (options.clientId && tokenClient !== options.clientId) {
      throw new ZenAuthTokenError("wrong_client", "Token was not issued to this application");
    }

    return {
      userId: sub,
      clientId: tokenClient,
      ...(typeof claims.role === "string" && { role: claims.role }),
      ...(Array.isArray(claims.orgs) && { orgs: claims.orgs as Organization[] }),
      scopes: typeof claims.scope === "string" ? claims.scope.split(" ").filter(Boolean) : [],
      expiresAt: typeof claims.exp === "number" ? claims.exp : 0,
      claims,
    };
  }

  /**
   * Fetches the user's profile (name, email, email_verified) from ZenAuth.
   * Access tokens only carry the user id, so call this once when you first create your local user row.
   */
  async function getUserInfo(accessToken: string): Promise<UserInfo> {
    await verifyToken(accessToken);
    let res: Response;
    try {
      res = await fetch(`${issuer}/o/userinfo`, { headers: { authorization: `Bearer ${accessToken}` } });
    } catch (err) {
      throw new ZenAuthTokenError("userinfo_failed", "Could not reach ZenAuth", { cause: err });
    }
    if (!res.ok) {
      throw new ZenAuthTokenError("userinfo_failed", `ZenAuth userinfo returned ${res.status}`);
    }
    return (await res.json()) as UserInfo;
  }

  return { verifyToken, getUserInfo, issuer };
}

export type ZenAuth = ReturnType<typeof createZenAuth>;

// ── Webhooks ────────────────────────────────────────────────
export interface WebhookEvent {
  /** Unique per delivery attempt group: store it to ignore retries you already handled. */
  id: string;
  type: "user.created" | "user.login" | "user.deleted" | "ping";
  client_id: string;
  created_at: string;
  data: Record<string, unknown>;
}

export class ZenAuthWebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZenAuthWebhookError";
  }
}

/**
 * Checks the `ZenAuth-Signature` header and returns the event. Pass the RAW request body: re-serialised
 * JSON does not match the signature.
 *
 * ```ts
 * app.post("/webhooks/zenauth", express.raw({ type: "application/json" }), (req, res) => {
 *   const event = verifyWebhook({ payload: req.body, signature: req.get("zenauth-signature"), secret });
 *   res.sendStatus(200);
 * });
 * ```
 */
export function verifyWebhook(input: {
  payload: string | Uint8Array;
  signature: string | null | undefined;
  secret: string;
  /** Oldest accepted signature, to stop replays. Default 300 seconds. */
  toleranceSec?: number;
}): WebhookEvent {
  const body = typeof input.payload === "string" ? input.payload : Buffer.from(input.payload).toString("utf8");
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(input.signature ?? "");
  if (!match) throw new ZenAuthWebhookError("Missing or malformed ZenAuth-Signature header");
  const [, timestamp, received] = match as unknown as [string, string, string];

  if (!input.secret) throw new ZenAuthWebhookError("Webhook secret is not configured");
  const expected = createHmac("sha256", input.secret).update(`${timestamp}.${body}`).digest();
  if (!timingSafeEqual(expected, Buffer.from(received, "hex"))) {
    throw new ZenAuthWebhookError("Webhook signature does not match");
  }
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > (input.toleranceSec ?? 300)) {
    throw new ZenAuthWebhookError("Webhook signature is too old");
  }
  return JSON.parse(body) as WebhookEvent;
}
