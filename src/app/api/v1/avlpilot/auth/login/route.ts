import {
  desktopLoginRequestSchema,
  loginUser,
  tokenPairResult,
} from "@/server/auth";
import { enrollDpopProof } from "@/server/dpop";
import { requireAvlPilotHttpClient } from "@/server/client-policy";
import { noStoreJson, parseJson, requestIp, route } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    const input = await parseJson(request, desktopLoginRequestSchema);
    await requireAvlPilotHttpClient(
      request,
      input.clientVersion,
      input.clientProduct,
    );
    const proofKeyThumbprint = input.proofKey
      ? await enrollDpopProof(request, input.proofKey)
      : undefined;
    const { issued } = await loginUser(
      { email: input.email, password: input.password, rememberMe: true },
      "AVLPILOT",
      requestIp(request),
      request.headers.get("user-agent"),
      {
        pilotId: input.pilotId,
        clientVersion: input.clientVersion,
        instanceId: input.instanceId,
        clientProduct: input.clientProduct,
        ...(proofKeyThumbprint ? { proofKeyThumbprint } : {}),
      },
    );
    return noStoreJson(tokenPairResult(issued));
  });
}
