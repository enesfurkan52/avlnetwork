import "server-only";

import type { AchievementDto } from "@/contracts";
import { FlightPlanStatus } from "@/generated/prisma/client";

import { getDatabase } from "./db";

export async function getAchievements(
  userId: string,
): Promise<AchievementDto[]> {
  const flights = await getDatabase().flightPlan.findMany({
    where: { userId, status: FlightPlanStatus.COMPLETED },
    orderBy: [{ completedAt: "asc" }, { createdAt: "asc" }],
    select: {
      completedAt: true,
      createdAt: true,
      durationMinutes: true,
      distanceNm: true,
      destination: true,
    },
  });
  const date = (flight: (typeof flights)[number]) =>
    (flight.completedAt ?? flight.createdAt).toISOString();
  let minutes = 0;
  let centuryAt: string | null = null;
  let crossingAt: string | null = null;
  let routeAt: string | null = null;
  let maxDistance = 0;
  const destinations = new Set<string>();
  for (const flight of flights) {
    minutes += Math.max(0, flight.durationMinutes ?? 0);
    if (!centuryAt && minutes >= 6000) centuryAt = date(flight);
    maxDistance = Math.max(maxDistance, Math.max(0, flight.distanceNm ?? 0));
    if (!crossingAt && (flight.distanceNm ?? 0) >= 3000)
      crossingAt = date(flight);
    destinations.add(flight.destination);
    if (!routeAt && destinations.size >= 25) routeAt = date(flight);
  }
  return [
    {
      id: "first-sector",
      title: "First Sector",
      description: "Complete your first AVL Network flight.",
      icon: "plane",
      earnedAtUtc: flights[0] ? date(flights[0]) : null,
      progress: Math.min(1, flights.length),
      target: 1,
    },
    {
      id: "century-club",
      title: "Century Club",
      description: "Log 100 completed flight hours.",
      icon: "medal",
      earnedAtUtc: centuryAt,
      progress: Math.min(100, Math.floor(minutes / 60)),
      target: 100,
    },
    {
      id: "continental-crossing",
      title: "Continental Crossing",
      description: "Complete a flight of at least 3,000 NM.",
      icon: "globe",
      earnedAtUtc: crossingAt,
      progress: Math.min(3000, maxDistance),
      target: 3000,
    },
    {
      id: "route-master",
      title: "Route Master",
      description: "Arrive at 25 different destinations.",
      icon: "route",
      earnedAtUtc: routeAt,
      progress: Math.min(25, destinations.size),
      target: 25,
    },
  ];
}
