import { config } from "../config/env.config";

/**
 * Whose name an email goes out under. Emails triggered from an app's own forms (embedded sign-up,
 * password reset, ...) are sent as that app, so its users never see "ZenAuth". Emails triggered on
 * ZenAuth's own site keep the ZenAuth brand.
 */
export interface EmailBrand {
  name: string;
  /** Site the links in the email point to (no trailing slash). */
  url: string;
  /** Absolute https URL, or null for a text-only header. */
  logoUrl: string | null;
  /** #RRGGBB accent for buttons, or null for the default. */
  color: string | null;
  /** "From" display name. */
  fromName: string;
  /** True for a registered app, false for ZenAuth itself. */
  isApp: boolean;
}

const stripSlash = (url: string) => url.replace(/\/+$/, "");

export const zenAuthBrand = (): EmailBrand => ({
  name: "ZenAuth",
  url: stripSlash(config.app.frontendUrl),
  logoUrl: `${stripSlash(config.app.frontendUrl)}/logo/zenauth-app-icon-512.png`,
  color: null,
  fromName: "ZenAuth",
  isApp: false,
});

/** Display names go into a "From" header: no characters that could break or inject into it. */
export const safeFromName = (value: string): string => value.replace(/[<>"\r\n,;:@]/g, "").trim().slice(0, 80);

/** The "From" header: the app's display name on ZenAuth's verified sending address. */
export const formatFrom = (defaultFrom: string, fromName?: string): string => {
  const name = fromName ? safeFromName(fromName) : "";
  if (!name) return defaultFrom;
  const address = /<([^>]+)>/.exec(defaultFrom)?.[1] ?? defaultFrom;
  return `${name} <${address}>`;
};
