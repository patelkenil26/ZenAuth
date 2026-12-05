# @zenauth/node

Server-side helpers for [ZenAuth](https://github.com). Your frontend signs users in with `@zenauth/react`, which gives it an **access token**. Your backend must never trust that token blindly. This package verifies it.

- Verifies the signature against your ZenAuth server's public keys (JWKS, cached and rotated automatically)
- Checks issuer and expiry, accepts **RS256 only**, and (optionally) that the token was issued to **your** app
- Fetches the user's profile (name, email) when you need it
- Works in any Node 18+ backend: Express, Fastify, Next.js route handlers, tRPC, Hono, ...

## Install

```bash
npm install @zenauth/node
```

## Use

Create the verifier **once** at startup so the public keys stay cached.

```ts
import { createZenAuth, getBearerToken, ZenAuthTokenError } from "@zenauth/node";

export const zenauth = createZenAuth({
  issuer: process.env.ZENAUTH_ISSUER!,       // base URL of the ZenAuth API
  clientId: process.env.ZENAUTH_CLIENT_ID!,  // your application's client ID
});
```

### Express

```ts
app.use(async (req, res, next) => {
  try {
    const { userId } = await zenauth.verifyToken(getBearerToken(req.headers.authorization));
    req.userId = userId; // ZenAuth user id
    next();
  } catch (err) {
    if (err instanceof ZenAuthTokenError) return res.status(401).json({ error: err.code });
    next(err);
  }
});
```

### tRPC context

```ts
export async function createContext({ req }: { req: Request }) {
  const token = getBearerToken(req.headers.get("authorization"));
  try {
    const { userId } = await zenauth.verifyToken(token);
    return { zenAuthUserId: userId };
  } catch {
    return { zenAuthUserId: null };
  }
}
```

### Sending the token from the browser

```tsx
import { useZenAuth } from "@zenauth/react";

const { getAccessToken } = useZenAuth();
const token = await getAccessToken(); // refreshed automatically when about to expire
fetch("/api/forms", { headers: { authorization: `Bearer ${token}` } });
```

### Linking ZenAuth users to your own users table

The token only carries the user id (`sub`). Use it as the key to your own user row, and call `getUserInfo` once when you first see a new user:

```ts
const verified = await zenauth.verifyToken(token);
let user = await db.findUserByZenAuthId(verified.userId);
if (!user) {
  const info = await zenauth.getUserInfo(token); // { sub, name, email, email_verified }
  user = await db.createUser({ zenAuthId: info.sub, name: info.name, email: info.email });
}
```

## API

| Export | Description |
| --- | --- |
| `createZenAuth({ issuer, clientId?, clockToleranceSec? })` | Returns `{ verifyToken, getUserInfo, issuer }`. |
| `verifyToken(token)` | Resolves to `{ userId, clientId, scopes, expiresAt, claims }`, or throws `ZenAuthTokenError`. |
| `getUserInfo(accessToken)` | Verifies the token, then returns `{ sub, name?, email?, email_verified? }` (depends on granted scopes). |
| `getBearerToken(header)` | Pulls the token out of an `Authorization: Bearer ...` header, or `null`. |
| `ZenAuthTokenError` | `error.code` is one of `missing_token`, `invalid_token`, `token_expired`, `wrong_client`, `userinfo_failed`. |

## Security notes

- Always pass `clientId`. Without it, a valid token minted for a different ZenAuth application would be accepted.
- Only RS256 is accepted. Tokens using `HS256` or `alg: none` are rejected.
- Treat `getUserInfo().email` as verified only when `email_verified` is `true`.
- Keep your own authorization rules (who can see which form). This package only proves **who** the user is.

## Develop

```bash
pnpm --filter @zenauth/node test
pnpm --filter @zenauth/node check-types
pnpm --filter @zenauth/node build
```
