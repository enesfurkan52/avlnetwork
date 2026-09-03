import { getAchievements } from "@/server/achievements";
import { authenticateRequest } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () =>
    noStoreJson(
      await getAchievements(
        (await authenticateRequest(request, ["web"])).user.id,
      ),
    ),
  );
}
