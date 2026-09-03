import {
  getAdminOverview,
  type AdminOverviewRange,
} from "@/server/admin-overview";
import { adminOverviewVisibilityForRole } from "@/server/admin-overview-visibility";
import { requireAdmin } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await requireAdmin(request, "metrics.read");
    const requested = new URL(request.url).searchParams.get("range");
    const range: AdminOverviewRange =
      requested === "7d" || requested === "30d" ? requested : "24h";
    return noStoreJson(
      await getAdminOverview(
        range,
        adminOverviewVisibilityForRole(auth.user.role),
      ),
    );
  });
}
