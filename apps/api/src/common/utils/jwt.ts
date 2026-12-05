import jwt, { type SignOptions } from "jsonwebtoken";
import { config } from "../config/env.config";
import { getSigningKeys } from "./cert";
import { getKeyId } from "./jwks";
import type { UserRole } from "../constants/roles";

// ── Payload types ───────────────────────────────────────────
export interface AccessTokenPayload {
  id: string;
  role: UserRole;
  /** Session id: lets the API reject a token the moment its session is revoked. */
  sid: string;
}
export interface RefreshTokenPayload {
  id: string;
}
export interface MfaTokenPayload {
  id: string;
}

type ExpiresIn = NonNullable<SignOptions["expiresIn"]>;

const MFA_TOKEN_TTL: ExpiresIn = "5m";
const OIDC_TOKEN_TTL: ExpiresIn = "1h";

// ── Session tokens (HS256) ──────────────────────────────────
export const generateAccessToken = (payload: AccessTokenPayload) =>
  jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiresIn as ExpiresIn,
  });

export const verifyAccessToken = (token: string) =>
  jwt.verify(token, config.jwt.accessSecret, { algorithms: ["HS256"] }) as AccessTokenPayload;

export const generateRefreshToken = (payload: RefreshTokenPayload) =>
  jwt.sign(payload, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn as ExpiresIn,
  });

export const verifyRefreshToken = (token: string) =>
  jwt.verify(token, config.jwt.refreshSecret, { algorithms: ["HS256"] }) as RefreshTokenPayload;

// ── Short-lived MFA challenge token ─────────────────────────
// Signed with a DERIVED secret + distinct audience, so a challenge token (issued after the
// password step but BEFORE MFA is verified) can never be accepted as an access token.
const MFA_AUDIENCE = "mfa-challenge";
const mfaSecret = () => `${config.jwt.accessSecret}:mfa-challenge`;

export const generateMfaToken = (payload: MfaTokenPayload) =>
  jwt.sign(payload, mfaSecret(), { expiresIn: MFA_TOKEN_TTL, audience: MFA_AUDIENCE });

export const verifyMfaToken = (token: string) =>
  jwt.verify(token, mfaSecret(), {
    algorithms: ["HS256"],
    audience: MFA_AUDIENCE,
  }) as MfaTokenPayload;

// ── OIDC tokens (RS256) ─────────────────────────────────────
export const generateOidcIdToken = (
  userId: string,
  clientId: string,
  nonce?: string,
  /** Extra claims, e.g. `login_context`. Registered claims (sub, aud, ...) cannot be overridden. */
  extraClaims: Record<string, unknown> = {},
) =>
  jwt.sign({ ...extraClaims, sub: userId, aud: clientId, ...(nonce && { nonce }) }, getSigningKeys().privateKey, {
    algorithm: "RS256",
    expiresIn: OIDC_TOKEN_TTL,
    issuer: config.jwt.issuer,
    keyid: getKeyId(),
  });

export const generateOidcAccessToken = (
  userId: string,
  clientId: string,
  scope: string,
  /** `role` / `orgs`, so an API can authorize a request without calling ZenAuth. */
  extraClaims: Record<string, unknown> = {},
) =>
  jwt.sign({ ...extraClaims, sub: userId, client_id: clientId, scope }, getSigningKeys().privateKey, {
    algorithm: "RS256",
    expiresIn: OIDC_TOKEN_TTL,
    issuer: config.jwt.issuer,
    keyid: getKeyId(),
  });

/**
 * `id_token_hint` of a logout request. An expired ID token is still proof of who signed in
 * (OpenID RP-Initiated Logout), so only the signature and issuer are checked.
 */
export const verifyIdTokenHint = (token: string) =>
  jwt.verify(token, getSigningKeys().publicKey, {
    algorithms: ["RS256"],
    issuer: config.jwt.issuer,
    ignoreExpiration: true,
  }) as { sub?: string; aud?: string };

export interface OidcAccessTokenPayload {
  sub: string;
  client_id: string;
  scope: string;
}

export const verifyOidcAccessToken = (token: string) =>
  jwt.verify(token, getSigningKeys().publicKey, {
    algorithms: ["RS256"],
    issuer: config.jwt.issuer,
  }) as OidcAccessTokenPayload;
