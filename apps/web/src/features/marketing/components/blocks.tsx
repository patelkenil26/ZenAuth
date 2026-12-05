import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Check, type LucideIcon } from "lucide-react";
import { Reveal } from "./Reveal";

/** Page opener. With an `aside` visual it splits in two; without one it centres. */
export function Backdrop() {
  return (
    <div className="mk-backdrop" aria-hidden>
      <i /><i /><i />
    </div>
  );
}

export function PageHero({ title, subtitle, children, aside }: { title: ReactNode; subtitle: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="mk-hero">
      <Backdrop />
      <div className={`mk-wrap pb-12 pt-14 sm:pt-20 ${aside ? "grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.05fr_1fr]" : "text-center"}`}>
        <div className="ca-stagger min-w-0">
          <h1 className={`mk-h1 text-foreground ${aside ? "" : "mx-auto max-w-3xl"}`}>{title}</h1>
          <p className={`mk-lead mt-6 max-w-xl ${aside ? "" : "mx-auto"}`}>{subtitle}</p>
          {children && <div className={`mt-8 flex flex-wrap gap-3 ${aside ? "" : "justify-center"}`}>{children}</div>}
        </div>
        {aside && <div className="ca-fade-up min-w-0">{aside}</div>}
      </div>
    </section>
  );
}

export function Section({ title, subtitle, children, id, band }: { title?: string; subtitle?: string; children: ReactNode; id?: string; band?: boolean }) {
  return (
    <section id={id} className={`scroll-mt-16 ${band ? "mk-band" : ""}`}>
      <div className="mk-wrap mk-section">
        {title && (
          <Reveal className="mb-12 max-w-2xl">
            <h2 className="mk-h2 text-foreground">{title}</h2>
            {subtitle && <p className="mk-lead mt-4">{subtitle}</p>}
          </Reveal>
        )}
        {children}
      </div>
    </section>
  );
}

export function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-3 text-[0.95rem] text-text-soft">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-3">
          <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden />
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Text on one side, a product visual on the other. Stacks text first on small screens. */
export function Split({ title, text, points, visual, flip, children }: {
  title: string; text: string; points?: string[]; visual: ReactNode; flip?: boolean; children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <Reveal className={`min-w-0 ${flip ? "lg:order-2" : ""}`}>
        <h2 className="mk-h2 text-foreground">{title}</h2>
        <p className="mk-lead mt-4">{text}</p>
        {points && <div className="mt-6"><CheckList items={points} /></div>}
        {children && <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
      </Reveal>
      <Reveal delay={120} className="min-w-0">{visual}</Reveal>
    </div>
  );
}

export function IconCard({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="mk-card mk-lift h-full p-6">
      <span className="mk-icon"><Icon className="h-5 w-5" aria-hidden /></span>
      <h3 className="mt-5 text-lg font-semibold text-foreground">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}

export function CtaBanner({
  title = "Add sign-in to your app",
  subtitle = "Create a free account, register an application and point your OIDC library at it.",
}: { title?: string; subtitle?: string }) {
  return (
    <section className="mk-wrap py-16">
      <Reveal>
        <div className="mk-cta grid items-center gap-8 px-6 py-12 sm:px-12 sm:py-16 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <h2 className="mk-h2">{title}</h2>
            <p className="mt-4 max-w-lg leading-relaxed opacity-80">{subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Link href="/register" className="ca-btn ca-btn-primary ca-btn-lg">Get started free <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/docs" className="ca-btn ca-btn-ghost ca-btn-lg">Read the docs</Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
