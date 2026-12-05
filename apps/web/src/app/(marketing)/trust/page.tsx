import { ShieldAlert } from "lucide-react";
import { constructMetadata } from "@/config/site";
import { securityPillars } from "@/features/marketing/content";
import { CtaBanner, IconCard, PageHero, Section, Split } from "@/features/marketing/components/blocks";
import { LifetimesVisual, SessionsVisual } from "@/features/marketing/components/visuals";
import { Reveal } from "@/features/marketing/components/Reveal";

export const metadata = constructMetadata({
  title: "Security",
  description: "How ZenAuth protects accounts: hashed passwords, passkeys, MFA, rotating sessions and strict OAuth rules.",
});

export default function SecurityPage() {
  return (
    <>
      <PageHero
        title={<>Security is the <span className="ca-text-brand">product</span></>}
        subtitle="Passwords are hashed with bcrypt, tokens are signed with your own RSA keys, and codes expire quickly."
        aside={<LifetimesVisual />}
      />
      <Section band title="Defence at every step" subtitle="From the login form to the token endpoint.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {securityPillars.map((p, i) => (
            <Reveal key={p.title} delay={(i % 3) * 70}><IconCard {...p} /></Reveal>
          ))}
        </div>
      </Section>
      <Section>
        <Split
          title="Users stay in control"
          text="Every active session is listed with its device, and any of them can be revoked."
          points={["Alerts for sign-ins from a new device", "A timeline of sensitive account changes", "Export or delete your data"]}
          visual={<SessionsVisual />}
        />
      </Section>
      <section className="mk-wrap">
        <div className="mk-card flex flex-col items-start gap-5 p-8 sm:flex-row sm:items-center">
          <span className="mk-icon"><ShieldAlert className="h-5 w-5" aria-hidden /></span>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-foreground">Found a vulnerability?</h2>
            <p className="mt-1 break-all text-sm text-text-soft">Report it privately to security@zenauth.kenilpatel.in.</p>
          </div>
          <a href="mailto:security@zenauth.kenilpatel.in" className="ca-btn ca-btn-ghost">Report by email</a>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}
