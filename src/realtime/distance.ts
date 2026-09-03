import type { PositionPayload } from "./protocol";
import { haversineNm } from "./interest";

export interface DistanceRebaseCandidate {
  position: PositionPayload;
  timestamp: string;
  consistentSamples: number;
}

export interface DistanceAccumulatorState {
  distanceNm: number;
  distanceAnchorPosition: PositionPayload | null;
  distanceAnchorAtUtc: string | null;
  distanceRebaseCandidate: DistanceRebaseCandidate | null;
}

function elapsedMilliseconds(left: string | null, right: string): number {
  if (!left) return 0;
  const elapsed = Date.parse(right) - Date.parse(left);
  return Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
}

function maximumPlausibleDistance(
  previous: PositionPayload,
  current: PositionPayload,
  elapsedMs: number,
): number {
  const speedKts = Math.min(
    1_500,
    Math.max(0, previous.groundSpeedKts, current.groundSpeedKts),
  );
  return speedKts * (elapsedMs / 3_600_000) * 1.5 + 0.25;
}

function positionsAreConsistent(
  previous: DistanceRebaseCandidate,
  current: PositionPayload,
  timestamp: string,
): boolean {
  const elapsed = elapsedMilliseconds(previous.timestamp, timestamp);
  return (
    elapsed > 0 &&
    haversineNm(previous.position, current) <=
      maximumPlausibleDistance(previous.position, current, elapsed)
  );
}

export function accumulateDistance(
  state: DistanceAccumulatorState,
  position: PositionPayload,
  timestamp: string,
): DistanceAccumulatorState {
  const anchor = state.distanceAnchorPosition;
  if (!anchor || !state.distanceAnchorAtUtc) {
    return {
      ...state,
      distanceAnchorPosition: position,
      distanceAnchorAtUtc: timestamp,
      distanceRebaseCandidate: null,
    };
  }

  const elapsed = elapsedMilliseconds(state.distanceAnchorAtUtc, timestamp);
  if (elapsed <= 0) return state;
  const segment = haversineNm(anchor, position);
  const parked =
    anchor.onGround &&
    position.onGround &&
    Math.max(anchor.groundSpeedKts, position.groundSpeedKts) < 3;
  if (
    parked ||
    segment <= maximumPlausibleDistance(anchor, position, elapsed)
  ) {
    return {
      distanceNm: state.distanceNm + (parked ? 0 : segment),
      distanceAnchorPosition: position,
      distanceAnchorAtUtc: timestamp,
      distanceRebaseCandidate: null,
    };
  }

  const previousCandidate = state.distanceRebaseCandidate;
  const consistentSamples =
    previousCandidate &&
    positionsAreConsistent(previousCandidate, position, timestamp)
      ? previousCandidate.consistentSamples + 1
      : 1;
  if (consistentSamples >= 3) {
    return {
      ...state,
      distanceAnchorPosition: position,
      distanceAnchorAtUtc: timestamp,
      distanceRebaseCandidate: null,
    };
  }
  return {
    ...state,
    distanceRebaseCandidate: {
      position,
      timestamp,
      consistentSamples,
    },
  };
}
