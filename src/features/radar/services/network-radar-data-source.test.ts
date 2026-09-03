import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RadarAircraftPosition } from "../types/radar";
import type { LiveAircraft } from "@/realtime/protocol";
import {
  appendRadarPositionHistory,
  NetworkRadarDataSource,
  toRadarAircraft,
} from "./network-radar-data-source";

const apiRequestMock = vi.hoisted(() => vi.fn());

vi.mock("@/services/api-client", () => ({
  apiRequest: apiRequestMock,
}));

class WebSocketMock {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static readonly instances: WebSocketMock[] = [];

  readonly sent: string[] = [];
  readyState = WebSocketMock.CONNECTING;
  private readonly listeners = new Map<string, Set<EventListener>>();

  constructor(readonly url: string) {
    WebSocketMock.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener): void {
    const listeners = this.listeners.get(type) ?? new Set<EventListener>();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  send(value: string): void {
    this.sent.push(value);
  }

  close(): void {
    if (this.readyState === WebSocketMock.CLOSED) return;
    this.readyState = WebSocketMock.CLOSED;
    this.dispatch("close", new CloseEvent("close"));
  }

  open(): void {
    this.readyState = WebSocketMock.OPEN;
    this.dispatch("open", new Event("open"));
  }

  message(value: unknown): void {
    this.dispatch(
      "message",
      new MessageEvent("message", { data: JSON.stringify(value) }),
    );
  }

  private dispatch(type: string, event: Event): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

const ticket = {
  webSocketUrl: "ws://localhost:3001",
  ticket: "single-use-radar-ticket-for-tests",
  ticketExpiresAtUtc: new Date(Date.now() + 30_000).toISOString(),
  protocolVersion: 1,
};

function snapshotMessage() {
  return {
    protocolVersion: 1,
    messageType: "nearby_aircraft_snapshot",
    sessionId: null,
    sequence: 2,
    timestamp: new Date().toISOString(),
    payload: { aircraft: [] },
  };
}

describe("NetworkRadarDataSource", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    apiRequestMock.mockReset();
    WebSocketMock.instances.length = 0;
    vi.stubGlobal("WebSocket", WebSocketMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("returns a disconnected snapshot when the ticket request fails", async () => {
    apiRequestMock.mockRejectedValueOnce(new Error("offline"));
    const source = new NetworkRadarDataSource();

    await expect(source.getInitialSnapshot()).resolves.toMatchObject({
      aircraft: [],
      connectionState: "disconnected",
    });

    source.disconnect();
  });

  it("bounds an unresponsive initial websocket connection", async () => {
    apiRequestMock.mockResolvedValueOnce(ticket);
    const source = new NetworkRadarDataSource();
    const initial = source.getInitialSnapshot();

    await vi.advanceTimersByTimeAsync(8_000);

    await expect(initial).resolves.toMatchObject({
      connectionState: "disconnected",
    });
    expect(WebSocketMock.instances[0]?.readyState).toBe(WebSocketMock.CLOSED);
    source.disconnect();
  });

  it("recovers automatically when a later connection returns a snapshot", async () => {
    apiRequestMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(ticket);
    const source = new NetworkRadarDataSource();
    const updates: string[] = [];
    source.subscribeToAircraftUpdates((update) =>
      updates.push(update.connectionState),
    );

    await expect(source.getInitialSnapshot()).resolves.toMatchObject({
      connectionState: "disconnected",
    });
    await vi.advanceTimersByTimeAsync(2_000);
    const socket = WebSocketMock.instances.at(-1);
    expect(socket).toBeDefined();

    socket?.open();
    socket?.message(snapshotMessage());

    expect(updates).toContain("reconnecting");
    expect(updates.at(-1)).toBe("connected");
    source.disconnect();
  });

  it("cancels pending reconnects when disconnected", async () => {
    apiRequestMock.mockRejectedValue(new Error("offline"));
    const source = new NetworkRadarDataSource();

    await source.getInitialSnapshot();
    source.disconnect();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(apiRequestMock).toHaveBeenCalledTimes(1);
  });

  it("samples compact live updates instead of growing the trail at 10 Hz", () => {
    const position: RadarAircraftPosition = {
      latitude: 41,
      longitude: 29,
      pressureAltitude: 10_000,
      flightLevel: 100,
      groundSpeed: 250,
      trueAirspeed: 260,
      heading: 90,
      track: 90,
      verticalSpeed: 0,
      pitch: 0,
      bank: 0,
      onGround: false,
      timestamp: "2026-07-26T10:00:00.000Z",
    };
    const unchanged = {
      ...position,
      timestamp: "2026-07-26T10:00:00.100Z",
    };
    const elapsed = {
      ...position,
      timestamp: "2026-07-26T10:00:05.000Z",
    };

    const initial = appendRadarPositionHistory([], position);
    expect(appendRadarPositionHistory(initial, unchanged)).toBe(initial);
    expect(appendRadarPositionHistory(initial, elapsed)).toHaveLength(2);
  });

  it("resolves and reuses visual metadata before the render loop", () => {
    const live = {
      connectionId: "connection",
      networkSessionId: "session",
      pilotId: "AVL1000",
      pilotDisplayName: "Pilot",
      callsign: "AVL1000",
      aircraftIcao: "A388",
      wakeCategory: "J",
      airlineIcao: "AVL",
      liveryIdentifier: "AVL",
      registration: "TC-AVL",
      departureIcao: "LTFM",
      destinationIcao: "LTAC",
      alternateIcao: "LTBA",
      flightPlanId: "flight-plan",
      flightPlanRoute: "EKI UL615",
      simulator: "MSFS2024",
      onlineSince: "2026-08-10T10:00:00.000Z",
      connectionStatus: "connected",
      lastUpdateTimestamp: "2026-08-10T10:01:00.000Z",
      positionSequence: 1,
      sourceTimestamp: "2026-08-10T10:01:00.000Z",
      serverReceivedAtUtc: "2026-08-10T10:01:00.000Z",
      position: {
        positionSequence: 1,
        sourceMonotonicMs: 1_000,
        latitude: 41,
        longitude: 29,
        altitudeFeet: 10_000,
        groundSpeedKts: 250,
        trueAirspeedKts: 260,
        headingDeg: 90,
        pitchDeg: 0,
        bankDeg: 0,
        verticalSpeedFpm: 0,
        onGround: false,
      },
      aircraftState: null,
      radioState: null,
    } satisfies LiveAircraft;

    const first = toRadarAircraft(live);
    const next = toRadarAircraft(
      {
        ...live,
        positionSequence: 2,
        position: { ...live.position, positionSequence: 2, longitude: 29.01 },
      },
      first,
    );
    expect(first).toMatchObject({
      aircraftCategory: "very-large",
      wakeCategory: "J",
      visualProfile: { iconKey: "airliner-j4", relativeScale: 1.26 },
    });
    expect(next.visualProfile).toBe(first.visualProfile);
  });
});
