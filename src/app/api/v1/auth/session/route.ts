import { authenticateRequest, toSessionDto } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const auth = await authenticateRequest(request, ["web"]);
    return noStoreJson(toSessionDto(auth.session));
  });
}
