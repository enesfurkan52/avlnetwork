import {
  adminTotpCodeSchema,
  regenerateAdminTotpRecoveryCodes,
} from "@/server/admin-two-factor";
import { requireAdminMutation } from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await requireAdminMutation(request);
    const input = await parseJson(request, adminTotpCodeSchema);
    return noStoreJson(
      await regenerateAdminTotpRecoveryCodes(auth, input.code),
    );
  });
}
