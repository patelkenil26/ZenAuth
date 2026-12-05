import type { JWTVerifyGetKey } from "jose";

export interface ZenAuthNextConfig {
  /** Base URL of the ZenAuth API. Env: `ZENAUTH_ISSUER`. */
  issuer?: string;
  /** Env: `ZENAUTH_CLIENT_ID`. */
  clientId?: string;
  /** Server only. Env: `ZENAUTH_CLIENT_SECRET`. */
  clientSecret?: string;
  /** Public URL of THIS app, e.g. `https://app.example.com`. Env: `ZENAUTH_BASE_URL`. */
  baseUrl?: string;
  /** At least 32 random characters, used to encrypt the session cookie. Env: `ZENAUTH_COOKIE_SECRET`. */
  cookieSecret?: string;
  /** Default `openid profile email`. Add `organizations` to get the user's teams. */
  scope?: string;
  /** Where ZenAuth returns after logout. Must be listed in the app's "Logout redirect URIs". Default `<baseUrl>/`. */
  postLogoutRedirectUri?: string;
  /** How long a sign-in lasts without any visit, in seconds. Default 7 days (the refresh token's life). */
  sessionTtlSec?: number;
  /** Advanced / tests. */
  fetch?: typeof fetch;
  keys?: JWTVerifyGetKey;
}

export interface ResolvedConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  cookieSecret: string;
  scope: string;
  redirectUri: string;
  postLogoutRedirectUri: string;
  sessionTtlSec: number;
  secureCookies: boolean;
  fetch: typeof fetch;
  keys?: JWTVerifyGetKey;
}

const trim = (url: string) => url.replace(/\/+$/, "");

/** Read on first use, not at import time, so `next build` does not need the secrets. */
export const resolveConfig = (input: ZenAuthNextConfig): ResolvedConfig => {
  const need = (value: string | undefined, env: string) => {
    const result = value ?? process.env[env];
    if (!result) throw new Error(`ZenAuth: set ${env} (or pass it to createZenAuth)`);
    return result;
  };

  const cookieSecret = need(input.cookieSecret, "ZENAUTH_COOKIE_SECRET");
  if (cookieSecret.length < 32) throw new Error("ZenAuth: ZENAUTH_COOKIE_SECRET must be at least 32 characters");
  const baseUrl = trim(need(input.baseUrl, "ZENAUTH_BASE_URL"));

  return {
    issuer: trim(need(input.issuer, "ZENAUTH_ISSUER")),
    clientId: need(input.clientId, "ZENAUTH_CLIENT_ID"),
    clientSecret: need(input.clientSecret, "ZENAUTH_CLIENT_SECRET"),
    baseUrl,
    cookieSecret,
    scope: input.scope ?? "openid profile email",
    redirectUri: `${baseUrl}/api/auth/callback`,
    postLogoutRedirectUri: input.postLogoutRedirectUri ?? `${baseUrl}/`,
    sessionTtlSec: input.sessionTtlSec ?? 7 * 24 * 3600,
    secureCookies: baseUrl.startsWith("https://"),
    fetch: input.fetch ?? ((...args) => globalThis.fetch(...args)),
    ...(input.keys && { keys: input.keys }),
  };
};
