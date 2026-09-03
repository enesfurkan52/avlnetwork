import { verifyEmailAddress, tokenRequestSchema } from "@/server/auth";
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
    const { token } = await parseJson(request, tokenRequestSchema);
    return noStoreJson(await verifyEmailAddress(token, requestIp(request)));
  });
}
