import { randomUUID } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import type { RedisClientType } from "redis";
import { WebSocket, WebSocketServer, type RawData } from "ws";

import { parseClientVersionPolicy } from "@/domain/client-version";
import {
  AccountStatus,
  BanScope,
  PrismaClient,
  SessionClientType,
} from "@/generated/prisma/client";
import { recordOperationalMetric } from "@/operations/metric-buffer";
import {
  applyFlightLifecycle,
  finalizeFlightLifecycle,
} from "@/server/flight-lifecycle";

import {
  activateSession,
  activeSessionForUser,
  advanceSessionMessage,
  ACTIVE_FLIGHT_PLAN_CHANNEL,
  buildLiveAircraft,
  clearRealtimeReady,
  consumeTicket,
  endNetworkSession,
  expiredSessionIds,
  getLiveSession,
  getRedis,
  hasLiveSession,
  markSessionReconnecting,
  listAircraft,
  markRealtimeReady,
  NETWORK_CHANNEL,
  persistLiveSession,
  publishAircraft,
  realtimeReadiness,
  type LiveNetworkSession,
} from "./network-state";
import { realtimeConfig } from "./config";
import { haversineNm, interestTier, tierIntervalMs } from "./interest";
import {
  decideAircraftDelivery,
  type AircraftDeliveryCursor,
} from "./delivery-cursor";
import { evaluateRealtimeClientVersion } from "./client-version";
import { decideOutboundFlow } from "./flow-control";
import { cleanupRejectedNetworkSession } from "./rejected-session";
import {
  authenticateMessageSchema,
  clientMessageSchema,
  MAX_MESSAGE_BYTES,
  normalizeRealtimeSourceTimestamp,
  PROTOCOL_VERSION,
  serverMessage,
  type LiveAircraft,
} from "./protocol";
import { compactAircraftUpdate } from "./transport";
import { sessionClientTypeForRealtimeRole } from "./auth-session-type";
import { realtimeClientIp, RealtimeConnectionGuard } from "./connection-guard";
import { NetworkSocketOwnership } from "./network-socket-ownership";
import {
  CHAT_CHANNEL,
  buildNearbyPilotsPayload,
  chatAckPayload,
  clearFrequencyMembership,
  encodeDmDeliverable,
  encodeFrequencyDeliverable,
  handleDmChatSend,
  handleFrequencyChatSend,
  getDmHistory,
  listBlockedUserIds,
  listDmConversations,
  markDmRead,
  publicDmConversation,
  publicDmHistory,
  publishChatEvent,
  purgeExpiredDmMessages,
  resolveConversationPeer,
  setUserBlock,
  syncFrequencyMembership,
  type ChatPubSubEvent,
} from "./chat";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl)
  throw new Error("DATABASE_URL is required by the realtime service.");
const database = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
const allowedOrigins = new Set(
  (process.env.AVL_ALLOWED_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
);
const host = process.env.AVL_WS_BIND_HOST ?? "127.0.0.1";
const port = Number(process.env.AVL_WS_BIND_PORT ?? 3001);

interface ConnectionState {
  authenticated: boolean;
  claimedNetworkSessionId?: string;
  role: "network" | "radar" | "control" | null;
  session: LiveNetworkSession | null;
  userId: string | null;
  authSessionId: string | null;
  serverSequence: number;
  messageWindowStartedAt: number;
  messagesInWindow: number;
  ended: boolean;
  readinessTimeout: ReturnType<typeof setTimeout> | null;
  interestInitialized: boolean;
  closed: boolean;
  messageChain: Promise<void>;
  pendingInboundMessages: number;
  lastSessionValidationAtMilliseconds: number;
  pendingPersistence: PendingPersistence | null;
  persistenceTask: Promise<void> | null;
  persistenceWrites: number;
  persistenceCoalesced: number;
  backpressureStartedAt: number | null;
  droppedOutboundMessages: number;
  inboundPositionMessages: number;
  outboundNearPositionMessages: number;
  outboundMediumPositionMessages: number;
  outboundFarPositionMessages: number;
  subscriptions: Map<string, AircraftDeliveryCursor>;
  clientIp: string;
  admissionReleased: boolean;
  lastPongAtMilliseconds: number;
  chatNearbyEnabled: boolean;
  lastNearbyPushAtMilliseconds: number;
  chatBlockedUserIds: Set<string>;
  chatBlockCacheExpiresAtMilliseconds: number;
  clockSkewReported: boolean;
}

type AircraftUpdateKind = "position" | "state" | "radio";
interface PendingPersistence {
  session: LiveNetworkSession;
  kind: AircraftUpdateKind;
  persistHistory: boolean;
}

const clients = new Map<WebSocket, ConnectionState>();
const aircraftCache = new Map<string, LiveAircraft>();
const networkSessionUserCache = new Map<
  string,
  { userId: string; expiresAtMilliseconds: number }
>();
const realtimeInstanceId = randomUUID();
let readinessTimer: ReturnType<typeof setInterval> | undefined;
let aircraftCacheTimer: ReturnType<typeof setInterval> | undefined;
let diagnosticsTimer: ReturnType<typeof setInterval> | undefined;
let transportHeartbeatTimer: ReturnType<typeof setInterval> | undefined;
let dmRetentionTimer: ReturnType<typeof setInterval> | undefined;
let shutdownPromise: Promise<void> | undefined;
let shuttingDown = false;

const lossyMessageTypes = new Set([
  "nearby_aircraft_update",
  "heartbeat_ack",
  "chat_nearby_pilots",
]);
const NEARBY_PILOTS_INTERVAL_MS = 1_500;
const CHAT_BLOCK_CACHE_MS = 10_000;
const NETWORK_SESSION_USER_CACHE_MS = 30_000;
const AIRCRAFT_CACHE_REFRESH_MS = 30_000;
const DIAGNOSTICS_INTERVAL_MS = 10_000;
const HEAP_WARNING_BYTES = 512 * 1024 * 1024;
const MAX_AUTHENTICATED_CONNECTIONS_PER_USER = 5;
const MAX_NETWORK_SNAPSHOT_AIRCRAFT = 100;
const connectionGuard = new RealtimeConnectionGuard();
const networkSocketOwnership = new NetworkSocketOwnership<WebSocket>();

function send(
  socket: WebSocket,
  state: ConnectionState,
  type: string,
  payload: unknown,
): void {
  if (socket.readyState !== WebSocket.OPEN) return;
  const flow = decideOutboundFlow({
    bufferedBytes: socket.bufferedAmount,
    pressureStartedAt: state.backpressureStartedAt,
    nowMilliseconds: Date.now(),
    // Radar viewers must not lose aircraft freshness/removal under pressure;
    // dropped nearby_aircraft_update left icons gray while sessions were live.
    lossy: lossyMessageTypes.has(type) && state.role !== "radar",
    softLimitBytes: realtimeConfig.maxBufferedBytes,
    maxPressureMilliseconds: realtimeConfig.maxBackpressureMs,
  });
  state.backpressureStartedAt = flow.pressureStartedAt;
  if (flow.decision === "drop") {
    state.droppedOutboundMessages += 1;
    return;
  }
  if (flow.decision === "close") {
    console.warn("Closing slow realtime consumer", {
      role: state.role,
      bufferedBytes: socket.bufferedAmount,
      droppedMessages: state.droppedOutboundMessages,
    });
    socket.close(1013, "Slow realtime consumer");
    return;
  }
  state.serverSequence += 1;
  const message = serverMessage(
    type,
    state.session?.id ?? null,
    state.serverSequence,
    payload,
  );
  socket.send(message, (error) => {
    if (!error) return;
    console.warn("Realtime send failed", {
      role: state.role,
      message: error.message,
    });
    if (socket.readyState === WebSocket.OPEN) socket.terminate();
  });
}

function copyRawData(raw: RawData): Buffer {
  if (Array.isArray(raw)) return Buffer.concat(raw);
  if (raw instanceof ArrayBuffer) return Buffer.from(raw);
  return Buffer.from(raw);
}

function sendInterestRemoval(
  socket: WebSocket,
  state: ConnectionState,
  networkSessionId: string,
  reason: string,
): void {
  if (!state.subscriptions.delete(networkSessionId)) return;
  send(socket, state, "aircraft_removed", { networkSessionId, reason });
}

function deliverAircraft(
  socket: WebSocket,
  state: ConnectionState,
  aircraft: LiveAircraft,
  kind: "position" | "state" | "radio",
  nowMilliseconds = Date.now(),
): void {
  if (
    state.role !== "network" ||
    !state.session?.lastPosition ||
    aircraft.networkSessionId === state.session.id
  )
    return;

  const previous = state.subscriptions.get(aircraft.networkSessionId);
  const distance = haversineNm(state.session.lastPosition, aircraft.position);
  const tier = interestTier(distance, previous?.tier ?? null, realtimeConfig);
  if (!tier) {
    sendInterestRemoval(
      socket,
      state,
      aircraft.networkSessionId,
      "out_of_range",
    );
    return;
  }

  // Keep every connection's interest state strictly bounded. A snapshot starts
  // with the nearest aircraft; later broadcasts must not grow that compact
  // cursor map without limit during long-running sessions.
  if (!previous && state.subscriptions.size >= MAX_NETWORK_SNAPSHOT_AIRCRAFT)
    return;

  const interval = tierIntervalMs(tier, realtimeConfig);
  const decision = decideAircraftDelivery(
    previous,
    kind,
    aircraft.positionSequence,
    tier,
    nowMilliseconds,
    interval,
  );
  state.subscriptions.set(aircraft.networkSessionId, decision.cursor);
  if (!decision.deliver) return;
  send(socket, state, "nearby_aircraft_update", {
    aircraft,
    interestTier: tier,
  });
  if (kind === "position") {
    if (tier === "near") state.outboundNearPositionMessages += 1;
    else if (tier === "medium") state.outboundMediumPositionMessages += 1;
    else state.outboundFarPositionMessages += 1;
  }
}

function broadcastAircraftLocally(
  aircraft: LiveAircraft,
  kind: AircraftUpdateKind,
): void {
  aircraftCache.set(aircraft.networkSessionId, compactAircraftUpdate(aircraft));
  for (const [peerSocket, peerState] of clients) {
    if (!peerState.authenticated) continue;
    if (peerState.role === "radar") {
      send(peerSocket, peerState, "nearby_aircraft_update", { aircraft });
    } else {
      deliverAircraft(peerSocket, peerState, aircraft, kind);
    }
  }
}

function queueSessionPersistence(
  socket: WebSocket,
  state: ConnectionState,
  pending: PendingPersistence,
): void {
  if (state.pendingPersistence) {
    state.persistenceCoalesced += 1;
    pending.persistHistory ||= state.pendingPersistence.persistHistory;
    if (
      pending.kind === "position" &&
      state.pendingPersistence.kind !== "position"
    )
      pending.kind = state.pendingPersistence.kind;
  }
  state.pendingPersistence = pending;
  if (state.persistenceTask) return;

  state.persistenceTask = (async () => {
    while (state.pendingPersistence) {
      const current = state.pendingPersistence;
      state.pendingPersistence = null;
      await persistLiveSession(current.session, current.persistHistory);
      await publishAircraft(current.session, current.kind, realtimeInstanceId);
      state.persistenceWrites += 1;
    }
  })()
    .catch((error) => {
      console.error("Realtime persistence pump failed", {
        message: error instanceof Error ? error.message : "unknown",
      });
      if (socket.readyState === WebSocket.OPEN)
        socket.close(1011, "Realtime persistence failed");
    })
    .finally(() => {
      state.persistenceTask = null;
      if (state.pendingPersistence && socket.readyState === WebSocket.OPEN)
        queueSessionPersistence(socket, state, state.pendingPersistence);
    });
}

async function flushSessionPersistence(state: ConnectionState): Promise<void> {
  while (state.persistenceTask) await state.persistenceTask;
}

async function sendInterestSnapshot(
  socket: WebSocket,
  state: ConnectionState,
): Promise<void> {
  if (state.role !== "network" || !state.session?.lastPosition) return;
  const now = Date.now();
  // Hydrate directly from Redis for the first client snapshot. Relying only on
  // the per-process cache made a newly connected pilot miss aircraft that were
  // already active on another realtime replica until a later cache refresh.
  const persistedAircraft = await listAircraft({ includeHistory: false });
  // Do not retain a per-connection copy after the snapshot; subscriptions only
  // keep the compact cursor for the nearest bounded set.
  const candidates =
    persistedAircraft.length > 0 ? persistedAircraft : aircraftCache.values();
  const aircraft: Array<{ aircraft: LiveAircraft; distance: number }> = [];
  state.subscriptions.clear();
  for (const candidate of candidates) {
    if (candidate.networkSessionId === state.session.id) continue;
    const distance = haversineNm(
      state.session.lastPosition,
      candidate.position,
    );
    const tier = interestTier(distance, null, realtimeConfig);
    if (!tier) continue;
    aircraft.push({ aircraft: candidate, distance });
  }
  aircraft.sort((left, right) => left.distance - right.distance);
  const selected = aircraft.slice(0, MAX_NETWORK_SNAPSHOT_AIRCRAFT);
  for (const { aircraft: candidate } of selected) {
    const distance = haversineNm(
      state.session.lastPosition,
      candidate.position,
    );
    const tier = interestTier(distance, null, realtimeConfig);
    if (!tier) continue;
    state.subscriptions.set(candidate.networkSessionId, {
      tier,
      lastPositionSentAtMilliseconds: now,
      nextPositionDueAtMilliseconds: now + tierIntervalMs(tier, realtimeConfig),
      lastPositionSequence: candidate.positionSequence,
    });
  }
  state.interestInitialized = true;
  send(socket, state, "nearby_aircraft_snapshot", {
    aircraft: selected.map((value) => value.aircraft),
  });
}

async function reconcileInterest(
  socket: WebSocket,
  state: ConnectionState,
): Promise<void> {
  if (!state.interestInitialized) {
    await sendInterestSnapshot(socket, state);
    await maybePushNearbyPilots(socket, state);
    return;
  }
  const now = Date.now();
  for (const aircraft of aircraftCache.values()) {
    deliverAircraft(socket, state, aircraft, "position", now);
  }
  for (const sessionId of [...state.subscriptions.keys()]) {
    if (!aircraftCache.has(sessionId))
      sendInterestRemoval(socket, state, sessionId, "stale");
  }
  await maybePushNearbyPilots(socket, state);
}

async function maybePushNearbyPilots(
  socket: WebSocket,
  state: ConnectionState,
  force = false,
): Promise<void> {
  if (!state.chatNearbyEnabled || state.role !== "network" || !state.session)
    return;
  const now = Date.now();
  if (
    !force &&
    now - state.lastNearbyPushAtMilliseconds < NEARBY_PILOTS_INTERVAL_MS
  )
    return;
  state.lastNearbyPushAtMilliseconds = now;
  if (now >= state.chatBlockCacheExpiresAtMilliseconds) {
    state.chatBlockedUserIds = await listBlockedUserIds(
      database,
      state.session.userId,
    );
    state.chatBlockCacheExpiresAtMilliseconds = now + CHAT_BLOCK_CACHE_MS;
  }
  const peers: Array<{
    networkSessionId: string;
    pilotId: string;
    displayName: string;
    callsign: string;
    distanceNm: number;
  }> = [];
  for (const [sessionId, cursor] of state.subscriptions) {
    if (cursor.tier !== "near" && cursor.tier !== "medium") continue;
    const aircraft = aircraftCache.get(sessionId);
    if (!aircraft || !state.session.lastPosition) continue;
    const peerUserId = await userIdForNetworkSession(sessionId, now);
    if (!peerUserId || state.chatBlockedUserIds.has(peerUserId)) continue;
    peers.push({
      networkSessionId: aircraft.networkSessionId,
      pilotId: aircraft.pilotId,
      displayName: aircraft.pilotDisplayName,
      callsign: aircraft.callsign,
      distanceNm: haversineNm(state.session.lastPosition, aircraft.position),
    });
  }
  send(socket, state, "chat_nearby_pilots", buildNearbyPilotsPayload(peers));
}

async function userIdForNetworkSession(
  networkSessionId: string,
  nowMilliseconds = Date.now(),
): Promise<string | null> {
  const cached = networkSessionUserCache.get(networkSessionId);
  if (cached && cached.expiresAtMilliseconds > nowMilliseconds)
    return cached.userId;
  const session = await getLiveSession(networkSessionId);
  if (!session) {
    networkSessionUserCache.delete(networkSessionId);
    return null;
  }
  networkSessionUserCache.set(networkSessionId, {
    userId: session.userId,
    expiresAtMilliseconds: nowMilliseconds + NETWORK_SESSION_USER_CACHE_MS,
  });
  return session.userId;
}

function deliverChatEvent(event: ChatPubSubEvent): void {
  if (event.type === "block_changed") {
    for (const [socket, state] of clients) {
      if (
        state.role === "network" &&
        state.session &&
        (state.session.userId === event.blockerUserId ||
          state.session.userId === event.blockedUserId)
      ) {
        state.chatBlockCacheExpiresAtMilliseconds = 0;
        void maybePushNearbyPilots(socket, state, true).catch(() => undefined);
      }
    }
    return;
  }
  if (event.type === "frequency_message") {
    const payload = encodeFrequencyDeliverable(event);
    const recipients = new Set(event.recipientSessionIds);
    for (const [socket, state] of clients) {
      if (
        state.role === "network" &&
        state.session &&
        recipients.has(state.session.id)
      ) {
        send(socket, state, "chat_frequency_message", payload);
      }
    }
    return;
  }
  for (const [socket, state] of clients) {
    if (state.role !== "network" || !state.session) continue;
    if (
      state.session.id === event.senderSessionId ||
      state.session.id === event.targetNetworkSessionId
    ) {
      send(
        socket,
        state,
        "chat_dm_message",
        encodeDmDeliverable(event, state.session.id),
      );
    }
  }
}

async function dmPeerAvailable(
  session: LiveNetworkSession,
  peerUserId: string,
): Promise<boolean> {
  const targetSessionId = await activeSessionForUser(peerUserId);
  if (!targetSessionId) return false;
  const target = await getLiveSession(targetSessionId);
  if (
    !target ||
    target.phase !== "connected" ||
    !session.lastPosition ||
    !target.lastPosition
  )
    return false;
  const tier = interestTier(
    haversineNm(session.lastPosition, target.lastPosition),
    null,
    realtimeConfig,
  );
  return tier === "near" || tier === "medium";
}

async function validAuthSession(
  id: string,
  userId: string,
  expectedType?: SessionClientType,
): Promise<boolean> {
  const now = new Date();
  const session = await database.session.findFirst({
    where: {
      id,
      userId,
      revokedAt: null,
      expiresAt: { gt: now },
      ...(expectedType ? { clientType: expectedType } : {}),
      user: {
        status: AccountStatus.ACTIVE,
        emailVerifiedAt: { not: null },
        deletedAt: null,
      },
    },
    select: { userId: true },
  });
  if (!session) return false;
  return !(await database.ban.findFirst({
    where: {
      userId,
      revokedAt: null,
      startsAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      scope:
        expectedType === SessionClientType.AVLPILOT
          ? { in: [BanScope.ACCOUNT, BanScope.NETWORK] }
          : BanScope.ACCOUNT,
    },
    select: { id: true },
  }));
}

async function persistEnded(
  session: LiveNetworkSession,
  reason: string,
): Promise<void> {
  await finalizeFlightLifecycle(database, session, reason);
  const endedAt = new Date();
  await database.$transaction([
    database.networkSessionRecord.upsert({
      where: { id: session.id },
      update: {},
      create: {
        id: session.id,
        userId: session.userId,
        flightPlanId: session.flightPlanId,
        authSessionId: session.authSessionId,
        callsign: session.callsign,
        aircraftIcao: session.aircraftIcao,
        simulator: session.simulator,
        clientVersion: session.clientVersion,
        clientInstanceHash: session.clientInstanceHash,
        startedAt: new Date(session.startedAt),
        endedAt,
        endReason: reason.slice(0, 80),
        durationSeconds: Math.max(
          0,
          Math.round(
            (endedAt.getTime() - Date.parse(session.startedAt)) / 1000,
          ),
        ),
        distanceNm: session.distanceNm,
        ...(session.lastPosition
          ? {
              finalLatitude: session.lastPosition.latitude,
              finalLongitude: session.lastPosition.longitude,
              finalAltitudeFt: session.lastPosition.altitudeFeet,
            }
          : {}),
        actualAircraftIcao: session.aircraftIcao,
        airlineIcao: session.airlineIcao || null,
        livery: session.liveryIdentifier || null,
      },
    }),
    database.auditLog.create({
      data: {
        userId: session.userId,
        sessionId: session.authSessionId,
        event: "NETWORK_SESSION_ENDED",
        outcome: "SUCCESS",
        metadata: { networkSessionId: session.id, reason: reason.slice(0, 80) },
      },
    }),
  ]);
}

async function endSocketSession(
  state: ConnectionState,
  reason: string,
): Promise<void> {
  if (state.ended || !state.session) return;
  state.ended = true;
  const sessionId = state.session.id;
  await clearFrequencyMembership(sessionId).catch(() => undefined);
  const ended = await endNetworkSession(sessionId, reason);
  if (ended) await persistEnded(ended, reason);
  aircraftCache.delete(sessionId);
  // Notify local peers immediately; Redis pub/sub is also emitted by
  // endNetworkSession but same-instance radar used to wait on that round-trip.
  for (const [peerSocket, peerState] of clients) {
    if (!peerState.authenticated) continue;
    if (peerState.role === "radar") {
      send(peerSocket, peerState, "aircraft_removed", {
        networkSessionId: sessionId,
        reason,
      });
    } else {
      sendInterestRemoval(peerSocket, peerState, sessionId, reason);
    }
  }
}

const server = new WebSocketServer({
  host,
  port,
  maxPayload: MAX_MESSAGE_BYTES,
  perMessageDeflate: false,
});

server.on("connection", (socket, request) => {
  const origin = request.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    socket.close(1008, "Origin rejected");
    return;
  }
  const clientIp = realtimeClientIp(request);
  const admission = connectionGuard.admit(clientIp);
  if (!admission.allowed) {
    socket.close(1013, "Realtime service busy");
    return;
  }
  const state: ConnectionState = {
    authenticated: false,
    role: null,
    session: null,
    userId: null,
    authSessionId: null,
    serverSequence: 0,
    messageWindowStartedAt: Date.now(),
    messagesInWindow: 0,
    ended: false,
    readinessTimeout: null,
    interestInitialized: false,
    closed: false,
    messageChain: Promise.resolve(),
    pendingInboundMessages: 0,
    lastSessionValidationAtMilliseconds: 0,
    pendingPersistence: null,
    persistenceTask: null,
    persistenceWrites: 0,
    persistenceCoalesced: 0,
    backpressureStartedAt: null,
    droppedOutboundMessages: 0,
    inboundPositionMessages: 0,
    outboundNearPositionMessages: 0,
    outboundMediumPositionMessages: 0,
    outboundFarPositionMessages: 0,
    subscriptions: new Map(),
    clientIp,
    admissionReleased: false,
    lastPongAtMilliseconds: Date.now(),
    chatNearbyEnabled: true,
    lastNearbyPushAtMilliseconds: 0,
    chatBlockedUserIds: new Set(),
    chatBlockCacheExpiresAtMilliseconds: 0,
    clockSkewReported: false,
  };
  clients.set(socket, state);
  socket.on("pong", () => {
    state.lastPongAtMilliseconds = Date.now();
  });
  const authTimeout = setTimeout(
    () => socket.close(1008, "Authentication timeout"),
    5_000,
  );

  const processMessage = async (raw: Buffer): Promise<void> => {
    try {
      if (state.closed || socket.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (now - state.messageWindowStartedAt >= 1_000) {
        state.messageWindowStartedAt = now;
        state.messagesInWindow = 0;
      }
      state.messagesInWindow += 1;
      if (state.messagesInWindow > realtimeConfig.maxMessagesPerSecond) {
        socket.close(1008, "Rate limit exceeded");
        return;
      }
      const parsedJson: unknown = JSON.parse(raw.toString());
      if (!state.authenticated) {
        const authMessage = authenticateMessageSchema.safeParse(parsedJson);
        if (!authMessage.success) {
          socket.close(1008, "Authentication required");
          return;
        }
        const ticket = await consumeTicket(authMessage.data.payload.ticket);
        const validSession = ticket
          ? await validAuthSession(
              ticket.authSessionId,
              ticket.userId,
              ticket.role === "network"
                ? SessionClientType.AVLPILOT
                : ticket.role === "control"
                  ? SessionClientType.AVLPILOT
                  : SessionClientType.WEB,
            )
          : false;
        if (!ticket || !validSession) {
          if (ticket?.role === "network")
            await cleanupRejectedNetworkSession(
              ticket.sessionId,
              "authorization-rejected",
            );
          socket.close(1008, "Ticket rejected");
          return;
        }
        if (
          ticket.role === "network" &&
          networkSocketOwnership.isClaimed(ticket.sessionId)
        ) {
          socket.close(1008, "Network session already connected");
          return;
        }
        const authenticatedForUser = [...clients.values()].filter(
          (candidate) =>
            candidate !== state &&
            candidate.authenticated &&
            candidate.userId === ticket.userId,
        ).length;
        if (authenticatedForUser >= MAX_AUTHENTICATED_CONNECTIONS_PER_USER) {
          if (ticket.role === "network")
            await cleanupRejectedNetworkSession(
              ticket.sessionId,
              "connection-capacity-rejected",
            );
          socket.close(1008, "Connection limit reached");
          return;
        }
        if (
          ticket.role === "network" &&
          !networkSocketOwnership.claim(ticket.sessionId, socket)
        ) {
          socket.close(1008, "Network session already connected");
          return;
        }
        if (ticket.role === "network")
          state.claimedNetworkSessionId = ticket.sessionId;
        if (ticket.role === "network") {
          const pendingSession = await getLiveSession(ticket.sessionId);
          const policyId =
            pendingSession &&
            (pendingSession.simulator === "XP11" ||
              pendingSession.simulator === "XP12")
              ? "avlxpilot-test"
              : "avlpilot-stable";
          const policyRecord = await database.clientPolicy.findUnique({
            where: { id: policyId },
            select: {
              minimumVersion: true,
              latestVersion: true,
              downloadUrl: true,
            },
          });
          const policy = policyRecord
            ? parseClientVersionPolicy(policyRecord)
            : null;
          if (!pendingSession || !policy) {
            if (pendingSession)
              await cleanupRejectedNetworkSession(
                ticket.sessionId,
                policy
                  ? "network-session-unavailable"
                  : "client-policy-unavailable",
              );
            send(socket, state, "forced_disconnect", {
              code: policy
                ? "NETWORK_SESSION_UNAVAILABLE"
                : "CLIENT_POLICY_UNAVAILABLE",
              detail: policy
                ? "The AVL Network session is unavailable."
                : "Client version policy is temporarily unavailable.",
            });
            socket.close(1013, "Service temporarily unavailable");
            return;
          }
          const versionDecision = evaluateRealtimeClientVersion(
            authMessage.data.payload.clientVersion,
            pendingSession.clientVersion,
            policy,
            process.env.NODE_ENV === "production",
          );
          if (!versionDecision.accepted) {
            await cleanupRejectedNetworkSession(
              ticket.sessionId,
              "client-version-rejected",
            );
            send(
              socket,
              state,
              versionDecision.messageType,
              versionDecision.payload,
            );
            socket.close(1008, versionDecision.closeReason);
            return;
          }
        }
        clearTimeout(authTimeout);
        state.authenticated = true;
        state.role = ticket.role;
        state.userId = ticket.userId;
        state.authSessionId = ticket.authSessionId;
        if (ticket.role === "network") {
          const session = await activateSession(ticket.sessionId);
          if (!session) {
            socket.close(1008, "Network session unavailable");
            return;
          }
          state.session = session;
          send(socket, state, "authenticated", { role: "network" });
          send(socket, state, "session_ready", {
            networkSessionId: session.id,
            callsign: session.callsign,
            aircraftIcao: session.aircraftIcao,
            heartbeatIntervalSeconds: 10,
            serverTimeUtc: new Date().toISOString(),
          });
          state.readinessTimeout = setTimeout(() => {
            if (!state.session?.lastPosition) {
              send(socket, state, "forced_disconnect", {
                code: "position_timeout",
                detail: "No valid simulator position was received.",
              });
              socket.close(1008, "Position timeout");
            }
          }, 5_000);
          if (session.lastPosition) await sendInterestSnapshot(socket, state);
        } else if (ticket.role === "radar") {
          send(socket, state, "authenticated", { role: "radar" });
          send(socket, state, "nearby_aircraft_snapshot", {
            aircraft: await listAircraft(),
          });
        } else {
          send(socket, state, "authenticated", { role: "control" });
        }
        return;
      }
      if (state.role === "control") {
        const message = parsedJson as {
          messageType?: unknown;
          timestamp?: unknown;
        };
        if (
          message.messageType === "heartbeat" &&
          typeof message.timestamp === "string" &&
          Math.abs(Date.parse(message.timestamp) - now) <= 30_000
        ) {
          send(socket, state, "heartbeat_ack", {});
        }
        return;
      }
      if (state.role !== "network" || !state.session) return;
      // Keep Redis authorization checks out of the 10 Hz movement hot path.
      // Explicit kicks still arrive over the network event channel.
      if (now - state.lastSessionValidationAtMilliseconds >= 5_000) {
        state.lastSessionValidationAtMilliseconds = now;
        if (!(await hasLiveSession(state.session.id))) {
          state.ended = true;
          send(socket, state, "forced_disconnect", {
            code: "network_session_ended",
            detail: "The AVL Network session has ended.",
          });
          socket.close(1008, "Network session ended");
          return;
        }
      }
      const message = clientMessageSchema.safeParse(parsedJson);
      if (!message.success) {
        send(socket, state, "validation_error", {
          code: "invalid_schema",
          detail: "The realtime message schema was rejected.",
        });
        console.warn("Rejected realtime message schema", {
          role: state.role,
          issuePaths: message.error.issues
            .slice(0, 4)
            .map((issue) => issue.path.join(".")),
        });
        return;
      }
      if (message.data.sessionId !== state.session.id) {
        send(socket, state, "validation_error", {
          code: "session_mismatch",
          detail: "The realtime session identifier was rejected.",
        });
        return;
      }
      const normalizedTimestamp = normalizeRealtimeSourceTimestamp(
        message.data.timestamp,
        now,
      );
      if (normalizedTimestamp.clockSkewed && !state.clockSkewReported) {
        state.clockSkewReported = true;
        console.warn("Realtime client clock skew was normalized", {
          role: state.role,
          messageType: message.data.messageType,
        });
      }

      if (
        message.data.messageType === "chat_frequency_send" ||
        message.data.messageType === "chat_dm_send" ||
        message.data.messageType === "chat_nearby_subscribe" ||
        message.data.messageType === "chat_dm_conversations_request" ||
        message.data.messageType === "chat_dm_history_request" ||
        message.data.messageType === "chat_dm_mark_read" ||
        message.data.messageType === "chat_block_set"
      ) {
        try {
          const advanced = advanceSessionMessage(
            state.session,
            message.data.sequence,
            undefined,
            normalizedTimestamp.timestamp,
            new Date(now).toISOString(),
          );
          state.session = advanced.session;
          if (message.data.messageType === "chat_nearby_subscribe") {
            state.chatNearbyEnabled = message.data.payload.enabled !== false;
            await maybePushNearbyPilots(socket, state, true);
            return;
          }
          if (message.data.messageType === "chat_dm_conversations_request") {
            const result = await listDmConversations(
              database,
              state.session.userId,
              message.data.payload.cursor,
              message.data.payload.limit,
            );
            const conversations = await Promise.all(
              result.conversations.map(async (conversation) => ({
                ...publicDmConversation(conversation),
                available:
                  !conversation.blockedByMe &&
                  !conversation.blockedByPeer &&
                  (await dmPeerAvailable(
                    state.session!,
                    conversation.peerUserId,
                  )),
              })),
            );
            send(socket, state, "chat_dm_conversations", {
              requestId: message.data.payload.requestId,
              conversations,
              nextCursor: result.nextCursor,
              serverTimestamp: new Date().toISOString(),
            });
            return;
          }
          if (message.data.messageType === "chat_dm_history_request") {
            const history = await getDmHistory(
              database,
              state.session.userId,
              message.data.payload.conversationId,
              message.data.payload.beforeMessageId,
              message.data.payload.limit,
            );
            if (!history) {
              send(socket, state, "chat_error", {
                clientMessageId: message.data.payload.requestId,
                code: "CONVERSATION_UNAVAILABLE",
                detail: "That conversation is unavailable.",
              });
              return;
            }
            send(socket, state, "chat_dm_history", {
              requestId: message.data.payload.requestId,
              ...publicDmHistory(history),
              available:
                !history.blockedByMe &&
                !history.blockedByPeer &&
                (await dmPeerAvailable(state.session, history.peerUserId)),
              serverTimestamp: new Date().toISOString(),
            });
            return;
          }
          if (message.data.messageType === "chat_dm_mark_read") {
            const marked = await markDmRead(
              database,
              state.session.userId,
              message.data.payload.conversationId,
              message.data.payload.throughMessageId,
            );
            if (marked) {
              send(socket, state, "chat_dm_read", {
                conversationId: message.data.payload.conversationId,
                throughMessageId: message.data.payload.throughMessageId,
              });
            }
            return;
          }
          if (message.data.messageType === "chat_block_set") {
            let peerUserId: string | null = null;
            if (message.data.payload.targetNetworkSessionId) {
              const target = await getLiveSession(
                message.data.payload.targetNetworkSessionId,
              );
              peerUserId = target?.userId ?? null;
            } else if (message.data.payload.conversationId) {
              peerUserId =
                (
                  await resolveConversationPeer(
                    database,
                    message.data.payload.conversationId,
                    state.session.userId,
                  )
                )?.userId ?? null;
            }
            if (!peerUserId || peerUserId === state.session.userId) {
              send(socket, state, "chat_error", {
                clientMessageId: message.data.payload.requestId,
                code: "TARGET_UNAVAILABLE",
                detail: "That pilot is unavailable.",
              });
              return;
            }
            await setUserBlock(
              database,
              state.session.userId,
              peerUserId,
              message.data.payload.blocked,
            );
            await publishChatEvent({
              type: "block_changed",
              blockerUserId: state.session.userId,
              blockedUserId: peerUserId,
            });
            send(socket, state, "chat_block_state", {
              requestId: message.data.payload.requestId,
              conversationId: message.data.payload.conversationId ?? null,
              targetNetworkSessionId:
                message.data.payload.targetNetworkSessionId ?? null,
              blocked: message.data.payload.blocked,
            });
            return;
          }
          const result =
            message.data.messageType === "chat_frequency_send"
              ? await handleFrequencyChatSend(
                  state.session,
                  message.data.payload,
                )
              : await handleDmChatSend(
                  state.session,
                  message.data.payload,
                  database,
                );
          if (result.kind === "ack") {
            send(
              socket,
              state,
              "chat_ack",
              chatAckPayload(
                result.clientMessageId,
                result.messageId,
                result.channel,
                result.conversationId,
              ),
            );
          } else if (result.kind === "error") {
            send(socket, state, "chat_error", {
              clientMessageId: result.clientMessageId,
              code: result.code,
              detail: result.detail,
              retryAfterMs: result.retryAfterMs,
            });
          }
        } catch (chatError) {
          console.error("Chat message processing failed", {
            message: chatError instanceof Error ? chatError.message : "unknown",
          });
          send(socket, state, "chat_error", {
            clientMessageId:
              "payload" in message.data &&
              message.data.payload &&
              typeof message.data.payload === "object" &&
              "clientMessageId" in message.data.payload
                ? String(
                    (message.data.payload as { clientMessageId?: string })
                      .clientMessageId ?? "",
                  )
                : undefined,
            code: "CHAT_INTERNAL",
            detail: "Chat could not be delivered. Try again.",
          });
        }
        return;
      }

      const position =
        message.data.messageType === "position_update"
          ? message.data.payload
          : undefined;
      const aircraftState =
        message.data.messageType === "aircraft_state_update"
          ? message.data.payload
          : undefined;
      const radioState =
        message.data.messageType === "radio_state_update"
          ? message.data.payload
          : undefined;
      const previousSession = state.session;
      const advanced = advanceSessionMessage(
        previousSession,
        message.data.sequence,
        {
          ...(position ? { position } : {}),
          ...(aircraftState ? { aircraftState } : {}),
          ...(radioState ? { radioState } : {}),
        },
        normalizedTimestamp.timestamp,
        new Date(now).toISOString(),
      );
      state.session = advanced.session;
      if (radioState) {
        void syncFrequencyMembership(
          state.session.id,
          state.session.radioState,
        ).catch(() => undefined);
      }
      if (position) {
        if (
          (!previousSession.departedAt && state.session.departedAt) ||
          (!previousSession.landedAt && state.session.landedAt)
        ) {
          await applyFlightLifecycle(database, previousSession, state.session);
        }
      }
      if (position && state.readinessTimeout) {
        clearTimeout(state.readinessTimeout);
        state.readinessTimeout = null;
      }
      if (position) {
        state.inboundPositionMessages += 1;
        await reconcileInterest(socket, state);
      }
      const updateKind: AircraftUpdateKind = aircraftState
        ? "state"
        : radioState
          ? "radio"
          : "position";
      const liveAircraft = buildLiveAircraft(state.session);
      if (liveAircraft)
        broadcastAircraftLocally(
          compactAircraftUpdate(liveAircraft),
          updateKind,
        );
      queueSessionPersistence(socket, state, {
        session: state.session,
        kind: updateKind,
        persistHistory: advanced.historyAppended,
      });
      if (message.data.messageType === "heartbeat")
        send(socket, state, "heartbeat_ack", {
          receivedAtUtc: new Date().toISOString(),
          clientSequence: message.data.sequence,
          clientTimestamp: message.data.timestamp,
        });
      if (message.data.messageType === "graceful_disconnect") {
        await flushSessionPersistence(state);
        await endSocketSession(
          state,
          message.data.payload.reason ?? "graceful-disconnect",
        );
        socket.close(1000, "Disconnected");
      }
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === "NETWORK_SEQUENCE_REJECTED" ||
          error.message === "NETWORK_POSITION_SEQUENCE_REJECTED")
      ) {
        send(socket, state, "validation_error", {
          code: "sequence_rejected",
          detail: "The message sequence must increase.",
        });
        return;
      }
      console.error("Realtime message processing failed", {
        message: error instanceof Error ? error.message : "unknown",
      });
      socket.close(1011, "Realtime service error");
    }
  };

  socket.on("message", (raw) => {
    if (state.closed || socket.readyState !== WebSocket.OPEN) return;
    if (state.pendingInboundMessages >= realtimeConfig.maxInboundBacklog) {
      console.warn("Closing realtime client with an inbound backlog", {
        role: state.role,
        pendingMessages: state.pendingInboundMessages,
      });
      socket.close(1013, "Realtime processing backlog");
      return;
    }
    const message = copyRawData(raw);
    state.pendingInboundMessages += 1;
    state.messageChain = state.messageChain
      .then(() => processMessage(message))
      .finally(() => {
        state.pendingInboundMessages = Math.max(
          0,
          state.pendingInboundMessages - 1,
        );
      });
  });

  socket.on("close", () => {
    state.closed = true;
    clearTimeout(authTimeout);
    if (state.readinessTimeout) clearTimeout(state.readinessTimeout);
    clients.delete(socket);
    if (!state.admissionReleased) {
      state.admissionReleased = true;
      connectionGuard.release(state.clientIp);
    }
    const releasedNetworkOwnership = state.claimedNetworkSessionId
      ? networkSocketOwnership.release(state.claimedNetworkSessionId, socket)
      : false;
    if (state.ended || !state.session) return;
    if (!releasedNetworkOwnership) return;
    void (async () => {
      await flushSessionPersistence(state);
      await markSessionReconnecting(state.session!.id);
    })().catch((error) =>
      console.error("Realtime reconnect grace setup failed", {
        message: error instanceof Error ? error.message : "unknown",
      }),
    );
  });
});

let subscriber: RedisClientType | undefined;

async function startSubscriber(): Promise<void> {
  subscriber = (await getRedis()).duplicate() as RedisClientType;
  await subscriber.connect();
  await subscriber.subscribe(NETWORK_CHANNEL, (message) => {
    let event: {
      type: string;
      kind?: "position" | "state" | "radio";
      aircraft?: LiveAircraft;
      sessionId?: string;
      reason?: string;
      sourceInstanceId?: string;
    };
    try {
      event = JSON.parse(message) as typeof event;
    } catch {
      console.warn("Ignored a malformed realtime pubsub event");
      return;
    }
    if (event.type === "aircraft_update" && event.aircraft)
      aircraftCache.set(
        event.aircraft.networkSessionId,
        compactAircraftUpdate(event.aircraft),
      );
    if (event.type === "aircraft_removed" && event.sessionId)
      aircraftCache.delete(event.sessionId);
    if (event.sourceInstanceId === realtimeInstanceId) return;
    for (const [socket, state] of clients) {
      if (!state.authenticated) continue;
      if (event.type === "aircraft_update" && event.aircraft) {
        if (state.role === "radar")
          send(socket, state, "nearby_aircraft_update", {
            aircraft: event.aircraft,
          });
        else
          deliverAircraft(
            socket,
            state,
            event.aircraft,
            event.kind ?? "position",
          );
      }
      if (event.type === "aircraft_removed" && event.sessionId) {
        if (state.role === "radar")
          send(socket, state, "aircraft_removed", {
            networkSessionId: event.sessionId,
            reason: event.reason,
          });
        else
          sendInterestRemoval(
            socket,
            state,
            event.sessionId,
            event.reason ?? "session_ended",
          );
      }
    }
  });
  await subscriber.subscribe(ACTIVE_FLIGHT_PLAN_CHANNEL, (message) => {
    let event: { type?: string; userId?: string };
    try {
      event = JSON.parse(message) as typeof event;
    } catch {
      console.warn("Ignored a malformed active Flight Plan event");
      return;
    }
    if (event.type !== "active_plan_changed" || !event.userId) return;
    for (const [socket, state] of clients) {
      if (
        state.authenticated &&
        state.role === "control" &&
        state.userId === event.userId
      )
        send(socket, state, "active_plan_changed", {});
    }
  });
  await subscriber.subscribe(CHAT_CHANNEL, (message) => {
    let event: ChatPubSubEvent;
    try {
      event = JSON.parse(message) as ChatPubSubEvent;
    } catch {
      console.warn("Ignored a malformed chat pubsub event");
      return;
    }
    deliverChatEvent(event);
  });
}

let aircraftCacheRefreshRunning = false;

async function refreshAircraftCache(): Promise<void> {
  if (aircraftCacheRefreshRunning) return;
  aircraftCacheRefreshRunning = true;
  try {
    const aircraft = await listAircraft({ includeHistory: false });
    const activeIds = new Set<string>();
    for (const value of aircraft) {
      activeIds.add(value.networkSessionId);
      aircraftCache.set(value.networkSessionId, compactAircraftUpdate(value));
    }
    for (const id of aircraftCache.keys()) {
      if (!activeIds.has(id)) aircraftCache.delete(id);
    }
  } finally {
    aircraftCacheRefreshRunning = false;
  }
}

function reportRuntimePressure(): void {
  const heapUsedBytes = process.memoryUsage().heapUsed;
  let bufferedBytes = 0;
  let droppedMessages = 0;
  let inboundPositions = 0;
  let outboundNearPositions = 0;
  let outboundMediumPositions = 0;
  let outboundFarPositions = 0;
  let persistenceWrites = 0;
  let persistenceCoalesced = 0;
  for (const [socket, state] of clients) {
    bufferedBytes += socket.bufferedAmount;
    droppedMessages += state.droppedOutboundMessages;
    inboundPositions += state.inboundPositionMessages;
    outboundNearPositions += state.outboundNearPositionMessages;
    outboundMediumPositions += state.outboundMediumPositionMessages;
    outboundFarPositions += state.outboundFarPositionMessages;
    persistenceWrites += state.persistenceWrites;
    persistenceCoalesced += state.persistenceCoalesced;
  }
  console.info("Realtime position pipeline (10s)", {
    clients: clients.size,
    aircraft: aircraftCache.size,
    inboundHz: inboundPositions / 10,
    outboundNearHz: outboundNearPositions / 10,
    outboundMediumHz: outboundMediumPositions / 10,
    outboundFarHz: outboundFarPositions / 10,
    persistenceHz: persistenceWrites / 10,
    persistenceCoalesced,
    droppedMessages,
  });
  const operationalSamples = {
    clients: clients.size,
    aircraft: aircraftCache.size,
    inbound_position_hz: inboundPositions / 10,
    outbound_near_hz: outboundNearPositions / 10,
    buffered_bytes: bufferedBytes,
    heap_used_bytes: heapUsedBytes,
    dropped_messages: droppedMessages,
  };
  for (const [metric, value] of Object.entries(operationalSamples))
    recordOperationalMetric("realtime", metric, value);
  for (const state of clients.values()) {
    state.inboundPositionMessages = 0;
    state.outboundNearPositionMessages = 0;
    state.outboundMediumPositionMessages = 0;
    state.outboundFarPositionMessages = 0;
    state.persistenceWrites = 0;
    state.persistenceCoalesced = 0;
  }
  if (
    heapUsedBytes < HEAP_WARNING_BYTES &&
    bufferedBytes < realtimeConfig.maxBufferedBytes &&
    droppedMessages === 0
  )
    return;
  console.warn("Realtime pressure diagnostic", {
    clients: clients.size,
    aircraft: aircraftCache.size,
    heapUsedMiB: Math.round(heapUsedBytes / 1024 / 1024),
    bufferedKiB: Math.round(bufferedBytes / 1024),
    droppedMessages,
  });
  for (const state of clients.values()) state.droppedOutboundMessages = 0;
}

const staleSessionTimer = setInterval(() => {
  void (async () => {
    for (const id of await expiredSessionIds()) {
      const ended = await endNetworkSession(id, "heartbeat-timeout");
      if (ended) await persistEnded(ended, "heartbeat-timeout");
      for (const [socket, state] of clients) {
        if (state.session?.id === id) {
          send(socket, state, "forced_disconnect", {
            code: "heartbeat_timeout",
            detail: "The network session timed out.",
          });
          socket.close(1008, "Heartbeat timeout");
        }
      }
    }
  })().catch((error) =>
    console.error("Realtime stale-session cleanup failed", {
      message: error instanceof Error ? error.message : "unknown",
    }),
  );
}, 5_000).unref();

const authorizationTimer = setInterval(() => {
  void (async () => {
    const [avlpilotPolicyRecord, avlxpilotPolicyRecord] = await Promise.all([
      database.clientPolicy.findUnique({
        where: { id: "avlpilot-stable" },
        select: {
          minimumVersion: true,
          latestVersion: true,
          downloadUrl: true,
        },
      }),
      database.clientPolicy.findUnique({
        where: { id: "avlxpilot-test" },
        select: {
          minimumVersion: true,
          latestVersion: true,
          downloadUrl: true,
        },
      }),
    ]);
    const avlpilotPolicy = avlpilotPolicyRecord
      ? parseClientVersionPolicy(avlpilotPolicyRecord)
      : null;
    const avlxpilotPolicy = avlxpilotPolicyRecord
      ? parseClientVersionPolicy(avlxpilotPolicyRecord)
      : null;
    for (const [socket, state] of clients) {
      if (
        !state.authenticated ||
        !state.role ||
        !state.userId ||
        !state.authSessionId
      )
        continue;
      const expectedType = sessionClientTypeForRealtimeRole(state.role);
      const valid = await validAuthSession(
        state.authSessionId,
        state.userId,
        expectedType,
      );
      const sessionSimulator = state.session?.simulator;
      const policy =
        sessionSimulator === "XP11" || sessionSimulator === "XP12"
          ? avlxpilotPolicy
          : avlpilotPolicy;
      const versionDecision =
        state.role !== "network" || !state.session
          ? { accepted: true as const }
          : policy
            ? evaluateRealtimeClientVersion(
                state.session.clientVersion,
                state.session.clientVersion,
                policy,
                true,
              )
            : {
                accepted: false as const,
                messageType: "forced_disconnect" as const,
                payload: {
                  code: "CLIENT_POLICY_UNAVAILABLE",
                  detail: "Client version policy is temporarily unavailable.",
                },
                closeReason: "Client policy unavailable",
              };
      const versionRejected = !versionDecision.accepted;
      if (valid && !versionRejected) continue;
      if (versionRejected) {
        send(
          socket,
          state,
          versionDecision.messageType,
          versionDecision.payload,
        );
      } else {
        send(socket, state, "forced_disconnect", {
          code: "AUTHORIZATION_REVOKED",
          detail: "The AVL Network authorization is no longer valid.",
        });
      }
      await endSocketSession(
        state,
        versionRejected ? "client-version-rejected" : "authorization-revoked",
      );
      socket.close(
        1008,
        versionRejected ? versionDecision.closeReason : "Authorization revoked",
      );
    }
  })().catch((error) =>
    console.error("Realtime authorization check failed", {
      message: error instanceof Error ? error.message : "unknown",
    }),
  );
}, 10_000).unref();

async function startRuntimeServices(): Promise<void> {
  await refreshAircraftCache();
  await startSubscriber();
  void purgeExpiredDmMessages(database).catch((error: unknown) =>
    console.error("DM retention cleanup failed", {
      message: error instanceof Error ? error.message : "unknown",
    }),
  );
  dmRetentionTimer = setInterval(
    () => {
      void purgeExpiredDmMessages(database).catch((error: unknown) =>
        console.error("DM retention cleanup failed", {
          message: error instanceof Error ? error.message : "unknown",
        }),
      );
    },
    60 * 60 * 1_000,
  );
  dmRetentionTimer.unref();
  await markRealtimeReady(realtimeInstanceId);
  readinessTimer = setInterval(() => {
    void markRealtimeReady(realtimeInstanceId).catch((error: unknown) =>
      console.error("Realtime readiness heartbeat failed", {
        message: error instanceof Error ? error.message : "unknown",
      }),
    );
  }, realtimeReadiness.heartbeatMilliseconds);
  readinessTimer.unref();
  aircraftCacheTimer = setInterval(() => {
    void refreshAircraftCache().catch((error: unknown) =>
      console.error("Realtime aircraft cache refresh failed", {
        message: error instanceof Error ? error.message : "unknown",
      }),
    );
  }, AIRCRAFT_CACHE_REFRESH_MS);
  aircraftCacheTimer.unref();
  diagnosticsTimer = setInterval(
    reportRuntimePressure,
    DIAGNOSTICS_INTERVAL_MS,
  );
  diagnosticsTimer.unref();
  transportHeartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const [socket, state] of clients) {
      if (now - state.lastPongAtMilliseconds > 60_000) {
        socket.terminate();
        continue;
      }
      if (socket.readyState === WebSocket.OPEN) socket.ping();
    }
  }, 30_000);
  transportHeartbeatTimer.unref();
  console.info(
    `AVL realtime service listening on ${host}:${port} (protocol ${PROTOCOL_VERSION})`,
  );
}

void startRuntimeServices().catch((error: unknown) => {
  console.error("Realtime service dependencies failed to start", {
    message: error instanceof Error ? error.message : "unknown",
  });
  server.close();
  process.exitCode = 1;
});

async function shutdown(): Promise<void> {
  shutdownPromise ??= (async () => {
    shuttingDown = true;
    if (readinessTimer) clearInterval(readinessTimer);
    if (aircraftCacheTimer) clearInterval(aircraftCacheTimer);
    if (diagnosticsTimer) clearInterval(diagnosticsTimer);
    if (transportHeartbeatTimer) clearInterval(transportHeartbeatTimer);
    if (dmRetentionTimer) clearInterval(dmRetentionTimer);
    if (staleSessionTimer) clearInterval(staleSessionTimer);
    if (authorizationTimer) clearInterval(authorizationTimer);

    const serverClosed = new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    const activeClients = [...clients.entries()];
    const reconnecting = await Promise.allSettled(
      activeClients.map(async ([, state]) => {
        if (state.ended || !state.session) return;
        await markSessionReconnecting(state.session.id);
        state.ended = true;
      }),
    );
    for (const result of reconnecting) {
      if (result.status === "rejected") {
        console.error("Realtime session reconnect handoff failed", {
          message:
            result.reason instanceof Error ? result.reason.message : "unknown",
        });
      }
    }
    for (const [socket] of activeClients) {
      socket.close(1001, "Server shutdown");
    }
    await Promise.race([
      serverClosed,
      new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 10_000);
        timeout.unref();
      }),
    ]);
    for (const [socket] of activeClients) {
      if (socket.readyState !== WebSocket.CLOSED) socket.terminate();
    }

    try {
      await clearRealtimeReady(realtimeInstanceId);
    } catch (error) {
      console.error("Realtime readiness cleanup failed", {
        message: error instanceof Error ? error.message : "unknown",
      });
    }
    if (subscriber?.isOpen) await subscriber.quit();
    const redis = await getRedis();
    if (redis.isOpen) await redis.quit();
    await database.$disconnect();
    console.info("AVL realtime service stopped cleanly");
  })();
  return shutdownPromise;
}

function handleShutdownSignal(): void {
  if (shuttingDown) return;
  void shutdown().catch((error: unknown) => {
    console.error("AVL realtime service failed to stop cleanly", {
      message: error instanceof Error ? error.message : "unknown",
    });
    process.exitCode = 1;
  });
}

process.once("SIGINT", handleShutdownSignal);
process.once("SIGTERM", handleShutdownSignal);
