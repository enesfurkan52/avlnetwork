import { authenticateRequest } from "@/server/auth";
import { noStoreJson, route } from "@/server/http";
import { getUserSettings } from "@/server/preferences";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () =>
    noStoreJson(
      await getUserSettings(await authenticateRequest(request, ["web"])),
    ),
  );
}
