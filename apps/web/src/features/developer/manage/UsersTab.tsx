"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { manageApi, type AppUser } from "../api/manage.api";
import { ConfirmButton, Empty, ErrorText, formatDate, Loading, Panel, smallButton, useAction } from "./shared";

const PAGE = 20;

export function UsersTab({ clientId }: { clientId: string }) {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const api = manageApi(clientId);
  const key = ["app-users", clientId];

  const { data, error } = useQuery({
    queryKey: [...key, search, offset],
    queryFn: () => api.users({ ...(search.trim() && { search: search.trim() }), limit: PAGE, offset }),
    placeholderData: keepPreviousData,
  });
  const update = useAction(key, (input: { id: string; role?: string | null; blocked?: boolean }) => {
    const { id, ...body } = input;
    return api.updateUser(id, body);
  }, "User updated");

  const who = (user: AppUser) => user.name ?? user.email ?? user.sub;

  return (
    <Panel
      title="Users"
      hint="People who signed in to this app. Name and email appear only if they granted them. Blocking stops new sign-ins and token refreshes; access tokens already issued stay valid for up to an hour."
    >
      <input
        className="ca-input !h-10"
        type="search"
        aria-label="Search users"
        placeholder="Search by name or email"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setOffset(0);
        }}
      />

      {error ? (
        <ErrorText error={error} />
      ) : !data ? (
        <Loading />
      ) : data.users.length === 0 ? (
        <div className="mt-4"><Empty>{search ? "No user matches that search." : "Nobody has signed in yet."}</Empty></div>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-border/50">
            {data.users.map((user) => (
              <li key={user.sub} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {who(user)}
                    {user.blocked && <span className="ml-2 text-xs font-semibold text-destructive">Blocked</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.name && user.email ? `${user.email} · ` : ""}
                    {user.logins} sign-in{user.logins === 1 ? "" : "s"} · last {formatDate(user.lastLoginAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {data.roles.length > 0 && (
                    <select
                      aria-label={`Role of ${who(user)}`}
                      className="ca-input !h-8 !w-auto !py-0 text-xs"
                      value={user.assignedRole && data.roles.includes(user.assignedRole) ? user.assignedRole : ""}
                      onChange={(e) => update.mutate({ id: user.sub, role: e.target.value || null })}
                    >
                      <option value="">{data.defaultRole ? `Default (${data.defaultRole})` : "No role"}</option>
                      {data.roles.map((role) => (
                        <option key={role} value={role}>{role}</option>
                      ))}
                    </select>
                  )}
                  {user.blocked ? (
                    <button type="button" className={smallButton} onClick={() => update.mutate({ id: user.sub, blocked: false })}>
                      Unblock
                    </button>
                  ) : (
                    <ConfirmButton label="Block" confirm="Block this user?" onConfirm={() => update.mutate({ id: user.sub, blocked: true })} />
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>{offset + 1}–{offset + data.users.length} of {data.total}</span>
            <div className="flex gap-2">
              <button type="button" className={smallButton} disabled={offset === 0} onClick={() => setOffset(offset - PAGE)}>Previous</button>
              <button type="button" className={smallButton} disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>Next</button>
            </div>
          </div>
        </>
      )}
    </Panel>
  );
}
