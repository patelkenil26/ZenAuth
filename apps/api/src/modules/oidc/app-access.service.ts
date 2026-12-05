import { and, db, eq, isNull } from "@repo/database";
import {
  consentsTable,
  organizationMembersTable,
  organizationsTable,
  usersTable,
  type SelectClient,
} from "@repo/database/schema";
import { runSafely } from "../../common/utils/safe-async";
import { webhookService } from "../webhooks/webhook.service";
import { clientRepository } from "./client.repository";
import { oauthError } from "./oidc.errors";
import { effectiveRole, scopedProfile } from "./app-claims";

export const BLOCKED_MESSAGE = "Your access to this application has been blocked. Contact the application's owner.";

/** The user's organizations inside this app (the `orgs` claim). */
const organizationsOf = (userId: string, clientId: string) =>
  db
    .select({
      id: organizationsTable.id,
      slug: organizationsTable.slug,
      name: organizationsTable.name,
      role: organizationMembersTable.role,
    })
    .from(organizationMembersTable)
    .innerJoin(organizationsTable, eq(organizationMembersTable.organizationId, organizationsTable.id))
    .where(and(eq(organizationMembersTable.userId, userId), eq(organizationsTable.clientId, clientId)))
    .orderBy(organizationsTable.createdAt);

export const appAccessService = {
  /**
   * Called on every sign-in to an app: refuses blocked users, records what was granted and announces
   * first-time users to the app's webhooks.
   */
  async connect(userId: string, client: SelectClient, scope: string): Promise<void> {
    const existing = await clientRepository.findConsent(userId, client.clientId);
    if (existing?.blockedAt) throw oauthError(403, "access_denied", BLOCKED_MESSAGE);

    await clientRepository.upsertConsent(userId, client.clientId, scope);
    if (existing) return;

    void runSafely("user.created webhook", async () => {
      const [user] = await db
        .select()
        .from(usersTable)
        .where(and(eq(usersTable.id, userId), isNull(usersTable.deletedAt)));
      if (!user) return;
      const role = effectiveRole(client, null);
      await webhookService.emit(client.clientId, "user.created", {
        ...scopedProfile(user, scope),
        ...(role && { role }),
      });
    });
  },

  /** Throws for blocked users; otherwise the extra claims (`role`, `orgs`) for their tokens. */
  async claimsFor(userId: string, client: SelectClient, scope: string) {
    const consent = await clientRepository.findConsent(userId, client.clientId);
    if (consent?.blockedAt) throw oauthError(400, "invalid_grant", BLOCKED_MESSAGE);

    const role = effectiveRole(client, consent?.role);
    const orgs = scope.split(" ").includes("organizations")
      ? await organizationsOf(userId, client.clientId)
      : undefined;
    return { ...(role && { role }), ...(orgs && { orgs }) };
  },

  /** The account was deleted: every app the user was connected to hears about it. */
  async announceDeletion(userId: string): Promise<void> {
    const rows = await db
      .select({ clientId: consentsTable.clientId })
      .from(consentsTable)
      .where(eq(consentsTable.userId, userId));
    await Promise.all(rows.map((r) => webhookService.emit(r.clientId, "user.deleted", { sub: userId })));
  },
};
