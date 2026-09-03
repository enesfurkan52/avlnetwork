import { authenticateRequest } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";
import {
  notificationPreferenceSchema,
  updateNotificationPreferences,
} from "@/server/preferences";

export const runtime = "nodejs";
export async function PATCH(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    return noStoreJson(
      await updateNotificationPreferences(
        auth,
        await parseJson(request, notificationPreferenceSchema),
      ),
    );
  });
}
