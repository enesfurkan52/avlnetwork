import {
  beginBreakGlassConfirmation,
  breakGlassConfirmationChallengeSchema,
} from "@/server/account-reviews";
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
    const auth = await requireAdminMutation(request, "reviews.approve");
    const input = await parseJson(
      request,
      breakGlassConfirmationChallengeSchema,
    );
    return noStoreJson(
      await beginBreakGlassConfirmation(auth, input.activationId),
    );
  });
}
