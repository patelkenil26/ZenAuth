import { Mail, ShieldCheck, BookOpen } from "lucide-react";
import { constructMetadata } from "@/config/site";
import { PageHero, Section } from "@/features/marketing/components/blocks";
import { ContactForm } from "@/features/marketing/components/ContactForm";

export const metadata = constructMetadata({
  title: "Contact",
  description: "Get in touch with the ZenAuth team.",
});

const channels = [
  { icon: Mail, title: "General", text: "hello@zenauth.kenilpatel.in" },
  { icon: ShieldCheck, title: "Security reports", text: "security@zenauth.kenilpatel.in" },
  { icon: BookOpen, title: "Docs & help", text: "Start with the documentation" , href: "/docs" },
];

export default function ContactPage() {
  return (
    <>
      <PageHero
        title={<>Let&apos;s <span className="ca-text-brand">talk</span></>}
        subtitle="Questions, feedback or partnership ideas? Send us a note."
      />
      <Section band>
        <div className="grid gap-5 md:grid-cols-3">
          {channels.map(({ icon: Icon, title, text, href }) => (
            <a key={title} href={href ?? `mailto:${text}`} className="mk-card mk-lift block p-6">
              <span className="mk-icon"><Icon className="h-5 w-5" aria-hidden /></span>
              <h2 className="mt-5 text-lg font-semibold text-foreground">{title}</h2>
              <p className="mt-1 break-all text-sm text-primary">{text}</p>
            </a>
          ))}
        </div>
        <div className="mt-16 grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
          <div>
            <h2 className="mk-h2 text-foreground">Send a message</h2>
            <p className="mk-lead mt-4">The form opens your email app with the message filled in. Nothing is sent until you press send there.</p>
          </div>
          <ContactForm />
        </div>
      </Section>
    </>
  );
}
