import { authenticateRequest } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";
import { getUserTickets } from "@/server/support";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await authenticateRequest(request, ["web"]);
    const url = new URL(request.url);
    return noStoreJson(
      await getUserTickets(
        auth.user.id,
        Number(url.searchParams.get("page") ?? 1),
        Number(url.searchParams.get("pageSize") ?? 20),
      ),
    );
  });
}
