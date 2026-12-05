import { Router, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { ApiError } from "../../common/errors/api-error";
import { authLimiter, inviteLimiter } from "../../common/middleware/rate-limiter.middleware";
import { validate } from "../../common/middleware/validate.middleware";
import { emailField, tokenField, uuidField } from "../../common/schemas/fields";
import { ApiResponse } from "../../common/utils/api-response";
import { authenticate } from "../auth/auth.middleware";
import { clientRepository } from "../oidc/client.repository";
import { ORG_ROLES, organizationService as service } from "./organization.service";

const nameField = z.string().trim().min(2, "Name must be at least 2 characters").max(100);
const roleField = z.enum(ORG_ROLES);

const params = z.object({
  clientId: z.string().max(255).optional(),
  orgId: uuidField.optional(),
  userId: uuidField.optional(),
  invitationId: uuidField.optional(),
});
const createDto = z.object({ name: nameField, ownerId: uuidField.optional() });
const renameDto = z.object({ name: nameField });
const addMemberDto = z.object({ userId: uuidField, role: roleField.default("member") });
const roleDto = z.object({ role: roleField });
const inviteDto = z.object({ email: emailField, role: roleField.default("member") });

type Params = { clientId: string; orgId: string; userId: string; invitationId: string };
type Handler = (req: Request<Params>, res: Response, clientId: string) => Promise<void>;

/**
 * The same operations are offered twice: to the app's server (API key) and to its developer (console).
 * Only the way the app is identified differs.
 */
const organizationRoutes = (guards: RequestHandler[], clientIdOf: (req: Request<Params>) => string) => {
  const router = Router({ mergeParams: true });
  const handle =
    (handler: Handler) =>
    (req: Request, res: Response) => {
      const typed = req as unknown as Request<Params>;
      return handler(typed, res, clientIdOf(typed));
    };
  const check = (body?: z.ZodType) => [...guards, validate({ params, ...(body && { body }) })];

  router.get("/", ...check(), handle(async (_req, res, clientId) => {
    ApiResponse.ok(res, "Organizations fetched", await service.list(clientId));
  }));
  router.post("/", ...check(createDto), handle(async (req, res, clientId) => {
    ApiResponse.created(res, "Organization created", await service.create(clientId, req.body));
  }));
  router.get("/:orgId", ...check(), handle(async (req, res, clientId) => {
    ApiResponse.ok(res, "Organization fetched", await service.get(clientId, req.params.orgId));
  }));
  router.patch("/:orgId", ...check(renameDto), handle(async (req, res, clientId) => {
    ApiResponse.ok(res, "Organization updated", await service.rename(clientId, req.params.orgId, req.body.name));
  }));
  router.delete("/:orgId", ...check(), handle(async (req, res, clientId) => {
    await service.remove(clientId, req.params.orgId);
    ApiResponse.ok(res, "Organization deleted");
  }));

  router.post("/:orgId/members", ...check(addMemberDto), handle(async (req, res, clientId) => {
    await service.addMember(clientId, req.params.orgId, req.body.userId, req.body.role);
    ApiResponse.created(res, "Member added");
  }));
  router.patch("/:orgId/members/:userId", ...check(roleDto), handle(async (req, res, clientId) => {
    await service.setMemberRole(clientId, req.params.orgId, req.params.userId, req.body.role);
    ApiResponse.ok(res, "Role updated");
  }));
  router.delete("/:orgId/members/:userId", ...check(), handle(async (req, res, clientId) => {
    await service.removeMember(clientId, req.params.orgId, req.params.userId);
    ApiResponse.ok(res, "Member removed");
  }));

  router.post("/:orgId/invitations", ...check(inviteDto), inviteLimiter, handle(async (req, res, clientId) => {
    const invitation = await service.invite(clientId, req.params.orgId, req.body.email, req.body.role);
    ApiResponse.created(res, "Invitation sent", invitation);
  }));
  router.delete("/:orgId/invitations/:invitationId", ...check(), handle(async (req, res, clientId) => {
    await service.revokeInvitation(clientId, req.params.orgId, req.params.invitationId);
    ApiResponse.ok(res, "Invitation revoked");
  }));

  return router;
};

const requireOwnership: RequestHandler = async (req, _res, next) => {
  const clientId = String(req.params.clientId);
  if (!(await clientRepository.findOwned(clientId, req.user!.id))) {
    return next(ApiError.notFound("Application not found or you don't have permission to manage it."));
  }
  next();
};

const router = Router();

// ── App server (API key). Mounted after api-keys.routes, whose `/v1` middleware sets req.apiClient ──
router.use(
  "/v1/organizations",
  organizationRoutes([], (req) => req.apiClient!.clientId),
);
// ── Developer console ──
router.use(
  "/developer/clients/:clientId/organizations",
  organizationRoutes([authenticate, requireOwnership], (req) => req.params.clientId),
);

// ── The invited person ──
const tokenParam = z.object({ token: tokenField });
router.get("/o/invitations/:token", authLimiter, validate({ params: tokenParam }), async (req: Request<{ token: string }>, res: Response) => {
  ApiResponse.ok(res, "Invitation found", await service.describeInvitation(req.params.token));
});
router.post("/o/invitations/:token/accept", authenticate, validate({ params: tokenParam }), async (req: Request<{ token: string }>, res: Response) => {
  ApiResponse.ok(res, "Invitation accepted", await service.accept(req.params.token, req.user!.id));
});

export default router;
