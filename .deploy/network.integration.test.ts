// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { AccountStatus, Simulator } from "@/generated/prisma/client";
import {
  activateSession,
  clearRealtimeReady,
  consumeTicket,
  getRedis,
  getLiveSession,
  listAircraft,
  markSessionReconnecting,
  markRealtimeReady,
  publishAircraft,
  updateSessionMessage,
} from "@/realtime/network-state";

import { authenticateRequest, loginUser } from "./auth";
import {
  deleteActivePlan,
  filePlan,
  saveDraft,
  updateActivePlan,
} from "./flight-plans";
import { getDatabase } from "./db";
import {
  connectNetwork,
  disconnectNetwork,
  networkConnectSchema,
} from "./network";
import { hashPassword } from "./security";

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
process.env.AVL_WS_PUBLIC_URL ??= "ws://localhost:3001";
process.env.REDIS_URL ??= "redis://localhost:6379";

const planInput = {
  callsign: "AVL1042",
  flightNumber: null,
  aircraftIcao: "A20N",
  airlineIcao: "AVL",
  registration: "TCAVL",
  wakeCategory: "M" as const,
  flightRules: "I" as const,
  typeOfFlight: "S" as const,
  numberOfAircraft: 1,
  equipmentCode: "SDE2E3FGHIRWXY",
  surveillanceCapability: "LB1",
  navigationCapabilities: null,
  performanceCategory: null,
  dataLinkCapability: null,
  adsbCapability: null,
  selcal: null,
  modeSAddress: null,
  pbnCode: "B2D2",
  departure: "LTFM",
  destination: "LTAC",
  alternate: "LTBA",
  secondaryAlternate: null,
  eobtUtc: "1200",
  estimatedEnrouteTime: "0100",
  fuelEndurance: "0230",
  personsOnBoard: 2,
  cruiseAltitudeFt: 33000,
  cruiseSpeedKts: 450,
  departureRunway: null,
  arrivalRunway: null,
  sid: null,
  star: null,
  approach: null,
  routeRemarks: "",
  route: "EKI UL615",
  remarks: "",
  advancedIcao: {},
  voiceCapability: "voice" as const,
  preferredLanguage: "English",
  simulator: "MSFS2024" as const,
  modelMatchingStatus: "ready" as const,
  networkRulesAccepted: true,
  pilotClientEligibility: "eligible" as const,
};

describe("AVLpilot network connect contract", () => {
  it("accepts explicit null metadata from released 1.1.7 clients", () => {
    const result = networkConnectSchema.parse({
      flightPlanId: "390dd3e7-bb8f-4b31-8a1a-dd1cf62e0655",
      callsign: "THY123",
      aircraftIcao: "A20N",
      simulatorAircraftIcao: null,
      simulatorAircraftTitle: null,
      simulatorAirline: null,
      liveryIdentifier: null,
      simulator: "MSFS2024",
      clientVersion: "1.1.7",
      instanceId: "d1b761e1-d4c0-4c09-a6ec-47de4038feda",
      simConnectConnected: true,
    });

    expect(result.simulatorAircraftIcao).toBeUndefined();
    expect(result.simulatorAircraftTitle).toBeUndefined();
    expect(result.simulatorAirline).toBeUndefined();
    expect(result.liveryIdentifier).toBeUndefined();
  });

  it("accepts a strict pilot-confirmed connection identity", () => {
    const result = networkConnectSchema.parse({
      flightPlanId: "390dd3e7-bb8f-4b31-8a1a-dd1cf62e0655",
      callsign: "PGT42K",
      aircraftIcao: "B38M",
      confirmedIdentity: {
        callsign: "PGT42K",
        aircraftIcao: "B38M",
        airlineIcao: "PGT",
      },
      simulator: "MSFS2024",
      clientVersion: "1.1.10",
      instanceId: "d1b761e1-d4c0-4c09-a6ec-47de4038feda",
      simConnectConnected: true,
    });

    expect(result.confirmedIdentity).toEqual({
      callsign: "PGT42K",
      aircraftIcao: "B38M",
      airlineIcao: "PGT",
    });
    expect(result.simulatorAircraftIcao).toBeUndefined();
    expect(result.simulatorAircraftTitle).toBeUndefined();
    expect(result.simulatorAirline).toBeUndefined();
    expect(result.liveryIdentifier).toBeUndefined();
  });

  it("rejects a non-ICAO confirmed airline without weakening legacy parsing", () => {
    expect(() =>
      networkConnectSchema.parse({
        flightPlanId: "390dd3e7-bb8f-4b31-8a1a-dd1cf62e0655",
        callsign: "THY123",
        aircraftIcao: "A20N",
        confirmedIdentity: {
          callsign: "THY123",
          aircraftIcao: "A20N",
          airlineIcao: "Turkish",
        },
        simulator: "MSFS2024",
        clientVersion: "1.1.10",
        instanceId: "d1b761e1-d4c0-4c09-a6ec-47de4038feda",
        simConnectConnected: true,
      }),
    ).toThrow();
  });
});

describe.skipIf(!testTargetIsSafe)(
  "PostgreSQL and Redis network integration",
  () => {
    const database = getDatabase();
    const realtimeInstanceId = "network-integration-tests";

    beforeEach(async () => {
      await (await getRedis()).flushDb();
      await markRealtimeReady(realtimeInstanceId);
      await database.auditLog.deleteMany();
      await database.rateLimitBucket.deleteMany();
      await database.user.deleteMany();
      await database.clientPolicy.upsert({
        where: { id: "avlpilot-stable" },
        create: {
          id: "avlpilot-stable",
          minimumVersion: "1.1.0",
          latestVersion: "1.1.0",
          downloadUrl:
            "https://downloads.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
        },
        update: {
          minimumVersion: "1.1.0",
          latestVersion: "1.1.0",
          downloadUrl:
            "https://downloads.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
        },
      });
    });

    async function createPilotAuth(email: string, ip: string) {
      const user = await database.user.create({
        data: {
          email,
          passwordHash: await hashPassword("Flightdeck2026!"),
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Flight Plan Pilot",
              displayName: "Flight Plan",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
        include: { profile: true },
      });
      const pilotId = `AVL${user.profile!.pilotNumber.toString().padStart(4, "0")}`;
      const login = await loginUser(
        { email, password: "Flightdeck2026!", rememberMe: false },
        "AVLPILOT",
        ip,
        "vitest",
        {
          pilotId,
          clientVersion: "1.1.0",
          instanceId: crypto.randomUUID(),
        },
      );
      const auth = await authenticateRequest(
        new Request("http://localhost/api", {
          headers: { authorization: `Bearer ${login.issued.accessToken}` },
        }),
        ["avlpilot"],
      );
      return { auth, pilotId, user };
    }

    afterAll(async () => {
      await clearRealtimeReady(realtimeInstanceId);
      await database.$disconnect();
    });

    it("replaces a pre-departure FILED plan in place, removes its draft and serializes concurrent submissions", async () => {
      const ip = "127.0.0.21";
      const { auth, pilotId, user } = await createPilotAuth(
        "replace@auth-test.invalid",
        ip,
      );
      const original = await filePlan(
        auth,
        { ...planInput, callsign: pilotId },
        ip,
      );
      await saveDraft(
        auth,
        {
          ...planInput,
          callsign: pilotId,
          aircraftIcao: "B738",
          destination: "LTAI",
        },
        ip,
      );

      const replaced = await filePlan(
        auth,
        {
          ...planInput,
          callsign: pilotId,
          aircraftIcao: "B738",
          destination: "LTAI",
        },
        ip,
      );

      expect(replaced).toMatchObject({
        id: original.id,
        reference: original.reference,
        filedAtUtc: original.filedAtUtc,
        aircraftIcao: "B738",
        destination: "LTAI",
      });
      expect(
        await database.flightPlan.count({
          where: { userId: user.id, status: "DRAFT" },
        }),
      ).toBe(0);

      const [first, second] = await Promise.all([
        filePlan(
          auth,
          { ...planInput, callsign: pilotId, destination: "LTAI" },
          ip,
        ),
        filePlan(
          auth,
          { ...planInput, callsign: pilotId, destination: "LTFJ" },
          ip,
        ),
      ]);
      expect(first.id).toBe(original.id);
      expect(second.id).toBe(original.id);
      expect(
        await database.flightPlan.count({
          where: { userId: user.id, status: "FILED" },
        }),
      ).toBe(1);

      const audit = await database.auditLog.findFirst({
        where: { event: "FLIGHT_PLAN_REPLACED", userId: user.id },
        orderBy: { createdAt: "asc" },
      });
      expect(audit?.metadata).toMatchObject({
        flightPlanId: original.id,
        reference: original.reference,
        previous: {
          callsign: pilotId,
          aircraftIcao: "A20N",
          departure: "LTFM",
          destination: "LTAC",
        },
        next: {
          callsign: pilotId,
          aircraftIcao: "B738",
          departure: "LTFM",
          destination: "LTAI",
        },
      });
    }, 30_000);

    it("replaces a departed FILED plan without leaving the old flight in history", async () => {
      const ip = "127.0.0.22";
      const { auth, pilotId, user } = await createPilotAuth(
        "departed@auth-test.invalid",
        ip,
      );
      const original = await filePlan(
        auth,
        { ...planInput, callsign: pilotId },
        ip,
      );
      await database.flightPlan.update({
        where: { id: original.id },
        data: { departedAt: new Date() },
      });
      await database.networkSessionRecord.create({
        data: {
          id: crypto.randomUUID(),
          userId: user.id,
          flightPlanId: original.id,
          callsign: pilotId,
          aircraftIcao: "A20N",
          simulator: "MSFS2024",
          clientVersion: "1.2.1",
          clientInstanceHash: "a".repeat(64),
          startedAt: new Date(Date.now() - 60_000),
          endedAt: new Date(),
          endReason: "client_disconnect",
          durationSeconds: 60,
          distanceNm: 4,
        },
      });

      const replacement = await filePlan(
        auth,
        { ...planInput, callsign: pilotId, destination: "LTAI" },
        ip,
      );
      expect(replacement).toMatchObject({
        id: original.id,
        reference: original.reference,
        destination: "LTAI",
        status: "filed",
      });
      expect(
        await database.flightPlan.findUnique({
          where: { id: original.id },
          select: {
            departedAt: true,
            arrivedAt: true,
            cancelledAt: true,
            completedAt: true,
          },
        }),
      ).toEqual({
        departedAt: null,
        arrivedAt: null,
        cancelledAt: null,
        completedAt: null,
      });
      expect(
        await database.networkSessionRecord.count({
          where: { flightPlanId: original.id },
        }),
      ).toBe(0);
      expect(
        await database.flightPlan.count({
          where: { userId: user.id, status: { not: "DRAFT" } },
        }),
      ).toBe(1);
    }, 30_000);

    it("deletes an active plan and its old activity instead of creating a cancelled history row", async () => {
      const ip = "127.0.0.23";
      const { auth, pilotId, user } = await createPilotAuth(
        "delete-plan@auth-test.invalid",
        ip,
      );
      const plan = await filePlan(
        auth,
        { ...planInput, callsign: pilotId },
        ip,
      );
      await database.networkSessionRecord.create({
        data: {
          id: crypto.randomUUID(),
          userId: user.id,
          flightPlanId: plan.id,
          callsign: pilotId,
          aircraftIcao: "A20N",
          simulator: "MSFS2024",
          clientVersion: "1.2.1",
          clientInstanceHash: "b".repeat(64),
          startedAt: new Date(Date.now() - 60_000),
          endedAt: new Date(),
          endReason: "client_disconnect",
          durationSeconds: 60,
        },
      });

      await deleteActivePlan(auth, plan.id, ip);

      expect(
        await database.flightPlan.findUnique({ where: { id: plan.id } }),
      ).toBeNull();
      expect(
        await database.networkSessionRecord.count({
          where: { flightPlanId: plan.id },
        }),
      ).toBe(0);
      expect(
        await database.auditLog.findFirst({
          where: {
            event: "FLIGHT_PLAN_DELETED",
            userId: user.id,
          },
        }),
      ).not.toBeNull();
    }, 30_000);

    it("files a real plan, consumes a one-time ticket and persists disconnect exactly once", async () => {
      const user = await database.user.create({
        data: {
          email: "network@auth-test.invalid",
          passwordHash: await hashPassword("Flightdeck2026!"),
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          rulesAcceptedAt: new Date(),
          profile: {
            create: {
              realName: "Network Pilot",
              displayName: "Network",
              countryCode: "TR",
              preferredSimulator: Simulator.MSFS_2024,
            },
          },
        },
        include: { profile: true },
      });
      const pilotId = `AVL${user.profile!.pilotNumber.toString().padStart(4, "0")}`;
      const instanceId = "390dd3e7-bb8f-4b31-8a1a-dd1cf62e0655";
      const login = await loginUser(
        { email: user.email, password: "Flightdeck2026!", rememberMe: false },
        "AVLPILOT",
        "127.0.0.20",
        "vitest",
        { pilotId, clientVersion: "1.1.0", instanceId },
      );
      const auth = await authenticateRequest(
        new Request("http://localhost/api", {
          headers: { authorization: `Bearer ${login.issued.accessToken}` },
        }),
        ["avlpilot"],
      );
      const plan = await filePlan(
        auth,
        { ...planInput, callsign: pilotId },
        "127.0.0.20",
      );
      const connected = await connectNetwork(
        auth,
        {
          flightPlanId: plan.id,
          callsign: plan.callsign,
          aircraftIcao: plan.aircraftIcao,
          simulatorAircraftIcao: "B38M",
          simulatorAircraftTitle: "PMDG 737 MAX 8 House",
          simulatorAirline: "BAD",
          liveryIdentifier: "PMDG 737 MAX 8 House",
          simulator: "MSFS2024",
          clientVersion: "1.1.0",
          instanceId,
          simConnectConnected: true,
        },
        "127.0.0.20",
      );

      expect(await consumeTicket(connected.ticket)).toMatchObject({
        role: "network",
        sessionId: connected.networkSessionId,
      });
      expect(await consumeTicket(connected.ticket)).toBeNull();
      const live = await activateSession(connected.networkSessionId);
      expect(live?.phase).toBe("connected");
      if (!live) throw new Error("Expected a live network session.");
      expect(live.aircraftIcao).toBe("B38M");
      expect(live.airlineIcao).toBe("AVL");
      expect(live.liveryIdentifier).toBe("PMDG 737 MAX 8 House");
      const updated = await updateSessionMessage(live, 1, {
        position: {
          sourceMonotonicMs: 12_345.5,
          latitude: 41.275,
          longitude: 28.751,
          altitudeFeet: 1000,
          groundSpeedKts: 150,
          trueAirspeedKts: 160,
          headingDeg: 90,
          pitchDeg: 1,
          bankDeg: 0,
          verticalSpeedFpm: 500,
          onGround: false,
        },
      });
      await publishAircraft(updated);
      const redis = await getRedis();
      const storedSession = await redis.get(
        `avl:network:session:${connected.networkSessionId}`,
      );
      const storedAircraft = await redis.get(
        `avl:network:aircraft:v2:${connected.networkSessionId}`,
      );
      expect(storedSession).not.toContain("positionHistory");
      expect(storedAircraft).not.toContain("positionHistory");
      expect(
        await redis.get(`avl:network:history:v1:${connected.networkSessionId}`),
      ).toContain("41.275");
      expect((await listAircraft())[0]?.positionHistory).toHaveLength(1);
      expect((await listAircraft())[0]?.position.sourceMonotonicMs).toBe(
        12_345.5,
      );
      expect(
        (await listAircraft({ includeHistory: false }))[0],
      ).not.toHaveProperty("positionHistory");
      const reconnecting = await markSessionReconnecting(
        connected.networkSessionId,
        updated.lastHeartbeatAt,
      );
      expect(reconnecting?.phase).toBe("reconnecting");
      expect(await listAircraft()).toHaveLength(0);
      expect(
        await markSessionReconnecting(
          connected.networkSessionId,
          updated.lastHeartbeatAt,
        ),
      ).toBeNull();
      const recovered = await connectNetwork(
        auth,
        {
          flightPlanId: plan.id,
          callsign: plan.callsign,
          aircraftIcao: plan.aircraftIcao,
          simulatorAircraftIcao: "B38M",
          simulatorAircraftTitle: "PMDG 737 MAX 8 House",
          simulatorAirline: "BAD",
          liveryIdentifier: "PMDG 737 MAX 8 House",
          simulator: "MSFS2024",
          clientVersion: "1.1.0",
          instanceId,
          simConnectConnected: true,
        },
        "127.0.0.20",
      );
      expect(recovered.networkSessionId).toBe(connected.networkSessionId);
      expect(await consumeTicket(recovered.ticket)).toMatchObject({
        role: "network",
        sessionId: connected.networkSessionId,
        authSessionId: auth.session.id,
      });
      expect(await getLiveSession(connected.networkSessionId)).toMatchObject({
        phase: "reconnecting",
        lastSequence: 0,
        lastPositionSequence: 0,
      });
      const resumed = await activateSession(connected.networkSessionId);
      expect(resumed?.phase).toBe("connected");
      if (!resumed) throw new Error("Expected the session to resume.");
      await publishAircraft(resumed);
      expect(await listAircraft()).toHaveLength(1);
      await expect(
        updateActivePlan(
          auth,
          plan.id,
          { ...planInput, callsign: pilotId },
          "127.0.0.20",
        ),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        filePlan(
          auth,
          { ...planInput, callsign: pilotId, destination: "LTAI" },
          "127.0.0.20",
        ),
      ).rejects.toMatchObject({ status: 409, title: "Flight in progress" });

      await disconnectNetwork(
        auth,
        connected.networkSessionId,
        "integration-test",
        "127.0.0.20",
      );
      await disconnectNetwork(
        auth,
        connected.networkSessionId,
        "integration-test",
        "127.0.0.20",
      );
      expect(await getLiveSession(connected.networkSessionId)).toBeNull();
      expect(
        await database.flightPlan.findUnique({
          where: { id: plan.id },
          select: { status: true, cancelledAt: true },
        }),
      ).toEqual({ status: "FILED", cancelledAt: null });
      expect(
        await database.networkSessionRecord.findUnique({
          where: { id: connected.networkSessionId },
          select: {
            actualAircraftIcao: true,
            airlineIcao: true,
            livery: true,
            distanceNm: true,
          },
        }),
      ).toMatchObject({
        actualAircraftIcao: "B38M",
        airlineIcao: plan.airlineIcao,
        distanceNm: expect.any(Number),
      });
      const auditText = JSON.stringify(
        await database.auditLog.findMany(),
        (_key, value: unknown) =>
          typeof value === "bigint" ? value.toString() : value,
      );
      expect(auditText).not.toContain(connected.ticket);
      expect(auditText).not.toContain("41.275");
    }, 30_000);
  },
);
