import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { logger } from "@repo/logger";

import * as trpcExpress from "@trpc/server/adapters/express";
import { generateOpenApiDocument, createOpenApiExpressMiddleware } from "trpc-to-openapi";
import { apiReference } from "@scalar/express-api-reference";

import { serverRouter, createContext } from "@repo/trpc/server";

import { config } from "./common/config/env.config";
import { globalLimiter } from "./common/middleware/rate-limiter.middleware";
import { errorHandler, notFoundHandler } from "./common/middleware/error.middleware";
import authRoutes from "./modules/auth/auth.routes";
import oidcRoutes from "./modules/oidc/oidc.routes";
import { embeddedPreflight } from "./modules/oidc/embedded-cors.middleware";
import apiKeyRoutes from "./modules/api-keys/api-keys.routes";
import webhookRoutes from "./modules/webhooks/webhook.routes";
import appUsersRoutes from "./modules/app-users/app-users.routes";
import organizationRoutes from "./modules/organizations/organization.routes";

export const app = express();

// We sit behind a reverse proxy (Caddy / load balancer): trust the first hop for req.ip
app.set("trust proxy", 1);

const openApiDocument = generateOpenApiDocument(serverRouter, {
  title: "ZenAuth OpenAPI",
  version: "1.0.0",
  baseUrl: config.app.baseUrl.concat("/api"),
});

// ── Security & parsing ──────────────────────────────────────
app.use(helmet());

// Third-party apps (SPAs using PKCE) call these from their own origins, without cookies.
// Must come BEFORE the credentialed, allow-listed CORS below: it also answers their preflights.
const OIDC_PUBLIC_PATHS = ["/.well-known", "/o/token", "/o/userinfo", "/o/revoke"];
const oidcPublicCors = cors({ origin: "*", credentials: false });
app.use((req, res, next) =>
  OIDC_PUBLIC_PATHS.some((p) => req.path.startsWith(p)) ? oidcPublicCors(req, res, next) : next(),
);

// Embedded sign-in forms on an app's own site: answer the preflight for their POST endpoints
app.options(
  [
    "/o/authorize",
    "/o/authorize/mfa",
    "/o/register",
    "/o/email-code",
    "/o/verify-email",
    "/o/forgot-password",
    "/o/reset-password",
  ],
  embeddedPreflight,
);

app.use(
  cors({
    // Requests without an Origin (curl, server-to-server) are allowed;
    // browsers must come from an allow-listed origin.
    origin: (origin, callback) =>
      callback(null, !origin || config.app.allowedOrigins.includes(origin)),
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ── Health (before rate limiting so probes never get throttled) ──
app.get("/", (_req, res) => {
  res.json({ message: "ZenAuth is up and running..." });
});
app.get("/health", (_req, res) => {
  res.json({ message: "ZenAuth server is healthy", healthy: true });
});

app.use(globalLimiter);

// ── API docs ────────────────────────────────────────────────
logger.debug(`openapi.json: ${config.app.baseUrl}/openapi.json`);
app.get("/openapi.json", (_req, res) => {
  res.json(openApiDocument);
});
logger.debug(`docs: ${config.app.baseUrl}/docs`);
app.use("/docs", apiReference({ url: "/openapi.json" }));

// ── Feature modules (REST). Must come BEFORE the template tRPC/OpenAPI router on /api.
app.use("/api/auth", authRoutes);
app.use("/", oidcRoutes);
app.use("/", apiKeyRoutes);
app.use("/", webhookRoutes);
app.use("/", appUsersRoutes);
app.use("/", organizationRoutes);

// ── tRPC / OpenAPI ──────────────────────────────────────────
app.use("/api", createOpenApiExpressMiddleware({ router: serverRouter, createContext }));
app.use("/trpc", trpcExpress.createExpressMiddleware({ router: serverRouter, createContext }));

// ── Errors (must be last) ───────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
