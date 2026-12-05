"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { manageApi } from "../api/manage.api";
import { LoginChart } from "./LoginChart";
import { Empty, ErrorText, Loading, Panel } from "./shared";

const RANGES = [7, 30, 90];

function Breakdown({ title, rows }: { title: string; rows: { name: string; logins: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.logins));
  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <Empty>No sign-ins in this period.</Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.name}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="truncate capitalize text-text-soft">{row.name}</span>
                <span className="tabular-nums text-foreground">{row.logins}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(row.logins / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const countryName = (code: string | null) =>
  code ? (new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code) : "Unknown";

export function OverviewTab({ clientId }: { clientId: string }) {
  const [days, setDays] = useState(30);
  const { data, error } = useQuery({
    queryKey: ["app-analytics", clientId, days],
    queryFn: () => manageApi(clientId).analytics(days),
  });

  if (error) return <ErrorText error={error} />;
  if (!data) return <Loading />;

  const stats = [
    { label: "Total users", value: data.totalUsers },
    { label: `Active in ${data.days} days`, value: data.activeUsers },
    { label: `Sign-ins in ${data.days} days`, value: data.logins },
    { label: "Blocked", value: data.blockedUsers },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-1" role="group" aria-label="Period">
        {RANGES.map((range) => (
          <button
            key={range}
            type="button"
            aria-pressed={days === range}
            onClick={() => setDays(range)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              days === range ? "text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {range} days
          </button>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="ca-glass rounded-2xl p-4">
            <dt className="text-xs text-muted-foreground">{stat.label}</dt>
            <dd className="mt-1 text-2xl font-semibold text-foreground">{stat.value.toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>

      <Panel title="Sign-ins per day">
        <LoginChart series={data.series} />
      </Panel>

      <div className="grid gap-4 md:grid-cols-2">
        <Breakdown title="By method" rows={data.byMethod.map((r) => ({ name: r.method.replace(/_/g, " "), logins: r.logins }))} />
        <Breakdown title="By country" rows={data.byCountry.map((r) => ({ name: countryName(r.country), logins: r.logins }))} />
      </div>
    </div>
  );
}
