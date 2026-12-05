export const WEBHOOK_EVENTS = ["user.created", "user.login", "user.deleted"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
