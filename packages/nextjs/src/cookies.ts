import { EncryptJWT, jwtDecrypt } from "jose";

/** Browsers drop cookies over ~4 KB, and three tokens can exceed that: long values are split. */
const CHUNK_SIZE = 3500;
const MAX_CHUNKS = 5;

export type CookieReader = (name: string) => string | undefined;

export interface CookieOptions {
  secure: boolean;
  /** Seconds. 0 deletes the cookie. */
  maxAge: number;
}

const keyOf = async (secret: string) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)));

/** Encrypted AND authenticated (JWE, A256GCM): the browser can neither read nor change the content. */
export const seal = async (value: object, secret: string, ttlSec: number): Promise<string> =>
  new EncryptJWT({ value })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSec)
    .encrypt(await keyOf(secret));

export const unseal = async <T>(sealed: string | undefined, secret: string): Promise<T | null> => {
  if (!sealed) return null;
  try {
    const { payload } = await jwtDecrypt(sealed, await keyOf(secret));
    return payload.value as T;
  } catch {
    return null; // expired, tampered with, or sealed with an old secret
  }
};

export const readChunked = (read: CookieReader, name: string): string | undefined => {
  let value = "";
  for (let i = 0; i < MAX_CHUNKS; i++) {
    const part = read(`${name}.${i}`);
    if (part === undefined) break;
    value += part;
  }
  return value || undefined;
};

const serialize = (name: string, value: string, { secure, maxAge }: CookieOptions) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;

/**
 * `Set-Cookie` values that store `value` under `name`, also removing chunks left from a longer value.
 * Pass an empty string to delete.
 */
export const writeChunked = (read: CookieReader, name: string, value: string, options: CookieOptions) => {
  const parts: string[] = [];
  for (let i = 0; i * CHUNK_SIZE < value.length; i++) parts.push(value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
  if (parts.length > MAX_CHUNKS) throw new Error("ZenAuth: the session is too large for cookies. Request fewer scopes.");

  const writes = parts.map((part, i) => ({ name: `${name}.${i}`, value: part, header: serialize(`${name}.${i}`, part, options) }));
  const stale = Array.from({ length: MAX_CHUNKS - parts.length }, (_, i) => `${name}.${parts.length + i}`)
    .filter((chunk) => read(chunk) !== undefined)
    .map((chunk) => ({ name: chunk, value: "", header: serialize(chunk, "", { ...options, maxAge: 0 }) }));
  return [...writes, ...stale];
};

export const parseCookieHeader = (header: string | null): CookieReader => {
  const jar = new Map<string, string>();
  for (const pair of header?.split(";") ?? []) {
    const at = pair.indexOf("=");
    if (at > 0) jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
  }
  return (name) => jar.get(name);
};
