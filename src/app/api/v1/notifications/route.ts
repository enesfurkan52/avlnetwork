import { authenticateRequest } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";
import { getNotificationFeed } from "@/server/notifications";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () => {
    const url = new URL(request.url);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
    const cursor = url.searchParams.get("cursor");
    return noStoreJson(
      await getNotificationFeed(
        (await authenticateRequest(request, ["web"])).user.id,
        {
          ...(cursor ? { cursor } : {}),
          pageSize: Number.isSafeInteger(pageSize) ? pageSize : 20,
        },
      ),
    );
  });
}
