import { requireAdminMutation } from "@/server/auth";
import {
  releaseRetentionHold,
  retentionHoldReleaseSchema,
} from "@/server/retention-holds";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "users.security");
    const { id } = await context.params;
    return noStoreJson(
      await releaseRetentionHold(
        auth,
        id,
        await parseJson(request, retentionHoldReleaseSchema),
      ),
    );
  });
}
