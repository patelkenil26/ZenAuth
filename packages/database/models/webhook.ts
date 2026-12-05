import { pgTable, uuid, varchar, text, boolean, integer, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { clientsTable } from "./oidc";

/** An HTTPS endpoint of an application that receives signed events. */
export const webhooksTable = pgTable(
  "webhooks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: varchar("client_id", { length: 255 })
      .notNull()
      .references(() => clientsTable.clientId, { onDelete: "cascade" }),
    url: varchar("url", { length: 500 }).notNull(),
    // Encrypted, not hashed: it is needed to sign every delivery
    secret: text("secret").notNull(),
    events: jsonb("events").$type<string[]>().notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("webhooks_client_id_idx").on(t.clientId)],
);

export const webhookDeliveriesTable = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    webhookId: uuid("webhook_id")
      .notNull()
      .references(() => webhooksTable.id, { onDelete: "cascade" }),
    event: varchar("event", { length: 60 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    /** pending | success | failed */
    status: varchar("status", { length: 10 }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    responseStatus: integer("response_status"),
    lastError: varchar("last_error", { length: 300 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("webhook_deliveries_webhook_idx").on(t.webhookId, t.createdAt)],
);

export type SelectWebhook = typeof webhooksTable.$inferSelect;
export type SelectWebhookDelivery = typeof webhookDeliveriesTable.$inferSelect;
