import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { ResolvedConfig } from "./config";

export interface Organization {
  id: string;
  slug: string;
  name: string;
  role: "owner" | "admin" | "member";
}

export interface User {
  sub: string;
  name?: string;
  email?: string;
  email_verified?: boolean;
  /** The user's role in your app. */
  role?: string;
  /** Present when the `organizations` scope is requested. */
  orgs?: Organization[];
}

/** What is kept (encrypted) in the session cookie. */
export interface StoredSession {
  user: User;
  accessToken: string;
  refreshToken: string;
  idToken: string;
  /** Epoch seconds at which the access token expires. */
  expiresAt: number;
}

interface Metadata {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri: string;
  revocation_endpoint?: string;
  end_session_endpoint?: string;
}

/** The refresh token or code is certainly unusable (as opposed to ZenAuth being unreachable). */
export class InvalidGrantError extends Error {}

export const randomString = (bytes = 32) => Buffer.from(crypto.getRandomValues(new Uint8Array(bytes))).toString("base64url");

export const codeChallenge = async (verifier: string) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))).toString("base64url");

export const createOidc = (config: () => ResolvedConfig) => {
  let metadata: Promise<Metadata> | undefined;
  let keys: JWTVerifyGetKey | undefined;
  /** Refresh tokens rotate: parallel requests holding the same one must share a single refresh. */
  const refreshing = new Map<string, Promise<StoredSession>>();

  const discover = (): Promise<Metadata> => {
    const { issuer, fetch: request } = config();
    metadata ??= request(`${issuer}/.well-known/openid-configuration`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`ZenAuth: discovery failed (${res.status})`);
        return (await res.json()) as Metadata;
      })
      .catch((err) => {
        metadata = undefined; // retry next time
        throw err;
      });
    return metadata;
  };

  const requestTokens = async (grant: Record<string, string>) => {
    const { clientId, clientSecret, fetch: request } = config();
    const { token_endpoint } = await discover();
    const res = await request(token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...grant, client_id: clientId, client_secret: clientSecret }),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, string> & { expires_in?: number };
    if (!res.ok) {
      const message = `ZenAuth: ${body.error_description ?? body.message ?? `token request failed (${res.status})`}`;
      if (body.error === "invalid_grant") throw new InvalidGrantError(message);
      throw new Error(message);
    }
    return body;
  };

  /** Verifies the ID token and combines it with the profile from userinfo. */
  const toSession = async (tokens: Awaited<ReturnType<typeof requestTokens>>, nonce?: string): Promise<StoredSession> => {
    const { issuer, clientId, fetch: request, keys: customKeys } = config();
    const { jwks_uri, userinfo_endpoint } = await discover();
    keys ??= customKeys ?? createRemoteJWKSet(new URL(jwks_uri));

    const { payload } = await jwtVerify(tokens.id_token!, keys, { issuer, audience: clientId, algorithms: ["RS256"] });
    if (nonce && payload.nonce !== nonce) throw new Error("ZenAuth: ID token nonce mismatch");

    const res = await request(userinfo_endpoint, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`ZenAuth: userinfo failed (${res.status})`);
    const profile = (await res.json()) as User;
    if (profile.sub !== payload.sub) throw new Error("ZenAuth: userinfo does not match the ID token");

    return {
      user: profile,
      accessToken: tokens.access_token!,
      refreshToken: tokens.refresh_token!,
      idToken: tokens.id_token!,
      expiresAt: Math.floor(Date.now() / 1000) + Number(tokens.expires_in ?? 3600),
    };
  };

  return {
    discover,

    async exchangeCode(code: string, verifier: string, redirectUri: string, nonce: string) {
      const tokens = await requestTokens({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri,
      });
      return toSession(tokens, nonce);
    },

    refresh(refreshToken: string): Promise<StoredSession> {
      let pending = refreshing.get(refreshToken);
      if (!pending) {
        pending = requestTokens({ grant_type: "refresh_token", refresh_token: refreshToken }).then((t) => toSession(t));
        refreshing.set(refreshToken, pending);
        // Kept briefly: a request sent with the old cookie may still arrive after the refresh finished
        void pending.finally(() => setTimeout(() => refreshing.delete(refreshToken), 10_000).unref?.()).catch(() => {});
      }
      return pending;
    },

    /** Best effort: the token also expires on its own. */
    async revoke(token: string): Promise<void> {
      try {
        const { revocation_endpoint } = await discover();
        if (!revocation_endpoint) return;
        await config().fetch(revocation_endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token }),
        });
      } catch {
        // signing out must not fail
      }
    },
  };
};
