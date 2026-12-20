import type { Request, Response } from "express";
import { config } from "../../common/config/env.config";
import { ApiResponse } from "../../common/utils/api-response";
import { getPublicJwk } from "../../common/utils/jwks";
import type { BodyRequest } from "../../common/utils/request";
import { userRepository } from "../auth/user.repository";
import { ApiError } from "../../common/errors/api-error";
import { REFRESH_COOKIE_NAME } from "../auth/auth.constants";
import { clearRefreshTokenCookie } from "../auth/auth.cookies";
import { appAccessService, BLOCKED_MESSAGE } from "./app-access.service";
import { scopedProfile } from "./app-claims";
import { clientRepository } from "./client.repository";
import { logoutService } from "./logout.service";
import { clientService } from "./client.service";
import type {
  AuthorizeMfaInput,
  AuthorizeQuery,
  AuthorizeSubmitInput,
  EmbeddedEmailCodeInput,
  EmbeddedForgotPasswordInput,
  EmbeddedRegisterInput,
  EmbeddedResetPasswordInput,
  EmbeddedVerifyEmailInput,
  LogoutInput,
  RevokeInput,
  TokenInput,
} from "./oidc.dto";
import { oauthError } from "./oidc.errors";
import { SUPPORTED_SCOPES, normalizeScope, oidcService } from "./oidc.service";

/** GET /.well-known/openid-configuration */
export const getOpenIdConfiguration = (_req: Request, res: Response) => {
  // Use the configured issuer, never the Host header (it is attacker-controlled)
  const issuer = config.jwt.issuer;

  res.json({
    issuer,
    // The consent / login UI lives in the frontend
    authorization_endpoint: `${config.app.frontendUrl}/authorize`,
    token_endpoint: `${issuer}/o/token`,
    userinfo_endpoint: `${issuer}/o/userinfo`,
    revocation_endpoint: `${issuer}/o/revoke`,
    end_session_endpoint: `${config.app.frontendUrl}/logout`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256"],
    scopes_supported: SUPPORTED_SCOPES,
    claims_supported: ["sub", "name", "email", "email_verified", "role", "orgs", "login_context"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "none"],
  });
};

/** GET /.well-known/jwks.json */
export const getJwks = (_req: Request, res: Response) => {
  res.json({ keys: [getPublicJwk()] });
};

/** GET /o/authorize: validates the request so the frontend can show the login / consent screen. */
export const authorize = async (req: Request, res: Response) => {
  const query = req.query as unknown as AuthorizeQuery;
  const client = await clientService.verifyForAuthorization(query.client_id, query.redirect_uri);

  ApiResponse.ok(res, "Authorization Request Valid. Ready for login/consent.", {
    clientName: client.displayName,
    requestedScope: normalizeScope(query.scope),
    allowedIdps: client.allowedIdps,
    branding: { logoUrl: client.logoUrl, color: client.brandColor },
    authContext: {
      client_id: query.client_id,
      redirect_uri: query.redirect_uri,
      scope: query.scope,
      state: query.state,
      code_challenge: query.code_challenge,
      code_challenge_method: query.code_challenge_method,
      nonce: query.nonce,
    },
  });
};

/** POST /o/authorize: credentials + consent in, authorization code out. */
export const authorizeSubmit = async (req: BodyRequest<AuthorizeSubmitInput>, res: Response) => {
  const result = await oidcService.authorizeWithCredentials(req.body, req);
  ApiResponse.ok(res, "Login Successful. Redirecting to client...", {
    code: result.code,
    redirect_uri: result.redirectUri,
    state: result.state,
  });
};

/** POST /o/authorize/mfa: second factor for an embedded sign-in. */
export const authorizeMfa = async (req: BodyRequest<AuthorizeMfaInput>, res: Response) => {
  const result = await oidcService.authorizeWithMfa(req.body, req);
  ApiResponse.ok(res, "Login Successful. Redirecting to client...", {
    code: result.code,
    redirect_uri: result.redirectUri,
    state: result.state,
  });
};

/** POST /o/register: sign-up from an app's own form. */
export const registerEmbedded = async (req: BodyRequest<EmbeddedRegisterInput>, res: Response) => {
  await oidcService.registerEmbedded(req.body, req);
  ApiResponse.created(res, "Account created. Check your email to verify your address, then sign in.");
};

/** POST /o/email-code: emails a one-time sign-in code (passwordless). */
export const sendEmailCode = async (req: BodyRequest<EmbeddedEmailCodeInput>, res: Response) => {
  await oidcService.sendEmailCode(req.body);
  ApiResponse.ok(res, "If an account exists for this email, a sign-in code has been sent.");
};

/** POST /o/verify-email: the app's own /verify-email page confirms the address. */
export const verifyEmailEmbedded = async (req: BodyRequest<EmbeddedVerifyEmailInput>, res: Response) => {
  await oidcService.verifyEmailEmbedded(req.body);
  ApiResponse.ok(res, "Email verified. You can now sign in.");
};

/** POST /o/forgot-password: emails a reset link that opens on the app's own site. */
export const forgotPasswordEmbedded = async (req: BodyRequest<EmbeddedForgotPasswordInput>, res: Response) => {
  await oidcService.forgotPasswordEmbedded(req.body);
  ApiResponse.ok(res, "If an account exists for this email, a password reset link has been sent.");
};

/** POST /o/reset-password: sets the new password from the app's own /reset-password page. */
export const resetPasswordEmbedded = async (req: BodyRequest<EmbeddedResetPasswordInput>, res: Response) => {
  await oidcService.resetPasswordEmbedded(req.body, req);
  ApiResponse.ok(res, "Password updated. You can now sign in.");
};

/** POST /o/token: RFC 6749 token response (not wrapped in our envelope). */
export const token = async (req: BodyRequest<TokenInput>, res: Response) => {
  const tokens = await oidcService.exchange(req.body);
  // RFC 6749 5.1: token responses must never be cached
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.status(200).json(tokens);
};

/** GET /o/userinfo: claims limited to the scopes the user granted. */
export const userInfo = async (req: Request, res: Response) => {
  const { sub, scope } = req.oidcUser!;
  const user = await userRepository.findById(sub);
  if (!user || user.deletedAt) throw oauthError(401, "invalid_token", "User no longer exists");

  const client = await clientRepository.findByClientId(req.oidcUser!.client_id);
  if (!client) throw oauthError(401, "invalid_token", "Unknown client");
  // Rejects blocked users even while their access token is still valid
  const claims = await appAccessService.claimsFor(user.id, client, scope).catch((err) => {
    if (err instanceof ApiError) throw oauthError(401, "invalid_token", BLOCKED_MESSAGE);
    throw err;
  });

  res.status(200).json({ ...scopedProfile(user, scope), ...claims });
};

/** GET /o/logout/context: validates a logout request for the hosted /logout page. */
export const logoutContext = async (req: Request, res: Response) => {
  const data = await logoutService.context(req.query as LogoutInput, req.cookies?.[REFRESH_COOKIE_NAME]);
  ApiResponse.ok(res, "Logout request is valid", data);
};

/** POST /o/logout: ends the ZenAuth session of this browser. */
export const logout = async (req: BodyRequest<LogoutInput>, res: Response) => {
  const data = await logoutService.logout(req.body, req.cookies?.[REFRESH_COOKIE_NAME]);
  clearRefreshTokenCookie(res);
  ApiResponse.ok(res, "Signed out", data);
};

/** POST /o/revoke (RFC 7009) */
export const revoke = async (req: BodyRequest<RevokeInput>, res: Response) => {
  await oidcService.revoke(req.body.token);
  res.status(200).send();
};
