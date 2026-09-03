import { NextResponse } from "next/server";

import {
  loginRequestSchema,
  loginUser,
  setWebSessionCookies,
} from "@/server/auth";
import { parseJson, requestIp, requireSameOrigin, route } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return route(request, async () => {
    requireSameOrigin(request);
    const input = await parseJson(request, loginRequestSchema);
    const { result, issued } = await loginUser(
      input,
      "WEB",
      requestIp(request),
      request.headers.get("user-agent"),
    );
    const response = NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
    setWebSessionCookies(response, issued);
    return response;
  });
}
