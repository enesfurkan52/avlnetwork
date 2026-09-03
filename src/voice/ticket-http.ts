import { authenticateRequest } from "@/server/auth";
import { requireAvlPilotHttpClient } from "@/server/client-policy";
import {
  HttpProblem,
  noStoreJson,
  parseJson,
  requestIp,
  route,
} from "@/server/http";
import { enforceRateLimit } from "@/server/rate-limit";
import { hashSecret } from "@/server/security";
import { getLiveSession } from "@/realtime/network-state";

import { getVoiceConfiguration } from "./config";
import { voiceTicketRequestSchema } from "./protocol";
import { issueVoiceTicket } from "./ticket";

export async function handleVoiceTicketRequest(request: Request) {
  return route(request, async () => {
    if (request.method !== "POST")
      throw new HttpProblem(405, "Method not allowed", "Use POST.", undefined, {
        Allow: "POST",
      });
    const config = getVoiceConfiguration();
    if (!config.enabled)
      throw new HttpProblem(
        503,
        "Voice unavailable",
        "AVL voice radio is not enabled.",
        undefined,
        undefined,
        { code: "voice_disabled" },
      );
    const auth = await authenticateRequest(request, ["avlpilot"]);
    const input = await parseJson(request, voiceTicketRequestSchema);
    await requireAvlPilotHttpClient(
      request,
      input.clientVersion,
      input.clientProduct,
    );
    await enforceRateLimit(
      "voice:ticket:user",
      auth.user.id,
      10,
      15 * 60 * 1000,
      {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "VOICE_TICKET_RATE_LIMITED",
        title: "Too many voice attempts",
        detail: "Wait before reconnecting voice radio.",
      },
    );
    await enforceRateLimit(
      "voice:ticket:ip",
      requestIp(request),
      10,
      15 * 60 * 1000,
    );
    const session = await getLiveSession(input.networkSessionId);
    const instanceHash = hashSecret(`instance:${input.instanceId}`);
    if (
      !session ||
      session.phase !== "connected" ||
      session.userId !== auth.user.id ||
      session.authSessionId !== auth.session.id ||
      session.clientVersion !== input.clientVersion ||
      session.clientInstanceHash !== instanceHash ||
      auth.session.clientProduct !== input.clientProduct
    )
      throw new HttpProblem(
        409,
        "Voice session unavailable",
        "The active AVL Network session cannot own this voice session.",
        undefined,
        undefined,
        { code: "voice_session_unavailable" },
      );
    const issued = await issueVoiceTicket({
      userId: auth.user.id,
      authSessionId: auth.session.id,
      networkSessionId: session.id,
      clientInstanceHash: instanceHash,
      clientProduct: input.clientProduct,
      clientVersion: input.clientVersion,
    });
    return noStoreJson(
      {
        voiceControlUrl: config.publicControlUrl,
        ticket: issued.ticket,
        ticketExpiresAtUtc: issued.expiresAtUtc,
        voiceProtocolVersion: 1,
      },
      { status: 201 },
    );
  });
}
