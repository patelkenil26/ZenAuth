<p align="center">
  <a href="https://zenauth.kenilpatel.in"><img src="https://raw.githubusercontent.com/patelkenil26/ZenAuth/main/apps/web/public/logo/zenauth-app-icon-512.png" width="72" height="72" alt="ZenAuth logo" /></a>
</p>

<h1 align="center">@zenauth/node</h1>

<p align="center">Verify ZenAuth access tokens and webhooks in any Node backend.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@zenauth/node"><img src="https://img.shields.io/npm/v/@zenauth/node?color=ea6a20&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/license-MIT-ea6a20" alt="MIT license" />
  <img src="https://img.shields.io/badge/TypeScript-types%20included-3178c6" alt="TypeScript types included" />
</p>

<p align="center">
  <a href="https://zenauth.kenilpatel.in"><b>Website</b></a> ·
  <a href="https://zenauth.kenilpatel.in/docs"><b>Documentation</b></a> ·
  <a href="https://zenauth.kenilpatel.in/developer"><b>Get your keys</b></a> ·
  <a href="https://github.com/patelkenil26/ZenAuth"><b>GitHub</b></a>
</p>

[ZenAuth](https://zenauth.kenilpatel.in) is an OpenID Connect authentication service. Your frontend signs users in and gets an **access token**. Your backend must never trust that token blindly: this package verifies it.

## Features

| | |
| --- | --- |
| **Token verification** | Signature checked against your issuer's JWKS, cached and rotated |
| **Strict by default** | RS256 only, issuer and expiry checked, plus the client ID when you pass `clientId` |
| **User profile** | `getUserInfo()` for name, email, role and teams |
| **Webhooks** | `verifyWebhook()` for signed ZenAuth events |
| **Any framework** | Express, Fastify, Hono, tRPC, Next.js route handlers |

## Installation

```bash
npm install @zenauth/node
```

Requires Node.js 20.19+ or 22.12+.

## Quick start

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
| `verifyToken(token)` | Resolves to `{ userId, clientId, scopes, expiresAt, claims, role?, orgs? }`, or throws `ZenAuthTokenError`. |
| `getUserInfo(accessToken)` | Verifies the token, then returns `{ sub, name?, email?, email_verified?, role?, orgs? }` (depends on granted scopes). |
| `getBearerToken(header)` | Pulls the token out of an `Authorization: Bearer ...` header, or `null`. |
| `verifyWebhook({ payload, signature, secret, toleranceSec? })` | Returns the event `{ id, type, client_id, created_at, data }`, or throws `ZenAuthWebhookError`. |
| `ZenAuthTokenError` | `error.code` is one of `missing_token`, `invalid_token`, `token_expired`, `wrong_client`, `userinfo_failed`. |

## Roles, organizations and webhooks

`verifyToken` and `getUserInfo` include `role` and, with the `organizations` scope, `orgs`.

`verifyWebhook({ payload, signature, secret, toleranceSec? })` checks the `ZenAuth-Signature` header and returns
the event, or throws `ZenAuthWebhookError`. Pass the raw request body, not parsed JSON. In Express, register this
route **before** `express.json()` and before any sign-in middleware, because ZenAuth sends no access token:

```ts
import { verifyWebhook } from "@zenauth/node";

app.post("/webhooks/zenauth", express.raw({ type: "application/json" }), (req, res) => {
  const event = verifyWebhook({
    payload: req.body,
    signature: req.get("zenauth-signature"),
    secret: process.env.ZENAUTH_WEBHOOK_SECRET!,
  });
  res.sendStatus(200);
});
```

## Security notes

- Always pass `clientId`. Without it, a valid token minted for a different ZenAuth application would be accepted.
- Only RS256 is accepted. Tokens using `HS256` or `alg: none` are rejected.
- Treat `getUserInfo().email` as verified only when `email_verified` is `true`.
- Keep your own authorization rules (who can see which form). This package only proves **who** the user is.

## ZenAuth SDKs

| Package | Use it for |
| --- | --- |
| [@zenauth/react](https://www.npmjs.com/package/@zenauth/react) | Sign-in components, hooks and embedded forms for React apps |
| [@zenauth/nextjs](https://www.npmjs.com/package/@zenauth/nextjs) | Server-side sign-in, session cookie and route protection for Next.js |
| **@zenauth/node** (this one) | Verify access tokens and webhooks in any Node backend |

## Support

Found a bug or need help? [Open an issue](https://github.com/patelkenil26/ZenAuth/issues) or read the [documentation](https://zenauth.kenilpatel.in/docs). Please do not include client secrets, API keys or tokens in an issue.

## License

MIT
