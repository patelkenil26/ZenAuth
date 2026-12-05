import Link from "next/link";
import { constructMetadata } from "@/config/site";
import { CheckList, CtaBanner, PageHero, Section, Split } from "@/features/marketing/components/blocks";
import { Reveal } from "@/features/marketing/components/Reveal";
import { StackVisual } from "@/features/marketing/components/visuals";

export const metadata = constructMetadata({
  title: "Pricing",
  description: "Simple pricing for ZenAuth. Start free and grow when you need to.",
});

// NOTE: placeholder plans and numbers; update before launch.
const plans = [
  {
    name: "Starter",
    price: "Free",
    note: "For side projects",
    cta: "Get started",
    href: "/register",
    highlight: false,
    items: ["Up to 3 applications", "All login methods", "MFA & passkeys", "Community support"],
  },
  {
    name: "Pro",
    price: "$19",
    note: "per month",
    cta: "Start Pro",
    href: "/register",
    highlight: true,
    items: ["Unlimited applications", "Everything in Starter", "Extended activity log", "Email support"],
  },
  {
    name: "Enterprise",
    price: "Custom",
    note: "for larger teams",
    cta: "Contact us",
    href: "/contact",
    highlight: false,
    items: ["Everything in Pro", "Self-hosting guidance", "Custom SLAs", "Dedicated support"],
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHero
        title={<>Simple pricing, <span className="ca-text-brand">no surprises</span></>}
        subtitle="Start free. Plans are still being finalised, so paid prices may change."
      />
      <section className="mk-wrap pb-16">
        <div className="grid items-stretch gap-5 lg:grid-cols-3">
          {plans.map((p, i) => (
            <Reveal key={p.name} delay={i * 80}>
              <div className={`mk-card mk-lift flex h-full flex-col p-8 ${p.highlight ? "!border-primary ring-4 ring-primary/10" : ""}`}>
                <div className="flex min-h-9 items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-foreground">{p.name}</h2>
                  {p.highlight && <span className="mk-chip !text-primary">Recommended</span>}
                </div>
                <div className="mt-6 flex flex-col gap-1">
                  <span className="font-display text-5xl font-bold tracking-tight text-foreground">{p.price}</span>
                  <span className="text-sm text-muted-foreground">{p.note}</span>
                </div>
                <Link href={p.href} className={`ca-btn mt-8 ${p.highlight ? "ca-btn-primary" : "ca-btn-ghost"}`}>
                  {p.cta}
                </Link>
                <div className="ca-line-h my-8" />
                <CheckList items={p.items} />
              </div>
            </Reveal>
          ))}
        </div>
      </section>
      <Section band>
        <Split
          title="Or run it yourself"
          text="ZenAuth is built to be self-hosted. Bring a server, and the repository sets up the app, Postgres and Redis."
          points={["Docker Compose and Caddy files included", "Your own signing keys and database"]}
          visual={<StackVisual />}
        />
      </Section>
      <CtaBanner />
    </>
  );
}
