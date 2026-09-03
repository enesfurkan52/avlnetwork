// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./active-flight-plan-invalidation", () => ({
  invalidateActiveFlightPlanCache: vi.fn().mockResolvedValue(undefined),
}));

import type { PrismaClient } from "@/generated/prisma/client";
import type { LiveNetworkSession } from "@/realtime/network-state";

import { airportPosition } from "./airport-directory";
import { invalidateActiveFlightPlanCache } from "./active-flight-plan-invalidation";
import {
  applyFlightLifecycle,
  finalizeFlightLifecycle,
} from "./flight-lifecycle";

const updateMany = vi.fn();
const database = {
  flightPlan: { updateMany },
} as unknown as PrismaClient;

function session(
  overrides: Partial<LiveNetworkSession> = {},
): LiveNetworkSession {
  return {
    id: "network-session",
    userId: "user",
    authSessionId: "auth-session",
    pilotId: "AVL1001",
    displayName: "Pilot",
    flightPlanId: "flight-plan",
    callsign: "THY1",
    aircraftIcao: "A320",
    airlineIcao: "THY",
    liveryIdentifier: "THY",
    registration: "TC-AVL",
    departure: "LTFM",
    destination: "EDDF",
    alternate: "EDDK",
    route: "DCT",
    simulator: "MSFS_2024",
    clientVersion: "1.1.8",
    clientInstanceHash: "instance",
    startedAt: "2026-07-25T10:00:00.000Z",
    lastHeartbeatAt: "2026-07-25T11:00:00.000Z",
    lastSequence: 10,
    lastPositionSequence: 10,
    lastPositionSourceTimestamp: "2026-07-25T11:00:00.000Z",
    lastPositionServerReceivedAtUtc: "2026-07-25T11:00:00.000Z",
    distanceNm: 420,
    lastPosition: null,
    positionHistory: [],
    airborneCandidateAt: "2026-07-25T10:05:00.000Z",
    departedAt: "2026-07-25T10:05:15.000Z",
    landingCandidateAt: null,
    landedAt: null,
    aircraftState: null,
    radioState: null,
    phase: "connected",
    ...overrides,
  };
}

describe("automatic flight lifecycle", () => {
  beforeEach(() => {
    updateMany.mockReset();
    updateMany.mockResolvedValue({ count: 1 });
    vi.mocked(invalidateActiveFlightPlanCache).mockClear();
  });

  it("records a stable departure once", async () => {
    const previous = session({ departedAt: null });
    const current = session();

    await applyFlightLifecycle(database, previous, current);

    expect(updateMany).toHaveBeenCalledOnce();
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { departedAt: new Date(current.departedAt!) },
      }),
    );
    expect(invalidateActiveFlightPlanCache).toHaveBeenCalledWith("user");
  });

  it("completes a flight after a stable landing near destination", async () => {
    const destination = airportPosition("EDDF");
    expect(destination).not.toBeNull();
    const previous = session({ landedAt: null });
    const current = session({
      landedAt: "2026-07-25T11:05:15.000Z",
      lastPosition: {
        latitude: destination!.latitude,
        longitude: destination!.longitude,
        altitudeFeet: 360,
        groundSpeedKts: 5,
        trueAirspeedKts: 0,
        headingDeg: 250,
        pitchDeg: 0,
        bankDeg: 0,
        verticalSpeedFpm: 0,
        onGround: true,
      },
    });

    await applyFlightLifecycle(database, previous, current);

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: current.flightPlanId,
          status: "FILED",
        },
        data: expect.objectContaining({
          status: "COMPLETED",
          departedAt: new Date(current.departedAt!),
          completedAt: new Date(current.landedAt!),
          divertedAt: null,
        }),
      }),
    );
  });

  it("repairs a missed departure database transition while completing landing", async () => {
    const destination = airportPosition("EDDF")!;
    const previous = session({ landedAt: null });
    const current = session({
      landedAt: "2026-07-25T11:05:15.000Z",
      lastPosition: {
        latitude: destination.latitude,
        longitude: destination.longitude,
        altitudeFeet: 360,
        groundSpeedKts: 5,
        trueAirspeedKts: 0,
        headingDeg: 250,
        pitchDeg: 0,
        bankDeg: 0,
        verticalSpeedFpm: 0,
        onGround: true,
      },
    });

    await applyFlightLifecycle(database, previous, current);

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "flight-plan", status: "FILED" },
        data: expect.objectContaining({
          status: "COMPLETED",
          departedAt: new Date(current.departedAt!),
        }),
      }),
    );
  });

  it("marks a stable landing at another airport as diverted", async () => {
    const alternate = airportPosition("EDDK");
    expect(alternate).not.toBeNull();
    const current = session({
      landedAt: "2026-07-25T11:05:15.000Z",
      lastPosition: {
        latitude: alternate!.latitude,
        longitude: alternate!.longitude,
        altitudeFeet: 300,
        groundSpeedKts: 4,
        trueAirspeedKts: 0,
        headingDeg: 130,
        pitchDeg: 0,
        bankDeg: 0,
        verticalSpeedFpm: 0,
        onGround: true,
      },
    });

    await applyFlightLifecycle(database, session({ landedAt: null }), current);

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "DIVERTED",
          completedAt: null,
          divertedAt: new Date(current.landedAt!),
        }),
      }),
    );
  });

  it("cancels only an intentional pre-departure disconnect", async () => {
    const preflight = session({ departedAt: null });

    await finalizeFlightLifecycle(database, preflight, "client-disconnect");
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "CANCELLED" }),
      }),
    );

    updateMany.mockClear();
    await finalizeFlightLifecycle(database, preflight, "socket-timeout");
    await finalizeFlightLifecycle(database, session(), "client-disconnect");
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("retries an idempotent landing transition while ending the session", async () => {
    const destination = airportPosition("EDDF")!;
    const landed = session({
      landedAt: "2026-07-25T11:05:15.000Z",
      lastPosition: {
        latitude: destination.latitude,
        longitude: destination.longitude,
        altitudeFeet: 360,
        groundSpeedKts: 4,
        trueAirspeedKts: 0,
        headingDeg: 250,
        pitchDeg: 0,
        bankDeg: 0,
        verticalSpeedFpm: 0,
        onGround: true,
      },
    });

    await finalizeFlightLifecycle(database, landed, "client-disconnect");

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "COMPLETED" }),
      }),
    );
  });

  it("completes touchdown when disconnect happens before landing dwell elapses", async () => {
    const destination = airportPosition("EDDF")!;
    const touchdownAt = "2026-07-25T11:05:02.000Z";
    const touchdown = session({
      landedAt: null,
      landingCandidateAt: "2026-07-25T11:05:01.900Z",
      lastPositionServerReceivedAtUtc: touchdownAt,
      lastPosition: {
        latitude: destination.latitude,
        longitude: destination.longitude,
        altitudeFeet: 360,
        altitudeAglFeet: 2,
        groundSpeedKts: 28,
        trueAirspeedKts: 0,
        headingDeg: 250,
        pitchDeg: 0,
        bankDeg: 0,
        verticalSpeedFpm: 0,
        onGround: true,
      },
    });

    await finalizeFlightLifecycle(database, touchdown, "pilot-disconnect");

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "COMPLETED",
          completedAt: new Date(touchdownAt),
        }),
      }),
    );
  });

  it("does not complete a high-AGL on-ground glitch during disconnect", async () => {
    const destination = airportPosition("EDDF")!;
    const approach = session({
      landedAt: null,
      lastPosition: {
        latitude: destination.latitude,
        longitude: destination.longitude,
        altitudeFeet: 1_200,
        altitudeAglFeet: 800,
        groundSpeedKts: 40,
        trueAirspeedKts: 130,
        headingDeg: 250,
        pitchDeg: 0,
        bankDeg: 0,
        verticalSpeedFpm: -700,
        onGround: true,
      },
    });

    await finalizeFlightLifecycle(database, approach, "pilot-disconnect");

    expect(updateMany).not.toHaveBeenCalled();
  });

  it("is idempotent when the landing was already processed", async () => {
    const landedAt = "2026-07-25T11:05:15.000Z";
    const landed = session({ landedAt });

    await applyFlightLifecycle(database, landed, landed);

    expect(updateMany).not.toHaveBeenCalled();
  });
});
