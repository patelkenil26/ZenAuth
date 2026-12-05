"use client";

import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { manageApi, ORG_ROLES, type Organization } from "../api/manage.api";
import { ConfirmButton, Empty, ErrorText, formatDate, Loading, Panel, useAction } from "./shared";

function OrganizationItem({ clientId, org }: { clientId: string; org: Organization }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("member");
  const api = manageApi(clientId);
  const key = ["app-orgs", clientId];

  const detail = useQuery({ queryKey: [...key, org.id], queryFn: () => api.organization(org.id), enabled: open });
  const invite = useAction(key, () => api.invite(org.id, { email: email.trim(), role }).then(() => setEmail("")), "Invitation sent");
  const setMember = useAction(key, (input: { id: string; role: string }) => api.setMemberRole(org.id, input.id, input.role), "Role updated");
  const removeMember = useAction(key, (id: string) => api.removeMember(org.id, id), "Member removed");
  const revoke = useAction(key, (id: string) => api.revokeInvitation(org.id, id), "Invitation revoked");
  const remove = useAction(key, () => api.deleteOrganization(org.id), "Organization deleted");

  return (
    <li className="rounded-xl border border-border/60 bg-background/40">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 p-3 text-left">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-foreground">{org.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{org.slug} · {org.members} member{org.members === 1 ? "" : "s"}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-border/60 p-3">
          {detail.error ? <ErrorText error={detail.error} /> : !detail.data ? <Loading /> : (
            <ul className="space-y-2">
              {detail.data.members.map((m) => (
                <li key={m.sub} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-text-soft">{m.name ?? m.email ?? m.sub}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <select aria-label="Member role" className="ca-input !h-8 !w-auto !py-0 text-xs" value={m.role} onChange={(e) => setMember.mutate({ id: m.sub, role: e.target.value })}>
                      {ORG_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <ConfirmButton label="Remove" confirm="Remove?" onConfirm={() => removeMember.mutate(m.sub)} />
                  </span>
                </li>
              ))}
              {detail.data.invitations.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-muted-foreground">{i.email} · invited as {i.role}, expires {formatDate(i.expiresAt)}</span>
                  <ConfirmButton label="Revoke" confirm="Revoke?" onConfirm={() => revoke.mutate(i.id)} />
                </li>
              ))}
              {detail.data.members.length + detail.data.invitations.length === 0 && (
                <li className="text-sm text-muted-foreground">No members yet. Invite someone, and make them owner.</li>
              )}
            </ul>
          )}

          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              invite.mutate(undefined);
            }}
          >
            <input className="ca-input !h-10 flex-1" type="email" required aria-label="Email to invite" placeholder="teammate@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <select aria-label="Role for the invitation" className="ca-input !h-10 sm:!w-32" value={role} onChange={(e) => setRole(e.target.value)}>
              {ORG_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button type="submit" className="ca-btn ca-btn-primary !h-10" disabled={invite.isPending}>Send invite</button>
          </form>

          <div className="flex justify-end">
            <ConfirmButton label="Delete organization" confirm="Delete for good?" onConfirm={() => remove.mutate(undefined)} />
          </div>
        </div>
      )}
    </li>
  );
}

export function OrganizationsTab({ clientId }: { clientId: string }) {
  const [name, setName] = useState("");
  const api = manageApi(clientId);
  const key = ["app-orgs", clientId];
  const { data, error } = useQuery({ queryKey: key, queryFn: () => api.organizations() });
  const create = useAction(key, () => api.createOrganization(name.trim()).then(() => setName("")), "Organization created");

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(undefined);
  };

  return (
    <Panel
      title="Organizations"
      hint="Teams inside your app. Request the organizations scope to receive each user's teams and roles in the orgs claim. Your server can manage them with an API key at /v1/organizations."
    >
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={onSubmit}>
        <input className="ca-input !h-10 flex-1" required minLength={2} maxLength={100} aria-label="Organization name" placeholder="Organization name" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="ca-btn ca-btn-primary !h-10" disabled={create.isPending}>Create</button>
      </form>

      <div className="mt-4">
        {error ? <ErrorText error={error} /> : !data ? <Loading /> : data.length === 0 ? <Empty>No organizations yet.</Empty> : (
          <ul className="space-y-2">
            {data.map((org) => <OrganizationItem key={org.id} clientId={clientId} org={org} />)}
          </ul>
        )}
      </div>
    </Panel>
  );
}
