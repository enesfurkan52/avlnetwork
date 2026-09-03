import { authenticateRequest } from "@/server/auth";
import { emptyResponse, requireSameOrigin, route } from "@/server/http";
import { markNotificationRead } from "@/server/notifications";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    const { id } = await context.params;
    await markNotificationRead(auth.user.id, id);
    return emptyResponse();
  });
}
