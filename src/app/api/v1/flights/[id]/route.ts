import { authenticateRequest } from "@/server/auth";
import { getFlight } from "@/server/flight-plans";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return route(request, async () =>
    noStoreJson(
      await getFlight(
        await authenticateRequest(request, ["web"]),
        (await params).id,
      ),
    ),
  );
}
