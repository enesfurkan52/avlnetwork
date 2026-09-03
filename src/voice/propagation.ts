import type { LiveAircraft, RadioStatePayload } from "@/realtime/protocol";

const EARTH_RADIUS_NM = 3440.065;
const VALID_CHANNEL_SUFFIXES = new Set([
  0, 5, 10, 15, 25, 30, 35, 40, 50, 55, 60, 65, 75, 80, 85, 90,
]);

export function channelFromDisplayedMhz(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  const channel = Math.round(value * 1000);
  if (
    Math.abs(value * 1000 - channel) > 0.25 ||
    channel < 118_000 ||
    channel > 136_990
  )
    return null;
  return VALID_CHANNEL_SUFFIXES.has(channel % 100) ? channel : null;
}

export function vhfHorizonNm(
  txAglFeet: number | null,
  rxAglFeet: number | null,
): number {
  const tx = Math.sqrt(
    Math.max(5, Number.isFinite(txAglFeet) ? (txAglFeet ?? 5) : 5),
  );
  const rx = Math.sqrt(
    Math.max(5, Number.isFinite(rxAglFeet) ? (rxAglFeet ?? 5) : 5),
  );
  return Math.min(250, Math.max(5, 1.23 * (tx + rx)));
}

export function distanceNm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const radians = (value: number) => (value * Math.PI) / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return (
    2 * EARTH_RADIUS_NM * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
  );
}

export function signalQuality(distance: number, horizon: number): number {
  return Math.max(0, Math.min(1, 1 - (distance / horizon) ** 1.7));
}

export function selectedTransmitChannel(
  radio: RadioStatePayload | null,
): number | null {
  if (!radio?.transmitRadio || radio.transmitRadio === "none") return null;
  return channelFromDisplayedMhz(
    radio.transmitRadio === "com1" ? radio.com1ActiveMhz : radio.com2ActiveMhz,
  );
}

export function receiveChannels(
  radio: RadioStatePayload | null,
): ReadonlySet<number> {
  const channels = new Set<number>();
  if (!radio) return channels;
  if (radio.com1Receive !== false) {
    const value = channelFromDisplayedMhz(radio.com1ActiveMhz);
    if (value !== null) channels.add(value);
  }
  if (radio.com2Receive !== false) {
    const value = channelFromDisplayedMhz(radio.com2ActiveMhz);
    if (value !== null) channels.add(value);
  }
  return channels;
}

export interface ReceiverRoute {
  networkSessionId: string;
  callsign: string;
  quality: number;
  distanceNm: number;
}

export function routeReceivers(
  transmitter: LiveAircraft,
  aircraft: readonly LiveAircraft[],
  channel: number,
  now = Date.now(),
): ReceiverRoute[] {
  const txAgl =
    transmitter.position.altitudeAglFeet ??
    (transmitter.position.onGround
      ? 5
      : Math.max(5, transmitter.position.altitudeFeet));
  return aircraft.flatMap((receiver) => {
    const receivedAt = Date.parse(receiver.serverReceivedAtUtc);
    if (
      receiver.networkSessionId === transmitter.networkSessionId ||
      !Number.isFinite(receivedAt) ||
      now - receivedAt > 2_000 ||
      !receiveChannels(receiver.radioState).has(channel)
    )
      return [];
    const rxAgl =
      receiver.position.altitudeAglFeet ??
      (receiver.position.onGround
        ? 5
        : Math.max(5, receiver.position.altitudeFeet));
    const horizon = vhfHorizonNm(txAgl, rxAgl);
    const distance = distanceNm(transmitter.position, receiver.position);
    if (distance > horizon) return [];
    return [
      {
        networkSessionId: receiver.networkSessionId,
        callsign: receiver.callsign,
        quality: signalQuality(distance, horizon),
        distanceNm: distance,
      },
    ];
  });
}
