import {
  adminActionStepUpSchema,
  verifyAdminUserActionStepUp,
} from "@/server/admin-action-step-up";
import {
  adminBanSchema,
  adminUnbanSchema,
  banAdminUser,
  unbanAdminUser,
} from "@/server/admin-users";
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
      adminBanSchema.extend({ stepUp: adminActionStepUpSchema }),
    );
    const action = {
      action: "ban" as const,
      targetUserId: id,
      scope: input.scope,
      reason: input.reason,
      expiresAt: input.expiresAt,
    };
    await verifyAdminUserActionStepUp(auth, action, input.stepUp);
    return noStoreJson(await banAdminUser(auth, id, action));
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "users.manage");
    const { id } = await context.params;
    const input = await parseJson(
      request,
      adminUnbanSchema.extend({ stepUp: adminActionStepUpSchema }),
    );
    const action = {
      action: "unban" as const,
      targetUserId: id,
      banId: input.banId,
      reason: input.reason,
    };
    await verifyAdminUserActionStepUp(auth, action, input.stepUp);
    return noStoreJson(await unbanAdminUser(auth, id, action));
  });
}
