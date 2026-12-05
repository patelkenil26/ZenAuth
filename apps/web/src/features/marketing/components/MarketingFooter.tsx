import Link from "next/link";
import { Logo } from "@/shared/components/Logo";
import { footerColumns } from "../content";

export function MarketingFooter() {
  return (
    <footer className="mk-band overflow-hidden !border-b-0">
      <div className="mk-wrap pt-16">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[1.6fr_repeat(4,1fr)]">
          <div className="col-span-2 md:col-span-1">
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              A self-hostable OpenID Connect provider for your apps.
            </p>
          </div>
          {footerColumns.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold text-foreground">{col.title}</h3>
              <ul className="mt-4 space-y-3">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-primary">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-wrap justify-between gap-3 border-t border-border py-6 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} ZenAuth. All rights reserved.</p>
          <p>Built on OpenID Connect</p>
        </div>
        <p aria-hidden className="font-display select-none text-center text-[clamp(4rem,19vw,14rem)] font-bold leading-[0.8] tracking-[-0.05em] text-foreground/[0.06]">
          ZenAuth
        </p>
      </div>
    </footer>
  );
}
