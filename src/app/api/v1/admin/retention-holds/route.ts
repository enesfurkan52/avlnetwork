import { requireAdmin, requireAdminMutation } from "@/server/auth";
import {
  createRetentionHold,
  listRetentionHolds,
  retentionHoldSchema,
} from "@/server/retention-holds";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export async function GET(request: Request) {
  return route(request, async () => {
    await requireAdmin(request, "audit.read");
    return noStoreJson(await listRetentionHolds());
  });
}

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request, "users.security");
    return noStoreJson(
      await createRetentionHold(
        auth,
        await parseJson(request, retentionHoldSchema),
      ),
      { status: 201 },
    );
  });
}
