<p align="center">
  <a href="https://zenauth.kenilpatel.in"><img src="https://raw.githubusercontent.com/patelkenil26/ZenAuth/main/apps/web/public/logo/zenauth-app-icon-512.png" width="72" height="72" alt="ZenAuth logo" /></a>
</p>

<h1 align="center">@zenauth/react</h1>

<p align="center">Authentication for React. Add sign-in to your app with a few components and hooks.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@zenauth/react"><img src="https://img.shields.io/npm/v/@zenauth/react?color=ea6a20&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/license-MIT-ea6a20" alt="MIT license" />
  <img src="https://img.shields.io/badge/TypeScript-types%20included-3178c6" alt="TypeScript types included" />
</p>

<p align="center">
  <a href="https://zenauth.kenilpatel.in"><b>Website</b></a> ·
  <a href="https://zenauth.kenilpatel.in/docs#react-sdk"><b>Documentation</b></a> ·
  <a href="https://zenauth.kenilpatel.in/developer"><b>Get your keys</b></a> ·
  <a href="https://github.com/patelkenil26/ZenAuth"><b>GitHub</b></a>
</p>

[ZenAuth](https://zenauth.kenilpatel.in) is an OpenID Connect authentication service. This SDK runs the **Authorization Code flow with PKCE** for you. It is a public client: no client secret ever reaches the browser.

## Features

| | |
| --- | --- |
| **Ready-made components** | `<SignIn />`, `<UserButton />`, `<SignedIn>`, `<SignedOut>` |
| **Embedded forms** | Sign-in inside your own pages, in your theme. Sign-up and password reset too, [on approved domains](#sign-up-and-password-reset-on-your-own-pages) |
| **Sign-in methods** | Password, Google or GitHub, email code, and two-factor |
| **Roles and teams** | `user.role` and `user.orgs` from your ZenAuth app |
| **Single logout** | End the ZenAuth session too, then return to your app |
| **Headless** | `useZenAuth()` and `ZenAuthClient` if you want your own UI |

## Installation

```bash
npm install @zenauth/react
```

Requires React 18 or later.

## Quick start

1. In the ZenAuth developer console, create an application. Its redirect URI must match the one you pass to the SDK **exactly**.
2. Wrap your app:

```tsx
"use client";
import { ZenAuthProvider } from "@zenauth/react";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ZenAuthProvider
      clientId={process.env.NEXT_PUBLIC_ZENAUTH_CLIENT_ID!}
      redirectUri="https://yourapp.com/auth/callback"
      issuer="https://auth-api.kenilpatel.in" // base URL of the ZenAuth API
    >
      {children}
    </ZenAuthProvider>
  );
}
```

The provider finishes sign-in on whatever page your redirect URI points to. That page only has to render inside the provider.

3. Use it:

```tsx
import { SignIn, SignedIn, SignedOut, UserButton, useZenAuth } from "@zenauth/react";

<SignedOut><SignIn returnTo="/dashboard" /></SignedOut>
<SignedIn><UserButton accountUrl="https://zenauth.kenilpatel.in/dashboard" /></SignedIn>

const { user, isLoading, getAccessToken, signOut } = useZenAuth();
const token = await getAccessToken(); // refreshed when about to expire; null when signed out
```

## API

| Export | What it does |
| --- | --- |
| `ZenAuthProvider` | Props: `clientId`, `redirectUri`, `issuer`, optional `scope` (default `openid profile email`) and `storage`. |
| `useZenAuth()` | `{ status, isLoading, isAuthenticated, user, error, signIn, signOut, getAccessToken }` |
| `<SignIn returnTo? className?>` | Sign-in button. `returnTo` must be a path on your site. |
| `<UserButton accountUrl? afterSignOutUrl?>` | Avatar menu with the user's details and "Sign out". Renders nothing when signed out. |
| `<SignedIn>` / `<SignedOut>` | Render children only in that state. |
| `<SignInForm />`, `<SignUpForm />` | Embedded forms, described below. |
| `<ForgotPasswordForm />`, `<ResetPasswordForm />`, `<VerifyEmail />` | Account pages on your own site, described below. |
| `ZenAuthClient` | The framework-independent client the provider is built on. |

`signIn()` never throws: failures (for example ZenAuth being unreachable, or the user cancelling) show up in `error`.

## Roles, organizations and single logout

`user.role` is the role you gave this person in your app. Add the `organizations` scope to also get `user.orgs`.

`signOut()` ends the session in your app. To end the ZenAuth session too, pass a return URL that is registered
as a logout redirect URI in the developer console:

```ts
await signOut({ postLogoutRedirectUri: "https://your-app.com/" });
```

## Embedded sign-in form (no redirect to ZenAuth's page)

`<SignInForm />` renders email + password (and optional social buttons) **inside your own page**, in your own theme.

```tsx
import { SignInForm } from "@zenauth/react";

<SignInForm
  returnTo="/dashboard"
  providers={["google"]}
  forgotPasswordHref="/forgot-password"
  onSuccess={(to) => router.replace(to ?? "/dashboard")}
  appearance={{ variables: { primary: "#65a30d", radius: "0.75rem" } }}
/>
```

- **Theming:** unset tokens inherit your page's text colour and font. Pass `appearance.variables` (CSS variables) and/or `appearance.classNames` (Tailwind etc.). Prefer your own UI? Use `useZenAuth().signInWithPassword()` / `signInWithProvider()`.
- **Required console setting:** set the app's **Application URL** to the site that hosts the form (e.g. `https://forms.example.com`). ZenAuth only accepts embedded sign-ins from that origin.
- **Backend mode:** if your server keeps the client secret (confidential client), pass `getAuthContext` returning the context from your server. The browser posts the credentials to ZenAuth, then navigates to your server's redirect URI with the code; your server finishes the exchange. The PKCE verifier never reaches the browser.
- **Two-factor** accounts get a code step inside the form (authenticator or backup code). Nothing to configure.
- **Email code** (passwordless): pass `emailCode` to `<SignInForm />` to offer "Email me a sign-in code". It is the inline replacement for magic links, which would have to leave your page.
- **Sign-up:** `<SignUpForm turnstileSiteKey="..." />`. The user verifies their email, then signs in. See the requirement below.
- **Headless:** `useZenAuth()` also exposes `signInWithEmailCode`, `sendEmailCode`, `verifyMfa` and `signUp` for fully custom UI.
- **Not in the forms yet:** passkeys.

### Sign-up and password reset on your own pages

`<SignUpForm />` and `<ForgotPasswordForm />` are protected by ZenAuth's Cloudflare Turnstile check. They work only
if whoever runs your ZenAuth server has added your domain to its Turnstile widget and given you the site key.
Without that, send people to the hosted [sign-up](https://zenauth.kenilpatel.in/register) and
[forgot password](https://zenauth.kenilpatel.in/forgot-password) pages. `<SignInForm />` does not need it.

## Login context (device, IP, approximate location)

Add the `login_context` scope and every sign-in comes with the security facts, so you never write device or location detection yourself:

```tsx
<ZenAuthProvider scope="openid profile email login_context" ... />

const { user } = useZenAuth();
user?.login_context?.device.browser;     // "Chrome"
user?.login_context?.location.city;      // "Pune"  (from the IP: approximate, not GPS)
user?.login_context?.is_new_device;      // true the first time this browser + OS + country is seen
```

It is a signed claim of the ID token (`login_context`), delivered to your server in backend mode. Store it with `event_id` as a unique key. ZenAuth also keeps its own login history and emails the user about sign-ins from unfamiliar devices. Full field list: the *Login context* section of the ZenAuth docs.

## Branded emails (your users never see ZenAuth)

Emails triggered from your own forms (sign-up verification, password reset, email codes, new-device alerts) go out as **your app**: your name, logo, colour and sender name, with links to your own site. Set **Application URL**, **Sender name**, **Logo URL** and **Brand colour** on your app in the developer console, then add three pages:

```tsx
import { ForgotPasswordForm, ResetPasswordForm, VerifyEmail } from "@zenauth/react";

<ForgotPasswordForm turnstileSiteKey={...} />          // /forgot-password
<ResetPasswordForm token={searchParams.token} />        // /reset-password?token=...  (link in the email)
<VerifyEmail token={searchParams.token} />              // /verify-email?token=...    (link in the email)
```

App-branded email is only sent to users who signed up or signed in through your app. Headless equivalents: `forgotPassword`, `resetPassword`, `verifyEmail` on `useZenAuth()`.

## Security notes

- Tokens are kept in `sessionStorage` (per tab, cleared when the tab closes), so there are no cross-tab refresh races. Like any browser-stored token, they are exposed to XSS: keep a strict Content-Security-Policy.
- `returnTo` only accepts same-origin paths, so it cannot be used as an open redirect.
- The ID token's `aud`, `iss`, `nonce` and `exp` are checked. The signature is not verified in the browser because the token arrives directly from the token endpoint over TLS (OIDC Core 3.1.3.7). Verify it on your server with the JWKS endpoint if you forward it.
- Web Crypto is required, so serve your app over HTTPS (`localhost` is fine in development).

## ZenAuth SDKs

| Package | Use it for |
| --- | --- |
| **@zenauth/react** (this one) | Sign-in components, hooks and embedded forms for React apps |
| [@zenauth/nextjs](https://www.npmjs.com/package/@zenauth/nextjs) | Server-side sign-in, session cookie and route protection for Next.js |
| [@zenauth/node](https://www.npmjs.com/package/@zenauth/node) | Verify access tokens and webhooks in any Node backend |

## Support

Found a bug or need help? [Open an issue](https://github.com/patelkenil26/ZenAuth/issues) or read the [documentation](https://zenauth.kenilpatel.in/docs). Please do not include client secrets, API keys or tokens in an issue.

## License

MIT
