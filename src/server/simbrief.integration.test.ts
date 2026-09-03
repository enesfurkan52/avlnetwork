// @vitest-environment node

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { AccountStatus, Simulator } from "@/generated/prisma/client";

import { loginUser, type AuthenticatedRequest } from "./auth";
import { getDatabase } from "./db";
import { closeServerRedis, getServerRedis } from "./redis-client";
import { hashPassword } from "./security";
import { forgetSimBriefIdentifier, importLatestSimBriefPlan } from "./simbrief";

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
process.env.AUTH_ISSUER ??= "avl-network-integration";
process.env.APP_URL ??= "http://localhost:3000";
process.env.MAIL_TRANSPORT ??= "development";

const upstreamFixture = {
  general: {
    icao_airline: "AVL",
    flight_number: "1042",
    route: "TUDBU UL333 RIDAR",
    initial_altitude: "36000",
  },
  origin: { icao_code: "LTFM" },
  destination: { icao_code: "EDDF" },
  aircraft: { icaocode: "A21N", cruise_tas: "455" },
  atc: { callsign: "AVL1042" },
};

describe.skipIf(!testTargetIsSafe)("PostgreSQL SimBrief integration", () => {
  const database = getDatabase();
  let auth: AuthenticatedRequest;

  beforeAll(async () => {
    await database.user.deleteMany({
      where: { email: "simbrief@integration-test.invalid" },
    });
    const user = await database.user.create({
      data: {
        email: "simbrief@integration-test.invalid",
        passwordHash: await hashPassword("Flightdeck2026!"),
        status: AccountStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        rulesAcceptedAt: new Date(),
        profile: {
          create: {
            realName: "SimBrief Pilot",
            displayName: "SimBrief",
            countryCode: "TR",
            preferredSimulator: Simulator.MSFS_2024,
          },
        },
      },
    });
    const login = await loginUser(
      {
        email: user.email,
        password: "Flightdeck2026!",
        rememberMe: false,
      },
      "WEB",
      "127.0.1.1",
      "vitest",
    );
    auth = {
      session: login.issued.session,
      user: login.issued.session.user,
      source: "cookie",
    };
  });

  beforeEach(async () => {
    await (await getServerRedis()).flushDb();
    await database.rateLimitBucket.deleteMany({
      where: { scope: { startsWith: "simbrief:" } },
    });
    await database.auditLog.deleteMany({ where: { userId: auth.user.id } });
    await database.pilotProfile.update({
      where: { userId: auth.user.id },
      data: { simBriefIdentifier: null },
    });
  });

  afterAll(async () => {
    await database.user.deleteMany({
      where: { email: "simbrief@integration-test.invalid" },
    });
    await database.rateLimitBucket.deleteMany({
      where: { scope: { startsWith: "simbrief:" } },
    });
    await closeServerRedis();
    await database.$disconnect();
  });

  it("uses the fixed JSON v2 alias endpoint and persists only the identifier", async () => {
    let requestedUrl: URL | null = null;
    const fetcher: typeof fetch = async (input) => {
      requestedUrl = new URL(String(input));
      return Response.json(upstreamFixture, { status: 200 });
    };
    const result = await importLatestSimBriefPlan(
      auth,
      "Alias With Space",
      "127.0.1.2",
      fetcher,
    );

    expect(requestedUrl).not.toBeNull();
    expect(requestedUrl!.origin).toBe("https://www.simbrief.com");
    expect(requestedUrl!.searchParams.get("username")).toBe("Alias With Space");
    expect(requestedUrl!.searchParams.get("userid")).toBeNull();
    expect(requestedUrl!.searchParams.get("json")).toBe("v2");
    expect(result.values.route).toBe("TUDBU UL333 RIDAR");
    expect(
      (
        await database.pilotProfile.findUniqueOrThrow({
          where: { userId: auth.user.id },
        })
      ).simBriefIdentifier,
    ).toBe("Alias With Space");

    const audit = await database.auditLog.findFirstOrThrow({
      where: { userId: auth.user.id, event: "SIMBRIEF_IMPORT_SUCCEEDED" },
    });
    expect(JSON.stringify(audit.metadata)).not.toContain("Alias With Space");
    expect(JSON.stringify(audit.metadata)).not.toContain("TUDBU");
  });

  it("selects userid for a 1-7 digit Pilot ID and can forget it", async () => {
    let requestedUrl: URL | null = null;
    const fetcher: typeof fetch = async (input) => {
      requestedUrl = new URL(String(input));
      return Response.json(upstreamFixture);
    };
    await importLatestSimBriefPlan(auth, "1042", "127.0.1.3", fetcher);
    expect(requestedUrl).not.toBeNull();
    expect(requestedUrl!.searchParams.get("userid")).toBe("1042");
    expect(requestedUrl!.searchParams.get("username")).toBeNull();

    await forgetSimBriefIdentifier(auth, "127.0.1.3");
    expect(
      (
        await database.pilotProfile.findUniqueOrThrow({
          where: { userId: auth.user.id },
        })
      ).simBriefIdentifier,
    ).toBeNull();
  });

  it("maps upstream not-found, malformed, and timeout failures safely", async () => {
    await expect(
      importLatestSimBriefPlan(
        auth,
        "missing",
        "127.0.1.4",
        vi.fn(
          async () => new Response("not found", { status: 400 }),
        ) as typeof fetch,
      ),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      importLatestSimBriefPlan(
        auth,
        "malformed",
        "127.0.1.4",
        vi.fn(async () => Response.json({ unexpected: true })) as typeof fetch,
      ),
    ).rejects.toMatchObject({ status: 502 });
    await expect(
      importLatestSimBriefPlan(
        auth,
        "timeout",
        "127.0.1.4",
        vi.fn(async () => {
          throw new DOMException("timed out", "TimeoutError");
        }) as typeof fetch,
      ),
    ).rejects.toMatchObject({ status: 504 });
  });

  it("returns 429 after ten user imports in fifteen minutes", async () => {
    const fetcher = vi.fn(async () => Response.json(upstreamFixture));
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await importLatestSimBriefPlan(
        auth,
        "rate-test",
        `127.0.2.${attempt}`,
        fetcher as typeof fetch,
      );
    }
    await expect(
      importLatestSimBriefPlan(
        auth,
        "rate-test",
        "127.0.2.11",
        fetcher as typeof fetch,
      ),
    ).rejects.toMatchObject({ status: 429 });
    expect(fetcher).toHaveBeenCalledTimes(10);
  });
});
