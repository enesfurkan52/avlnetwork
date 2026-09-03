import { NextResponse, type NextRequest } from "next/server";

import { localizePath, stripLocalePrefix, type AppLocale } from "@/i18n/config";
import { resolveCountryCode } from "@/i18n/geoip";
import { authCookieNames } from "@/lib/auth-cookies";

const protectedPrefixes = [
  "/dashboard",
  "/flight-plan",
  "/flight-history",
  "/statistics",
  "/profile",
  "/pilots",
  "/settings",
  "/radar",
  "/admin",
] as const;

function withLocaleHeaders(request: NextRequest, locale: AppLocale) {
  const headers = new Headers(request.headers);
  headers.set("x-avl-locale", locale);
  return headers;
}

function contentSecurityPolicy(nonce: string): string {
  const developmentScriptPolicy =
    process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${developmentScriptPolicy}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://api.aviation-lounge.com wss://api.aviation-lounge.com https://tiles.openfreemap.org",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

function secureResponse(response: NextResponse, nonce: string): NextResponse {
  response.headers.set("Content-Security-Policy", contentSecurityPolicy(nonce));
  return response;
}

function isProtected(pathname: string) {
  return protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function redirectToSignIn(request: NextRequest, locale: AppLocale) {
  const signIn = new URL(localizePath("/sign-in", locale), request.url);
  signIn.searchParams.set(
    "returnTo",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  const response = NextResponse.redirect(signIn);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Content-Language", locale);
  return response;
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const visiblePath = request.nextUrl.pathname;
  const hasTurkishPrefix =
    visiblePath === "/tr" || visiblePath.startsWith("/tr/");
  const normalizedPath = stripLocalePrefix(visiblePath);
  const locale: AppLocale =
    (await resolveCountryCode(request.headers.get("x-avl-client-ip"))) === "TR"
      ? "tr"
      : "en";

  if (!hasTurkishPrefix && locale === "tr") {
    const destination = new URL(localizePath(visiblePath, "tr"), request.url);
    destination.search = request.nextUrl.search;
    const response = NextResponse.redirect(destination, 307);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Content-Language", "tr");
    return secureResponse(response, nonce);
  }

  if (hasTurkishPrefix && locale === "en") {
    const destination = new URL(normalizedPath, request.url);
    destination.search = request.nextUrl.search;
    const response = NextResponse.redirect(destination, 307);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Content-Language", "en");
    return secureResponse(response, nonce);
  }

  if (
    isProtected(normalizedPath) &&
    !request.cookies.has(authCookieNames.access) &&
    !request.cookies.has(authCookieNames.refresh)
  ) {
    return secureResponse(redirectToSignIn(request, locale), nonce);
  }

  const requestHeaders = withLocaleHeaders(request, locale);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy(nonce));
  const response = hasTurkishPrefix
    ? NextResponse.rewrite(
        new URL(`${normalizedPath}${request.nextUrl.search}`, request.url),
        { request: { headers: requestHeaders } },
      )
    : NextResponse.next({ request: { headers: requestHeaders } });

  response.headers.set("Content-Language", locale);
  return secureResponse(response, nonce);
}

export const config = {
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|favicon.ico|manifest.webmanifest|opengraph-image|robots.txt|sitemap.xml|radar/sectors(?:/|$)|.*\\.[^/]+$).*)",
  ],
};
