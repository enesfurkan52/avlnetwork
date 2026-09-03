import {
  adminUserActionSchema,
  beginAdminUserActionStepUp,
} from "@/server/admin-action-step-up";
import { requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const input = await parseJson(request, adminUserActionSchema);
    const auth = await requireAdminMutation(
      request,
      input.action === "role" ? "roles.manage" : "users.manage",
    );
    return noStoreJson(await beginAdminUserActionStepUp(auth, input));
  });
}
