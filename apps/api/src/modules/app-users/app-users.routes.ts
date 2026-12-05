import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { validate } from "../../common/middleware/validate.middleware";
import { uuidField } from "../../common/schemas/fields";
import { ApiResponse } from "../../common/utils/api-response";
import { authenticate } from "../auth/auth.middleware";
import { appUsersService } from "./app-users.service";

const appParam = z.object({ clientId: z.string().min(1).max(255) });
const userParam = appParam.extend({ userId: uuidField });
const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
const updateDto = z
  .object({ role: z.string().max(40).nullable().optional(), blocked: z.boolean().optional() })
  .refine((v) => v.role !== undefined || v.blocked !== undefined, { message: "Nothing to update" });
const analyticsQuery = z.object({ days: z.coerce.number().int().min(7).max(90).default(30) });

type AppRequest = Request<{ clientId: string }>;

const router = Router();

router.get(
  "/developer/clients/:clientId/users",
  authenticate,
  validate({ params: appParam, query: listQuery }),
  async (req: AppRequest, res: Response) => {
    const query = req.query as unknown as z.infer<typeof listQuery>;
    ApiResponse.ok(res, "Users fetched", await appUsersService.list(req.user!.id, req.params.clientId, query));
  },
);

router.patch(
  "/developer/clients/:clientId/users/:userId",
  authenticate,
  validate({ params: userParam, body: updateDto }),
  async (req: Request<{ clientId: string; userId: string }>, res: Response) => {
    await appUsersService.update(req.user!.id, req.params.clientId, req.params.userId, req.body);
    ApiResponse.ok(res, "User updated");
  },
);

router.get(
  "/developer/clients/:clientId/analytics",
  authenticate,
  validate({ params: appParam, query: analyticsQuery }),
  async (req: AppRequest, res: Response) => {
    const { days } = req.query as unknown as z.infer<typeof analyticsQuery>;
    ApiResponse.ok(res, "Analytics fetched", await appUsersService.analytics(req.user!.id, req.params.clientId, days));
  },
);

export default router;
