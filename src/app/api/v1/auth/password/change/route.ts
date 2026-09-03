import { NextResponse } from "next/server";

import {
  authenticateRequest,
  changePassword,
  changePasswordSchema,
  setWebSessionCookies,
} from "@/server/auth";
import { parseJson, requestIp, requireSameOrigin, route } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const auth = await authenticateRequest(request, ["web"]);
    const input = await parseJson(request, changePasswordSchema);
    const { result, issued } = await changePassword(
      auth,
      input.currentPassword,
      input.newPassword,
      requestIp(request),
    );
    const response = NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
    setWebSessionCookies(response, issued);
    return response;
  });
}
