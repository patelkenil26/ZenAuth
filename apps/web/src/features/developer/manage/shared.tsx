"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export const formatDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN") : "Never");

export const Panel = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="ca-glass rounded-2xl p-5 sm:p-6">
    <h2 className="text-base font-semibold text-foreground">{title}</h2>
    {hint && <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

export const Loading = () => (
  <div className="flex justify-center py-8">
    <Loader2 className="h-6 w-6 animate-spin text-primary" />
  </div>
);

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{children}</p>
);

export const ErrorText = ({ error }: { error: Error }) => (
  <p role="alert" className="py-4 text-sm text-destructive">{error.message}</p>
);

/** A mutation that refreshes `queryKey` on success and shows failures as a toast. */
export function useAction<T>(queryKey: QueryKey, action: (input: T) => Promise<unknown>, success?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () => {
      if (success) toast.success(success);
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

/** Destructive actions take two clicks: the first one only asks. */
export function ConfirmButton({ label, confirm, onConfirm, disabled }: {
  label: string;
  confirm: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <button
      type="button"
      disabled={disabled}
      onBlur={() => setAsking(false)}
      onClick={() => {
        if (!asking) return setAsking(true);
        setAsking(false);
        onConfirm();
      }}
      className="shrink-0 rounded-md border border-destructive/40 px-2.5 py-1 text-xs text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
    >
      {asking ? confirm : label}
    </button>
  );
}

export const smallButton =
  "shrink-0 rounded-md border border-border px-2.5 py-1 text-xs text-text-soft transition-colors hover:border-primary hover:text-primary disabled:opacity-50";
