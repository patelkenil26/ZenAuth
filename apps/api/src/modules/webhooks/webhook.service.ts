import crypto from "node:crypto";
import { and, count, db, desc, eq } from "@repo/database";
import { webhookDeliveriesTable, webhooksTable, type SelectWebhook } from "@repo/database/schema";
import { logger } from "@repo/logger";
import { config } from "../../common/config/env.config";
import { ApiError } from "../../common/errors/api-error";
import { decrypt, encrypt } from "../../common/utils/encryption";
import { runSafely } from "../../common/utils/safe-async";
import { clientRepository } from "../oidc/client.repository";
import type { WebhookEvent } from "./webhook.events";
import { postWebhook } from "./webhook.sender";
import { signPayload } from "./webhook.signature";
import { webhookUrlProblem } from "./webhook.url";

export const MAX_WEBHOOKS_PER_APP = 5;
/** Delay before each attempt. Retries live in memory: a server restart drops the pending ones. */
const RETRY_DELAYS_MS = [0, 5_000, 30_000];

const publicView = ({ secret: _secret, ...webhook }: SelectWebhook) => webhook;

const assertOwnsClient = async (developerId: string, clientId: string) => {
  if (!(await clientRepository.findOwned(clientId, developerId))) {
    throw ApiError.notFound("Application not found or you don't have permission to manage it.");
  }
};

const assertUrl = (url: string) => {
  const problem = webhookUrlProblem(url, !config.app.isProduction);
  if (problem) throw ApiError.badRequest(problem);
};

const findOwnedWebhook = async (developerId: string, clientId: string, webhookId: string) => {
  await assertOwnsClient(developerId, clientId);
  const [webhook] = await db
    .select()
    .from(webhooksTable)
    .where(and(eq(webhooksTable.id, webhookId), eq(webhooksTable.clientId, clientId)));
  if (!webhook) throw ApiError.notFound("Webhook not found");
  return webhook;
};

const attemptDelivery = async (webhook: SelectWebhook, deliveryId: string, body: string, attempt: number) => {
  const result = await postWebhook(webhook.url, body, {
    "User-Agent": "ZenAuth-Webhooks/1.0",
    "ZenAuth-Delivery": deliveryId,
    "ZenAuth-Signature": signPayload(decrypt(webhook.secret), body, Math.floor(Date.now() / 1000)),
  });

  const canRetry = attempt < RETRY_DELAYS_MS.length;
  const status = result.ok ? "success" : canRetry ? "pending" : "failed";
  await db
    .update(webhookDeliveriesTable)
    .set({ status, attempts: attempt, responseStatus: result.status, lastError: result.error })
    .where(eq(webhookDeliveriesTable.id, deliveryId));

  if (status === "pending") schedule(webhook, deliveryId, body, attempt + 1);
};

/** `attempt` is 1-based. */
const schedule = (webhook: SelectWebhook, deliveryId: string, body: string, attempt: number) => {
  setTimeout(
    () => void runSafely("Webhook delivery", attemptDelivery(webhook, deliveryId, body, attempt)),
    RETRY_DELAYS_MS[attempt - 1],
  ).unref();
};

const enqueue = async (webhook: SelectWebhook, event: string, data: Record<string, unknown>) => {
  const id = crypto.randomUUID();
  const payload = { id, type: event, client_id: webhook.clientId, created_at: new Date().toISOString(), data };
  await db.insert(webhookDeliveriesTable).values({ id, webhookId: webhook.id, event, payload });
  schedule(webhook, id, JSON.stringify(payload), 1);
};

export const webhookService = {
  /** Tells every subscribed endpoint of the app. Best effort: never fails or delays the caller. */
  async emit(clientId: string, event: WebhookEvent, data: Record<string, unknown>): Promise<void> {
    try {
      const hooks = await db
        .select()
        .from(webhooksTable)
        .where(and(eq(webhooksTable.clientId, clientId), eq(webhooksTable.enabled, true)));
      await Promise.all(hooks.filter((h) => h.events.includes(event)).map((h) => enqueue(h, event, data)));
    } catch (err) {
      logger.error("Could not queue webhook", { message: (err as Error).message, clientId, event });
    }
  },

  async list(developerId: string, clientId: string) {
    await assertOwnsClient(developerId, clientId);
    const rows = await db
      .select()
      .from(webhooksTable)
      .where(eq(webhooksTable.clientId, clientId))
      .orderBy(webhooksTable.createdAt);
    return rows.map(publicView);
  },

  /** The signing secret is returned ONCE. It is stored encrypted. */
  async create(developerId: string, clientId: string, input: { url: string; events: WebhookEvent[] }) {
    await assertOwnsClient(developerId, clientId);
    assertUrl(input.url);

    const [existing] = await db
      .select({ value: count() })
      .from(webhooksTable)
      .where(eq(webhooksTable.clientId, clientId));
    if ((existing?.value ?? 0) >= MAX_WEBHOOKS_PER_APP) {
      throw ApiError.conflict(`An application can have at most ${MAX_WEBHOOKS_PER_APP} webhooks.`);
    }

    const secret = `whsec_${crypto.randomBytes(24).toString("base64url")}`;
    const [webhook] = await db
      .insert(webhooksTable)
      .values({ clientId, url: input.url, events: [...new Set(input.events)], secret: encrypt(secret) })
      .returning();
    if (!webhook) throw new Error("Failed to create webhook");
    return { ...publicView(webhook), secret };
  },

  async update(
    developerId: string,
    clientId: string,
    webhookId: string,
    input: { url?: string; events?: WebhookEvent[]; enabled?: boolean },
  ) {
    await findOwnedWebhook(developerId, clientId, webhookId);
    if (input.url) assertUrl(input.url);
    const [updated] = await db
      .update(webhooksTable)
      .set(input)
      .where(eq(webhooksTable.id, webhookId))
      .returning();
    return publicView(updated!);
  },

  async remove(developerId: string, clientId: string, webhookId: string): Promise<void> {
    await findOwnedWebhook(developerId, clientId, webhookId);
    await db.delete(webhooksTable).where(eq(webhooksTable.id, webhookId));
  },

  /** Sends a `ping` so the developer can check their endpoint and signature verification. */
  async test(developerId: string, clientId: string, webhookId: string): Promise<void> {
    const webhook = await findOwnedWebhook(developerId, clientId, webhookId);
    await enqueue(webhook, "ping", { message: "Test event from the ZenAuth developer console" });
  },

  async deliveries(developerId: string, clientId: string, webhookId: string) {
    await findOwnedWebhook(developerId, clientId, webhookId);
    return db
      .select()
      .from(webhookDeliveriesTable)
      .where(eq(webhookDeliveriesTable.webhookId, webhookId))
      .orderBy(desc(webhookDeliveriesTable.createdAt))
      .limit(20);
  },
};
