import type { RadarTicketDto } from "@/contracts";
import { apiRequest } from "@/services/api-client";

import type { LiveAircraft } from "@/realtime/protocol";

import type { RadarAircraft, RadarSnapshot, RadarUpdate } from "../types/radar";
import { aircraftVisualProfileResolver } from "../aircraft/visual-profile";
import type { IRadarDataSource } from "./radar-data-source";

interface RealtimeEnvelope {
  protocolVersion: 1;
  messageType: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

const CONNECTION_TIMEOUT_MS = 8_000;
const RECONNECT_DELAY_MS = 2_000;
const MAX_POSITION_HISTORY_POINTS = 2_000;
const HISTORY_SAMPLE_INTERVAL_MS = 5_000;
const HISTORY_SAMPLE_DISTANCE_NM = 0.15;
const HISTORY_SAMPLE_HEADING_DEGREES = 8;

export function radarSimulatorLabel(value: string): RadarAircraft["simulator"] {
  if (value === "MSFS2020") return "MSFS 2020";
  if (value === "MSFS2024") return "MSFS 2024";
  if (value === "XP11") return "X-Plane 11";
  if (value === "XP12") return "X-Plane 12";
  return "Prepar3D";
}

function simulator(value: string): RadarAircraft["simulator"] {
  return radarSimulatorLabel(value);
}

function positionDistanceNm(
  from: RadarAircraft["position"],
  to: RadarAircraft["position"],
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(to.latitude - from.latitude);
  const longitudeDelta = toRadians(to.longitude - from.longitude);
  const fromLatitude = toRadians(from.latitude);
  const toLatitude = toRadians(to.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 3_440.065 * 2 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

function headingDelta(from: number, to: number): number {
  return Math.abs(((to - from + 540) % 360) - 180);
}

export function appendRadarPositionHistory(
  history: readonly RadarAircraft["position"][],
  position: RadarAircraft["position"],
): readonly RadarAircraft["position"][] {
  const previous = history.at(-1);
  if (!previous) return [position];
  const elapsed =
    Date.parse(position.timestamp) - Date.parse(previous.timestamp);
  if (
    elapsed < HISTORY_SAMPLE_INTERVAL_MS &&
    positionDistanceNm(previous, position) < HISTORY_SAMPLE_DISTANCE_NM &&
    headingDelta(previous.heading, position.heading) <
      HISTORY_SAMPLE_HEADING_DEGREES
  )
    return history;
  return [...history, position].slice(-MAX_POSITION_HISTORY_POINTS);
}

export function toRadarAircraft(
  value: LiveAircraft,
  previous?: RadarAircraft,
): RadarAircraft {
  const wakeCategory =
    value.wakeCategory === "L" ||
    value.wakeCategory === "M" ||
    value.wakeCategory === "H" ||
    value.wakeCategory === "J"
      ? value.wakeCategory
      : null;
  const visualProfile =
    previous?.aircraftIcao === value.aircraftIcao &&
    previous.wakeCategory === wakeCategory
      ? previous.visualProfile
      : aircraftVisualProfileResolver.resolve(value.aircraftIcao, wakeCategory);
  const position = {
    latitude: value.position.latitude,
    longitude: value.position.longitude,
    pressureAltitude: value.position.altitudeFeet,
    flightLevel: Math.round(value.position.altitudeFeet / 100),
    groundSpeed: value.position.groundSpeedKts,
    trueAirspeed: value.position.trueAirspeedKts,
    heading: value.position.headingDeg,
    track: value.position.headingDeg,
    verticalSpeed: value.position.verticalSpeedFpm,
    pitch: value.position.pitchDeg,
    bank: value.position.bankDeg,
    onGround: value.position.onGround,
    timestamp: value.lastUpdateTimestamp,
  };
  return {
    connectionId: value.connectionId,
    networkSessionId: value.networkSessionId,
    flightPlanId: value.flightPlanId,
    connectionStatus: value.connectionStatus,
    callsign: value.callsign,
    pilotDisplayName: value.pilotDisplayName,
    pilotId: value.pilotId,
    aircraftIcao: value.aircraftIcao,
    aircraftCategory: visualProfile.category,
    wakeCategory,
    visualProfile,
    airlineIcao: value.airlineIcao,
    registration: value.registration,
    liveryIdentifier: value.liveryIdentifier,
    departureIcao: value.departureIcao,
    destinationIcao: value.destinationIcao,
    alternateIcao: value.alternateIcao,
    squawk: "",
    simulator: simulator(value.simulator),
    onlineSince: value.onlineSince,
    connectionQuality: "excellent",
    lastUpdateTimestamp: value.lastUpdateTimestamp,
    flightPlanRoute: value.flightPlanRoute,
    estimatedArrivalTime: "",
    status: position.onGround
      ? "ground"
      : position.verticalSpeed > 300
        ? "climbing"
        : position.verticalSpeed < -300
          ? "descending"
          : "enroute",
    modelMatching: { model: "", source: "Not evaluated", matched: false },
    routeWaypoints: value.routeWaypoints ?? [],
    recentPositionHistory:
      value.positionHistory?.map((point) => ({
        latitude: point.latitude,
        longitude: point.longitude,
        pressureAltitude: point.altitudeFeet,
        flightLevel: Math.round(point.altitudeFeet / 100),
        groundSpeed: point.groundSpeedKts,
        trueAirspeed: point.trueAirspeedKts,
        heading: point.headingDeg,
        track: point.headingDeg,
        verticalSpeed: point.verticalSpeedFpm,
        pitch: point.pitchDeg,
        bank: point.bankDeg,
        onGround: point.onGround,
        timestamp: point.timestamp,
      })) ??
      appendRadarPositionHistory(
        previous?.recentPositionHistory ?? [],
        position,
      ),
    position,
    stale: false,
  };
}

export class NetworkRadarDataSource implements IRadarDataSource {
  private readonly aircraft = new Map<string, RadarAircraft>();
  private readonly listeners = new Set<(update: RadarUpdate) => void>();
  private socket: WebSocket | null = null;
  private stopped = false;
  private connecting = false;
  private attempt = 0;
  private attemptAbort: AbortController | null = null;
  private attemptTimer: number | null = null;
  private retryTimer: number | null = null;
  private initialResolve: ((snapshot: RadarSnapshot) => void) | null = null;

  async getInitialSnapshot(): Promise<RadarSnapshot> {
    const initial = new Promise<RadarSnapshot>((resolve) => {
      this.initialResolve = resolve;
    });
    void this.connect();
    return initial;
  }

  subscribeToAircraftUpdates(
    listener: (update: RadarUpdate) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getAircraftById(connectionId: string): RadarAircraft | undefined {
    return this.aircraft.get(connectionId);
  }

  searchAircraft(query: string): readonly RadarAircraft[] {
    const needle = query.trim().toUpperCase();
    return [...this.aircraft.values()]
      .filter((aircraft) =>
        [
          aircraft.callsign,
          aircraft.pilotId,
          aircraft.pilotDisplayName,
          aircraft.aircraftIcao,
          aircraft.departureIcao,
          aircraft.destinationIcao,
        ].some((value) => value.toUpperCase().includes(needle)),
      )
      .slice(0, 20);
  }

  disconnect(): void {
    this.stopped = true;
    this.attempt += 1;
    this.clearAttempt();
    this.clearRetry();
    const socket = this.socket;
    this.socket = null;
    if (socket) this.closeSocket(socket, 1000, "Radar closed");
    this.resolveInitial(this.snapshot("disconnected"));
    this.listeners.clear();
  }

  private async connect(): Promise<void> {
    if (this.stopped || this.connecting || this.socket) return;
    this.clearRetry();
    this.connecting = true;
    const attempt = ++this.attempt;
    const controller = new AbortController();
    this.attemptAbort = controller;
    this.attemptTimer = window.setTimeout(
      () => this.failAttempt(attempt),
      CONNECTION_TIMEOUT_MS,
    );
    if (!this.initialResolve) this.emit([], [], "reconnecting");

    try {
      const issued = await apiRequest<RadarTicketDto>(
        "/api/v1/network/radar-ticket",
        { method: "POST", signal: controller.signal },
      );
      if (this.stopped || attempt !== this.attempt) return;
      const socket = new WebSocket(issued.webSocketUrl);
      this.socket = socket;
      socket.addEventListener("open", () => {
        if (this.socket !== socket || attempt !== this.attempt) return;
        socket.send(
          JSON.stringify({
            protocolVersion: 1,
            messageType: "authenticate",
            sessionId: null,
            sequence: 0,
            timestamp: new Date().toISOString(),
            payload: { ticket: issued.ticket },
          }),
        );
      });
      socket.addEventListener("message", (event) => {
        if (this.socket === socket && attempt === this.attempt)
          this.handleMessage(String(event.data));
      });
      socket.addEventListener("error", () => this.failAttempt(attempt));
      socket.addEventListener("close", () => {
        if (this.socket !== socket || attempt !== this.attempt) return;
        this.socket = null;
        this.connecting = false;
        this.clearAttempt();
        this.publishDisconnected();
        this.scheduleReconnect();
      });
    } catch {
      this.failAttempt(attempt);
    }
  }

  private failAttempt(attempt: number): void {
    if (this.stopped || attempt !== this.attempt) return;
    this.attempt += 1;
    const socket = this.socket;
    this.socket = null;
    this.connecting = false;
    this.clearAttempt();
    if (socket)
      this.closeSocket(
        socket,
        4001,
        "The AVL realtime service is unavailable.",
      );
    this.publishDisconnected();
    this.scheduleReconnect();
  }

  private publishDisconnected(): void {
    const snapshot = this.snapshot("disconnected");
    if (this.initialResolve) this.resolveInitial(snapshot);
    else this.emit([], [], "disconnected");
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.retryTimer !== null) return;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, RECONNECT_DELAY_MS);
  }

  private clearAttempt(): void {
    if (this.attemptTimer !== null) {
      window.clearTimeout(this.attemptTimer);
      this.attemptTimer = null;
    }
    this.attemptAbort?.abort();
    this.attemptAbort = null;
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private closeSocket(socket: WebSocket, code: number, reason: string): void {
    try {
      socket.close(code, reason);
    } catch {
      // A browser can reject close() while the initial handshake is failing.
    }
  }

  private resolveInitial(snapshot: RadarSnapshot): void {
    this.initialResolve?.(snapshot);
    this.initialResolve = null;
  }

  private snapshot(
    connectionState: RadarSnapshot["connectionState"],
  ): RadarSnapshot {
    return {
      aircraft: [...this.aircraft.values()],
      connectionState,
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
    };
  }

  private finishConnectionAttempt(): void {
    this.connecting = false;
    if (this.attemptTimer !== null) {
      window.clearTimeout(this.attemptTimer);
      this.attemptTimer = null;
    }
    this.attemptAbort = null;
  }

  private applySnapshot(message: RealtimeEnvelope): void {
    const values = (message.payload.aircraft ?? []) as LiveAircraft[];
    const removedConnectionIds = new Set(this.aircraft.keys());
    this.aircraft.clear();
    for (const value of values) {
      removedConnectionIds.delete(value.connectionId);
      this.aircraft.set(value.connectionId, toRadarAircraft(value));
    }
    this.finishConnectionAttempt();
    const snapshot: RadarSnapshot = {
      aircraft: [...this.aircraft.values()],
      connectionState: "connected",
      generatedAt: message.timestamp,
      latencyMs: Math.max(0, Date.now() - Date.parse(message.timestamp)),
    };
    if (this.initialResolve) this.resolveInitial(snapshot);
    else
      this.emit(
        snapshot.aircraft,
        [...removedConnectionIds],
        "connected",
        snapshot.generatedAt,
        snapshot.latencyMs,
      );
  }

  private handleMessage(raw: string): void {
    let message: RealtimeEnvelope;
    try {
      message = JSON.parse(raw) as RealtimeEnvelope;
    } catch {
      return;
    }
    if (message.protocolVersion !== 1) return;
    if (message.messageType === "nearby_aircraft_snapshot") {
      this.applySnapshot(message);
      return;
    }
    if (message.messageType === "nearby_aircraft_update") {
      const value = message.payload.aircraft as LiveAircraft;
      if (!value?.connectionId) return;
      const aircraft = toRadarAircraft(
        value,
        this.aircraft.get(value.connectionId),
      );
      this.aircraft.set(value.connectionId, aircraft);
      this.emit([aircraft], [], "connected");
      return;
    }
    if (message.messageType === "aircraft_removed") {
      const id = String(message.payload.networkSessionId ?? "");
      let removedId = id;
      if (!this.aircraft.has(id)) {
        for (const [key, aircraft] of this.aircraft) {
          if (aircraft.networkSessionId === id) {
            removedId = key;
            break;
          }
        }
      }
      this.aircraft.delete(removedId);
      this.emit([], [removedId], "connected");
    }
  }

  private emit(
    aircraft: readonly RadarAircraft[],
    removedConnectionIds: readonly string[],
    connectionState: RadarUpdate["connectionState"],
    generatedAt = new Date().toISOString(),
    latencyMs = 0,
  ): void {
    const update: RadarUpdate = {
      aircraft,
      removedConnectionIds,
      connectionState,
      generatedAt,
      latencyMs,
    };
    for (const listener of this.listeners) listener(update);
  }
}
