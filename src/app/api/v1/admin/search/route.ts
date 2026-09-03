import { searchAdminRecords } from "@/server/admin-search";
import { requireAdmin } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await requireAdmin(request);
    await enforceRateLimit("admin:global-search", auth.user.id, 60, 60_000, {
      event: "ADMIN_SEARCH_RATE_LIMITED",
      userId: auth.user.id,
      sessionId: auth.session.id,
    });
    const query = new URL(request.url).searchParams.get("q") ?? "";
    return noStoreJson({
      query: query.trim().slice(0, 80),
      results: await searchAdminRecords(auth.user.role, query),
    });
  });
}
