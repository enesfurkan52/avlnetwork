import { NextResponse } from "next/server";

import {
  readRefreshCookie,
  refreshUserSession,
  setWebSessionCookies,
} from "@/server/auth";
import {
  HttpProblem,
  requestIp,
  requireSameOrigin,
  route,
} from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const refreshToken = readRefreshCookie(request);
    if (!refreshToken)
      throw new HttpProblem(
        401,
        "Session unavailable",
        "Sign in again to continue.",
      );
    const issued = await refreshUserSession(
      refreshToken,
      "WEB",
      requestIp(request),
    );
    const response = new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
    setWebSessionCookies(response, issued);
    return response;
  });
}
