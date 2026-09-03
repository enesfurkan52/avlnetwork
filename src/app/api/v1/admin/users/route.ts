import { listAdminUsersPage } from "@/server/admin-users";
import { requireAdmin } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await requireAdmin(request, "users.read");
    await enforceRateLimit("admin:user-directory", auth.user.id, 120, 60_000, {
      event: "ADMIN_USER_DIRECTORY_RATE_LIMITED",
      userId: auth.user.id,
      sessionId: auth.session.id,
    });
    const url = new URL(request.url);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 50);
    const search = url.searchParams.get("search");
    const status = url.searchParams.get("status");
    const role = url.searchParams.get("role");
    const sort = url.searchParams.get("sort");
    const cursor = url.searchParams.get("cursor");
    return noStoreJson(
      await listAdminUsersPage({
        ...(search ? { search } : {}),
        ...(status ? { status } : {}),
        ...(role ? { role } : {}),
        ...(sort ? { sort } : {}),
        ...(cursor ? { cursor } : {}),
        pageSize: Number.isSafeInteger(pageSize) ? pageSize : 50,
      }),
    );
  });
}
