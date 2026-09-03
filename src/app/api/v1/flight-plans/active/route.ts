import { authenticateRequest } from "@/server/auth";
import { getActivePlan } from "@/server/flight-plans";
import { emptyResponse, noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const plan = await getActivePlan(
      await authenticateRequest(request, ["web"]),
    );
    return plan ? noStoreJson(plan) : emptyResponse();
  });
}
