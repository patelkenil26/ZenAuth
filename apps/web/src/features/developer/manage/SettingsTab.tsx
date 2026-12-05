"use client";

import { useState, type FormEvent } from "react";
import type { OAuthApp } from "../types";
import { manageApi } from "../api/manage.api";
import { Panel, useAction } from "./shared";

const split = (text: string) => [...new Set(text.split(/[\s,]+/).map((v) => v.trim()).filter(Boolean))];

/** Roles of the app and where /logout may send users back to. */
export function SettingsTab({ app }: { app: OAuthApp }) {
  const [roles, setRoles] = useState(app.roles.join(", "));
  const [defaultRole, setDefaultRole] = useState(app.defaultRole ?? "");
  const [uris, setUris] = useState(app.postLogoutRedirectUris.join("\n"));
  const api = manageApi(app.clientId);
  const roleList = split(roles);

  const saveRoles = useAction(
    ["developer-apps"],
    () => api.updateApp({ roles: roleList, defaultRole: roleList.includes(defaultRole) ? defaultRole : null }),
    "Roles saved",
  );
  const saveLogout = useAction(["developer-apps"], () => api.updateApp({ postLogoutRedirectUris: split(uris) }), "Logout URIs saved");

  const submit = (save: () => void) => (e: FormEvent) => {
    e.preventDefault();
    save();
  };

  return (
    <div className="space-y-4">
      <Panel title="Roles" hint="Names your app understands, such as admin or member. The user's role arrives as the role claim in their tokens.">
        <form className="space-y-3" onSubmit={submit(() => saveRoles.mutate(undefined))}>
          <label className="block text-xs font-medium text-text-soft">
            Roles (comma separated)
            <input className="ca-input !h-10 mt-1.5" placeholder="admin, member" value={roles} onChange={(e) => setRoles(e.target.value)} />
          </label>
          <label className="block text-xs font-medium text-text-soft">
            Default role
            <select className="ca-input !h-10 mt-1.5" value={roleList.includes(defaultRole) ? defaultRole : ""} onChange={(e) => setDefaultRole(e.target.value)}>
              <option value="">No default</option>
              {roleList.map((role) => <option key={role} value={role}>{role}</option>)}
            </select>
          </label>
          <button type="submit" className="ca-btn ca-btn-primary !h-10" disabled={saveRoles.isPending}>Save roles</button>
        </form>
      </Panel>

      <Panel title="Logout redirect URIs" hint="Where users may be sent after signing out (post_logout_redirect_uri). One per line, matched exactly.">
        <form className="space-y-3" onSubmit={submit(() => saveLogout.mutate(undefined))}>
          <textarea className="ca-input ca-mono !h-28 py-2 text-xs" aria-label="Logout redirect URIs" placeholder="https://yourapp.com/" value={uris} onChange={(e) => setUris(e.target.value)} />
          <button type="submit" className="ca-btn ca-btn-primary !h-10" disabled={saveLogout.isPending}>Save URIs</button>
        </form>
      </Panel>
    </div>
  );
}
