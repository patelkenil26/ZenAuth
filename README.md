<div align="center">

<img src="apps/web/public/logo/chaiauth-app-icon-512.png" alt="ChaiAuth logo" width="96" />

# ChaiAuth

**A self-hostable OpenID Connect identity provider, built from scratch.**

Passwords, social login, magic links, MFA, passkeys, a developer console,<br />
and React + Node SDKs to add "Login with ChaiAuth" to any app.

[**Live demo**](https://chaiauth.kenilpatel.in) · [**Documentation**](https://chaiauth.kenilpatel.in/docs) · [**OIDC discovery**](https://auth-api.kenilpatel.in/.well-known/openid-configuration) · [**Deployment guide**](DEPLOYMENT.md)

[![CI/CD](https://github.com/patelkenil26/chaiauth/actions/workflows/deploy.yml/badge.svg)](https://github.com/patelkenil26/chaiauth/actions/workflows/deploy.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

<br />

<img src="docs/images/home.png" alt="ChaiAuth landing page" width="100%" />

</div>

---

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [How sign-in works](#how-sign-in-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Add ChaiAuth to your app](#add-chaiauth-to-your-app)
- [API reference](#api-reference)
- [Security](#security)
- [Project structure](#project-structure)
- [Deployment](#deployment)

## Features

### Authentication

| | |
| --- | --- |
| **Email and password** | Sign-up, email verification, forgot and reset password |
| **Social login** | Google and GitHub, through a provider registry that makes adding more simple |
| **Magic links** | One-time email sign-in, with MFA still enforced |
| **Passkeys** | WebAuthn sign-in with Touch ID, Windows Hello or a security key |
| **Multi-factor auth** | TOTP authenticator apps with backup codes |
| **Bot protection** | Cloudflare Turnstile and disposable-email blocking |

### Identity provider (OpenID Connect)

- Authorization Code flow with **PKCE (S256)**, consent screen, refresh tokens and revocation
- Discovery document and JWKS endpoint, **RS256**-signed tokens
- Public clients (SPAs) and confidential clients (backend holds the secret)
- **Embedded sign-in**: your users sign in on your own page, accepted only from your app's registered origin
- **Branded emails**: your app's name, logo, colour and sender name
- **Login context** scope: device, browser, approximate location and new-device flag as a signed claim

### Account and developer tools

- **Developer console**: register apps, manage redirect URIs and branding, create and revoke API keys
- **Server API** (`/v1/users`) authenticated with per-application API keys
- **Sessions and devices**: see active sessions and revoke one or all of them
- **Security activity** timeline and new-device sign-in alerts
- **Data control**: export your data or delete your account

## Screenshots

| Sign in | Create account |
| :---: | :---: |
| <img src="docs/images/login.png" alt="Sign in screen" /> | <img src="docs/images/register.png" alt="Registration screen" /> |

<div align="center">
  <img src="docs/images/docs.png" alt="Built-in documentation site" width="100%" />
  <sub>Built-in documentation with search, SDK guides and an endpoint reference</sub>
</div>

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        U[Browser]
        A[Your app<br/>@chaiauth/react]
        B[Your backend<br/>@chaiauth/node]
    end

    subgraph ChaiAuth
        W[apps/web<br/>Next.js :3000]
        API[apps/api<br/>Express :8000<br/>REST · OIDC · tRPC]
        PG[(PostgreSQL<br/>Drizzle ORM)]
        R[(Redis<br/>codes · tokens · rate limits)]
    end

    X[Google · GitHub<br/>Resend · Turnstile]

    U --> W
    W -->|REST + httpOnly cookies| API
    A -->|OIDC + PKCE| API
    B -->|JWKS · API keys| API
    API --> PG
    API --> R
    API --> X
```

## How sign-in works

```mermaid
sequenceDiagram
    autonumber
    participant User
    participant App as Your app
    participant Web as ChaiAuth web
    participant API as ChaiAuth API

    User->>App: Click "Sign in with ChaiAuth"
    App->>Web: /authorize (client_id, redirect_uri, state, PKCE challenge)
    Web->>API: Validate client and redirect URI
    User->>Web: Authenticate and approve scopes
    Web->>API: POST /o/authorize
    API-->>App: Redirect with one-time code (valid 60s)
    App->>API: POST /o/token (code + PKCE verifier)
    API-->>App: ID token, access token, refresh token
    App->>API: GET /o/userinfo
```

## Tech stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React 19, Tailwind CSS 4, TanStack Query, React Hook Form, Zod |
| **Backend** | Node.js, Express 5, tRPC with OpenAPI (Scalar docs), Zod validation |
| **Data** | PostgreSQL 15 with Drizzle ORM, Redis 7 |
| **Auth and crypto** | jsonwebtoken, bcrypt, SimpleWebAuthn, otplib, AES-256-GCM |
| **Services** | Resend (email), Cloudflare Turnstile, Google and GitHub OAuth |
| **Tooling** | pnpm workspaces, Turborepo, TypeScript, tsup |
| **Infrastructure** | Docker, Caddy (automatic HTTPS), GitHub Actions |

## Getting started

### Prerequisites

- Node.js **20.9+**
- pnpm **9**
- Docker (for Postgres and Redis)
- OpenSSL (included with Git Bash on Windows)

### Setup

```bash
# 1. Clone and install
git clone https://github.com/patelkenil26/chaiauth.git
cd chaiauth
pnpm install

# 2. Create .env from .env.example
bash setup.sh

# 3. Start Postgres (:5432) and Redis (:6380)
docker compose up -d

# 4. Generate the RSA keys that sign OIDC tokens
bash scripts/generate-keys.sh

# 5. Fill in the secrets (see below), then migrate
pnpm db:migrate

# 6. Run everything
pnpm dev
```

| Service | URL |
| --- | --- |
| Web app | http://localhost:3000 |
| API | http://localhost:8000 |
| API reference (Scalar) | http://localhost:8000/docs |
| OIDC discovery | http://localhost:8000/.well-known/openid-configuration |

### Environment variables

Generate the three required secrets and paste them into `.env`:

```bash
# JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (run once for each)
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# DATA_ENCRYPTION_KEY (64 hex characters)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variable | Required | Notes |
| --- | :---: | --- |
| `DATABASE_URL`, `REDIS_HOST`, `REDIS_PORT` | Yes | Defaults match `docker-compose.yml` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Yes | At least 32 characters |
| `DATA_ENCRYPTION_KEY` | Yes | Encrypts TOTP secrets at rest |
| `NEXT_PUBLIC_*` | Yes | Local defaults are in `.env.example` |
| `TURNSTILE_SECRET_KEY` | For captcha | The Cloudflare test secret is noted in `.env.example` |
| `RESEND_API_KEY`, `EMAIL_FROM` | No | Without a key, emails are printed to the console |
| `GOOGLE_CLIENT_ID` / `SECRET` | No | Callback: `<API>/api/auth/providers/google/callback` |
| `GITHUB_CLIENT_ID` / `SECRET` | No | Callback: `<API>/api/auth/providers/github/callback` |

> Do not set `NODE_ENV` in the root `.env`; it breaks `next build`. Set it in your deployment environment.

### Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Run all apps in watch mode (includes Drizzle Studio) |
| `pnpm build` | Production build |
| `pnpm check-types` | Type-check the monorepo |
| `pnpm lint` | Lint |
| `pnpm format` | Format with Prettier |
| `pnpm db:generate` | Generate a migration from schema changes |
| `pnpm db:migrate` | Apply migrations |
| `pnpm --filter "@chaiauth/*" test` | Run the SDK tests |

## Add ChaiAuth to your app

First, create an application in the **Developer console** (`/developer`) to get a client ID and set the redirect URI.

> The SDKs live in [`packages/react`](packages/react) and [`packages/node`](packages/node). They are not on the npm registry yet; a [release workflow](.github/workflows/publish-packages.yml) is ready for publishing.

### React: [`@chaiauth/react`](packages/react/README.md)

```tsx
import { ChaiAuthProvider, SignIn, SignedIn, SignedOut, UserButton } from "@chaiauth/react";

export default function App() {
  return (
    <ChaiAuthProvider
      clientId="YOUR_CLIENT_ID"
      redirectUri="http://localhost:5173/callback"
      issuer="http://localhost:8000"
    >
      <SignedOut>
        <SignIn returnTo="/dashboard" />
      </SignedOut>
      <SignedIn>
        <UserButton />
      </SignedIn>
    </ChaiAuthProvider>
  );
}
```

Also included: `<SignInForm />`, `<SignUpForm />`, `<ForgotPasswordForm />`, `<ResetPasswordForm />`, `<VerifyEmail />` and the `useChaiAuth()` hook.

### Node backend: [`@chaiauth/node`](packages/node/README.md)

```ts
import { createChaiAuth, getBearerToken } from "@chaiauth/node";

const chaiauth = createChaiAuth({
  issuer: process.env.CHAIAUTH_ISSUER!,
  clientId: process.env.CHAIAUTH_CLIENT_ID!,
});

const { userId } = await chaiauth.verifyToken(getBearerToken(req.headers.authorization));
```

### Any OpenID Connect library

Point it at the discovery URL, for example with Auth.js / NextAuth:

```ts
{
  id: "chaiauth",
  name: "ChaiAuth",
  type: "oauth",
  wellKnown: "https://auth-api.kenilpatel.in/.well-known/openid-configuration",
  clientId: process.env.CHAIAUTH_CLIENT_ID,
  clientSecret: process.env.CHAIAUTH_CLIENT_SECRET,
  authorization: { params: { scope: "openid profile email" } },
  idToken: true,
  checks: ["pkce", "state"],
  profile: (p) => ({ id: p.sub, name: p.name, email: p.email }),
}
```

Supported scopes: `openid`, `profile`, `email`, `login_context`.

## API reference

<details>
<summary><b>OpenID Connect</b></summary>

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/.well-known/openid-configuration` | Discovery document |
| GET | `/.well-known/jwks.json` | Public signing keys |
| GET / POST | `/o/authorize` | Validate and complete authorization |
| POST | `/o/authorize/mfa` | MFA step of authorization |
| POST | `/o/token` | Exchange a code or refresh token |
| GET | `/o/userinfo` | User claims |
| POST | `/o/revoke` | Revoke a refresh token |
| POST | `/o/register`, `/o/email-code`, `/o/verify-email` | Embedded sign-up and email flows |
| POST | `/o/forgot-password`, `/o/reset-password` | Embedded password recovery |

</details>

<details>
<summary><b>Authentication</b> (<code>/api/auth</code>)</summary>

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/register`, `/login`, `/logout` | Credentials |
| POST | `/login/mfa` | Second factor at login |
| POST | `/magic-link`, `/magic-link/verify` | Passwordless sign-in |
| POST | `/refresh-token` | Rotate the session |
| GET / POST / PUT | `/verify-email/:token`, `/forgot-password`, `/reset-password/:token` | Verification and recovery |
| GET / PUT / DELETE | `/me` | Profile and account deletion |
| PUT | `/update-password` | Change password |
| GET / DELETE | `/sessions`, `/sessions/:id`, `/sessions/all` | Session management |
| POST | `/mfa/generate`, `/mfa/verify`, `/mfa/disable` | TOTP setup |
| POST | `/webauthn/register/*`, `/webauthn/authenticate/*` | Passkeys |
| GET | `/providers/:provider` | Social login |
| POST / GET | `/export-data/request`, `/export-data/download/:token` | Data export |

</details>

<details>
<summary><b>Developer console and Server API</b></summary>

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET / POST | `/developer/clients` | List and register apps |
| PATCH / DELETE | `/developer/clients/:clientId` | Update and delete apps |
| GET / POST | `/developer/clients/:clientId/api-keys` | List and create API keys |
| DELETE | `/developer/clients/:clientId/api-keys/:keyId` | Revoke a key |
| GET | `/v1/users`, `/v1/users/:userId` | Server API (API key required) |

```bash
curl http://localhost:8000/v1/users -H "Authorization: Bearer ca_live_..."
```

</details>

## Security

| Area | Measure |
| --- | --- |
| **Passwords** | bcrypt (cost 12), with timing equalisation to resist user enumeration |
| **Secrets at rest** | Client secrets and API keys stored as SHA-256 hashes; TOTP secrets encrypted with AES-256-GCM |
| **Sessions** | Short-lived access tokens, httpOnly cookies, revocation takes effect immediately |
| **OAuth / OIDC** | PKCE S256, 60-second authorization codes, registered redirect URIs, RS256 only |
| **MFA** | Separate short-lived challenge token; a used TOTP code cannot be replayed |
| **Rate limiting** | Redis-backed; stricter limits on login, password reset, MFA and email endpoints |
| **HTTP** | Helmet headers, allow-listed CORS, Zod validation on request input |
| **Signing keys** | Generated per deployment, never committed or baked into images |

Found a vulnerability? Please report it privately to the maintainer instead of opening a public issue.

## Project structure

```text
chaiauth/
├── apps/
│   ├── api/                  # Express API
│   │   └── src/
│   │       ├── common/       # config, middleware, email, crypto utilities
│   │       └── modules/      # auth · oidc · api-keys
│   └── web/                  # Next.js app
│       └── src/
│           ├── app/          # (marketing) · (auth) · (dashboard) · docs
│           ├── features/     # auth, dashboard, developer, docs, marketing
│           └── shared/       # UI components, hooks, providers
├── packages/
│   ├── react/                # @chaiauth/react SDK
│   ├── node/                 # @chaiauth/node SDK
│   ├── database/             # Drizzle schema and migrations
│   ├── trpc/                 # tRPC routers
│   ├── services/             # Shared services
│   ├── logger/               # Winston logger
│   └── eslint-config/, typescript-config/
├── .github/workflows/        # Deploy and SDK publish pipelines
├── docker-compose.yml        # Local Postgres and Redis
├── docker-compose.prod.yml   # Production stack
├── Dockerfile.api · Dockerfile.web
└── Caddyfile                 # Reverse proxy and HTTPS
```

## Deployment

A push to `main` runs the pipeline:

```mermaid
flowchart LR
    P[git push] --> V[Type check and build]
    V --> I[Build changed<br/>Docker images]
    I --> H[Push to Docker Hub]
    H --> S[SSH to VM:<br/>pull, restart]
    S --> M[Run DB migrations]
```

The production stack (web, API, Postgres, Redis and Caddy with automatic HTTPS) runs on a single Oracle Cloud VM. The full runbook, including DNS, secrets, backups and troubleshooting, is in [**DEPLOYMENT.md**](DEPLOYMENT.md).

---

<div align="center">

Built by [**@patelkenil26**](https://github.com/patelkenil26)

If you like this project, consider giving it a ⭐

</div>
