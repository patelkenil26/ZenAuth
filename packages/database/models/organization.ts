import { pgTable, uuid, varchar, timestamp, index, unique } from "drizzle-orm/pg-core";
import { clientsTable } from "./oidc";
import { usersTable } from "./user";

/** A team inside one application (that application's customers, not ZenAuth developers). */
export const organizationsTable = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: varchar("client_id", { length: 255 })
      .notNull()
      .references(() => clientsTable.clientId, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 60 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("organizations_client_slug_unique").on(t.clientId, t.slug)],
);

export const organizationMembersTable = pgTable(
  "organization_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    /** owner | admin | member */
    role: varchar("role", { length: 10 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    unique("organization_members_unique").on(t.organizationId, t.userId),
    index("organization_members_user_idx").on(t.userId),
  ],
);

export const organizationInvitationsTable = pgTable(
  "organization_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizationsTable.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    role: varchar("role", { length: 10 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    acceptedAt: timestamp("accepted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("organization_invitations_email_unique").on(t.organizationId, t.email)],
);

export type SelectOrganization = typeof organizationsTable.$inferSelect;
export type SelectOrganizationMember = typeof organizationMembersTable.$inferSelect;
export type SelectOrganizationInvitation = typeof organizationInvitationsTable.$inferSelect;
