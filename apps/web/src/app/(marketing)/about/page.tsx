import { Code2, Leaf, ShieldCheck } from "lucide-react";
import { constructMetadata } from "@/config/site";
import { CtaBanner, IconCard, PageHero, Section, Split } from "@/features/marketing/components/blocks";
import { StackVisual } from "@/features/marketing/components/visuals";
import { Reveal } from "@/features/marketing/components/Reveal";

export const metadata = constructMetadata({
  title: "About",
  description: "Why we are building ZenAuth.",
});

const values = [
  { icon: ShieldCheck, title: "Secure by default", description: "Safe choices should be the easy ones. Defaults protect users without extra setup." },
  { icon: Code2, title: "Open standards", description: "We build on OpenID Connect, OAuth 2.0 and WebAuthn so you are never locked in." },
  { icon: Leaf, title: "Calm and clear", description: "Auth does not have to feel cold. Clear screens, honest errors and no surprises." },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        title={<>Auth, done <span className="ca-text-brand">properly</span></>}
        subtitle="ZenAuth started as a learning project in building a complete authentication system from scratch, and grew into an identity provider we would want to use ourselves."
      />
      <Section band title="What we believe">
        <div className="grid gap-4 md:grid-cols-3">
          {values.map((v, i) => (
            <Reveal key={v.title} delay={i * 80}><IconCard {...v} /></Reveal>
          ))}
        </div>
      </Section>
      <Section>
        <Split
          title="Small enough to understand"
          text="The whole system lives in one monorepo. You can follow a sign-in from the browser to the database."
          points={["Self-host it with Docker Compose", "Your accounts stay in your own database"]}
          visual={<StackVisual />}
        />
      </Section>
      <CtaBanner title="Try it and tell us what breaks" subtitle="Create an account, or get in touch with feedback and ideas." />
    </>
  );
}
