import { radarConfig } from "../config/radar-config";
import type { RadarAircraftPosition } from "../types/radar";

function lerp(start: number, end: number, amount: number) {
  return start + (end - start) * amount;
}
function shortestAngle(start: number, end: number) {
  return ((end - start + 540) % 360) - 180;
}
function shortestLongitude(start: number, end: number) {
  return ((end - start + 540) % 360) - 180;
}

export function interpolatePosition(
  previous: RadarAircraftPosition,
  next: RadarAircraftPosition,
  time: number,
): RadarAircraftPosition {
  const previousTime = Date.parse(previous.timestamp);
  const nextTime = Date.parse(next.timestamp);
  const amount = Math.max(
    0,
    Math.min(1, (time - previousTime) / Math.max(1, nextTime - previousTime)),
  );
  return {
    ...next,
    latitude: lerp(previous.latitude, next.latitude, amount),
    longitude:
      ((previous.longitude +
        shortestLongitude(previous.longitude, next.longitude) * amount +
        540) %
        360) -
      180,
    pressureAltitude: lerp(
      previous.pressureAltitude,
      next.pressureAltitude,
      amount,
    ),
    flightLevel: Math.round(
      lerp(previous.flightLevel, next.flightLevel, amount),
    ),
    groundSpeed: lerp(previous.groundSpeed, next.groundSpeed, amount),
    trueAirspeed: lerp(previous.trueAirspeed, next.trueAirspeed, amount),
    heading:
      (previous.heading +
        shortestAngle(previous.heading, next.heading) * amount +
        360) %
      360,
    track:
      (previous.track +
        shortestAngle(previous.track, next.track) * amount +
        360) %
      360,
    verticalSpeed: lerp(previous.verticalSpeed, next.verticalSpeed, amount),
    pitch: lerp(previous.pitch, next.pitch, amount),
    bank: lerp(previous.bank, next.bank, amount),
  };
}

export class PositionInterpolator {
  private buffers = new Map<string, RadarAircraftPosition[]>();

  push(id: string, position: RadarAircraftPosition) {
    const buffer = this.buffers.get(id) ?? [];
    if (buffer.at(-1)?.timestamp === position.timestamp) return;
    const previous = buffer.at(-1);
    if (previous) {
      const latitudeDistance = (position.latitude - previous.latitude) * 60;
      const longitudeDistance =
        shortestLongitude(previous.longitude, position.longitude) *
        60 *
        Math.max(0.2, Math.cos((previous.latitude * Math.PI) / 180));
      const distanceNm = Math.hypot(latitudeDistance, longitudeDistance);
      const elapsedHours = Math.max(
        0,
        (Date.parse(position.timestamp) - Date.parse(previous.timestamp)) /
          3_600_000,
      );
      const threshold = Math.max(
        position.onGround ? 0.5 : 5,
        position.groundSpeed * elapsedHours * 3,
      );
      if (distanceNm > threshold) {
        this.buffers.set(id, [position]);
        return;
      }
    }
    this.buffers.set(id, [...buffer.slice(-2), position]);
  }

  sample(id: string, now = Date.now()) {
    const buffer = this.buffers.get(id);
    if (!buffer?.length) return undefined;
    if (buffer.length === 1) return buffer[0];
    const target = now - radarConfig.interpolationDelayMs;
    const previous = buffer.at(-2)!;
    const next = buffer.at(-1)!;
    if (target <= Date.parse(next.timestamp))
      return interpolatePosition(previous, next, target);
    const delay = Math.min(
      radarConfig.maximumExtrapolationMs,
      target - Date.parse(next.timestamp),
    );
    const radians = (next.track * Math.PI) / 180;
    const nauticalMiles = next.groundSpeed * (delay / 3_600_000);
    const latitude = next.latitude + (Math.cos(radians) * nauticalMiles) / 60;
    const longitudeScale = Math.max(
      0.2,
      Math.cos((next.latitude * Math.PI) / 180),
    );
    const longitude =
      next.longitude +
      (Math.sin(radians) * nauticalMiles) / (60 * longitudeScale);
    return {
      ...next,
      latitude,
      longitude: ((longitude + 540) % 360) - 180,
      pressureAltitude: Math.max(
        0,
        next.pressureAltitude + (next.verticalSpeed * delay) / 60_000,
      ),
      timestamp: new Date(target).toISOString(),
    };
  }

  remove(id: string) {
    this.buffers.delete(id);
  }
  clear() {
    this.buffers.clear();
  }
  get bufferedPositionCount() {
    return [...this.buffers.values()].reduce(
      (sum, buffer) => sum + buffer.length,
      0,
    );
  }
}
