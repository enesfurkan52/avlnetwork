import {
  adminActionStepUpSchema,
  verifyAdminUserActionStepUp,
} from "@/server/admin-action-step-up";
import { adminKickSchema, kickAdminUser } from "@/server/admin-users";
import { requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "users.manage");
    const { id } = await context.params;
    const input = await parseJson(
      request,
      adminKickSchema.extend({ stepUp: adminActionStepUpSchema }),
    );
    await verifyAdminUserActionStepUp(
      auth,
      { action: "kick", targetUserId: id, reason: input.reason },
      input.stepUp,
    );
    return noStoreJson(await kickAdminUser(auth, id, input.reason));
  });
}
