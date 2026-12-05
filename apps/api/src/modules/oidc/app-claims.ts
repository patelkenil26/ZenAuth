/** Pure rules for what an application is told about a user (no database, so they are easy to test). */

/** The user's role inside the app: the one given to them, else the app's default. Removed roles never leak. */
export const effectiveRole = (
  client: { roles: string[]; defaultRole: string | null },
  assigned: string | null | undefined,
): string | undefined => {
  if (assigned && client.roles.includes(assigned)) return assigned;
  return client.defaultRole && client.roles.includes(client.defaultRole) ? client.defaultRole : undefined;
};

/** Fields of a user that the scopes they granted allow the app to read. */
export const scopedProfile = (
  user: { id: string; name: string; email: string; isVerified: boolean },
  scope: string,
) => {
  const scopes = scope.split(" ");
  return {
    sub: user.id,
    ...(scopes.includes("profile") && { name: user.name }),
    ...(scopes.includes("email") && { email: user.email, email_verified: user.isVerified }),
  };
};
