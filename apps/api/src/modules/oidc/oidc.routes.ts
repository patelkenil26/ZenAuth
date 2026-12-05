import { Router } from "express";
import { validate } from "../../common/middleware/validate.middleware";
import { verifyCaptcha } from "../../common/middleware/captcha.middleware";
import { authLimiter, emailActionLimiter, oidcServerLimiter, strictAuthLimiter, tokenFailureLimiter } from "../../common/middleware/rate-limiter.middleware";
import { authorizeRole } from "../../common/middleware/rbac.middleware";
import { ROLES } from "../../common/constants/roles";
import { authenticate } from "../auth/auth.middleware";
import * as clients from "./clients.controller";
import * as controller from "./oidc.controller";
import {
  authorizeMfaDto,
  authorizeQueryDto,
  authorizeSubmitDto,
  clientIdParamDto,
  embeddedEmailCodeDto,
  embeddedForgotPasswordDto,
  embeddedRegisterDto,
  embeddedResetPasswordDto,
  embeddedVerifyEmailDto,
  logoutDto,
  registerClientDto,
  revokeDto,
  tokenDto,
  updateClientDto,
} from "./oidc.dto";
import { embeddedOriginGuard } from "./embedded-cors.middleware";
import { oidcAuthenticate } from "./oidc.middleware";

const router = Router();

// ── Discovery ───────────────────────────────────────────────
router.get("/.well-known/openid-configuration", controller.getOpenIdConfiguration);
router.get("/.well-known/jwks.json", controller.getJwks);

// ── Developer portal (register & manage "Login with ZenAuth" apps) ──
router.post(
  "/admin/register-client",
  authenticate,
  authorizeRole(ROLES.ADMIN),
  validate({ body: registerClientDto }),
  clients.registerClient,
);
router.post("/developer/clients", authenticate, validate({ body: registerClientDto }), clients.registerClient);
router.get("/developer/clients", authenticate, clients.listClients);
router.patch(
  "/developer/clients/:clientId",
  authenticate,
  validate({ params: clientIdParamDto, body: updateClientDto }),
  clients.updateClient,
);
router.delete(
  "/developer/clients/:clientId",
  authenticate,
  validate({ params: clientIdParamDto }),
  clients.deleteClient,
);

// ── Logout. The page is on the frontend; the session cookie is SameSite=Strict, so other sites cannot post here ──
router.get("/o/logout/context", validate({ query: logoutDto }), controller.logoutContext);
router.post("/o/logout", validate({ body: logoutDto }), controller.logout);

// ── Authorization-code flow ─────────────────────────────────
router.get("/o/authorize", validate({ query: authorizeQueryDto }), controller.authorize);
// This form accepts a password: it needs the same brute-force protection as /auth/login
// It is also called cross-origin by an app's own embedded sign-in form (see embedded-cors.middleware.ts)
router.post(
  "/o/authorize",
  strictAuthLimiter,
  embeddedOriginGuard,
  validate({ body: authorizeSubmitDto }),
  controller.authorizeSubmit,
);
router.post(
  "/o/authorize/mfa",
  strictAuthLimiter,
  embeddedOriginGuard,
  validate({ body: authorizeMfaDto }),
  controller.authorizeMfa,
);
// Sign-up needs the same anti-bot check as the hosted sign-up page
router.post(
  "/o/register",
  authLimiter,
  embeddedOriginGuard,
  verifyCaptcha,
  validate({ body: embeddedRegisterDto }),
  controller.registerEmbedded,
);
router.post(
  "/o/email-code",
  emailActionLimiter,
  embeddedOriginGuard,
  validate({ body: embeddedEmailCodeDto }),
  controller.sendEmailCode,
);
router.post(
  "/o/verify-email",
  strictAuthLimiter,
  embeddedOriginGuard,
  validate({ body: embeddedVerifyEmailDto }),
  controller.verifyEmailEmbedded,
);
// Sends mail: same anti-bot check as the hosted forgot-password page
router.post(
  "/o/forgot-password",
  emailActionLimiter,
  embeddedOriginGuard,
  verifyCaptcha,
  validate({ body: embeddedForgotPasswordDto }),
  controller.forgotPasswordEmbedded,
);
router.post(
  "/o/reset-password",
  strictAuthLimiter,
  embeddedOriginGuard,
  validate({ body: embeddedResetPasswordDto }),
  controller.resetPasswordEmbedded,
);
router.post("/o/token", oidcServerLimiter, tokenFailureLimiter, validate({ body: tokenDto }), controller.token);
router.get("/o/userinfo", oidcServerLimiter, oidcAuthenticate, controller.userInfo);
router.post("/o/revoke", oidcServerLimiter, validate({ body: revokeDto }), controller.revoke);

export default router;
