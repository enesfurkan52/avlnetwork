import "server-only";

import type { PublicPilotProfileDto, Simulator } from "@/contracts";
import {
  AccountStatus,
  FlightPlanStatus,
  Simulator as DatabaseSimulator,
} from "@/generated/prisma/client";

import { getDatabase } from "./db";
import { getPilotStatisticsForUserId } from "./flight-plans";
import { HttpProblem } from "./http";
import { formatPilotId } from "./security";

const simulatorFromDatabase = {
  [DatabaseSimulator.MSFS_2024]: "msfs2024",
  [DatabaseSimulator.MSFS_2020]: "msfs2020",
  [DatabaseSimulator.XPLANE_11]: "xPlane11",
  [DatabaseSimulator.XPLANE_12]: "xPlane12",
  [DatabaseSimulator.PREPAR3D_V6]: "prepar3Dv6",
} as const satisfies Record<DatabaseSimulator, Simulator>;

function unavailable(): never {
  throw new HttpProblem(
    404,
    "Pilot profile unavailable",
    "This pilot profile is not available.",
  );
}

export function parsePublicPilotNumber(pilotId: string): number {
  const match = /^AVL([1-9]\d{3,9})$/.exec(pilotId.trim().toUpperCase());
  if (!match) unavailable();
  const pilotNumber = Number(match[1]);
  if (!Number.isSafeInteger(pilotNumber)) unavailable();
  return pilotNumber;
}

export async function getPublicPilotProfile(
  viewerUserId: string,
  pilotId: string,
): Promise<PublicPilotProfileDto> {
  const pilotNumber = parsePublicPilotNumber(pilotId);
  const user = await getDatabase().user.findFirst({
    where: {
      deletedAt: null,
      emailVerifiedAt: { not: null },
      status: AccountStatus.ACTIVE,
      profile: { is: { pilotNumber } },
    },
    select: {
      id: true,
      preference: {
        select: {
          profileDiscoverable: true,
          showFlightHistory: true,
          showFlightStatistics: true,
        },
      },
      profile: {
        select: {
          avatarUrl: true,
          bio: true,
          displayName: true,
          joinedAt: true,
          pilotNumber: true,
          preferredSimulator: true,
        },
      },
    },
  });

  if (!user?.profile) unavailable();

  const isOwnProfile = user.id === viewerUserId;
  const privacy = user.preference ?? {
    profileDiscoverable: true,
    showFlightHistory: false,
    showFlightStatistics: true,
  };
  if (!privacy.profileDiscoverable && !isOwnProfile) unavailable();

  const allowStatistics = isOwnProfile || privacy.showFlightStatistics;
  const allowHistory = isOwnProfile || privacy.showFlightHistory;
  const [statistics, recentFlights] = await Promise.all([
    allowStatistics ? getPilotStatisticsForUserId(user.id) : null,
    allowHistory
      ? getDatabase().flightPlan.findMany({
          where: {
            userId: user.id,
            status: {
              in: [FlightPlanStatus.COMPLETED, FlightPlanStatus.DIVERTED],
            },
          },
          orderBy: [{ completedAt: "desc" }, { filedAt: "desc" }],
          take: 8,
          select: {
            aircraftIcao: true,
            airlineIcao: true,
            arrivedAt: true,
            callsign: true,
            completedAt: true,
            createdAt: true,
            departure: true,
            destination: true,
            distanceNm: true,
            divertedAt: true,
            durationMinutes: true,
            filedAt: true,
            status: true,
          },
        })
      : null,
  ]);

  return {
    pilotId: formatPilotId(user.profile.pilotNumber),
    avatarUrl: user.profile.avatarUrl,
    displayName: user.profile.displayName,
    preferredSimulator: simulatorFromDatabase[user.profile.preferredSimulator],
    bio: user.profile.bio,
    joinedAtUtc: user.profile.joinedAt.toISOString(),
    isOwnProfile,
    statistics,
    recentFlights:
      recentFlights?.map((flight) => ({
        callsign: flight.callsign,
        aircraftIcao: flight.aircraftIcao,
        airlineIcao: flight.airlineIcao,
        departure: flight.departure,
        destination: flight.destination,
        status:
          flight.status === FlightPlanStatus.DIVERTED
            ? "diverted"
            : "completed",
        completedAtUtc: (
          flight.completedAt ??
          flight.divertedAt ??
          flight.arrivedAt ??
          flight.filedAt ??
          flight.createdAt
        ).toISOString(),
        durationMinutes: flight.durationMinutes,
        distanceNm: flight.distanceNm,
      })) ?? null,
  };
}
