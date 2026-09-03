import { describe, expect, it } from "vitest";

import type { LiveAircraft } from "@/realtime/protocol";

import {
  channelFromDisplayedMhz,
  receiveChannels,
  routeReceivers,
  selectedTransmitChannel,
  vhfHorizonNm,
} from "./propagation";

const aircraft = (
  id: string,
  longitude: number,
  radio: Partial<LiveAircraft["radioState"]> = {},
): LiveAircraft => ({
  connectionId: id,
  networkSessionId: id,
  pilotId: `AVL${id}`,
  pilotDisplayName: id,
  callsign: id,
  aircraftIcao: "A320",
  wakeCategory: "M",
  airlineIcao: "",
  liveryIdentifier: "",
  registration: "",
  departureIcao: "LTFM",
  destinationIcao: "LTBA",
  alternateIcao: "",
  flightPlanId: id,
  flightPlanRoute: "",
  simulator: "MSFS2024",
  onlineSince: new Date().toISOString(),
  connectionStatus: "connected",
  lastUpdateTimestamp: new Date().toISOString(),
  positionSequence: 1,
  sourceTimestamp: new Date().toISOString(),
  serverReceivedAtUtc: new Date().toISOString(),
  position: {
    latitude: 41,
    longitude,
    altitudeFeet: 1000,
    altitudeAglFeet: 500,
    groundSpeedKts: 100,
    trueAirspeedKts: 100,
    headingDeg: 0,
    pitchDeg: 0,
    bankDeg: 0,
    verticalSpeedFpm: 0,
    onGround: false,
  },
  positionHistory: [],
  aircraftState: null,
  radioState: {
    com1ActiveMhz: 118.005,
    com1StandbyMhz: 121.5,
    com2ActiveMhz: 122.8,
    com2StandbyMhz: 121.5,
    squawk: "2000",
    transponderMode: "alt",
    com1Receive: true,
    com2Receive: false,
    transmitRadio: "com1",
    ...radio,
  },
  routeWaypoints: [],
});

describe("voice propagation", () => {
  it("preserves displayed 8.33 channel as integer designation", () => {
    expect(channelFromDisplayedMhz(118.005)).toBe(118005);
    expect(channelFromDisplayedMhz(136.99)).toBe(136990);
    expect(channelFromDisplayedMhz(118.02)).toBeNull();
    expect(channelFromDisplayedMhz(136.995)).toBeNull();
    expect(selectedTransmitChannel(aircraft("a", 29).radioState)).toBe(118005);
  });
  it("deduplicates dual receive on the same channel", () => {
    const radio = aircraft("a", 29, {
      com2ActiveMhz: 118.005,
      com2Receive: true,
    }).radioState;
    expect([...receiveChannels(radio)]).toEqual([118005]);
  });
  it("uses bounded horizon and excludes out-of-range receivers", () => {
    expect(vhfHorizonNm(0, 0)).toBeCloseTo(5.5007, 3);
    const tx = aircraft("tx", 29);
    const near = aircraft("near", 29.05);
    const far = aircraft("far", 40);
    expect(
      routeReceivers(tx, [tx, near, far], 118005).map(
        (route) => route.callsign,
      ),
    ).toEqual(["near"]);
  });
  it("never routes to a receiver with stale position/radio state", () => {
    const now = Date.now();
    const tx = aircraft("tx", 29);
    const stale = aircraft("stale", 29.01);
    stale.serverReceivedAtUtc = new Date(now - 2_001).toISOString();
    expect(routeReceivers(tx, [tx, stale], 118005, now)).toEqual([]);
  });
});
