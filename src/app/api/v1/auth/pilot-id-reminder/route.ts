import {
  pilotIdReminderRequestSchema,
  requestPilotIdReminder,
} from "@/server/auth";
import {
  noStoreJson,
  parseJson,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const input = await parseJson(request, pilotIdReminderRequestSchema);
    await requestPilotIdReminder(input, requestIp(request));
    return noStoreJson(
      {
        accepted: true,
        message:
          "If the credentials match an active verified account, the Pilot ID has been sent by email.",
      },
      { status: 202 },
    );
  });
}
