# @zenauth/nextjs

ZenAuth sign-in for the Next.js App Router. The whole OpenID Connect flow runs on your server: tokens
never reach browser JavaScript, and the session is an encrypted, httpOnly cookie.

## 1. Register the app

In the ZenAuth developer console create an application with:

- **Redirect URI:** `https://your-app.com/api/auth/callback`
- **Logout redirect URI** (Manage → Settings): `https://your-app.com/`

## 2. Install and configure

```bash
npm install @zenauth/nextjs
```

```bash
# .env.local
ZENAUTH_ISSUER=https://auth-api.example.com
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

## 3. Add the routes

```ts
// app/api/auth/[zenauth]/route.ts
import { zenauth } from "@/lib/zenauth";

export const { GET } = zenauth.handlers;
```

This gives you `/api/auth/login?returnTo=/path`, `/api/auth/callback` and `/api/auth/logout`.

## 4. Protect pages and keep sessions fresh

```ts
// proxy.ts  (name the file middleware.ts, and the export `middleware`, before Next.js 16)
import { zenauth } from "@/lib/zenauth";

export const proxy = zenauth.proxy({ protect: ["/dashboard"] });

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"] };
```

The proxy also refreshes expiring sessions, so include every page that reads the session in `matcher`.

## 5. Use the session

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

## Good to know

- Role and organization changes reach the session at the next token refresh (at most one hour).
- A blocked user is signed out at that refresh.
- To get the user's teams, set `scope: "openid profile email organizations"`.
