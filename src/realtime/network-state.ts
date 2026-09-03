import { createHmac, randomBytes, randomUUID } from "node:crypto";

import { createClient, type RedisClientType } from "redis";

import {
  HEARTBEAT_INTERVAL_SECONDS,
  SESSION_STALE_SECONDS,
  type AircraftStatePayload,
  type LiveAircraft,
  type PositionPayload,
  type PositionHistoryPoint,
  type RadioStatePayload,
  type WakeCategory,
} from "./protocol";
import { realtimeConfig } from "./config";
import { haversineNm } from "./interest";
import { compactAircraftUpdate } from "./transport";
import { accumulateDistance, type DistanceRebaseCandidate } from "./distance";
import { airportPosition } from "@/server/airport-directory";

export const NETWORK_CHANNEL = "avl:network:events:v1";
export const ACTIVE_FLIGHT_PLAN_CHANNEL = "avl:active-flight-plan:events:v1";
const AIRCRAFT_INDEX_KEY = "avl:network:aircraft:index:v2";
const DEADLINES_KEY = "avl:network:deadlines:v1";
const REALTIME_INSTANCES_KEY = "avl:realtime:instances:v1";

export const realtimeReadiness = {
  heartbeatMilliseconds: 3_000,
  staleMilliseconds: 10_000,
} as const;

export interface LiveNetworkSession {
  id: string;
  userId: string;
  authSessionId: string;
  pilotId: string;
  displayName: string;
  flightPlanId: string;
  callsign: string;
  aircraftIcao: string;
  wakeCategory?: WakeCategory | null;
  airlineIcao: string;
  liveryIdentifier: string;
  registration: string;
  departure: string;
  destination: string;
  alternate: string;
  route: string;
  simulator: string;
  clientVersion: string;
  clientInstanceHash: string;
  startedAt: string;
  lastHeartbeatAt: string;
  lastSequence: number;
  lastPositionSequence: number;
  lastPositionSourceTimestamp: string | null;
  lastPositionServerReceivedAtUtc: string | null;
  distanceNm: number;
  distanceAnchorPosition?: PositionPayload | null;
  distanceAnchorAtUtc?: string | null;
  distanceRebaseCandidate?: DistanceRebaseCandidate | null;
  lastPosition: PositionPayload | null;
  positionHistory: PositionHistoryPoint[];
  airborneCandidateAt: string | null;
  departedAt: string | null;
  landingCandidateAt: string | null;
  landedAt: string | null;
  aircraftState: AircraftStatePayload | null;
  radioState: RadioStatePayload | null;
  phase: "awaiting_socket" | "connected" | "reconnecting";
}

export type TicketRecord =
  | {
      role: "network";
      sessionId: string;
      userId: string;
      authSessionId: string;
    }
  | { role: "radar"; userId: string; authSessionId: string }
  | { role: "control"; userId: string; authSessionId: string };

let redisPromise: Promise<RedisClientType> | undefined;

export async function getRedis(): Promise<RedisClientType> {
  redisPromise ??= (async () => {
    const client = createClient({
      url: process.env.REDIS_URL ?? "redis://localhost:6379",
    });
    client.on("error", (error) =>
      console.error("Redis connection error", { message: error.message }),
    );
    await client.connect();
    return client as RedisClientType;
  })();
  return redisPromise;
}

export async function markRealtimeReady(instanceId: string): Promise<void> {
  const redis = await getRedis();
  const now = Date.now();
  await redis
    .multi()
    .zRemRangeByScore(
      REALTIME_INSTANCES_KEY,
      0,
      now - realtimeReadiness.staleMilliseconds,
    )
    .zAdd(REALTIME_INSTANCES_KEY, { score: now, value: instanceId })
    .expire(REALTIME_INSTANCES_KEY, 30)
    .exec();
}

export async function clearRealtimeReady(instanceId: string): Promise<void> {
  await (await getRedis()).zRem(REALTIME_INSTANCES_KEY, instanceId);
}

export async function hasReadyRealtime(): Promise<boolean> {
  const redis = await getRedis();
  const cutoff = Date.now() - realtimeReadiness.staleMilliseconds;
  await redis.zRemRangeByScore(REALTIME_INSTANCES_KEY, 0, cutoff);
  return (await redis.zCount(REALTIME_INSTANCES_KEY, cutoff, "+inf")) > 0;
}

function ticketHash(ticket: string): string {
  const secret =
    process.env.NETWORK_TICKET_HASH_SECRET ??
    process.env.AUTH_TOKEN_HASH_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("NETWORK_TICKET_HASH_SECRET is not configured.");
  return createHmac("sha256", secret).update(ticket).digest("hex");
}

const sessionKey = (id: string) => `avl:network:session:${id}`;
const userKey = (id: string) => `avl:network:user:${id}`;
const callsignKey = (value: string) => `avl:network:callsign:${value}`;
const ticketKey = (value: string) => `avl:network:ticket:${ticketHash(value)}`;
const aircraftKey = (id: string) => `avl:network:aircraft:v2:${id}`;
const historyKey = (id: string) => `avl:network:history:v1:${id}`;

type StoredLiveNetworkSession = Omit<LiveNetworkSession, "positionHistory"> & {
  positionHistory?: PositionHistoryPoint[];
};

function compactSession(
  session: LiveNetworkSession,
): Omit<LiveNetworkSession, "positionHistory"> {
  const compact: StoredLiveNetworkSession = { ...session };
  delete compact.positionHistory;
  return compact;
}

function parseHistory(value: string | null): PositionHistoryPoint[] {
  if (!value) return [];
  const parsed: unknown = JSON.parse(value);
  return Array.isArray(parsed) ? (parsed as PositionHistoryPoint[]) : [];
}

function parseStoredSession(
  value: string,
  separateHistory: string | null,
): LiveNetworkSession {
  const stored = JSON.parse(value) as StoredLiveNetworkSession;
  const legacyHistory = stored.positionHistory ?? [];
  const compact = { ...stored };
  delete compact.positionHistory;
  return {
    ...compact,
    positionHistory: separateHistory
      ? parseHistory(separateHistory)
      : legacyHistory,
  };
}

export async function issueRadarTicket(
  userId: string,
  authSessionId: string,
): Promise<{ ticket: string; expiresAtUtc: string }> {
  const ticket = randomBytes(32).toString("base64url");
  await (
    await getRedis()
  ).set(
    ticketKey(ticket),
    JSON.stringify({
      role: "radar",
      userId,
      authSessionId,
    } satisfies TicketRecord),
    { EX: 30, NX: true },
  );
  return { ticket, expiresAtUtc: new Date(Date.now() + 30_000).toISOString() };
}

export async function issueFlightPlanControlTicket(
  userId: string,
  authSessionId: string,
): Promise<{ ticket: string; expiresAtUtc: string }> {
  const ticket = randomBytes(32).toString("base64url");
  await (
    await getRedis()
  ).set(
    ticketKey(ticket),
    JSON.stringify({
      role: "control",
      userId,
      authSessionId,
    } satisfies TicketRecord),
    { EX: 30, NX: true },
  );
  return { ticket, expiresAtUtc: new Date(Date.now() + 30_000).toISOString() };
}

export async function issueNetworkReconnectTicket(
  session: LiveNetworkSession,
): Promise<{ ticket: string; expiresAtUtc: string }> {
  const ticket = randomBytes(32).toString("base64url");
  const ttlSeconds = realtimeConfig.reconnectGraceSeconds;
  await (
    await getRedis()
  ).set(
    ticketKey(ticket),
    JSON.stringify({
      role: "network",
      sessionId: session.id,
      userId: session.userId,
      authSessionId: session.authSessionId,
    } satisfies TicketRecord),
    { EX: ttlSeconds, NX: true },
  );
  return {
    ticket,
    expiresAtUtc: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
  };
}

export async function reserveNetworkSession(
  input: Omit<
    LiveNetworkSession,
    | "id"
    | "startedAt"
    | "lastHeartbeatAt"
    | "lastSequence"
    | "lastPositionSequence"
    | "lastPositionSourceTimestamp"
    | "lastPositionServerReceivedAtUtc"
    | "distanceNm"
    | "lastPosition"
    | "positionHistory"
    | "airborneCandidateAt"
    | "departedAt"
    | "landingCandidateAt"
    | "landedAt"
    | "aircraftState"
    | "radioState"
    | "phase"
  >,
): Promise<{
  session: LiveNetworkSession;
  ticket: string;
  expiresAtUtc: string;
}> {
  const redis = await getRedis();
  const now = new Date();
  const session: LiveNetworkSession = {
    ...input,
    id: randomUUID(),
    startedAt: now.toISOString(),
    lastHeartbeatAt: now.toISOString(),
    lastSequence: 0,
    lastPositionSequence: 0,
    lastPositionSourceTimestamp: null,
    lastPositionServerReceivedAtUtc: null,
    distanceNm: 0,
    distanceAnchorPosition: null,
    distanceAnchorAtUtc: null,
    distanceRebaseCandidate: null,
    lastPosition: null,
    positionHistory: [],
    airborneCandidateAt: null,
    departedAt: null,
    landingCandidateAt: null,
    landedAt: null,
    aircraftState: null,
    radioState: null,
    phase: "awaiting_socket",
  };
  const ticket = randomBytes(32).toString("base64url");
  const result = await redis.eval(
    `if redis.call('EXISTS', KEYS[1]) == 1 then return 'USER' end
     if redis.call('EXISTS', KEYS[2]) == 1 then return 'CALLSIGN' end
     redis.call('SET', KEYS[1], ARGV[1], 'EX', 45)
     redis.call('SET', KEYS[2], ARGV[1], 'EX', 45)
     redis.call('SET', KEYS[3], ARGV[2], 'EX', 45)
     redis.call('SET', KEYS[4], ARGV[3], 'EX', 30)
     redis.call('ZADD', KEYS[5], ARGV[4], ARGV[1])
     redis.call('SET', KEYS[6], '[]', 'EX', 45)
     return 'OK'`,
    {
      keys: [
        userKey(session.userId),
        callsignKey(session.callsign),
        sessionKey(session.id),
        ticketKey(ticket),
        DEADLINES_KEY,
        historyKey(session.id),
      ],
      arguments: [
        session.id,
        JSON.stringify(compactSession(session)),
        JSON.stringify({
          role: "network",
          sessionId: session.id,
          userId: session.userId,
          authSessionId: session.authSessionId,
        } satisfies TicketRecord),
        String(Date.now() + 45_000),
      ],
    },
  );
  if (result === "USER") throw new Error("NETWORK_USER_CONFLICT");
  if (result === "CALLSIGN") throw new Error("NETWORK_CALLSIGN_CONFLICT");
  if (result !== "OK") throw new Error("NETWORK_RESERVATION_FAILED");
  return {
    session,
    ticket,
    expiresAtUtc: new Date(Date.now() + 30_000).toISOString(),
  };
}

export async function consumeTicket(
  ticket: string,
): Promise<TicketRecord | null> {
  const value = await (
    await getRedis()
  ).sendCommand(["GETDEL", ticketKey(ticket)]);
  if (typeof value !== "string") return null;
  return JSON.parse(value) as TicketRecord;
}

export async function getLiveSession(
  id: string,
): Promise<LiveNetworkSession | null> {
  const [value, history] = await (
    await getRedis()
  ).mGet([sessionKey(id), historyKey(id)]);
  return value ? parseStoredSession(value, history ?? null) : null;
}

export async function hasLiveSession(id: string): Promise<boolean> {
  return (await (await getRedis()).exists(sessionKey(id))) === 1;
}

export async function activateSession(
  id: string,
): Promise<LiveNetworkSession | null> {
  const session = await getLiveSession(id);
  if (!session) return null;
  session.phase = "connected";
  session.lastHeartbeatAt = new Date().toISOString();
  await saveLiveSession(session, true);
  return session;
}

export async function markSessionReconnecting(
  id: string,
): Promise<LiveNetworkSession | null> {
  const session = await getLiveSession(id);
  if (!session) return null;
  session.phase = "reconnecting";
  session.lastHeartbeatAt = new Date().toISOString();
  const redis = await getRedis();
  const ttlSeconds = realtimeConfig.reconnectGraceSeconds;
  await redis
    .multi()
    .set(sessionKey(session.id), JSON.stringify(compactSession(session)), {
      EX: ttlSeconds,
    })
    .set(historyKey(session.id), JSON.stringify(session.positionHistory), {
      EX: ttlSeconds,
    })
    .set(userKey(session.userId), session.id, { EX: ttlSeconds })
    .set(callsignKey(session.callsign), session.id, { EX: ttlSeconds })
    .zAdd(DEADLINES_KEY, {
      score: Date.now() + ttlSeconds * 1000,
      value: session.id,
    })
    .exec();
  return session;
}

async function saveLiveSession(
  session: LiveNetworkSession,
  persistHistory = false,
): Promise<void> {
  const redis = await getRedis();
  const ttl = SESSION_STALE_SECONDS + 10;
  const deadline = Date.now() + SESSION_STALE_SECONDS * 1000;
  const transaction = redis
    .multi()
    .set(sessionKey(session.id), JSON.stringify(compactSession(session)), {
      EX: ttl,
    })
    .set(userKey(session.userId), session.id, { EX: ttl })
    .set(callsignKey(session.callsign), session.id, { EX: ttl })
    .zAdd(DEADLINES_KEY, { score: deadline, value: session.id });
  if (persistHistory) {
    transaction.set(
      historyKey(session.id),
      JSON.stringify(session.positionHistory),
      { EX: ttl },
    );
  } else {
    transaction.expire(historyKey(session.id), ttl);
  }
  await transaction.exec();
}

export function advanceSessionMessage(
  session: LiveNetworkSession,
  sequence: number,
  update?: {
    position?: PositionPayload;
    aircraftState?: AircraftStatePayload;
    radioState?: RadioStatePayload;
  },
  sourceTimestamp = new Date().toISOString(),
  serverReceivedAtUtc = new Date().toISOString(),
): { session: LiveNetworkSession; historyAppended: boolean } {
  if (sequence <= session.lastSequence)
    throw new Error("NETWORK_SEQUENCE_REJECTED");
  const next = {
    ...session,
    lastSequence: sequence,
    lastHeartbeatAt: new Date().toISOString(),
  };
  let historyAppended = false;
  if (update?.position) {
    const positionSequence = update.position.positionSequence ?? sequence;
    if (positionSequence <= session.lastPositionSequence)
      throw new Error("NETWORK_POSITION_SEQUENCE_REJECTED");
    const distance = accumulateDistance(
      {
        distanceNm: session.distanceNm,
        distanceAnchorPosition:
          session.distanceAnchorPosition ?? session.lastPosition,
        distanceAnchorAtUtc:
          session.distanceAnchorAtUtc ??
          session.lastPositionServerReceivedAtUtc,
        distanceRebaseCandidate: session.distanceRebaseCandidate ?? null,
      },
      update.position,
      serverReceivedAtUtc,
    );
    next.distanceNm = distance.distanceNm;
    next.distanceAnchorPosition = distance.distanceAnchorPosition;
    next.distanceAnchorAtUtc = distance.distanceAnchorAtUtc;
    next.distanceRebaseCandidate = distance.distanceRebaseCandidate;
    next.lastPosition = update.position;
    next.lastPositionSequence = positionSequence;
    next.lastPositionSourceTimestamp = sourceTimestamp;
    next.lastPositionServerReceivedAtUtc = serverReceivedAtUtc;
    const previousPoint = session.positionHistory.at(-1);
    const elapsed = previousPoint
      ? Date.parse(serverReceivedAtUtc) - Date.parse(previousPoint.timestamp)
      : Number.POSITIVE_INFINITY;
    const moved = previousPoint
      ? haversineNm(previousPoint, update.position)
      : Number.POSITIVE_INFINITY;
    const headingChange = previousPoint
      ? Math.abs(
          ((update.position.headingDeg - previousPoint.headingDeg + 540) %
            360) -
            180,
        )
      : Number.POSITIVE_INFINITY;
    if (elapsed >= 5_000 || moved >= 0.15 || headingChange >= 8) {
      next.positionHistory = [
        ...(session.positionHistory ?? []),
        { ...update.position, timestamp: serverReceivedAtUtc },
      ].slice(-2_000);
      historyAppended = true;
    }
    const sampleTime = Date.parse(serverReceivedAtUtc);
    const airborne =
      !update.position.onGround &&
      (update.position.groundSpeedKts >= 45 ||
        update.position.altitudeFeet >= 300);
    if (airborne) {
      next.airborneCandidateAt ??= serverReceivedAtUtc;
      if (
        !next.departedAt &&
        sampleTime - Date.parse(next.airborneCandidateAt) >= 15_000
      ) {
        next.departedAt = serverReceivedAtUtc;
      }
      next.landingCandidateAt = null;
      next.landedAt = null;
    } else {
      next.airborneCandidateAt = null;
      const stableLanding =
        Boolean(next.departedAt) &&
        update.position.onGround &&
        (update.position.altitudeAglFeet == null ||
          update.position.altitudeAglFeet <= 15) &&
        update.position.groundSpeedKts <= 50;
      if (stableLanding) {
        next.landingCandidateAt ??= serverReceivedAtUtc;
        if (
          !next.landedAt &&
          sampleTime - Date.parse(next.landingCandidateAt) >= 30_000
        ) {
          next.landedAt = serverReceivedAtUtc;
        }
      } else {
        next.landingCandidateAt = null;
        next.landedAt = null;
      }
    }
  }
  if (update?.aircraftState) next.aircraftState = update.aircraftState;
  if (update?.radioState) next.radioState = update.radioState;
  return { session: next, historyAppended };
}

export async function persistLiveSession(
  session: LiveNetworkSession,
  persistHistory = false,
): Promise<void> {
  await saveLiveSession(session, persistHistory);
}

export async function updateSessionMessage(
  session: LiveNetworkSession,
  sequence: number,
  update?: {
    position?: PositionPayload;
    aircraftState?: AircraftStatePayload;
    radioState?: RadioStatePayload;
  },
  sourceTimestamp = new Date().toISOString(),
  serverReceivedAtUtc = new Date().toISOString(),
): Promise<LiveNetworkSession> {
  const advanced = advanceSessionMessage(
    session,
    sequence,
    update,
    sourceTimestamp,
    serverReceivedAtUtc,
  );
  await persistLiveSession(advanced.session, advanced.historyAppended);
  return advanced.session;
}

export function buildLiveAircraft(
  session: LiveNetworkSession,
): LiveAircraft | null {
  if (!session.lastPosition) return null;
  const routeWaypoints = [
    session.departure,
    ...session.route.split(/\s+/),
    session.destination,
  ]
    .map((token) => token.trim().toUpperCase())
    .filter((token, index, values) => token && values.indexOf(token) === index)
    .flatMap((token) => {
      const airport = airportPosition(token);
      return airport
        ? [
            {
              id: airport.icao,
              name: airport.icao,
              latitude: airport.latitude,
              longitude: airport.longitude,
            },
          ]
        : [];
    });
  return {
    connectionId: session.id,
    networkSessionId: session.id,
    pilotId: session.pilotId,
    pilotDisplayName: session.displayName,
    callsign: session.callsign,
    aircraftIcao: session.aircraftIcao,
    wakeCategory: session.wakeCategory ?? null,
    airlineIcao: session.airlineIcao,
    liveryIdentifier: session.liveryIdentifier,
    registration: session.registration,
    departureIcao: session.departure,
    destinationIcao: session.destination,
    alternateIcao: session.alternate,
    flightPlanId: session.flightPlanId,
    flightPlanRoute: session.route,
    simulator: session.simulator,
    onlineSince: session.startedAt,
    connectionStatus: "connected",
    // Heartbeat (and every other accepted message) refreshes lastHeartbeatAt.
    // Preferring last position time left radar icons "stale"/gray while the
    // session was still alive on heartbeats alone.
    lastUpdateTimestamp: session.lastHeartbeatAt,
    positionSequence: session.lastPositionSequence,
    sourceTimestamp:
      session.lastPositionSourceTimestamp ?? session.lastHeartbeatAt,
    serverReceivedAtUtc:
      session.lastPositionServerReceivedAtUtc ?? session.lastHeartbeatAt,
    position: session.lastPosition,
    positionHistory: session.positionHistory,
    routeWaypoints,
    aircraftState: session.aircraftState,
    radioState: session.radioState,
  };
}

export async function publishAircraft(
  session: LiveNetworkSession,
  kind: "position" | "state" | "radio" = "position",
  sourceInstanceId?: string,
): Promise<LiveAircraft | null> {
  const aircraft = buildLiveAircraft(session);
  if (!aircraft) return null;
  const redis = await getRedis();
  const compactAircraft = compactAircraftUpdate(aircraft);
  await redis
    .multi()
    .set(aircraftKey(session.id), JSON.stringify(compactAircraft), {
      EX: realtimeConfig.aircraftTtlSeconds,
    })
    .sAdd(AIRCRAFT_INDEX_KEY, session.id)
    .expire(AIRCRAFT_INDEX_KEY, realtimeConfig.aircraftTtlSeconds * 2)
    .exec();
  await redis.publish(
    NETWORK_CHANNEL,
    JSON.stringify({
      type: "aircraft_update",
      kind,
      aircraft: compactAircraft,
      sourceInstanceId,
    }),
  );
  return aircraft;
}

export async function listAircraft(
  options: { includeHistory?: boolean } = {},
): Promise<LiveAircraft[]> {
  const includeHistory = options.includeHistory ?? true;
  const redis = await getRedis();
  const ids = await redis.sMembers(AIRCRAFT_INDEX_KEY);
  if (ids.length === 0) return [];
  const values = await redis.mGet(ids.map(aircraftKey));
  const histories = includeHistory ? await redis.mGet(ids.map(historyKey)) : [];
  const missing = ids.filter((_, index) => values[index] === null);
  if (missing.length > 0) await redis.sRem(AIRCRAFT_INDEX_KEY, missing);
  return values.flatMap((value, index) => {
    if (!value) return [];
    const aircraft = JSON.parse(value) as LiveAircraft;
    if (!includeHistory) return [compactAircraftUpdate(aircraft)];
    return [
      {
        ...aircraft,
        positionHistory:
          histories[index] != null
            ? parseHistory(histories[index] ?? null)
            : (aircraft.positionHistory ?? []),
      },
    ];
  });
}

export async function endNetworkSession(
  id: string,
  reason: string,
): Promise<LiveNetworkSession | null> {
  const redis = await getRedis();
  const value = await redis.eval(
    `local raw = redis.call('GET', KEYS[1])
     local history = redis.call('GET', KEYS[6])
     if raw then
       local session = cjson.decode(raw)
       local userKey = ARGV[3] .. session.userId
       local callsignKey = ARGV[4] .. session.callsign
       if redis.call('GET', userKey) == ARGV[1] then redis.call('DEL', userKey) end
       if redis.call('GET', callsignKey) == ARGV[1] then redis.call('DEL', callsignKey) end
     end
     redis.call('DEL', KEYS[1])
     redis.call('DEL', KEYS[2])
     redis.call('SREM', KEYS[3], ARGV[1])
     redis.call('ZREM', KEYS[4], ARGV[1])
     if history then redis.call('EXPIRE', KEYS[6], tonumber(ARGV[5])) end
     redis.call('PUBLISH', KEYS[5], cjson.encode({type='aircraft_removed', sessionId=ARGV[1], reason=ARGV[2]}))
     return {raw or false, history or false}`,
    {
      keys: [
        sessionKey(id),
        aircraftKey(id),
        AIRCRAFT_INDEX_KEY,
        DEADLINES_KEY,
        NETWORK_CHANNEL,
        historyKey(id),
      ],
      arguments: [
        id,
        reason,
        "avl:network:user:",
        "avl:network:callsign:",
        "900",
      ],
    },
  );
  if (!Array.isArray(value) || typeof value[0] !== "string") return null;
  return parseStoredSession(
    value[0],
    typeof value[1] === "string" ? value[1] : null,
  );
}

export async function expiredSessionIds(): Promise<string[]> {
  return (await getRedis()).zRangeByScore(DEADLINES_KEY, 0, Date.now());
}

export async function activeSessionForUser(
  userId: string,
): Promise<string | null> {
  return (await getRedis()).get(userKey(userId));
}

export const networkTiming = {
  heartbeatIntervalSeconds: HEARTBEAT_INTERVAL_SECONDS,
  staleSeconds: SESSION_STALE_SECONDS,
} as const;
