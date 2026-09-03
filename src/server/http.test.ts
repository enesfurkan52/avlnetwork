// @vitest-environment node

import { describe, expect, it, vi } from "vitest";

import { ServerConfigurationError } from "./infrastructure-errors";
import { problemResponse } from "./http";

describe("API problem responses", () => {
  it("maps invalid server configuration to a safe RFC 7807 response", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const response = problemResponse(
      new ServerConfigurationError(
        "Invalid server environment fields: tokenHashSecret.",
      ),
      new Request("http://localhost:3000/api/v1/auth/register"),
    );

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("30");
    await expect(response.json()).resolves.toMatchObject({
      type: "https://avlnetwork.com/problems/service-unavailable",
      title: "Authentication service unavailable",
      status: 503,
      detail:
        "The authentication service is temporarily unavailable. Try again shortly.",
      instance: "/api/v1/auth/register",
    });
    expect(consoleError).toHaveBeenCalledOnce();
  });

  it.each([
    { code: "ECONNREFUSED", message: "connect failed" },
    { cause: { kind: "DatabaseNotReachable" }, message: "query failed" },
    {
      message: "initialization failed",
      name: "PrismaClientInitializationError",
    },
  ])("maps database connectivity failures to 503", async (error) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = problemResponse(
      error,
      new Request("http://localhost:3000/api/v1/auth/register"),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ status: 503 });
  });

  it("redacts credentials before an unexpected error is logged", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    problemResponse(
      new Error(
        "Could not open postgresql://pilot:super-secret@localhost:5432/avl",
      ),
      new Request("http://localhost:3000/api/v1/auth/register"),
    );

    expect(consoleError).toHaveBeenCalledWith(
      "Unhandled API error",
      expect.objectContaining({
        error: expect.objectContaining({
          message:
            "Could not open postgresql://pilot:[REDACTED]@localhost:5432/avl",
        }),
      }),
    );
  });
});
