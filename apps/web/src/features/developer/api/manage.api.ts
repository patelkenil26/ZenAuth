import { apiClient } from "@/shared/lib/apiClient";
import { OIDC_BASE } from "@/shared/lib/oidcBase";

export interface Analytics {
  days: number;
  totalUsers: number;
  blockedUsers: number;
  logins: number;
  activeUsers: number;
  series: { date: string; logins: number; users: number }[];
  byMethod: { method: string; logins: number }[];
  byCountry: { country: string | null; logins: number }[];
}

export interface AppUser {
  sub: string;
  name?: string;
  email?: string;
  role: string | null;
  assignedRole: string | null;
  blocked: boolean;
  joinedAt: string;
  lastLoginAt: string | null;
  logins: number;
}

export interface UserPage {
  users: AppUser[];
  total: number;
  limit: number;
  offset: number;
  roles: string[];
  defaultRole: string | null;
}

export const WEBHOOK_EVENTS = ["user.created", "user.login", "user.deleted"] as const;

export interface Webhook {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
  createdAt: string;
}

export interface Delivery {
  id: string;
  event: string;
  status: "pending" | "success" | "failed";
  attempts: number;
  responseStatus: number | null;
  lastError: string | null;
  createdAt: string;
}

export const ORG_ROLES = ["owner", "admin", "member"] as const;

export interface Organization {
  id: string;
  name: string;
  slug: string;
  members: number;
}

export interface OrganizationDetail {
  id: string;
  name: string;
  slug: string;
  members: { sub: string; name?: string; email?: string; role: string }[];
  invitations: { id: string; email: string; role: string; expiresAt: string }[];
}

/** `apiClient` already unwraps the HTTP response; this unwraps the `{ success, data }` envelope. */
const data = async <T>(request: Promise<unknown>): Promise<T> => ((await request) as { data: T }).data;

/** Console endpoints of one application. */
export const manageApi = (clientId: string) => {
  const base = `${OIDC_BASE}/developer/clients/${encodeURIComponent(clientId)}`;
  const org = (id: string) => `${base}/organizations/${id}`;

  return {
    analytics: (days: number) => data<Analytics>(apiClient.get(`${base}/analytics`, { params: { days } })),
    users: (params: { search?: string; limit: number; offset: number }) =>
      data<UserPage>(apiClient.get(`${base}/users`, { params })),
    updateUser: (userId: string, body: { role?: string | null; blocked?: boolean }) =>
      apiClient.patch(`${base}/users/${userId}`, body),

    webhooks: () => data<Webhook[]>(apiClient.get(`${base}/webhooks`)),
    createWebhook: (body: { url: string; events: string[] }) =>
      data<Webhook & { secret: string }>(apiClient.post(`${base}/webhooks`, body)),
    updateWebhook: (id: string, body: { enabled: boolean }) => apiClient.patch(`${base}/webhooks/${id}`, body),
    deleteWebhook: (id: string) => apiClient.delete(`${base}/webhooks/${id}`),
    testWebhook: (id: string) => apiClient.post(`${base}/webhooks/${id}/test`),
    deliveries: (id: string) => data<Delivery[]>(apiClient.get(`${base}/webhooks/${id}/deliveries`)),

    organizations: () => data<Organization[]>(apiClient.get(`${base}/organizations`)),
    organization: (id: string) => data<OrganizationDetail>(apiClient.get(org(id))),
    createOrganization: (name: string) => apiClient.post(`${base}/organizations`, { name }),
    deleteOrganization: (id: string) => apiClient.delete(org(id)),
    invite: (id: string, body: { email: string; role: string }) => apiClient.post(`${org(id)}/invitations`, body),
    revokeInvitation: (id: string, invitationId: string) => apiClient.delete(`${org(id)}/invitations/${invitationId}`),
    setMemberRole: (id: string, userId: string, role: string) => apiClient.patch(`${org(id)}/members/${userId}`, { role }),
    removeMember: (id: string, userId: string) => apiClient.delete(`${org(id)}/members/${userId}`),

    updateApp: (body: { roles?: string[]; defaultRole?: string | null; postLogoutRedirectUris?: string[] }) =>
      apiClient.patch(base, body),
  };
};
