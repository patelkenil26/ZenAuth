import Link from "next/link";
import { ArrowRight, Fingerprint, KeyRound, Mail, Plus, Share2, Smartphone } from "lucide-react";
import { constructMetadata } from "@/config/site";
import { faqs, securityPillars } from "@/features/marketing/content";
import { CtaBanner, IconCard, Section, Split } from "@/features/marketing/components/blocks";
import { ConsentVisual, ConsoleVisual, SignInVisual } from "@/features/marketing/components/visuals";
import { CodeTabs } from "@/features/marketing/components/CodeTabs";
import { SelfHostTerminal } from "@/features/marketing/components/SelfHostTerminal";
import { HeroDemo } from "@/features/marketing/stageshow/HeroDemo";
import { Reveal } from "@/features/marketing/components/Reveal";

export const metadata = constructMetadata({
  description: "ZenAuth is an OpenID Connect identity provider with passkeys, MFA, social login and a developer console.",
});

const methods = [
  { icon: KeyRound, label: "Email and password" },
  { icon: Share2, label: "Google and GitHub" },
  { icon: Fingerprint, label: "Passkeys" },
  { icon: Mail, label: "Magic links" },
  { icon: Smartphone, label: "Authenticator MFA" },
];

const steps = [
  { title: "Create an app", text: "Register it in the developer console and add your callback URLs.", hint: "Developer console" },
  { title: "Connect with OIDC", text: "Point any OIDC library at the discovery URL with your client ID.", hint: "/.well-known/openid-configuration" },
  { title: "Let users in", text: "Users sign in with any method and approve access on a consent screen.", hint: "/o/authorize" },
];

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="mk-wrap pb-12 pt-14 text-center sm:pt-20">
          <div className="ca-stagger">
            <h1 className="mk-h1 mx-auto max-w-4xl text-foreground">
              Sign-in that feels <span className="ca-text-brand">calm</span>, and runs on your own server.
            </h1>
            <p className="mk-lead mx-auto mt-6 max-w-xl">
              ZenAuth is a self-hostable OpenID Connect provider with passwords, social login, MFA, passkeys and a developer console.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href="/register" className="ca-btn ca-btn-primary ca-btn-lg">
                Get started free <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/docs" className="ca-btn ca-btn-ghost ca-btn-lg">Read the docs</Link>
            </div>
          </div>
          <HeroDemo />
          <ul className="mt-10 flex flex-wrap justify-center gap-2" aria-label="Supported sign-in methods">
            {methods.map(({ icon: Icon, label }) => (
              <li key={label} className="mk-chip">
                <Icon className="h-3.5 w-3.5 text-primary" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Section band>
        <Split
          title="Every way your users want to sign in"
          text="The pieces you would otherwise stitch together yourself, already wired up and sharing one account."
          points={["Passkeys with Touch ID, Windows Hello or a security key", "Google and GitHub through one provider registry", "MFA still enforced after a magic link"]}
          visual={<SignInVisual />}
        >
          <Link href="/features" className="ca-btn ca-btn-ghost">See all features <ArrowRight className="h-4 w-4" /></Link>
        </Split>
      </Section>

      <Section>
        <Split
          flip
          title="Users see what they approve"
          text="“Login with ZenAuth” shows which app is asking and what it will receive, before anything is shared."
          points={["Plain-language scopes", "Your app name, logo and colour in emails", "Sessions can be revoked at any time"]}
          visual={<ConsentVisual />}
        />
      </Section>

      <Section band title="Working sign-in in three steps">
        <ol className="mk-flow grid gap-10 lg:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="relative z-10">
              <Reveal delay={i * 100}>
                <span className="font-display grid h-11 w-11 place-items-center rounded-full border border-border bg-card font-bold text-primary">
                  {i + 1}
                </span>
                <h3 className="mt-6 text-xl font-semibold text-foreground">{s.title}</h3>
                <p className="mt-2 max-w-xs leading-relaxed text-text-soft">{s.text}</p>
                <code className="ca-mono mt-4 inline-block break-all rounded-md border border-border bg-card px-2.5 py-1 text-[0.72rem] text-muted-foreground">
                  {s.hint}
                </code>
              </Reveal>
            </li>
          ))}
        </ol>
      </Section>

      <Section>
        <Split
          title="Built on open standards"
          text="If your framework speaks OpenID Connect, it speaks ZenAuth."
          points={["Authorization Code flow with PKCE", "Standard discovery document and JWKS", "Rotating client secrets"]}
          visual={<CodeTabs />}
        >
          <Link href="/docs" className="ca-btn ca-btn-ghost">Explore the docs <ArrowRight className="h-4 w-4" /></Link>
        </Split>
      </Section>

      <Section band>
        <Split
          flip
          title="One console for your apps"
          text="Register applications, manage redirect URIs and branding, and create or revoke API keys."
          points={["Public and confidential clients", "Per-application API keys that can expire and be revoked"]}
          visual={<ConsoleVisual />}
        />
      </Section>

      <Section>
        <Split
          title="Run it on your own server"
          text="One repository you can read end to end: an Express API, a Next.js dashboard, Postgres and Redis."
          points={["Docker Compose files for local and production", "Your own RSA keys sign every token", "A Caddy config and a deployment guide included"]}
          visual={<SelfHostTerminal />}
        />
      </Section>

      <Section band title="Security you can explain" subtitle="Plain mechanics you can read in the source.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {securityPillars.map((p, i) => (
            <Reveal key={p.title} delay={(i % 3) * 70}><IconCard {...p} /></Reveal>
          ))}
        </div>
        <Link href="/trust" className="ca-btn ca-btn-ghost mt-10">How we handle security <ArrowRight className="h-4 w-4" /></Link>
      </Section>

      <Section>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.5fr] lg:gap-16">
          <h2 className="mk-h2 text-foreground">Frequently asked questions</h2>
          <div className="space-y-3">
            {faqs.map((f) => (
              <details key={f.q} className="ca-faq mk-card px-5 py-4">
                <summary className="flex cursor-pointer items-center justify-between gap-4 font-medium text-foreground transition-colors hover:text-primary">
                  {f.q}
                  <Plus className="ca-faq-icon h-5 w-5 shrink-0 text-primary transition-transform duration-300" />
                </summary>
                <p className="ca-faq-body mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </Section>

      <CtaBanner />
    </>
  );
}
