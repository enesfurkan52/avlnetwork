import { getAdminUserDetail } from "@/server/admin-users";
import { requireAdmin } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    await requireAdmin(request, "users.security");
    return noStoreJson(await getAdminUserDetail((await context.params).id));
  });
}
