import { emailRequestSchema, requestPasswordReset } from "@/server/auth";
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
    const { email } = await parseJson(request, emailRequestSchema);
    await requestPasswordReset(email, requestIp(request));
    return noStoreJson(
      {
        accepted: true,
        message:
          "If an account exists, password recovery instructions have been prepared.",
      },
      { status: 202 },
    );
  });
}
