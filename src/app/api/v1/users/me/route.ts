import {
  authenticateRequest,
  profileUpdateSchema,
  toUserProfileDto,
  updateCurrentProfile,
} from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () =>
    noStoreJson(toUserProfileDto((await authenticateRequest(request)).user)),
  );
}

export async function PATCH(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    const input = await parseJson(request, profileUpdateSchema);
    return noStoreJson(await updateCurrentProfile(auth, input));
  });
}
