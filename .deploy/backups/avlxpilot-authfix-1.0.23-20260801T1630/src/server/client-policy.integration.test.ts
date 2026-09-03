// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as getClientVersion } from "@/app/api/client/version/route";
import { PublicationStatus } from "@/generated/prisma/client";

import {
  readPublicClientVersion,
  requireAvlPilotHttpClient,
  requireAvlPilotRefreshClient,
} from "./client-policy";
import { getDatabase } from "./db";
import { closeServerRedis, getServerRedis } from "./redis-client";
import { hashSecret } from "./security";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const testTargetIsSafe = Boolean(
  testDatabaseUrl && /(?:test|schema=auth_test)/i.test(testDatabaseUrl),
);
process.env.DATABASE_URL =
  testDatabaseUrl ?? "postgresql://test:test@localhost:5432/avl_network_test";
process.env.AUTH_ACCESS_TOKEN_SECRET ??=
  "integration-access-secret-with-at-least-32-characters";
process.env.AUTH_TOKEN_HASH_SECRET ??=
  "integration-token-hash-secret-with-32-characters";
process.env.NETWORK_TICKET_HASH_SECRET ??=
  "integration-network-ticket-secret-with-32-characters";
process.env.AUTH_ISSUER ??= "avl-network-integration";
process.env.APP_URL ??= "http://localhost:3000";
process.env.MAIL_TRANSPORT ??= "development";
process.env.AVL_WS_PUBLIC_URL ??= "ws://localhost:3001";
process.env.AVL_ALLOWED_ORIGINS ??= "http://localhost:3000";

const downloadUrl =
  "https://downloads.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe";
const request = (version?: string) =>
  new Request("http://localhost:3000/api/v1/avlpilot/flight-plans/active", {
    headers: version ? { "X-AVL-Client-Version": version } : {},
  });

describe.skipIf(!testTargetIsSafe)("AVLpilot client policy integration", () => {
  const database = getDatabase();

  beforeEach(async () => {
    vi.unstubAllEnvs();
    await (await getServerRedis()).flushDb();
    await database.clientRelease.deleteMany();
    await database.auditLog.deleteMany();
    await database.rateLimitBucket.deleteMany();
    await database.clientPolicy.upsert({
      where: { id: "avlpilot-stable" },
      create: {
        id: "avlpilot-stable",
        minimumVersion: "1.1.0",
        latestVersion: "1.1.0",
        downloadUrl,
      },
      update: {
        minimumVersion: "1.1.0",
        latestVersion: "1.1.0",
        downloadUrl,
      },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await closeServerRedis();
    await database.$disconnect();
  });

  it("accepts current and newer headers", async () => {
    await expect(
      requireAvlPilotHttpClient(request("1.1.0")),
    ).resolves.toMatchObject({ minimumVersion: "1.1.0" });
    await expect(
      requireAvlPilotHttpClient(request("1.2.0")),
    ).resolves.toMatchObject({ latestVersion: "1.1.0" });
  });

  it("allows an old client to rotate its session before a mandatory update", async () => {
    await expect(
      requireAvlPilotRefreshClient(request("1.0.9"), "1.0.9"),
    ).resolves.toMatchObject({ minimumVersion: "1.1.0" });
  });

  it("rejects old, malformed, missing production, and mismatched versions", async () => {
    await expect(
      requireAvlPilotHttpClient(request("1.0.9")),
    ).rejects.toMatchObject({
      status: 426,
      extensions: {
        code: "CLIENT_UPDATE_REQUIRED",
        minimumVersion: "1.1.0",
        latestVersion: "1.1.0",
        downloadUrl,
      },
    });
    await expect(
      requireAvlPilotHttpClient(request("latest")),
    ).rejects.toMatchObject({
      status: 400,
      extensions: { code: "INVALID_CLIENT_VERSION" },
    });
    vi.stubEnv("NODE_ENV", "production");
    await expect(requireAvlPilotHttpClient(request())).rejects.toMatchObject({
      status: 426,
      extensions: { code: "CLIENT_UPDATE_REQUIRED" },
    });
    await expect(
      requireAvlPilotHttpClient(request("1.1.0"), "1.1.1"),
    ).rejects.toMatchObject({
      status: 400,
      extensions: { code: "CLIENT_VERSION_MISMATCH" },
    });
  });

  it("returns the unauthenticated version response with published release notes", async () => {
    await database.clientRelease.create({
      data: {
        version: "1.1.0",
        minimumSupportedVersion: "1.1.0",
        status: PublicationStatus.PUBLISHED,
        downloadUrl,
        changelog: ["Adds mandatory version enforcement."],
        requirements: [],
        installationSteps: [],
        publishedAt: new Date(),
      },
    });
    await expect(readPublicClientVersion()).resolves.toEqual({
      latestVersion: "1.1.0",
      minimumVersion: "1.1.0",
      mandatory: true,
      downloadUrl,
      releaseNotes: ["Adds mandatory version enforcement."],
    });

    const response = await getClientVersion(
      new Request("http://localhost:3000/api/client/version", {
        headers: { "x-forwarded-for": "192.0.2.60" },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      latestVersion: "1.1.0",
      mandatory: true,
    });
  });

  it("rate-limits version checks with Retry-After", async () => {
    const ip = "192.0.2.61";
    const key = `avl:rate-limit:v2:${hashSecret(`client-version:ip:${ip}`)}`;
    const redis = await getServerRedis();
    await redis.hSet(key, {
      tokens: "0",
      updatedAt: Date.now().toString(),
    });
    await redis.pExpire(key, 30 * 60 * 1000);
    const response = await getClientVersion(
      new Request("http://localhost:3000/api/client/version", {
        headers: { "x-forwarded-for": ip },
      }),
    );
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
