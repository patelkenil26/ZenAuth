import { rateLimit, type Options } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redis } from "../config/redis";
import { config } from "../config/env.config";

interface LimiterOptions {
  /** Redis key prefix, unique per limiter. */
  prefix: string;
  windowMs: number;
  max: number;
  message: string;
  /** Count only failed (status >= 400) requests. */
  skipSuccessfulRequests?: boolean;
  handler?: Options["handler"];
  /** Bucket key; defaults to the client IP. */
  keyGenerator?: Options["keyGenerator"];
  skip?: Options["skip"];
}

/** Factory so every limiter shares the same Redis store + header conventions. */
const createRateLimiter = ({
  prefix,
  windowMs,
  max,
  message,
  skipSuccessfulRequests = false,
  handler,
  keyGenerator,
  skip,
}: LimiterOptions) =>
  rateLimit({
    windowMs,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    store: new RedisStore({
      sendCommand: (command: string, ...args: string[]) =>
        redis.call(command, ...args) as Promise<never>,
      prefix,
    }),
    message: { success: false, message, code: "TOO_MANY_REQUESTS" },
    ...(handler && { handler }),
    ...(keyGenerator && { keyGenerator }),
    ...(skip && { skip }),
  });

const MINUTE = 60 * 1000;

/**
 * Called by apps' SERVERS, where all of an app's users share one IP address: they get their own limits
 * below instead of the per-visitor ones.
 */
const SERVER_TO_SERVER_PATHS = new Set(["/o/token", "/o/userinfo", "/o/revoke"]);

/** All other APIs: 100 requests / 15 min per IP. */
export const globalLimiter = createRateLimiter({
  prefix: "rl_global:",
  windowMs: 15 * MINUTE,
  max: 100,
  message: "Too many requests from this IP, please try again after 15 minutes",
  skip: (req) => SERVER_TO_SERVER_PATHS.has(req.path),
});

/** Register / refresh / MFA setup: 5 requests / min per IP. */
export const authLimiter = createRateLimiter({
  prefix: "rl_auth:",
  windowMs: MINUTE,
  max: 5,
  message: "Too many authentication attempts, please try again after 1 minute",
});

/** Login / password reset / MFA verify: lock the IP for 15 min after 5 attempts. */
export const strictAuthLimiter = createRateLimiter({
  prefix: "rl_strict_auth:",
  windowMs: 15 * MINUTE,
  max: 5,
  // Only FAILED attempts count, so legitimate users are never locked out by their own successful logins
  skipSuccessfulRequests: true,
  message: "Too many failed attempts. Please try again after 15 minutes.",
});

/**
 * Endpoints that always answer 200 (to avoid user enumeration) but send an email:
 * every call counts, otherwise they could be used to spam someone's inbox.
 */
export const emailActionLimiter = createRateLimiter({
  prefix: "rl_email_action:",
  windowMs: 15 * MINUTE,
  max: 5,
  message: "Too many requests. Please try again after 15 minutes.",
});

/** Server API: 120 requests / min per API key (not per IP: servers share addresses). */
export const apiKeyLimiter = createRateLimiter({
  prefix: "rl_api_key:",
  windowMs: MINUTE,
  max: 120,
  message: "API rate limit exceeded, please slow down",
  keyGenerator: (req) => req.apiClient?.keyId ?? "unknown",
});

/** Organization invitations send email to any address: 30 / hour per application. */
export const inviteLimiter = createRateLimiter({
  prefix: "rl_invite:",
  windowMs: 60 * MINUTE,
  max: 30,
  message: "Invitation limit reached. Please try again in an hour.",
  keyGenerator: (req) => req.apiClient?.clientId ?? String(req.params.clientId),
});

/** Token, userinfo and revocation endpoints: 600 requests / min per IP. */
export const oidcServerLimiter = createRateLimiter({
  prefix: "rl_oidc_server:",
  windowMs: MINUTE,
  max: 600,
  message: "Too many requests, please slow down",
});

/** Wrong codes, secrets or refresh tokens: 20 failures / min per IP. */
export const tokenFailureLimiter = createRateLimiter({
  prefix: "rl_token_fail:",
  windowMs: MINUTE,
  max: 20,
  skipSuccessfulRequests: true,
  message: "Too many failed token requests, please try again after 1 minute",
});

const OAUTH_LIMIT_MESSAGE = "Too many authentication attempts, please try again after 1 minute";

/** OAuth redirects: browsers get bounced back to the login page with the error. */
export const oauthLimiter = createRateLimiter({
  prefix: "rl_oauth:",
  windowMs: MINUTE,
  max: 5,
  message: OAUTH_LIMIT_MESSAGE,
  handler: (req, res, _next, options) => {
    if (req.accepts("html")) {
      const url = `${config.app.frontendUrl}/login?error=${encodeURIComponent(OAUTH_LIMIT_MESSAGE)}`;
      return res.redirect(url);
    }
    res.status(options.statusCode).json(options.message);
  },
});
