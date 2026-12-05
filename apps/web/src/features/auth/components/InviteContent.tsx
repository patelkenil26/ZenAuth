"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { AppLogo, brandStyle, type Branding } from "@/shared/components/AppBrand";
import { apiClient } from "@/shared/lib/apiClient";
import { OIDC_BASE } from "@/shared/lib/oidcBase";

interface Invitation {
  organization: string;
  appName: string;
  applicationUrl: string | null;
  branding: Branding;
  email: string;
  role: string;
}

/** Signed-in ZenAuth account of this browser, or null. Never redirects away from the invitation. */
const currentUser = async (): Promise<{ email: string } | null> => {
  try {
    const refreshed = (await apiClient.post("/auth/refresh-token")) as any;
    localStorage.setItem("accessToken", refreshed.data.accessToken);
    return ((await apiClient.get("/auth/me")) as any).data;
  } catch {
    return null;
  }
};

export function InviteContent() {
  const token = useSearchParams().get("token") ?? "";

  const invitation = useQuery({
    queryKey: ["invitation", token],
    retry: false,
    enabled: Boolean(token),
    queryFn: async (): Promise<Invitation> =>
      ((await apiClient.get(`${OIDC_BASE}/o/invitations/${encodeURIComponent(token)}`)) as any).data,
  });
  const me = useQuery({ queryKey: ["invitation-user"], retry: false, queryFn: currentUser });

  const accept = useMutation({
    mutationFn: async () => apiClient.post(`${OIDC_BASE}/o/invitations/${encodeURIComponent(token)}/accept`),
  });

  if (!token || invitation.isError) {
    return (
      <div className="space-y-4 py-8 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
        <h1 className="font-display text-xl font-semibold">Invitation not found</h1>
        <p className="text-sm text-muted-foreground">
          {invitation.error?.message ?? "Open the link from your invitation email."}
        </p>
      </div>
    );
  }
  if (!invitation.data || me.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const { organization, appName, applicationUrl, branding, email, role } = invitation.data;
  const rightAccount = me.data?.email.toLowerCase() === email.toLowerCase();
  const loginHref = `/login?next=${encodeURIComponent(`/invite?token=${token}`)}`;

  return (
    <div className="ca-fade-up space-y-6 text-center" style={brandStyle(branding)}>
      <div className="flex justify-center">
        <AppLogo name={appName} logoUrl={branding.logoUrl} />
      </div>

      {accept.isSuccess ? (
        <>
          <div className="space-y-2">
            <CheckCircle2 className="mx-auto h-8 w-8 text-good" />
            <h1 className="font-display text-2xl font-semibold">You joined {organization}</h1>
          </div>
          {applicationUrl && (
            <a href={applicationUrl} className="ca-btn ca-btn-primary w-full">Open {appName}</a>
          )}
        </>
      ) : (
        <>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-foreground">Join {organization}</h1>
            <p className="text-sm leading-6 text-muted-foreground">
              You are invited to this team on <strong className="font-medium text-foreground">{appName}</strong> as{" "}
              <strong className="font-medium text-foreground">{role}</strong>. The invitation is for {email}.
            </p>
          </div>

          {rightAccount ? (
            <button className="ca-btn ca-btn-primary w-full" disabled={accept.isPending} onClick={() => accept.mutate()}>
              {accept.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Accept invitation
            </button>
          ) : (
            <div className="space-y-3">
              {me.data && (
                <p className="text-sm text-destructive">You are signed in as {me.data.email}.</p>
              )}
              <Link href={loginHref} className="ca-btn ca-btn-primary w-full">Sign in as {email}</Link>
              <p className="text-xs text-muted-foreground">
                No account yet? <Link href="/register" className="text-primary hover:underline">Create one</Link> with this
                address, verify it, then open the invitation email again.
              </p>
            </div>
          )}
          {accept.error && <p role="alert" className="text-sm text-destructive">{accept.error.message}</p>}
        </>
      )}
    </div>
  );
}
