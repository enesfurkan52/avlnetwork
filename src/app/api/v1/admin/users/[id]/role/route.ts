import {
  adminActionStepUpSchema,
  verifyAdminUserActionStepUp,
} from "@/server/admin-action-step-up";
import { adminRoleSchema, updateAdminUserRole } from "@/server/admin-users";
import { requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "roles.manage");
    const { id } = await context.params;
    const input = await parseJson(
      request,
      adminRoleSchema.extend({ stepUp: adminActionStepUpSchema }),
    );
    const action = {
      action: "role" as const,
      targetUserId: id,
      role: input.role,
      reason: input.reason,
    };
    await verifyAdminUserActionStepUp(auth, action, input.stepUp);
    return noStoreJson(await updateAdminUserRole(auth, id, action));
  });
}
