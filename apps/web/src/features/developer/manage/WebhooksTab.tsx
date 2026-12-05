"use client";

import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { manageApi, WEBHOOK_EVENTS, type Webhook } from "../api/manage.api";
import { SecretModal } from "../components/SecretModal";
import { ConfirmButton, Empty, ErrorText, Loading, Panel, smallButton, useAction } from "./shared";

const STATUS = { success: "text-good", failed: "text-destructive", pending: "text-muted-foreground" };

function Deliveries({ clientId, webhookId }: { clientId: string; webhookId: string }) {
  const { data, error } = useQuery({
    queryKey: ["app-deliveries", clientId, webhookId],
    queryFn: () => manageApi(clientId).deliveries(webhookId),
    // Retries happen over ~35 seconds: keep the list live while it is open
    refetchInterval: 4000,
  });
  if (error) return <ErrorText error={error} />;
  if (!data) return <Loading />;
  if (data.length === 0) return <p className="text-xs text-muted-foreground">Nothing sent yet.</p>;
  return (
    <ul className="space-y-1 text-xs">
      {data.map((d) => (
        <li key={d.id} className="flex flex-wrap gap-x-3">
          <span className={`w-14 font-semibold ${STATUS[d.status]}`}>{d.status}</span>
          <code className="ca-mono text-text-soft">{d.event}</code>
          <span className="text-muted-foreground">{new Date(d.createdAt).toLocaleString("en-IN")}</span>
          <span className="text-muted-foreground">
            {d.attempts} attempt{d.attempts === 1 ? "" : "s"}
            {d.responseStatus ? ` · HTTP ${d.responseStatus}` : ""}
            {d.lastError && !d.responseStatus ? ` · ${d.lastError}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function WebhookItem({ clientId, webhook }: { clientId: string; webhook: Webhook }) {
  const [showLog, setShowLog] = useState(false);
  const api = manageApi(clientId);
  const key = ["app-webhooks", clientId];
  const toggle = useAction(key, () => api.updateWebhook(webhook.id, { enabled: !webhook.enabled }));
  const test = useAction(["app-deliveries", clientId, webhook.id], () => api.testWebhook(webhook.id).then(() => setShowLog(true)), "Test event queued");
  const remove = useAction(key, () => api.deleteWebhook(webhook.id), "Webhook deleted");

  return (
    <li className="space-y-3 rounded-xl border border-border/60 bg-background/40 p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <code className="ca-mono block truncate text-sm text-foreground">{webhook.url}</code>
          <p className="text-xs text-muted-foreground">
            {webhook.enabled ? "On" : "Off"} · {webhook.events.join(", ")}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" className={smallButton} onClick={() => test.mutate(undefined)} disabled={test.isPending}>Send test</button>
          <button type="button" className={smallButton} onClick={() => setShowLog(!showLog)} aria-expanded={showLog}>Deliveries</button>
          <button type="button" className={smallButton} onClick={() => toggle.mutate(undefined)}>{webhook.enabled ? "Turn off" : "Turn on"}</button>
          <ConfirmButton label="Delete" confirm="Delete?" onConfirm={() => remove.mutate(undefined)} />
        </div>
      </div>
      {showLog && <Deliveries clientId={clientId} webhookId={webhook.id} />}
    </li>
  );
}

export function WebhooksTab({ clientId }: { clientId: string }) {
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>([...WEBHOOK_EVENTS]);
  const [secret, setSecret] = useState<string>();
  const api = manageApi(clientId);
  const key = ["app-webhooks", clientId];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => api.webhooks() });
  const create = useAction(key, async () => {
    const created = await api.createWebhook({ url: url.trim(), events });
    setSecret(created.secret);
    setUrl("");
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (events.length === 0) return void toast.error("Select at least one event");
    create.mutate(undefined);
  };

  return (
    <Panel
      title="Webhooks"
      hint="ZenAuth POSTs a signed JSON event to your server. Verify the ZenAuth-Signature header with the signing secret. A failed delivery is retried twice."
    >
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input className="ca-input !h-10 flex-1" type="url" required aria-label="Endpoint URL" placeholder="https://api.yourapp.com/webhooks/zenauth" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="submit" className="ca-btn ca-btn-primary !h-10" disabled={create.isPending}>Add endpoint</button>
        </div>
        <div className="flex flex-wrap gap-4">
          {WEBHOOK_EVENTS.map((event) => (
            <label key={event} className="flex cursor-pointer items-center gap-2 text-xs text-text-soft">
              <input
                type="checkbox"
                className="accent-[var(--primary)]"
                checked={events.includes(event)}
                onChange={(e) => setEvents(e.target.checked ? [...events, event] : events.filter((x) => x !== event))}
              />
              <code className="ca-mono">{event}</code>
            </label>
          ))}
        </div>
      </form>

      <div className="mt-4">
        {error ? <ErrorText error={error} /> : !data ? <Loading /> : data.length === 0 ? <Empty>No endpoints yet.</Empty> : (
          <ul className="space-y-2">
            {data.map((webhook) => <WebhookItem key={webhook.id} clientId={clientId} webhook={webhook} />)}
          </ul>
        )}
      </div>

      {secret && <SecretModal secret={{ name: "Webhook", value: secret }} kind="signing secret" onClose={() => setSecret(undefined)} />}
    </Panel>
  );
}
