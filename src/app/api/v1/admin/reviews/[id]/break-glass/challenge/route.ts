import {
  beginBreakGlassApproval,
  reviewApprovalChallengeSchema,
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
    const auth = await requireAdminMutation(request, "reviews.approve");
    const { id } = await context.params;
    const input = await parseJson(request, reviewApprovalChallengeSchema);
    return noStoreJson(await beginBreakGlassApproval(auth, id, input));
  });
}
