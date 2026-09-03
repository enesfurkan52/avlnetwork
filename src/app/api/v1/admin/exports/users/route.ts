import { exportAdminUsers } from "@/server/admin-exports";
import { requireAdmin } from "@/server/auth";
import { route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await requireAdmin(request, "exports.create");
    const url = new URL(request.url);
    const to = url.searchParams.get("to")
      ? new Date(url.searchParams.get("to")!)
      : new Date();
    const from = url.searchParams.get("from")
      ? new Date(url.searchParams.get("from")!)
      : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    const csv = await exportAdminUsers(auth, from, to);
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Cache-Control": "no-store, private",
        "Content-Disposition": 'attachment; filename="avl-network-users.csv"',
        "Content-Type": "text/csv; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
