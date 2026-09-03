import { requireAdmin } from "@/server/auth";
import { getAdminTotpStatus } from "@/server/admin-two-factor";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await requireAdmin(request);
    return noStoreJson(await getAdminTotpStatus(auth.user.id));
  });
}
