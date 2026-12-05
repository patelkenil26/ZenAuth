import Link from "next/link";
import { constructMetadata } from "@/config/site";
import { features } from "@/features/marketing/content";
import { CtaBanner, IconCard, PageHero, Section, Split } from "@/features/marketing/components/blocks";
import { ConsentVisual, ConsoleVisual, SessionsVisual, SignInVisual } from "@/features/marketing/components/visuals";
import { Reveal } from "@/features/marketing/components/Reveal";

export const metadata = constructMetadata({
  title: "Features",
  description: "Passwords, social login, MFA, passkeys, OIDC and a developer console, all in ZenAuth.",
});

const groups = [
  { id: "sign-in", label: "Sign-in", title: "Sign-in methods", text: "Start with a password, move to passkeys. Every method lands in the same account.",
    names: ["Email & password", "Social login", "Passkeys (WebAuthn)", "Magic links", "Multi-factor auth"], visual: <SignInVisual /> },
  { id: "provider", label: "Identity provider", title: "Your own identity provider", text: "Let other applications sign users in through ZenAuth with standard OpenID Connect.",
    names: ["OpenID Connect provider", "React SDK"], visual: <ConsentVisual /> },
  { id: "developers", label: "Developers", title: "Tools for developers", text: "Everything about an application lives in one console, with a server API for your backend.",
    names: ["Developer console", "API keys & server API"], visual: <ConsoleVisual /> },
  { id: "accounts", label: "Accounts", title: "Control for every user", text: "People can see where they are signed in, what changed, and take their data with them.",
    names: ["Sessions & devices", "Security activity", "Data export & deletion"], visual: <SessionsVisual /> },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        title={<>One platform for <span className="ca-text-brand">every sign-in</span></>}
        subtitle="From a first password to passkeys, ZenAuth covers the identity lifecycle for your apps and their users."
      >
        {groups.map((g) => (
          <Link key={g.id} href={`#${g.id}`} className="ca-btn ca-btn-ghost">{g.label}</Link>
        ))}
      </PageHero>

      {groups.map((g, i) => (
        <Section key={g.id} id={g.id} band={i % 2 === 0}>
          <Split title={g.title} text={g.text} visual={g.visual} flip={i % 2 === 1} />
          <div className={`mt-12 grid gap-4 sm:grid-cols-2 ${g.names.length === 5 ? "lg:grid-cols-6" : g.names.length > 2 ? "lg:grid-cols-3" : ""}`}>
            {features.filter((f) => g.names.includes(f.title)).map((f, n) => (
              <Reveal key={f.title} delay={(n % 3) * 70} className={g.names.length === 5 ? (n < 3 ? "lg:col-span-2" : "last:sm:col-span-2 lg:col-span-3 lg:last:col-span-3") : ""}><IconCard {...f} /></Reveal>
            ))}
          </div>
        </Section>
      ))}

      <CtaBanner />
    </>
  );
}
