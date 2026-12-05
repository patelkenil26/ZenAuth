import { ApiError } from "../../common/errors/api-error";
import { verifyIdTokenHint, verifyRefreshToken } from "../../common/utils/jwt";
import { sessionsService } from "../auth/sessions/sessions.service";
import { clientRepository } from "./client.repository";
import type { LogoutInput } from "./oidc.dto";

/** The browser's live ZenAuth session (from its refresh cookie), if there is one. */
const currentSession = async (refreshToken: string | undefined) => {
  if (!refreshToken) return undefined;
  try {
    verifyRefreshToken(refreshToken);
  } catch {
    return undefined;
  }
  return sessionsService.findActiveByRefreshToken(refreshToken);
};

const hintOf = (token: string | undefined) => {
  if (!token) return undefined;
  try {
    return verifyIdTokenHint(token);
  } catch {
    throw ApiError.badRequest("Invalid id_token_hint");
  }
};

/** Validates a logout request. Redirecting is only allowed to a URI the app registered for this. */
const resolve = async (input: LogoutInput) => {
  const hint = hintOf(input.id_token_hint);
  if (hint?.aud && input.client_id && hint.aud !== input.client_id) {
    throw ApiError.badRequest("id_token_hint was not issued to this client");
  }

  const clientId = input.client_id ?? hint?.aud;
  const client = clientId ? await clientRepository.findByClientId(clientId) : undefined;
  if (clientId && !client) throw ApiError.badRequest("Unknown client");

  let redirectTo: string | null = null;
  if (input.post_logout_redirect_uri) {
    if (!client?.postLogoutRedirectUris.includes(input.post_logout_redirect_uri)) {
      throw ApiError.badRequest(
        "post_logout_redirect_uri is not registered. Add it to the app's logout redirect URIs in the developer console.",
      );
    }
    const url = new URL(input.post_logout_redirect_uri);
    if (input.state) url.searchParams.set("state", input.state);
    redirectTo = url.toString();
  }
  return { hint, client, redirectTo };
};

export const logoutService = {
  /** What the hosted /logout page needs before doing anything. */
  async context(input: LogoutInput, refreshToken: string | undefined) {
    const { hint, client, redirectTo } = await resolve(input);
    const session = await currentSession(refreshToken);
    return {
      clientName: client?.displayName ?? null,
      branding: client ? { logoUrl: client.logoUrl, color: client.brandColor } : null,
      redirectTo,
      signedIn: Boolean(session),
      // Without proof that the app signed in THIS user, ask first: otherwise any link could sign people out
      confirmationRequired: Boolean(session) && hint?.sub !== session?.userId,
    };
  },

  /** Ends the browser's ZenAuth session. The caller clears the cookie. */
  async logout(input: LogoutInput, refreshToken: string | undefined) {
    const { redirectTo } = await resolve(input);
    const session = await currentSession(refreshToken);
    if (session && refreshToken) await sessionsService.revokeByRefreshToken(session.userId, refreshToken);
    return { redirectTo };
  },
};
