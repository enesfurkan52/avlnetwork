import { authenticateRequest } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";
import { getPublicPilotProfile } from "@/server/public-pilot-profile";
import { enforceRateLimit } from "@/server/rate-limit";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ pilotId: string }> },
) {
  return route(request, async () => {
    const auth = await authenticateRequest(request, ["web"]);
    await enforceRateLimit(
      "pilot-profile:read",
      auth.user.id,
      180,
      15 * 60_000,
      {
        event: "PILOT_PROFILE_RATE_LIMITED",
        userId: auth.user.id,
        sessionId: auth.session.id,
        detail: "Wait briefly before opening more pilot profiles.",
      },
    );
    const { pilotId } = await params;
    return noStoreJson(await getPublicPilotProfile(auth.user.id, pilotId));
  });
}
