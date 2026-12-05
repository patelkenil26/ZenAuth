<p align="center">
  <a href="https://zenauth.kenilpatel.in"><img src="https://raw.githubusercontent.com/patelkenil26/ZenAuth/main/apps/web/public/logo/zenauth-app-icon-512.png" width="72" height="72" alt="ZenAuth logo" /></a>
</p>

<h1 align="center">@zenauth/nextjs</h1>

<p align="center">Authentication for the Next.js App Router, run entirely on your server.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@zenauth/nextjs"><img src="https://img.shields.io/npm/v/@zenauth/nextjs?color=ea6a20&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/license-MIT-ea6a20" alt="MIT license" />
  <img src="https://img.shields.io/badge/TypeScript-types%20included-3178c6" alt="TypeScript types included" />
</p>

<p align="center">
  <a href="https://zenauth.kenilpatel.in"><b>Website</b></a> ·
  <a href="https://zenauth.kenilpatel.in/docs#nextjs-sdk"><b>Documentation</b></a> ·
  <a href="https://zenauth.kenilpatel.in/developer"><b>Get your keys</b></a> ·
  <a href="https://github.com/patelkenil26/ZenAuth"><b>GitHub</b></a>
</p>

[ZenAuth](https://zenauth.kenilpatel.in) is an OpenID Connect authentication service. With this SDK, tokens never reach browser JavaScript and the session is an encrypted, httpOnly cookie.

## Features

| | |
| --- | --- |
| **Three auth routes** | Login, callback and logout from one route file |
| **Route protection** | In `proxy.ts` (or `middleware.ts`), with automatic token refresh |
| **Server helpers** | `auth()` and `requireAuth()`, including a role check |
| **Encrypted session** | httpOnly cookie, no database needed in your app |
| **Single logout** | Signs the user out of your app and of ZenAuth |

## Installation

```bash
npm install @zenauth/nextjs
```

Requires Next.js 15 or later (App Router) and Node.js 20.19+ or 22.12+.

## Quick start

### 1. Register the app

In the ZenAuth developer console create an application with:

- **Redirect URI:** `http://localhost:3000/api/auth/callback`
- **Logout redirect URI** (Manage → Settings): `http://localhost:3000/`

These must match `ZENAUTH_BASE_URL` exactly. An application has one redirect URI, so create a second
application for production, with your `https://` address.

### 2. Install and configure

```bash
# .env.local
ZENAUTH_ISSUER=https://auth-api.kenilpatel.in
ZENAUTH_CLIENT_ID=...
ZENAUTH_CLIENT_SECRET=...
ZENAUTH_BASE_URL=http://localhost:3000
ZENAUTH_COOKIE_SECRET=   # 32+ random characters: openssl rand -base64 32
```

```ts
// lib/zenauth.ts
import { createZenAuth } from "@zenauth/nextjs";

export const zenauth = createZenAuth(); // reads the variables above
```

### 3. Add the routes

```ts
// app/api/auth/[zenauth]/route.ts
import { zenauth } from "@/lib/zenauth";

export const { GET } = zenauth.handlers;
```

This gives you `/api/auth/login?returnTo=/path`, `/api/auth/callback` and `/api/auth/logout`.

### 4. Protect pages and keep sessions fresh

```ts
// proxy.ts  (name the file middleware.ts, and the export `middleware`, before Next.js 16)
import { zenauth } from "@/lib/zenauth";

export const proxy = zenauth.proxy({ protect: ["/dashboard"] });

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"] };
```

The proxy also refreshes expiring sessions, so include every page that reads the session in `matcher`.

### 5. Use the session

```tsx
// app/dashboard/page.tsx
import { zenauth } from "@/lib/zenauth";

export default async function Dashboard() {
  const { user } = await zenauth.requireAuth({ returnTo: "/dashboard" });
  return (
    <>
      <p>Hello {user.name} ({user.role})</p>
      <a href="/api/auth/logout">Sign out</a>
    </>
  );
}
```

- `auth()` returns `{ user, accessToken, expiresAt }` or `null`.
- `requireAuth({ role: "admin" })` returns a 404 to users without that role.
- Use `<a>`, not `<Link>`, for login and logout: prefetching must not start them.

## Options

Every value can also be passed to `createZenAuth()`.

| Option | Environment variable | Default |
| --- | --- | --- |
| `issuer` | `ZENAUTH_ISSUER` | required |
| `clientId` | `ZENAUTH_CLIENT_ID` | required |
| `clientSecret` | `ZENAUTH_CLIENT_SECRET` | required |
| `baseUrl` | `ZENAUTH_BASE_URL` | required |
| `cookieSecret` | `ZENAUTH_COOKIE_SECRET` | required, 32+ characters |
| `scope` | | `openid profile email` |
| `postLogoutRedirectUri` | | `<baseUrl>/` |
| `sessionTtlSec` | | 7 days |

## Good to know

- Role and organization changes reach the session at the next token refresh (at most one hour).
- A blocked user is signed out at that refresh.
- To get the user's teams, set `scope: "openid profile email organizations"`.

## ZenAuth SDKs

| Package | Use it for |
| --- | --- |
| [@zenauth/react](https://www.npmjs.com/package/@zenauth/react) | Sign-in components, hooks and embedded forms for React apps |
| **@zenauth/nextjs** (this one) | Server-side sign-in, session cookie and route protection for Next.js |
| [@zenauth/node](https://www.npmjs.com/package/@zenauth/node) | Verify access tokens and webhooks in any Node backend |

## Support

Found a bug or need help? [Open an issue](https://github.com/patelkenil26/ZenAuth/issues) or read the [documentation](https://zenauth.kenilpatel.in/docs). Please do not include client secrets, API keys or tokens in an issue.

## License

MIT
