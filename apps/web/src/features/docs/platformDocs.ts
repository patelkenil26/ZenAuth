/** Guides for the platform features. Rendered by DocsPageContent with its normal heading and code styles. */

export interface Guide {
  id: string;
  title: string;
  sub: string;
  blocks: { heading?: string; text?: string; label?: string; code?: string }[];
}

export const platformGuides = (backendHost: string): Guide[] => [
  {
    id: "nextjs-sdk",
    title: "Next.js SDK",
    sub: "@zenauth/nextjs runs the whole sign-in on your server. The session is an encrypted httpOnly cookie, so tokens never reach browser JavaScript.",
    blocks: [
      {
        text: "For local development register http://localhost:3000/api/auth/callback as the redirect URI and http://localhost:3000/ as a logout redirect URI (Developer → Manage → Settings). Both must match ZENAUTH_BASE_URL. An application has one redirect URI, so create another application for production. Needs Node.js 20.19+ or 22.12+.",
        label: ".env.local",
        code: `ZENAUTH_ISSUER=${backendHost}
ZENAUTH_CLIENT_ID=...
ZENAUTH_CLIENT_SECRET=...
ZENAUTH_BASE_URL=http://localhost:3000
ZENAUTH_COOKIE_SECRET=   # 32+ random characters`,
      },
      {
        heading: "Routes and protection",
        label: "lib/zenauth.ts, route.ts, proxy.ts",
        code: `// lib/zenauth.ts
import { createZenAuth } from "@zenauth/nextjs";
export const zenauth = createZenAuth();

// app/api/auth/[zenauth]/route.ts
import { zenauth } from "@/lib/zenauth";
export const { GET } = zenauth.handlers;

// proxy.ts (middleware.ts before Next.js 16)
import { zenauth } from "@/lib/zenauth";
export const proxy = zenauth.proxy({ protect: ["/dashboard"] });
export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"] };`,
      },
      {
        heading: "Read the user on the server",
        text: "auth() returns the session or null. requireAuth() sends signed-out visitors to sign in, and with a role option returns 404 to everyone else. Sign in and out with plain links to /api/auth/login and /api/auth/logout.",
        label: "app/dashboard/page.tsx",
        code: `const { user } = await zenauth.requireAuth({ returnTo: "/dashboard", role: "admin" });`,
      },
    ],
  },
  {
    id: "logout",
    title: "Logout",
    sub: "OpenID RP-Initiated Logout: end the user's ZenAuth session as well as your own, then bring them back.",
    blocks: [
      {
        text: "Add each return address under Developer → Manage → Settings → Logout redirect URIs. They are matched exactly. ZenAuth asks the user to confirm unless id_token_hint proves your app signed in that same user.",
        label: "end_session_endpoint (from discovery)",
        code: `https://your-zenauth-site/logout
  ?client_id=YOUR_CLIENT_ID
  &id_token_hint=THE_ID_TOKEN
  &post_logout_redirect_uri=https://your-app.com/
  &state=optional`,
      },
      {
        heading: "React SDK",
        label: "component",
        code: `const { signOut } = useZenAuth();
await signOut({ postLogoutRedirectUri: "https://your-app.com/" });`,
      },
      {
        text: "Logout ends the ZenAuth session in that browser and your SDK revokes its refresh token. Access tokens already issued expire on their own (at most one hour).",
      },
    ],
  },
  {
    id: "roles",
    title: "Roles & blocking",
    sub: "Define your own roles per app. ZenAuth puts the user's role in their tokens.",
    blocks: [
      {
        text: "In Developer → Manage → Settings list the role names (for example admin, member) and pick a default. Change a person's role under Users. A new role reaches your app at the next sign-in or token refresh.",
        label: "ID and access token claims",
        code: `{ "sub": "…", "role": "admin" }`,
      },
      {
        heading: "Blocking a user",
        text: "A blocked user cannot sign in to your app, refresh tokens or call userinfo. Access tokens already issued remain valid until they expire, up to one hour.",
      },
    ],
  },
  {
    id: "organizations",
    title: "Organizations",
    sub: "Teams inside your app, with members, invitations and the roles owner, admin and member.",
    blocks: [
      {
        text: "Add the organizations scope to receive the user's teams in the orgs claim and from userinfo.",
        label: "orgs claim",
        code: `"orgs": [{ "id": "…", "slug": "design-team", "name": "Design Team", "role": "admin" }]`,
      },
      {
        heading: "Manage from your server",
        text: "Use an API key, or the Organizations tab of the console. Check in your own code that the person making the request may do it: the API key can change every organization of your app.",
        label: "Server API (API key)",
        code: `GET    /v1/organizations
POST   /v1/organizations                      { "name": "Design Team", "ownerId": "<user sub>" }
GET    /v1/organizations/:id                  # members and pending invitations
PATCH  /v1/organizations/:id                  { "name": "New name" }
DELETE /v1/organizations/:id
POST   /v1/organizations/:id/members          { "userId": "…", "role": "member" }
PATCH  /v1/organizations/:id/members/:userId  { "role": "admin" }
DELETE /v1/organizations/:id/members/:userId
POST   /v1/organizations/:id/invitations      { "email": "a@b.com", "role": "member" }
DELETE /v1/organizations/:id/invitations/:invitationId`,
      },
      {
        heading: "Invitations",
        text: "The email links to a ZenAuth page. Only an account with the invited, verified address can accept. Links last 7 days; inviting again replaces the old link. Up to 30 invitations per app per hour.",
      },
    ],
  },
  {
    id: "webhooks",
    title: "Webhooks",
    sub: "A signed POST to your server when something happens to a user of your app.",
    blocks: [
      {
        text: "Add an endpoint under Developer → Manage → Webhooks and keep the signing secret, which is shown once. user.created fires the first time someone connects to your app, user.login on every sign-in, user.deleted when they delete their ZenAuth account.",
        label: "payload",
        code: `{
  "id": "delivery id",
  "type": "user.created",
  "client_id": "…",
  "created_at": "2026-01-01T00:00:00.000Z",
  "data": { "sub": "…", "name": "…", "email": "…", "role": "member" }
}`,
      },
      {
        heading: "Verify the signature",
        label: "Express with @zenauth/node",
        code: `import { verifyWebhook } from "@zenauth/node";

app.post("/webhooks/zenauth", express.raw({ type: "application/json" }), (req, res) => {
  const event = verifyWebhook({
    payload: req.body, // the raw bytes, not parsed JSON
    signature: req.get("zenauth-signature"),
    secret: process.env.ZENAUTH_WEBHOOK_SECRET!,
  });
  res.sendStatus(200);
});`,
      },
      {
        heading: "Delivery",
        text: "Answer with a 2xx status within 5 seconds. Otherwise ZenAuth retries after 5 and 30 seconds, then marks the delivery failed. Retries are kept in memory, so a server restart drops pending ones: treat webhooks as notifications, and use the server API as the source of truth. Redirects are not followed, and production endpoints must be public https URLs.",
      },
    ],
  },
];
