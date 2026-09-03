import {
  adminSupportListSchema,
  listAdminSupportTickets,
} from "@/server/admin";
import { requireAdmin } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () => {
    await requireAdmin(request, "support.manage");
    const url = new URL(request.url);
    const query = adminSupportListSchema.parse({
      cursor: url.searchParams.get("cursor") || undefined,
      pageSize: url.searchParams.get("pageSize") || undefined,
      search: url.searchParams.get("search") || undefined,
      status: url.searchParams.get("status") || undefined,
      severity: url.searchParams.get("severity") || undefined,
      assignedToId: url.searchParams.get("assignedToId") || undefined,
    });
    return noStoreJson(await listAdminSupportTickets(query));
  });
}
