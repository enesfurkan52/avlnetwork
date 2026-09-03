import {
  recommendDuplicateReviewDecision,
  reviewRecommendationSchema,
} from "@/server/account-reviews";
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
    const auth = await requireAdminMutation(request, "reviews.recommend");
    const { id } = await context.params;
    const input = await parseJson(request, reviewRecommendationSchema);
    return noStoreJson(await recommendDuplicateReviewDecision(auth, id, input));
  });
}
