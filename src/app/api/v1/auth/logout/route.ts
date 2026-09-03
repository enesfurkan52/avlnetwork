import { NextResponse } from "next/server";

import {
  clearWebSessionCookies,
  readRefreshCookie,
  revokeRefreshSession,
} from "@/server/auth";
import { requestIp, requireSameOrigin, route } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const refreshToken = readRefreshCookie(request);
    if (refreshToken)
      await revokeRefreshSession(refreshToken, "WEB", requestIp(request));
    const response = new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
    clearWebSessionCookies(response);
    return response;
  });
}
