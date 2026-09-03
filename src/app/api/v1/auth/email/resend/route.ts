import { emailRequestSchema, resendVerification } from "@/server/auth";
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
    await resendVerification(email, requestIp(request));
    return noStoreJson(
      {
        accepted: true,
        message:
          "If verification is available for this account, a new link has been prepared.",
      },
      { status: 202 },
    );
  });
}
