import type { InterestTier } from "./interest";

export type AircraftDeliveryKind = "position" | "state" | "radio";

export interface AircraftDeliveryCursor {
  tier: InterestTier;
  lastPositionSentAtMilliseconds: number;
  nextPositionDueAtMilliseconds: number;
  lastPositionSequence: number;
}

export function decideAircraftDelivery(
  previous: AircraftDeliveryCursor | undefined,
  kind: AircraftDeliveryKind,
  positionSequence: number,
  tier: InterestTier,
  nowMilliseconds: number,
  positionIntervalMilliseconds: number,
): { deliver: boolean; cursor: AircraftDeliveryCursor } {
  const current: AircraftDeliveryCursor = previous ?? {
    tier,
    lastPositionSentAtMilliseconds: 0,
    nextPositionDueAtMilliseconds: 0,
    lastPositionSequence: 0,
  };

  if (kind !== "position") {
    // State/radio packets are urgent, but they must not consume the position
    // cadence budget. They contain the latest compact aircraft snapshot, so
    // remember that sequence to avoid immediately repeating the same pose.
    return {
      deliver: true,
      cursor: {
        ...current,
        tier,
        lastPositionSequence: Math.max(
          current.lastPositionSequence,
          positionSequence,
        ),
      },
    };
  }

  if (positionSequence <= current.lastPositionSequence) {
    return { deliver: false, cursor: { ...current, tier } };
  }

  // Close traffic is already sampled by SimConnect at 10 Hz. Forward every
  // fresh sequence instead of applying a second timer whose phase can turn
  // normal 90-110 ms arrival jitter into visible 200 ms gaps.
  if (tier === "near") {
    return {
      deliver: true,
      cursor: {
        tier,
        lastPositionSentAtMilliseconds: nowMilliseconds,
        nextPositionDueAtMilliseconds:
          nowMilliseconds + positionIntervalMilliseconds,
        lastPositionSequence: positionSequence,
      },
    };
  }

  const deadline =
    !previous ||
    current.tier !== tier ||
    current.nextPositionDueAtMilliseconds <= 0
      ? nowMilliseconds
      : current.nextPositionDueAtMilliseconds;
  if (nowMilliseconds < deadline) {
    return { deliver: false, cursor: { ...current, tier } };
  }

  const elapsedIntervals = Math.floor(
    Math.max(0, nowMilliseconds - deadline) / positionIntervalMilliseconds,
  );

  return {
    deliver: true,
    cursor: {
      tier,
      lastPositionSentAtMilliseconds: nowMilliseconds,
      nextPositionDueAtMilliseconds:
        deadline + (elapsedIntervals + 1) * positionIntervalMilliseconds,
      lastPositionSequence: positionSequence,
    },
  };
}
