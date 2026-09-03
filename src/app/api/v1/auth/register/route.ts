import {
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";
import { registerRequestSchema, registerUser } from "@/server/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const input = await parseJson(request, registerRequestSchema);
    return noStoreJson(await registerUser(input, requestIp(request)), {
      status: 202,
    });
  });
}
