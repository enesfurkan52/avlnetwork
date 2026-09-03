import "server-only";

import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import type { ZodType } from "zod";

import type { ProblemDetails } from "@/contracts";
import { recordOperationalMetric } from "@/operations/metric-buffer";

import { normalizeTransportClientIp } from "./client-ip";
import { getServerEnvironment } from "./env";
import {
  isInfrastructureUnavailable,
  safeServerError,
} from "./infrastructure-errors";

const MAX_JSON_BODY_BYTES = 16 * 1024;

export class HttpProblem extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    readonly detail: string,
    readonly errors?: Readonly<Record<string, readonly string[]>>,
    readonly headers?: Readonly<Record<string, string>>,
    readonly extensions?: Readonly<Record<string, unknown>>,
  ) {
    super(detail);
    this.name = "HttpProblem";
  }
}

export async function parseJson<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<T> {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0];
  if (contentType !== "application/json") {
    throw new HttpProblem(
      415,
      "Unsupported media type",
      "Send an application/json request body.",
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_JSON_BODY_BYTES) {
    throw new HttpProblem(
      413,
      "Request too large",
      "The request body exceeds 16 KiB.",
    );
  }

  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > MAX_JSON_BODY_BYTES) {
    throw new HttpProblem(
      413,
      "Request too large",
      "The request body exceeds 16 KiB.",
    );
  }

  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new HttpProblem(
      400,
      "Invalid JSON",
      "The request body is not valid JSON.",
    );
  }

  const result = schema.safeParse(value);
  if (!result.success) {
    const errors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? "request");
      (errors[field] ??= []).push(issue.message);
    }
    throw new HttpProblem(
      400,
      "Validation failed",
      "Review the highlighted request fields.",
      errors,
    );
  }
  return result.data;
}

export function requireSameOrigin(request: Request): void {
  const expected = new URL(getServerEnvironment().appUrl).origin;
  const origin = request.headers.get("origin");
  if (origin !== expected) {
    throw new HttpProblem(
      403,
      "Origin rejected",
      "This request did not originate from AVL Network.",
    );
  }
}

export function requestIp(request: Request): string {
  const trusted = normalizeTransportClientIp(
    request.headers.get("x-avl-client-ip"),
  );
  if (getServerEnvironment().nodeEnv === "production")
    return trusted ?? "unknown";
  for (const candidate of [
    trusted,
    request.headers.get("x-forwarded-for"),
    request.headers.get("x-real-ip"),
  ]) {
    const normalized = normalizeTransportClientIp(candidate);
    if (normalized) return normalized;
  }
  return "unknown";
}

export function noStoreJson<T>(value: T, init?: ResponseInit): NextResponse<T> {
  const response = NextResponse.json(value, init);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function publicJson<T>(value: T, init?: ResponseInit): NextResponse<T> {
  const response = NextResponse.json(value, init);
  response.headers.set(
    "Cache-Control",
    "public, s-maxage=60, stale-while-revalidate=300",
  );
  return response;
}

export function emptyResponse(status = 204): NextResponse {
  return new NextResponse(null, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function problemResponse(
  error: unknown,
  request: Request,
): NextResponse<ProblemDetails> {
  const traceId = randomUUID();
  if (error instanceof HttpProblem) {
    return NextResponse.json(
      {
        type: "https://avlnetwork.com/problems/authentication",
        title: error.title,
        status: error.status,
        detail: error.detail,
        instance: new URL(request.url).pathname,
        traceId,
        ...(error.errors ? { errors: error.errors } : {}),
        ...(error.extensions ? { extensions: error.extensions } : {}),
      },
      {
        status: error.status,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/problem+json",
          ...error.headers,
        },
      },
    );
  }

  if (isInfrastructureUnavailable(error)) {
    console.error("API dependency unavailable", {
      error: safeServerError(error),
      traceId,
    });
    return NextResponse.json(
      {
        type: "https://avlnetwork.com/problems/service-unavailable",
        title: "Authentication service unavailable",
        status: 503,
        detail:
          "The authentication service is temporarily unavailable. Try again shortly.",
        instance: new URL(request.url).pathname,
        traceId,
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/problem+json",
          "Retry-After": "30",
        },
      },
    );
  }

  console.error("Unhandled API error", {
    error: safeServerError(error),
    traceId,
  });
  return NextResponse.json(
    {
      type: "https://avlnetwork.com/problems/internal-error",
      title: "Unexpected server error",
      status: 500,
      detail: "The request could not be completed.",
      instance: new URL(request.url).pathname,
      traceId,
    },
    {
      status: 500,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/problem+json",
      },
    },
  );
}

export async function route(
  request: Request,
  handler: () => Promise<Response>,
): Promise<Response> {
  const startedAt = performance.now();
  let response: Response;
  try {
    response = await handler();
  } catch (error) {
    response = problemResponse(error, request);
  }
  const pathname = new URL(request.url).pathname
    .split("/")
    .map((segment) =>
      /^[0-9a-f-]{32,36}$/i.test(segment) || segment.length > 40
        ? ":id"
        : segment,
    )
    .join("/");
  recordOperationalMetric(
    "app",
    "api.duration_ms",
    performance.now() - startedAt,
    {
      method: request.method,
      route: pathname,
      status: `${Math.floor(response.status / 100)}xx`,
    },
  );
  return response;
}
