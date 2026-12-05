"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { AppLogo, brandStyle, type Branding } from "@/shared/components/AppBrand";
import { apiClient } from "@/shared/lib/apiClient";
import { OIDC_BASE } from "@/shared/lib/oidcBase";

interface LogoutRequest {
  clientName: string | null;
  branding: Branding | null;
  redirectTo: string | null;
  signedIn: boolean;
  confirmationRequired: boolean;
}

const PARAMS = ["client_id", "id_token_hint", "post_logout_redirect_uri", "state"] as const;

const Spinner = ({ label }: { label: string }) => (
  <div className="flex flex-col items-center gap-4 py-12">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
    <p className="text-sm text-muted-foreground">{label}</p>
  </div>
);

/** The `end_session_endpoint`: signs out of ZenAuth, then returns to the app that asked. */
export function LogoutContent() {
  const search = useSearchParams();
  const params = Object.fromEntries(PARAMS.flatMap((key) => (search.get(key) ? [[key, search.get(key)!]] : [])));

  const request = useQuery({
    queryKey: ["logout-context", search.toString()],
    retry: false,
    queryFn: async (): Promise<LogoutRequest> =>
      ((await apiClient.get(`${OIDC_BASE}/o/logout/context`, { params })) as any).data,
  });

  const signOut = useMutation({
    mutationFn: async (): Promise<{ redirectTo: string | null }> =>
      ((await apiClient.post(`${OIDC_BASE}/o/logout`, params)) as any).data,
    onSuccess: ({ redirectTo }) => {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("user");
      if (redirectTo) window.location.replace(redirectTo);
    },
  });

  // No confirmation needed: sign out as soon as the request is validated (once, also in Strict Mode)
  const started = useRef(false);
  const auto = request.data && !request.data.confirmationRequired;
  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    signOut.mutate();
  }, [auto, signOut]);

  const error = request.error ?? signOut.error;
  if (error) {
    return (
      <div className="space-y-4 py-8 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
        <h1 className="font-display text-xl font-semibold">Could not sign you out</h1>
        <p className="text-sm text-muted-foreground">{error.message}</p>
        <Link href="/dashboard" className="ca-btn ca-btn-primary">Go to dashboard</Link>
      </div>
    );
  }
  if (!request.data) return <Spinner label="Checking the request..." />;

  const { clientName, branding, confirmationRequired, redirectTo } = request.data;

  if (signOut.isSuccess && !signOut.data.redirectTo) {
    return (
      <div className="ca-fade-up space-y-4 py-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-good" />
        <h1 className="font-display text-xl font-semibold">You are signed out</h1>
        <Link href="/login" className="ca-btn ca-btn-primary">Sign in again</Link>
      </div>
    );
  }
  if (!confirmationRequired || signOut.isPending || signOut.isSuccess) return <Spinner label="Signing you out..." />;

  return (
    <div className="ca-fade-up space-y-6 text-center" style={brandStyle(branding)}>
      {clientName && (
        <div className="flex justify-center">
          <AppLogo name={clientName} logoUrl={branding?.logoUrl} />
        </div>
      )}
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold text-foreground">Sign out of ZenAuth?</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          {clientName ? `${clientName} asked to sign you out.` : "You will be signed out on this browser."}
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button className="ca-btn ca-btn-ghost w-full sm:flex-1" onClick={() => window.location.replace(redirectTo ?? "/dashboard")}>
          Stay signed in
        </button>
        <button className="ca-btn ca-btn-primary w-full sm:flex-1" onClick={() => signOut.mutate()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
