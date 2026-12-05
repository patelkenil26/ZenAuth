import { and, count, db, eq, gt, isNull, ne } from "@repo/database";
import {
  organizationInvitationsTable as invitations,
  organizationMembersTable as members,
  organizationsTable as orgs,
  usersTable,
} from "@repo/database/schema";
import { emailService } from "../../common/email/email.service";
import { ApiError } from "../../common/errors/api-error";
import { generateToken, hashToken } from "../../common/utils/crypto";
import { days } from "../../common/utils/duration";
import { runSafely } from "../../common/utils/safe-async";
import { userRepository } from "../auth/user.repository";
import { scopedProfile } from "../oidc/app-claims";
import { clientRepository } from "../oidc/client.repository";

/**
 * Organizations (teams) belong to ONE application and are managed by that application: its server through
 * the API key, or its developer in the console. Every function therefore takes the app's `clientId`.
 */
export const ORG_ROLES = ["owner", "admin", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

const INVITATION_TTL_MS = days(7);
const MAX_ORGS_PER_APP = 1000;
const MAX_PENDING_INVITES_PER_ORG = 50;

const slugify = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "team";

const requireOrg = async (clientId: string, orgId: string) => {
  const [org] = await db.select().from(orgs).where(and(eq(orgs.id, orgId), eq(orgs.clientId, clientId)));
  if (!org) throw ApiError.notFound("Organization not found");
  return org;
};

/** A user the app can act on: one who has signed in to it and has not deleted their account. */
const requireAppUser = async (clientId: string, userId: string) => {
  if (!(await clientRepository.findConsentedUser(clientId, userId))) {
    throw ApiError.notFound("This user has not signed in to the application.");
  }
};

const findMember = async (orgId: string, userId: string) => {
  const [member] = await db
    .select()
    .from(members)
    .where(and(eq(members.organizationId, orgId), eq(members.userId, userId)));
  return member;
};

/** An organization that has owners must keep at least one. */
const assertNotLastOwner = async (orgId: string, userId: string) => {
  const [others] = await db
    .select({ value: count() })
    .from(members)
    .where(and(eq(members.organizationId, orgId), eq(members.role, "owner"), ne(members.userId, userId)));
  if (!others?.value) throw ApiError.conflict("An organization needs at least one owner. Make someone else owner first.");
};

export const organizationService = {
  async create(clientId: string, input: { name: string; ownerId?: string }) {
    if (input.ownerId) await requireAppUser(clientId, input.ownerId);

    const [total] = await db.select({ value: count() }).from(orgs).where(eq(orgs.clientId, clientId));
    if ((total?.value ?? 0) >= MAX_ORGS_PER_APP) throw ApiError.conflict("Organization limit reached");

    const base = slugify(input.name);
    const values = { clientId, name: input.name, slug: base };
    let [org] = await db.insert(orgs).values(values).onConflictDoNothing().returning();
    // The slug is taken in this app: add a short random suffix
    org ??= (await db.insert(orgs).values({ ...values, slug: `${base}-${generateToken(3).rawToken}` }).returning())[0];
    if (!org) throw new Error("Failed to create organization");

    if (input.ownerId) await db.insert(members).values({ organizationId: org.id, userId: input.ownerId, role: "owner" });
    return org;
  },

  list(clientId: string) {
    return db
      .select({
        id: orgs.id,
        name: orgs.name,
        slug: orgs.slug,
        createdAt: orgs.createdAt,
        members: count(members.id),
      })
      .from(orgs)
      .leftJoin(members, eq(members.organizationId, orgs.id))
      .where(eq(orgs.clientId, clientId))
      .groupBy(orgs.id)
      .orderBy(orgs.createdAt);
  },

  async get(clientId: string, orgId: string) {
    const org = await requireOrg(clientId, orgId);

    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        isVerified: usersTable.isVerified,
        role: members.role,
        joinedAt: members.createdAt,
      })
      .from(members)
      .innerJoin(usersTable, eq(members.userId, usersTable.id))
      .where(and(eq(members.organizationId, orgId), isNull(usersTable.deletedAt)))
      .orderBy(members.createdAt);

    const pending = await db
      .select({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .where(
        and(
          eq(invitations.organizationId, orgId),
          isNull(invitations.acceptedAt),
          gt(invitations.expiresAt, new Date()),
        ),
      )
      .orderBy(invitations.createdAt);

    const memberViews = await Promise.all(
      rows.map(async (row) => {
        // Name and email follow the scopes the user granted the app. Invited members who have not signed
        // in to the app yet have granted nothing: only the address the app invited them with is known.
        const consent = await clientRepository.findConsent(row.id, clientId);
        const invitedEmail = consent
          ? undefined
          : await db
              .select({ email: invitations.email })
              .from(invitations)
              .where(and(eq(invitations.organizationId, orgId), eq(invitations.email, row.email)))
              .then((found) => found[0]?.email);
        return {
          ...scopedProfile(row, consent?.scopes ?? ""),
          ...(invitedEmail && { email: invitedEmail }),
          role: row.role,
          joinedAt: row.joinedAt,
        };
      }),
    );

    return { ...org, members: memberViews, invitations: pending };
  },

  async rename(clientId: string, orgId: string, name: string) {
    await requireOrg(clientId, orgId);
    const [updated] = await db.update(orgs).set({ name }).where(eq(orgs.id, orgId)).returning();
    return updated!;
  },

  async remove(clientId: string, orgId: string): Promise<void> {
    await requireOrg(clientId, orgId);
    await db.delete(orgs).where(eq(orgs.id, orgId));
  },

  /** Adds an existing user of the app directly (use `invite` for people by email). */
  async addMember(clientId: string, orgId: string, userId: string, role: OrgRole): Promise<void> {
    await requireOrg(clientId, orgId);
    await requireAppUser(clientId, userId);
    if (await findMember(orgId, userId)) throw ApiError.conflict("Already a member");
    await db.insert(members).values({ organizationId: orgId, userId, role });
  },

  async setMemberRole(clientId: string, orgId: string, userId: string, role: OrgRole): Promise<void> {
    await requireOrg(clientId, orgId);
    const member = await findMember(orgId, userId);
    if (!member) throw ApiError.notFound("Member not found");
    if (member.role === "owner" && role !== "owner") await assertNotLastOwner(orgId, userId);
    await db.update(members).set({ role }).where(eq(members.id, member.id));
  },

  async removeMember(clientId: string, orgId: string, userId: string): Promise<void> {
    await requireOrg(clientId, orgId);
    const member = await findMember(orgId, userId);
    if (!member) throw ApiError.notFound("Member not found");
    if (member.role === "owner") await assertNotLastOwner(orgId, userId);
    await db.delete(members).where(eq(members.id, member.id));
  },

  /** Emails an invitation link. Inviting the same address again replaces the earlier link. */
  async invite(clientId: string, orgId: string, email: string, role: OrgRole) {
    const org = await requireOrg(clientId, orgId);
    const client = await clientRepository.findByClientId(clientId);
    if (!client) throw ApiError.notFound("Application not found");

    const [pending] = await db
      .select({ value: count() })
      .from(invitations)
      .where(and(eq(invitations.organizationId, orgId), isNull(invitations.acceptedAt), ne(invitations.email, email)));
    if ((pending?.value ?? 0) >= MAX_PENDING_INVITES_PER_ORG) {
      throw ApiError.conflict("Too many pending invitations. Revoke some first.");
    }

    const { rawToken, hashedToken } = generateToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const [invitation] = await db
      .insert(invitations)
      .values({ organizationId: orgId, email, role, tokenHash: hashedToken, expiresAt })
      .onConflictDoUpdate({
        target: [invitations.organizationId, invitations.email],
        set: { role, tokenHash: hashedToken, expiresAt, acceptedAt: null },
      })
      .returning({ id: invitations.id, email: invitations.email, role: invitations.role });

    // Sent as ZenAuth, never as the app: the recipient may have no relationship with it
    void runSafely(
      "Invitation email",
      emailService.sendOrganizationInviteEmail(email, rawToken, { org: org.name, app: client.displayName, role }),
    );

    return { ...invitation!, expiresAt };
  },

  async revokeInvitation(clientId: string, orgId: string, invitationId: string): Promise<void> {
    await requireOrg(clientId, orgId);
    const [removed] = await db
      .delete(invitations)
      .where(and(eq(invitations.id, invitationId), eq(invitations.organizationId, orgId)))
      .returning({ id: invitations.id });
    if (!removed) throw ApiError.notFound("Invitation not found");
  },

  // ── The invited person ────────────────────────────────────
  async findInvitation(token: string) {
    const [row] = await db
      .select({ invitation: invitations, org: orgs })
      .from(invitations)
      .innerJoin(orgs, eq(invitations.organizationId, orgs.id))
      .where(eq(invitations.tokenHash, hashToken(token)));
    if (!row || row.invitation.acceptedAt || row.invitation.expiresAt <= new Date()) {
      throw ApiError.notFound("This invitation is no longer valid. Ask for a new one.");
    }
    const client = await clientRepository.findByClientId(row.org.clientId);
    if (!client) throw ApiError.notFound("This invitation is no longer valid. Ask for a new one.");
    return { ...row, client };
  },

  async describeInvitation(token: string) {
    const { invitation, org, client } = await this.findInvitation(token);
    return {
      organization: org.name,
      appName: client.displayName,
      applicationUrl: client.applicationUrl,
      branding: { logoUrl: client.logoUrl, color: client.brandColor },
      email: invitation.email,
      role: invitation.role,
    };
  },

  /** Only the invited address, once verified, can accept: a forwarded link is useless to anyone else. */
  async accept(token: string, userId: string) {
    const { invitation, org, client } = await this.findInvitation(token);
    const user = await userRepository.findById(userId);
    if (!user || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw ApiError.forbidden(`This invitation is for ${invitation.email}. Sign in with that account to accept it.`);
    }
    if (!user.isVerified) throw ApiError.forbidden("Verify your email address first.");

    await db.transaction(async (tx) => {
      await tx
        .insert(members)
        .values({ organizationId: org.id, userId, role: invitation.role })
        .onConflictDoNothing();
      await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, invitation.id));
    });

    return { organization: org.name, applicationUrl: client.applicationUrl };
  },
};
