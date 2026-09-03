import {
  noStoreJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";
import { issueRegistrationDeviceChallenge } from "@/server/registration-device";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    return noStoreJson(
      await issueRegistrationDeviceChallenge(requestIp(request)),
    );
  });
}
