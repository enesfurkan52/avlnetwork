import { readClientPolicy } from "@/server/client-policy";
import { noStoreJson, route } from "@/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return route(request, async () => {
    const version = new URL(request.url).searchParams.get("version") ?? "";
    return noStoreJson(await readClientPolicy(version));
  });
}
