import { confirmPasswordReset, resetConfirmSchema } from "@/server/auth";
import {
  emptyResponse,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const { token, password } = await parseJson(request, resetConfirmSchema);
    await confirmPasswordReset(token, password, requestIp(request));
    return emptyResponse();
  });
}
