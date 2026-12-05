import { constructMetadata } from "@/config/site";
import { CheckList, CtaBanner, PageHero, Section } from "@/features/marketing/components/blocks";
import { Reveal } from "@/features/marketing/components/Reveal";

export const metadata = constructMetadata({
  title: "Changelog",
  description: "What is new in ZenAuth.",
});

const entries = [
  {
    version: "Passwordless sign-in & developer tools",
    tag: "New",
    items: [
      "Magic links: one-time email sign-in, MFA still enforced",
      "Application API keys and a server API",
      "@zenauth/react SDK with <SignIn /> and <UserButton />",
    ],
  },
  {
    version: "Social login hardening",
    tag: "Improved",
    items: ["Tokens no longer appear in the URL after social login", "Clear error toast when sign-in fails"],
  },
  {
    version: "OIDC provider & developer console",
    tag: "New",
    items: ["Authorization Code flow with PKCE and consent screen", "Register apps, manage callbacks and rotate secrets"],
  },
  {
    version: "Account management",
    tag: "New",
    items: ["Profile and password updates", "Sessions & devices, security activity", "Data export and account deletion"],
  },
];

export default function ChangelogPage() {
  return (
    <>
      <PageHero
        title={<>What&apos;s <span className="ca-text-brand">new</span></>}
        subtitle="Product updates and improvements to ZenAuth, newest first."
      />
      <Section band>
        <ol className="space-y-5">
          {entries.map((e, i) => (
            <Reveal as="li" key={e.version} delay={i * 60} className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_2.4fr] lg:gap-10">
              <div className="lg:pt-7">
                <span className="mk-chip">
                  {i === 0 && <span className="ca-pulse h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />}
                  {e.tag}
                </span>
              </div>
              <div className="mk-card mk-lift p-6 sm:p-8">
                <h2 className="text-xl font-semibold text-foreground">{e.version}</h2>
                <div className="mt-5"><CheckList items={e.items} /></div>
              </div>
            </Reveal>
          ))}
        </ol>
      </Section>
      <CtaBanner />
    </>
  );
}
