import { FlightPlanStatus, type PrismaClient } from "@/generated/prisma/client";
import { haversineNm } from "@/realtime/interest";
import type { LiveNetworkSession } from "@/realtime/network-state";

import { airportPosition, nearestAirport } from "./airport-directory";
import { invalidateActiveFlightPlanCache } from "./active-flight-plan-invalidation";

const intentionalDisconnect = /graceful|client-disconnect|user|logout/i;

function terminalLandingTimestamp(session: LiveNetworkSession): string | null {
  const position = session.lastPosition;
  if (
    !session.departedAt ||
    !position?.onGround ||
    position.groundSpeedKts > 50 ||
    (position.altitudeAglFeet != null && position.altitudeAglFeet > 15)
  ) {
    return null;
  }

  const destination = airportPosition(session.destination);
  const destinationDistance = destination
    ? haversineNm(position, destination)
    : Infinity;
  if (destinationDistance > 15 && !nearestAirport(position, 8)) return null;

  return (
    session.lastPositionServerReceivedAtUtc ??
    session.lastPositionSourceTimestamp ??
    session.lastHeartbeatAt
  );
}

export async function applyFlightLifecycle(
  database: PrismaClient,
  previous: LiveNetworkSession,
  current: LiveNetworkSession,
): Promise<void> {
  if (!previous.departedAt && current.departedAt) {
    const departureUpdate = await database.flightPlan.updateMany({
      where: { id: current.flightPlanId, status: FlightPlanStatus.FILED },
      data: { departedAt: new Date(current.departedAt) },
    });
    if (departureUpdate.count > 0) {
      await invalidateActiveFlightPlanCache(current.userId);
    }
  }
  if (previous.landedAt || !current.landedAt || !current.lastPosition) return;

  const destination = airportPosition(current.destination);
  const destinationDistance = destination
    ? haversineNm(current.lastPosition, destination)
    : Infinity;
  const nearby = nearestAirport(current.lastPosition, 8);
  if (!nearby && !Number.isFinite(destinationDistance)) return;
  const normalizedDestination = current.destination.trim().toUpperCase();
  const completed =
    destinationDistance <= 15 || nearby?.airport.icao === normalizedDestination;
  const outcome = completed
    ? FlightPlanStatus.COMPLETED
    : FlightPlanStatus.DIVERTED;
  const landedAt = new Date(current.landedAt);
  const departedAt = new Date(current.departedAt ?? current.startedAt);
  const landingUpdate = await database.flightPlan.updateMany({
    where: {
      id: current.flightPlanId,
      status: FlightPlanStatus.FILED,
    },
    data: {
      status: outcome,
      // Heal a missed/transient departure database transition while applying
      // the authoritative completed landing state from the live session.
      departedAt,
      arrivedAt: landedAt,
      completedAt: completed ? landedAt : null,
      divertedAt: completed ? null : landedAt,
      durationMinutes: Math.max(
        1,
        Math.round((landedAt.getTime() - departedAt.getTime()) / 60_000),
      ),
      distanceNm: Math.max(0, Math.round(current.distanceNm)),
    },
  });
  if (landingUpdate.count > 0) {
    await invalidateActiveFlightPlanCache(current.userId);
  }
}

export async function finalizeFlightLifecycle(
  database: PrismaClient,
  session: LiveNetworkSession,
  reason: string,
): Promise<void> {
  const landedAt = session.landedAt ?? terminalLandingTimestamp(session);
  if (landedAt && session.lastPosition) {
    // Session shutdown is the final idempotent recovery point for a landing
    // transition whose earlier database write was interrupted, or for a pilot
    // who disconnects after touchdown before the normal landing dwell elapses.
    await applyFlightLifecycle(
      database,
      { ...session, landedAt: null },
      { ...session, landedAt },
    );
    return;
  }
  if (session.departedAt || !intentionalDisconnect.test(reason)) return;
  const now = new Date();
  const cancellationUpdate = await database.flightPlan.updateMany({
    where: { id: session.flightPlanId, status: FlightPlanStatus.FILED },
    data: { status: FlightPlanStatus.CANCELLED, cancelledAt: now },
  });
  if (cancellationUpdate.count > 0) {
    await invalidateActiveFlightPlanCache(session.userId);
  }
}
