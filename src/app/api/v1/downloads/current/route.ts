import { getCurrentDownload } from "@/server/content";
import { publicJson, route } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request) {
  return route(request, async () => publicJson(await getCurrentDownload()));
}
