import { createHash } from "node:crypto";
import type { Request } from "express";
import { logger } from "@repo/logger";
import { config } from "../config/env.config";
import { describeLocation, getClientContext } from "./client-context";

/**
 * Discord alerts through a channel webhook (free, no bot needed).
 *
 * Create one in Discord: Server Settings > Integrations > Webhooks > New Webhook > Copy URL,
 * then put it in .env as DISCORD_WEBHOOK_URL=...
 *
 * Alerts are best effort: this module NEVER throws and never slows a request down.
 */

export type DiscordLevel = "info" | "warning" | "error" | "support";

export interface DiscordField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordAlert {
  title: string;
  description?: string;
  level?: DiscordLevel;
  fields?: DiscordField[];
  /** Identical alerts with the same key are sent once per minute (stops floods). */
  dedupeKey?: string;
}

const COLORS: Record<DiscordLevel, number> = {
  info: 0x3b82f6,
  warning: 0xf59e0b,
  error: 0xef4444,
  support: 0xf5c542,
};

const WEBHOOK_PATTERN =
  /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+/;
const DEDUPE_WINDOW_MS = 60_000;
const MAX_ALERTS_PER_MINUTE = 20;

const recentKeys = new Map<string, number>();
let sentTimes: number[] = [];

export function isDiscordConfigured(): boolean {
  return Boolean(config.discord.webhookUrl && WEBHOOK_PATTERN.test(config.discord.webhookUrl));
}

/** Cuts text to Discord's limits and neutralises @everyone / @here / user and role pings. */
function clean(text: string | undefined, max: number): string {
  if (!text) return "";
  const safe = text.replace(/@(everyone|here)/gi, "@\u200b$1").replace(/<@[&!]?\d+>/g, "[mention]");
  return safe.length > max ? `${safe.slice(0, max - 1)}…` : safe;
}

/** Removes secrets that should never reach a chat app: SQL parameters, tokens, and credentials. */
export function redactSensitive(text: string): string {
  return text
    .replace(/params:[\s\S]*/i, "params: [hidden]")
    .replace(/(bearer\s+)[\w.-]+/gi, "$1[hidden]")
    .replace(
      /((?:password|token|secret|authorization|apiKey|accessToken|refreshToken)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi,
      "$1[hidden]",
    );
}

function getHeader(req: Request, name: string): string | undefined {
  if (typeof req.get === "function") return req.get(name) ?? undefined;
  const val = req.headers?.[name.toLowerCase()];
  return Array.isArray(val) ? val[0] : val;
}

function extractOrigin(req: Request): string {
  const origin = getHeader(req, "origin");
  if (origin) return origin;

  const referer = getHeader(req, "referer");
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      return referer.slice(0, 120);
    }
  }

  return getHeader(req, "host") ?? "";
}

function buildRequestFields(req?: Request): DiscordField[] {
  if (!req) return [];

  const context = getClientContext(req);
  const ip = context.ip ?? "";
  const geo = describeLocation(context);
  const location =
    geo && context.timezone ? `${geo} (${context.timezone})` : (geo ?? context.timezone ?? "");
  const majorVersion = context.browserVersion?.split(".")[0];
  const browserLabel = majorVersion ? `${context.browser} ${majorVersion}` : context.browser;
  const device = `${context.device} · ${browserLabel} on ${context.os}`;
  const origin = extractOrigin(req);
  const language = context.language ?? "";

  return [
    ...(origin ? [{ name: "Origin", value: origin, inline: true }] : []),
    ...(ip ? [{ name: "IP", value: ip, inline: true }] : []),
    ...(location ? [{ name: "Location", value: location, inline: true }] : []),
    { name: "Device", value: device, inline: true },
    ...(language ? [{ name: "Language", value: language, inline: true }] : []),
  ];
}

export async function sendDiscordAlert(alert: DiscordAlert): Promise<void> {
  try {
    if (!isDiscordConfigured()) return;

    const now = Date.now();

    // Flood protection 1: the same alert repeating
    const key = alert.dedupeKey
      ? createHash("sha1").update(alert.dedupeKey).digest("hex")
      : undefined;
    if (key) {
      const last = recentKeys.get(key);
      if (last && now - last < DEDUPE_WINDOW_MS) return;
      recentKeys.set(key, now);
      if (recentKeys.size > 500) {
        for (const [k, t] of recentKeys) if (now - t > DEDUPE_WINDOW_MS) recentKeys.delete(k);
      }
    }

    // Flood protection 2: overall cap per minute
    sentTimes = sentTimes.filter((t) => now - t < DEDUPE_WINDOW_MS);
    if (sentTimes.length >= MAX_ALERTS_PER_MINUTE) return;
    sentTimes.push(now);

    const level = alert.level ?? "info";
    const body = {
      username: "ZenAuth Alerts",
      allowed_mentions: { parse: [] as string[] },
      embeds: [
        {
          title: clean(alert.title, 250),
          description: clean(alert.description, 3800) || undefined,
          color: COLORS[level],
          fields: (alert.fields ?? [])
            .filter((f) => f.value && f.value.trim() !== "")
            .slice(0, 12)
            .map((f) => ({
              name: clean(f.name, 250),
              value: clean(f.value, 1000),
              inline: f.inline ?? false,
            })),
          footer: { text: `ZenAuth - ${config.app.env}` },
          timestamp: new Date().toISOString(),
        },
      ],
    };

    const res = await fetch(config.discord.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      logger.debug("Discord webhook returned non-OK status", { status: res.status });
    }
  } catch (err) {
    // Alerts must never break the app.
    logger.debug("Discord alert failed", { message: (err as Error)?.message });
  }
}

/** Convenience wrapper for unexpected server errors. */
export function notifyServerError(params: { where: string; error: unknown; req?: Request }): void {
  const err = params.error instanceof Error ? params.error : new Error(String(params.error));
  const message = redactSensitive(err.message).slice(0, 500);
  const stack = redactSensitive(err.stack ?? "")
    .split("\n")
    .slice(0, 6)
    .join("\n");

  const reqUser = params.req?.user;
  const reqFields = buildRequestFields(params.req);

  void sendDiscordAlert({
    title: "Server error",
    level: "error",
    description: stack ? `\`\`\`\n${stack.slice(0, 1500)}\n\`\`\`` : undefined,
    fields: [
      { name: "Where", value: params.where, inline: true },
      ...(reqUser
        ? [{ name: "User", value: `${reqUser.email} (${reqUser.id})`, inline: true }]
        : []),
      ...reqFields,
      { name: "Message", value: message },
    ],
    dedupeKey: `server:${params.where}:${message}`,
  });
}

/** Best-effort Discord notification when a user registers or logs in; never blocks auth. */
export function notifyUserAuth(params: {
  action: "login" | "register";
  userId?: string;
  email: string;
  name: string;
  role?: string;
  method: string;
  req?: Request;
  title?: string;
}): void {
  void sendDiscordAlert({
    title: params.title ?? (params.action === "register" ? "New user registered" : "User logged in"),
    level: "info",
    fields: [
      { name: "Name", value: params.name, inline: true },
      { name: "Email", value: params.email, inline: true },
      ...(params.userId ? [{ name: "User ID", value: params.userId, inline: true }] : []),
      { name: "Method", value: params.method, inline: true },
      ...(params.role ? [{ name: "Role", value: params.role, inline: true }] : []),
      ...buildRequestFields(params.req),
    ],
  });
}

/** Sends a security or lifecycle alert (suspicious login, account deletion, GDPR export, etc.). */
export function notifySecurityEvent(params: {
  title: string;
  description?: string;
  level?: DiscordLevel;
  fields?: DiscordField[];
  req?: Request;
  dedupeKey?: string;
}): void {
  void sendDiscordAlert({
    title: params.title,
    description: params.description,
    level: params.level ?? "warning",
    fields: [...(params.fields ?? []), ...buildRequestFields(params.req)],
    dedupeKey: params.dedupeKey,
  });
}

/** Sends an error embed when the web app crashes in a user's browser. */
export function notifyClientError(params: {
  message: string;
  digest?: string;
  pageUrl?: string;
  userAgent?: string;
  userLabel?: string;
}): void {
  const message = redactSensitive(params.message);

  void sendDiscordAlert({
    title: "App crashed in the browser",
    level: "error",
    description: message,
    fields: [
      { name: "User", value: params.userLabel ?? "Not signed in", inline: true },
      { name: "Error ID", value: params.digest ?? "", inline: true },
      { name: "Page", value: params.pageUrl ?? "" },
      { name: "Browser", value: params.userAgent ?? "" },
    ],
    dedupeKey: `client:${params.digest ?? message}`,
  });
}
