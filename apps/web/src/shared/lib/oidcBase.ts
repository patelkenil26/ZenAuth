import { env } from "@/config/env";

/**
 * Root URL of the API server. OpenID routes (`/o/*`, `/developer/*`) live there, NOT under `/api`.
 * Pass absolute URLs to `apiClient`, whose base URL ends in `/api`.
 */
export const OIDC_BASE = env.NEXT_PUBLIC_OIDC_URL ?? env.NEXT_PUBLIC_API_URL.replace(/\/api$/, "");
