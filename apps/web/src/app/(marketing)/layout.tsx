import "@/features/marketing/marketing.css";
import { Spotlight } from "@/features/marketing/components/Spotlight";
import { MarketingNavbar } from "@/features/marketing/components/MarketingNavbar";
import { MarketingFooter } from "@/features/marketing/components/MarketingFooter";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="ca-root mk-root flex min-h-screen flex-col">
      <Spotlight />
      <MarketingNavbar />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}
