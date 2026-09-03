import { listPendingBreakGlassActivations } from "@/server/account-reviews";
import { requireAdmin } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    await requireAdmin(request, "reviews.approve");
    return noStoreJson(await listPendingBreakGlassActivations());
  });
}
