import { and, count, countDistinct, db, desc, eq, gte, ilike, isNotNull, isNull, like, max, or, sql } from "@repo/database";
import { consentsTable, loginEventsTable, usersTable, type SelectClient } from "@repo/database/schema";
import { ApiError } from "../../common/errors/api-error";
import { clientRepository } from "../oidc/client.repository";
import { effectiveRole, scopedProfile } from "../oidc/app-claims";

const requireOwnedClient = async (developerId: string, clientId: string): Promise<SelectClient> => {
  const client = await clientRepository.findOwned(clientId, developerId);
  if (!client) throw ApiError.notFound("Application not found or you don't have permission to manage it.");
  return client;
};

/** `%` and `_` typed by the developer are literal characters, not wildcards. */
const contains = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export const appUsersService = {
  /** People who signed in to the app. Name and email appear only if the user granted those scopes. */
  async list(developerId: string, clientId: string, query: { search?: string; limit: number; offset: number }) {
    const client = await requireOwnedClient(developerId, clientId);
    const { search, limit, offset } = query;

    const where = and(
      eq(consentsTable.clientId, clientId),
      isNull(usersTable.deletedAt),
      // Search only what the developer is allowed to see, so hidden fields cannot be guessed
      search
        ? or(
            and(like(consentsTable.scopes, "%email%"), ilike(usersTable.email, contains(search))),
            and(like(consentsTable.scopes, "%profile%"), ilike(usersTable.name, contains(search))),
          )
        : undefined,
    );

    const lastLogin = db
      .select({
        userId: loginEventsTable.userId,
        at: max(loginEventsTable.createdAt).as("last_login_at"),
        total: count().as("logins"),
      })
      .from(loginEventsTable)
      .where(eq(loginEventsTable.clientId, clientId))
      .groupBy(loginEventsTable.userId)
      .as("last_login");

    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        isVerified: usersTable.isVerified,
        scopes: consentsTable.scopes,
        role: consentsTable.role,
        blockedAt: consentsTable.blockedAt,
        joinedAt: consentsTable.createdAt,
        lastLoginAt: lastLogin.at,
        logins: lastLogin.total,
      })
      .from(consentsTable)
      .innerJoin(usersTable, eq(consentsTable.userId, usersTable.id))
      .leftJoin(lastLogin, eq(lastLogin.userId, consentsTable.userId))
      .where(where)
      .orderBy(desc(consentsTable.createdAt), usersTable.id)
      .limit(limit)
      .offset(offset);

    const [total] = await db
      .select({ value: count() })
      .from(consentsTable)
      .innerJoin(usersTable, eq(consentsTable.userId, usersTable.id))
      .where(where);

    return {
      users: rows.map((row) => ({
        ...scopedProfile(row, row.scopes),
        role: effectiveRole(client, row.role) ?? null,
        assignedRole: row.role,
        blocked: Boolean(row.blockedAt),
        joinedAt: row.joinedAt,
        lastLoginAt: row.lastLoginAt,
        logins: row.logins ?? 0,
      })),
      total: total?.value ?? 0,
      limit,
      offset,
      roles: client.roles,
      defaultRole: client.defaultRole,
    };
  },

  /** Blocking takes effect on the next sign-in, token refresh or userinfo call. */
  async update(developerId: string, clientId: string, userId: string, input: { role?: string | null; blocked?: boolean }) {
    const client = await requireOwnedClient(developerId, clientId);
    if (input.role && !client.roles.includes(input.role)) {
      throw ApiError.badRequest("Add this role to the application first.");
    }

    const [updated] = await db
      .update(consentsTable)
      .set({
        ...(input.role !== undefined && { role: input.role }),
        ...(input.blocked !== undefined && { blockedAt: input.blocked ? new Date() : null }),
      })
      .where(and(eq(consentsTable.clientId, clientId), eq(consentsTable.userId, userId)))
      .returning({ id: consentsTable.id });
    if (!updated) throw ApiError.notFound("This user has not signed in to the application.");
  },

  /** Sign-ins of the last `days` days (UTC), with zero-filled days so charts have no gaps. */
  async analytics(developerId: string, clientId: string, days: number) {
    await requireOwnedClient(developerId, clientId);

    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (days - 1));

    const inRange = and(eq(loginEventsTable.clientId, clientId), gte(loginEventsTable.createdAt, since));
    const day = sql<string>`to_char(${loginEventsTable.createdAt}, 'YYYY-MM-DD')`;

    const [perDay, byMethod, byCountry, [totals], [users], [blocked]] = await Promise.all([
      db.select({ date: day, logins: count(), users: countDistinct(loginEventsTable.userId) })
        .from(loginEventsTable).where(inRange).groupBy(day),
      db.select({ method: loginEventsTable.method, logins: count() })
        .from(loginEventsTable).where(inRange).groupBy(loginEventsTable.method).orderBy(desc(count())),
      db.select({ country: loginEventsTable.country, logins: count() })
        .from(loginEventsTable).where(inRange).groupBy(loginEventsTable.country).orderBy(desc(count())).limit(8),
      db.select({ logins: count(), activeUsers: countDistinct(loginEventsTable.userId) })
        .from(loginEventsTable).where(inRange),
      db.select({ value: count() }).from(consentsTable).where(eq(consentsTable.clientId, clientId)),
      db.select({ value: count() }).from(consentsTable)
        .where(and(eq(consentsTable.clientId, clientId), isNotNull(consentsTable.blockedAt))),
    ]);

    const byDate = new Map(perDay.map((row) => [row.date, row]));
    const series = Array.from({ length: days }, (_, i) => {
      const date = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      return { date, logins: byDate.get(date)?.logins ?? 0, users: byDate.get(date)?.users ?? 0 };
    });

    return {
      days,
      totalUsers: users?.value ?? 0,
      blockedUsers: blocked?.value ?? 0,
      logins: totals?.logins ?? 0,
      activeUsers: totals?.activeUsers ?? 0,
      series,
      byMethod,
      byCountry,
    };
  },
};
