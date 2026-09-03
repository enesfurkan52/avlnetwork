import { authenticateRequest } from "@/server/auth";
import {
  deleteActivePlan,
  filedFlightPlanRequestSchema,
  getPlan,
  updateActivePlan,
} from "@/server/flight-plans";
import {
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(request, async () =>
    noStoreJson(
      await getPlan(
        await authenticateRequest(request, ["web"]),
        (await params).id,
      ),
    ),
  );
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    return noStoreJson(
      await updateActivePlan(
        auth,
        (await params).id,
        await parseJson(request, filedFlightPlanRequestSchema),
        requestIp(request),
      ),
    );
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(request, async () => {
    requireSameOrigin(request);
    await deleteActivePlan(
      await authenticateRequest(request, ["web"]),
      (await params).id,
      requestIp(request),
    );
    return new Response(null, { status: 204 });
  });
}
