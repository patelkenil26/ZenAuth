"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useDeveloperApps } from "../hooks/useDeveloperApps";
import { OrganizationsTab } from "./OrganizationsTab";
import { OverviewTab } from "./OverviewTab";
import { SettingsTab } from "./SettingsTab";
import { Empty, Loading } from "./shared";
import { UsersTab } from "./UsersTab";
import { WebhooksTab } from "./WebhooksTab";

const TABS = ["Overview", "Users", "Organizations", "Webhooks", "Settings"] as const;

export function AppManageContent({ clientId }: { clientId: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const { apps, isLoading } = useDeveloperApps();
  const app = apps.find((a) => a.clientId === clientId);

  const back = (
    <Link href="/developer" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
      <ArrowLeft className="h-4 w-4" /> All applications
    </Link>
  );

  if (isLoading) return <Loading />;
  if (!app) {
    return (
      <div className="space-y-4">
        {back}
        <Empty>This application does not exist, or you do not own it.</Empty>
      </div>
    );
  }

  return (
    <div className="ca-fade-up">
      {back}
      <h1 className="mt-3 break-words text-3xl font-bold tracking-tight text-foreground">{app.name}</h1>
      <code className="ca-mono mt-1 block truncate text-xs text-muted-foreground">{app.clientId}</code>

      <div role="tablist" aria-label="Application" className="custom-scrollbar mt-6 flex gap-1 overflow-x-auto border-b border-border/60">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === name ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="mt-5">
        {tab === "Overview" && <OverviewTab clientId={clientId} />}
        {tab === "Users" && <UsersTab clientId={clientId} />}
        {tab === "Organizations" && <OrganizationsTab clientId={clientId} />}
        {tab === "Webhooks" && <WebhooksTab clientId={clientId} />}
        {tab === "Settings" && <SettingsTab app={app} />}
      </div>
    </div>
  );
}
