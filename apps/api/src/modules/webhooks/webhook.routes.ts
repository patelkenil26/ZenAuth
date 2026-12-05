import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authLimiter } from "../../common/middleware/rate-limiter.middleware";
import { validate } from "../../common/middleware/validate.middleware";
import { uuidField } from "../../common/schemas/fields";
import { ApiResponse } from "../../common/utils/api-response";
import { authenticate } from "../auth/auth.middleware";
import { WEBHOOK_EVENTS } from "./webhook.events";
import { webhookService } from "./webhook.service";

const eventsField = z.array(z.enum(WEBHOOK_EVENTS)).min(1, "Select at least one event");
const urlField = z.string().trim().max(500);

const appParam = z.object({ clientId: z.string().min(1).max(255) });
const hookParam = appParam.extend({ webhookId: uuidField });
const createDto = z.object({ url: urlField, events: eventsField });
const updateDto = z
  .object({ url: urlField.optional(), events: eventsField.optional(), enabled: z.boolean().optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Nothing to update" });

type AppRequest = Request<{ clientId: string }>;
type HookRequest = Request<{ clientId: string; webhookId: string }>;

const router = Router();
const base = "/developer/clients/:clientId/webhooks";

router.get(base, authenticate, validate({ params: appParam }), async (req: AppRequest, res: Response) => {
  ApiResponse.ok(res, "Webhooks fetched", await webhookService.list(req.user!.id, req.params.clientId));
});

router.post(base, authenticate, authLimiter, validate({ params: appParam, body: createDto }), async (req: AppRequest, res: Response) => {
  const webhook = await webhookService.create(req.user!.id, req.params.clientId, req.body);
  ApiResponse.created(res, "Webhook created. Copy the signing secret now: it will not be shown again.", webhook);
});

router.patch(`${base}/:webhookId`, authenticate, validate({ params: hookParam, body: updateDto }), async (req: HookRequest, res: Response) => {
  const { clientId, webhookId } = req.params;
  ApiResponse.ok(res, "Webhook updated", await webhookService.update(req.user!.id, clientId, webhookId, req.body));
});

router.delete(`${base}/:webhookId`, authenticate, validate({ params: hookParam }), async (req: HookRequest, res: Response) => {
  await webhookService.remove(req.user!.id, req.params.clientId, req.params.webhookId);
  ApiResponse.ok(res, "Webhook deleted");
});

router.post(`${base}/:webhookId/test`, authenticate, authLimiter, validate({ params: hookParam }), async (req: HookRequest, res: Response) => {
  await webhookService.test(req.user!.id, req.params.clientId, req.params.webhookId);
  ApiResponse.ok(res, "Test event queued");
});

router.get(`${base}/:webhookId/deliveries`, authenticate, validate({ params: hookParam }), async (req: HookRequest, res: Response) => {
  const data = await webhookService.deliveries(req.user!.id, req.params.clientId, req.params.webhookId);
  ApiResponse.ok(res, "Deliveries fetched", data);
});

export default router;
