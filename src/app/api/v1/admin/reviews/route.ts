import { listDuplicateReviewCases } from "@/server/account-reviews";
import { requireAdmin } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    await requireAdmin(request, "reviews.read");
    return noStoreJson(await listDuplicateReviewCases());
  });
}
