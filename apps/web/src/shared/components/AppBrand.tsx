"use client";

import { useState, type CSSProperties } from "react";

export interface Branding {
  logoUrl?: string | null;
  color?: string | null;
}

/** Black or white, whichever reads better on the colour (WCAG relative luminance). */
const textOn = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#111111" : "#ffffff";
};

/** CSS variables that re-theme buttons, links and focus rings inside the element they are set on. */
export const brandStyle = (branding: Branding | null | undefined): CSSProperties | undefined => {
  const color = branding?.color;
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return undefined;
  return {
    "--primary": color,
    "--ring": color,
    "--zen-mid": color,
    "--gradient-zen": `linear-gradient(135deg, ${color}, ${color})`,
    "--primary-foreground": textOn(color),
  } as CSSProperties;
};

/** The app's logo, or its initials when it has none (or the image fails to load). */
export function AppLogo({ name, logoUrl, size = 56 }: { name: string; logoUrl?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <div
      className="grid shrink-0 place-items-center overflow-hidden rounded-[14px] border border-border/50 bg-accent text-lg font-bold uppercase text-primary shadow-sm"
      style={{ width: size, height: size }}
    >
      {logoUrl && !broken ? (
        // A remote logo on any host: next/image would need every developer's domain allow-listed
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={`${name} logo`}
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-contain p-1.5"
        />
      ) : (
        name.slice(0, 2)
      )}
    </div>
  );
}
