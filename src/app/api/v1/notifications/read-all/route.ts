import { authenticateRequest } from "@/server/auth";
import { noStoreJson, requireSameOrigin, route } from "@/server/http";
import { markAllNotificationsRead } from "@/server/notifications";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    return noStoreJson(
      await markAllNotificationsRead(
        (await authenticateRequest(request, ["web"])).user.id,
      ),
    );
  });
}
