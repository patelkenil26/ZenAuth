// Static illustrations of real ZenAuth screens and data. Sample names only; scopes,
// lifetimes and the key prefix match what the API does.
import { Check, Fingerprint, KeyRound, Laptop, Mail, ShieldCheck, Smartphone } from "lucide-react";

export function ConsentVisual() {
  return (
    <div className="mk-stage">
      <div className="mk-ui">
        <div className="p-5">
          <p className="text-base font-semibold text-foreground">Acme Notes wants to access your account</p>
          <p className="mt-1 text-xs text-muted-foreground">You can see exactly what will be shared.</p>
        </div>
        {[["profile", "Your name"], ["email", "Your email address"]].map(([scope, label]) => (
          <div key={scope} className="mk-row">
            <Check className="h-4 w-4 text-good" aria-hidden />
            <span className="flex-1 text-foreground">{label}</span>
            <code className="ca-mono text-[0.72rem] text-muted-foreground">{scope}</code>
          </div>
        ))}
        <div className="mk-row !grid grid-cols-2" aria-hidden>
          <span className="ca-btn ca-btn-ghost">Deny</span>
          <span className="ca-btn ca-btn-primary">Allow</span>
        </div>
      </div>
    </div>
  );
}

export function SignInVisual() {
  return (
    <div className="mk-stage">
      <div className="mk-ui">
        <p className="p-5 text-base font-semibold text-foreground">Ways to sign in</p>
        {[
          { icon: Fingerprint, label: "Passkey", hint: "Biometric or key" },
          { icon: Mail, label: "Magic link", hint: "One use, 15 min" },
          { icon: KeyRound, label: "Password", hint: "Verified email" },
          { icon: Smartphone, label: "Authenticator", hint: "Second factor" },
        ].map(({ icon: Icon, label, hint }) => (
          <div key={label} className="mk-row">
            <Icon className="h-4 w-4 text-primary" aria-hidden />
            <span className="flex-1 font-medium text-foreground">{label}</span>
            <span className="text-xs text-muted-foreground">{hint}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConsoleVisual() {
  return (
    <div className="mk-stage">
      <div className="mk-ui">
        <p className="p-5 text-base font-semibold text-foreground">Acme Notes</p>
        {[
          ["Client ID", "acme-notes-client"],
          ["Redirect URI", "https://notes.example.com/callback"],
          ["API key", "ca_live_••••••••"],
          ["Scopes", "openid profile email"],
        ].map(([k, v]) => (
          <div key={k} className="mk-row flex-wrap justify-between gap-x-3 gap-y-1">
            <span className="text-muted-foreground">{k}</span>
            <code className="ca-mono break-all text-[0.74rem] text-foreground">{v}</code>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SessionsVisual() {
  return (
    <div className="mk-stage">
      <div className="mk-ui">
        <p className="p-5 text-base font-semibold text-foreground">Sessions and devices</p>
        {[
          { icon: Laptop, name: "Chrome on Windows", note: "This device" },
          { icon: Smartphone, name: "Safari on iPhone", note: "Revoke" },
          { icon: Laptop, name: "Firefox on Linux", note: "Revoke" },
        ].map(({ icon: Icon, name, note }) => (
          <div key={name} className="mk-row">
            <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className="flex-1 text-foreground">{name}</span>
            <span className="text-xs font-semibold text-primary">{note}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LifetimesVisual() {
  return (
    <div className="mk-stage">
      <div className="mk-ui">
        <p className="flex items-center gap-2 p-5 text-base font-semibold text-foreground">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden /> How long things live
        </p>
        {[
          ["Authorization code", "60 sec, one use"],
          ["Magic link", "15 min, one use"],
          ["App access token", "1 hour"],
          ["App refresh token", "7 days"],
        ].map(([k, v]) => (
          <div key={k} className="mk-row justify-between">
            <span className="text-foreground">{k}</span>
            <span className="text-xs tabular-nums text-muted-foreground">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Box({ name, role }: { name: string; role: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-3 text-center">
      <p className="font-semibold text-foreground">{name}</p>
      <p className="text-xs text-muted-foreground">{role}</p>
    </div>
  );
}

export function StackVisual() {
  return (
    <div className="mk-stage">
      <div className="mk-ui space-y-2 p-4">
        <Box name="Caddy" role="HTTPS and routing" />
        <div className="grid grid-cols-2 gap-2">
          <Box name="Next.js" role="Web and console" />
          <Box name="Express" role="API and OIDC" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Box name="PostgreSQL" role="Accounts and apps" />
          <Box name="Redis" role="Codes and tokens" />
        </div>
      </div>
    </div>
  );
}
