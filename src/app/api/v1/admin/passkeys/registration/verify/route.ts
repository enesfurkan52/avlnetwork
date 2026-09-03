import {
  finishAdminPasskeyRegistration,
  passkeyRegistrationResponseSchema,
} from "@/server/admin-passkeys";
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
    const auth = await requireAdminMutation(request, "reviews.approve");
    const input = await parseJson(request, passkeyRegistrationResponseSchema);
    return noStoreJson(await finishAdminPasskeyRegistration(auth, input));
  });
}
