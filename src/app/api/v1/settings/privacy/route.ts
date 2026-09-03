import { authenticateRequest } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";
import {
  privacyPreferenceSchema,
  updatePrivacyPreferences,
} from "@/server/preferences";

export const runtime = "nodejs";
export async function PATCH(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    return noStoreJson(
      await updatePrivacyPreferences(
        auth,
        await parseJson(request, privacyPreferenceSchema),
      ),
    );
  });
}
