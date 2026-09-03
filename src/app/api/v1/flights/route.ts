import { authenticateRequest } from "@/server/auth";
import { getFlightHistory } from "@/server/flight-plans";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const url = new URL(request.url);
    const statuses = url.searchParams.getAll("status") as (
      "filed" | "completed" | "diverted" | "cancelled"
    )[];
    const search = url.searchParams.get("search");
    const aircraftIcao = url.searchParams.get("aircraftIcao");
    const dateFrom = url.searchParams.get("dateFrom");
    const dateTo = url.searchParams.get("dateTo");
    return noStoreJson(
      await getFlightHistory(await authenticateRequest(request, ["web"]), {
        page: Number(url.searchParams.get("page") ?? 1),
        pageSize: Number(url.searchParams.get("pageSize") ?? 20),
        ...(search ? { search } : {}),
        ...(statuses.length ? { statuses } : {}),
        ...(aircraftIcao ? { aircraftIcao } : {}),
        ...(dateFrom ? { dateFrom } : {}),
        ...(dateTo ? { dateTo } : {}),
        sortBy: "filedAt",
        sortDirection:
          url.searchParams.get("sortDirection") === "asc" ? "asc" : "desc",
      }),
    );
  });
}
