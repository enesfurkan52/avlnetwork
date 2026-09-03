// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

import { FlightPlanStatus, Simulator } from "@/generated/prisma/client";

const mocks = vi.hoisted(() => ({
  findFlights: vi.fn(),
  findUser: vi.fn(),
  getStatistics: vi.fn(),
}));

vi.mock("./db", () => ({
  getDatabase: () => ({
    flightPlan: { findMany: mocks.findFlights },
    user: { findFirst: mocks.findUser },
  }),
}));

vi.mock("./flight-plans", () => ({
  getPilotStatisticsForUserId: mocks.getStatistics,
}));

import {
  getPublicPilotProfile,
  parsePublicPilotNumber,
} from "./public-pilot-profile";

const publicUser = {
  id: "target-user",
  preference: {
    profileDiscoverable: true,
    showFlightHistory: true,
    showFlightStatistics: true,
  },
  profile: {
    avatarUrl: null,
    bio: "Public pilot bio",
    displayName: "Visible Pilot",
    joinedAt: new Date("2026-01-01T00:00:00.000Z"),
    pilotNumber: 1004,
    preferredSimulator: Simulator.MSFS_2024,
  },
};

const statistics = {
  totalFlights: 1,
  completedFlights: 1,
  totalHours: 2,
  totalDistanceNm: 700,
  completionRate: 100,
  averageFlightMinutes: 120,
  longestFlightNm: 700,
  monthlyActivity: [],
  favoriteAircraft: [],
  favoriteAirlines: [],
  favoriteAirports: [],
  updatedAtUtc: "2026-07-29T00:00:00.000Z",
};

describe("public pilot profile security boundary", () => {
  beforeEach(() => {
    mocks.findUser.mockResolvedValue(publicUser);
    mocks.getStatistics.mockResolvedValue(statistics);
    mocks.findFlights.mockResolvedValue([
      {
        aircraftIcao: "A359",
        airlineIcao: "QTR",
        arrivedAt: new Date("2026-07-28T20:00:00.000Z"),
        callsign: "QTR42",
        completedAt: new Date("2026-07-28T20:00:00.000Z"),
        createdAt: new Date("2026-07-28T10:00:00.000Z"),
        departure: "OTHH",
        destination: "LTFM",
        distanceNm: 1_450,
        divertedAt: null,
        durationMinutes: 240,
        filedAt: new Date("2026-07-28T10:00:00.000Z"),
        status: FlightPlanStatus.COMPLETED,
      },
    ]);
  });

  it("rejects malformed Pilot IDs before querying storage", () => {
    expect(() => parsePublicPilotNumber("AVL1004 OR 1=1")).toThrow();
    expect(mocks.findUser).not.toHaveBeenCalled();
  });

  it("returns only explicitly public fields and allowed activity", async () => {
    const profile = await getPublicPilotProfile("viewer-user", "avl1004");

    expect(profile).toMatchObject({
      pilotId: "AVL1004",
      displayName: "Visible Pilot",
      preferredSimulator: "msfs2024",
      statistics,
    });
    expect(profile.recentFlights).toHaveLength(1);
    expect(profile).not.toHaveProperty("id");
    expect(profile).not.toHaveProperty("email");
    expect(profile).not.toHaveProperty("realName");
    expect(profile).not.toHaveProperty("lastSeenAtUtc");
    expect(profile.recentFlights?.[0]).not.toHaveProperty("userId");
    expect(profile.recentFlights?.[0]).not.toHaveProperty("id");
    expect(profile.recentFlights?.[0]).not.toHaveProperty("route");
  });

  it("uses the same generic 404 for hidden and missing profiles", async () => {
    mocks.findUser.mockResolvedValueOnce({
      ...publicUser,
      preference: {
        ...publicUser.preference,
        profileDiscoverable: false,
      },
    });

    await expect(
      getPublicPilotProfile("viewer-user", "AVL1004"),
    ).rejects.toMatchObject({
      status: 404,
      detail: "This pilot profile is not available.",
    });

    mocks.findUser.mockResolvedValueOnce(null);
    await expect(
      getPublicPilotProfile("viewer-user", "AVL1004"),
    ).rejects.toMatchObject({
      status: 404,
      detail: "This pilot profile is not available.",
    });
  });

  it("does not query or return activity disabled by privacy settings", async () => {
    mocks.findUser.mockResolvedValueOnce({
      ...publicUser,
      preference: {
        profileDiscoverable: true,
        showFlightHistory: false,
        showFlightStatistics: false,
      },
    });

    const profile = await getPublicPilotProfile("viewer-user", "AVL1004");

    expect(profile.statistics).toBeNull();
    expect(profile.recentFlights).toBeNull();
    expect(mocks.getStatistics).not.toHaveBeenCalled();
    expect(mocks.findFlights).not.toHaveBeenCalled();
  });

  it("allows the owner to inspect their own hidden profile", async () => {
    mocks.findUser.mockResolvedValueOnce({
      ...publicUser,
      preference: {
        profileDiscoverable: false,
        showFlightHistory: false,
        showFlightStatistics: false,
      },
    });

    const profile = await getPublicPilotProfile("target-user", "AVL1004");

    expect(profile.isOwnProfile).toBe(true);
    expect(profile.statistics).toEqual(statistics);
    expect(profile.recentFlights).toHaveLength(1);
  });
});
