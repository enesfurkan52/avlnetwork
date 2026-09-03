import { createContactTicket, contactSupportSchema } from "@/server/support";
import {
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const input = await parseJson(request, contactSupportSchema);
    return noStoreJson(
      await createContactTicket(request, requestIp(request), input),
      { status: 201 },
    );
  });
}
