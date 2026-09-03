import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";

import { WebSocket, WebSocketServer } from "ws";

import {
  getLiveSession,
  getRedis,
  listAircraft,
  NETWORK_CHANNEL,
} from "@/realtime/network-state";
import type { LiveAircraft } from "@/realtime/protocol";

import { requireVoiceConfiguration } from "./config";
import { loadDutyUsed, recordDutySlice } from "./duty";
import {
  issueLiveKitParticipantToken,
  issueLiveKitRouterToken,
} from "./livekit-token";
import { selectedTransmitChannel, routeReceivers } from "./propagation";
import {
  VOICE_MAX_MESSAGE_BYTES,
  voiceControlClientMessageSchema,
  type VoiceControlClientMessage,
} from "./protocol";
import {
  ReceiverStateIndex,
  type ReceiverTransmissionUpdate,
} from "./receiver-state";
import { consumeVoiceTicket, type VoiceTicketRecord } from "./ticket";
import { handleVoiceTicketRequest } from "./ticket-http";
import { VoiceRouterClient, type RoutedReceiver } from "./router-client";

const VOICE_TICKET_PATH = "/api/v1/avlpilot/network/voice-ticket";
const MAX_TICKET_BODY_BYTES = 16 * 1024;

async function forwardTicketRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.byteLength;
    if (total > MAX_TICKET_BODY_BYTES) {
      response.writeHead(413, {
        "content-type": "application/problem+json",
        "cache-control": "no-store",
      });
      response.end(
        JSON.stringify({
          title: "Request too large",
          status: 413,
          detail: "The request body exceeds 16 KiB.",
        }),
      );
      return;
    }
    chunks.push(buffer);
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(name, item);
    } else if (value !== undefined) headers.set(name, value);
  }
  const url = new URL(
    request.url ?? VOICE_TICKET_PATH,
    "https://api.aviation-lounge.com",
  );
  const webResponse = await handleVoiceTicketRequest(
    new Request(url, {
      method: request.method ?? "GET",
      headers,
      ...(chunks.length
        ? { body: Buffer.concat(chunks).toString("utf8") }
        : {}),
    }),
  );
  const outgoingHeaders: Record<string, string> = {};
  webResponse.headers.forEach((value, name) => {
    outgoingHeaders[name] = value;
  });
  response.writeHead(webResponse.status, outgoingHeaders);
  response.end(Buffer.from(await webResponse.arrayBuffer()));
}

const OWNER_EVENT_CHANNEL = "avl:voice:owner:events:v1";
const RECEIVER_EVENT_CHANNEL = "avl:voice:receiver:events:v1";
const SETTINGS_VERSION = 1;
const ownerKey = (networkSessionId: string) =>
  `avl:voice:owner:v1:${networkSessionId}`;
const endpointKey = (networkSessionId: string) =>
  `avl:voice:endpoint:v1:${networkSessionId}`;
const txKey = (txId: string) => `avl:voice:tx:v1:${txId}`;
const activeOwners = new Map<string, ConnectionState>();
const aircraftCache = new Map<string, LiveAircraft>();
const receiverStates = new ReceiverStateIndex();
const receiverPublications = new Map<
  string,
  { membershipSignature: string; publishedAt: number }
>();
const radioStability = new Map<
  string,
  { signature: string; consecutiveSamples: number }
>();
let router: VoiceRouterClient;
const voiceMetrics = {
  connections: 0,
  activeTransmissions: 0,
  transmissionsStarted: 0,
  transmissionsRejected: 0,
  malformedMessages: 0,
  routerFailures: 0,
};

interface ConnectionState {
  id: string;
  socket: WebSocket;
  ticket: VoiceTicketRecord | null;
  room: string | null;
  authenticatedAt: number;
  lastHeartbeatAt: number;
  malformed: number[];
  messages: number[];
  pttTransitions: number[];
  pttRecent: number[];
  activeTx: {
    txId: string;
    clientPttId: string;
    channel: number;
    startedAt: number;
    keepaliveAt: number;
    lastRouteAt: number;
    routeUpdatePending: boolean;
  } | null;
  audioPreferences: {
    micGain: number;
    receiveVolume: number;
    dspIntensity: number;
  };
  lastReceiverSnapshot: string;
  processing: Promise<void>;
}

interface StoredVoiceEndpoint {
  voiceId: string;
  ownerId: string;
}

async function resolveVoiceRoutes(
  routes: Awaited<ReturnType<typeof routeReceivers>>,
): Promise<RoutedReceiver[]> {
  if (routes.length === 0) return [];
  const redis = await getRedis();
  const values = await redis.mGet(
    routes.map((route) => endpointKey(route.networkSessionId)),
  );
  return routes.flatMap((route, index) => {
    const raw = values[index];
    if (!raw) return [];
    try {
      const endpoint = JSON.parse(raw) as StoredVoiceEndpoint;
      if (!endpoint.voiceId) return [];
      return [
        {
          receiverVoiceId: endpoint.voiceId,
          quality: route.quality,
          distanceNm: route.distanceNm,
        },
      ];
    } catch {
      return [];
    }
  });
}

function send(
  state: ConnectionState,
  messageType: string,
  payload: Record<string, unknown> = {},
): void {
  if (state.socket.readyState !== WebSocket.OPEN) return;
  state.socket.send(
    JSON.stringify({ voiceProtocolVersion: 1, messageType, ...payload }),
  );
}

function sendReceiverSnapshot(state: ConnectionState): void {
  if (!state.ticket) return;
  const snapshot = receiverStates.snapshot(state.ticket.voiceId);
  const signature = JSON.stringify({
    receiving: snapshot.receiving,
    channels: snapshot.channels,
    collisionChannels: snapshot.collisionChannels,
    speakers: snapshot.speakers.map(({ txId, callsign, channel }) => ({
      txId,
      callsign,
      channel,
    })),
  });
  if (state.lastReceiverSnapshot === signature) return;
  state.lastReceiverSnapshot = signature;
  send(state, "rx_state", {
    receiving: snapshot.receiving,
    channels: snapshot.channels,
  });
  send(state, "speaker_state", { speakers: snapshot.speakers });
  send(state, "channel_busy", {
    busy: snapshot.receiving,
    channels: snapshot.channels,
    collisionChannels: snapshot.collisionChannels,
  });
}

function applyReceiverEvent(
  event:
    | { eventType: "update"; transmission: ReceiverTransmissionUpdate }
    | { eventType: "end"; txId: string },
): void {
  if (event.eventType === "update") receiverStates.update(event.transmission);
  else receiverStates.end(event.txId);
  for (const owner of activeOwners.values()) sendReceiverSnapshot(owner);
}

async function publishReceiverUpdate(
  transmitter: LiveAircraft,
  txId: string,
  channel: number,
  routes: RoutedReceiver[],
): Promise<void> {
  const event = {
    eventType: "update" as const,
    transmission: {
      txId,
      callsign: transmitter.callsign,
      channel,
      routes,
    },
  };
  applyReceiverEvent(event);
  const now = Date.now();
  const membershipSignature = JSON.stringify({
    channel,
    callsign: transmitter.callsign,
    receivers: routes
      .map((route) => route.receiverVoiceId)
      .sort((left, right) => left.localeCompare(right)),
  });
  const previous = receiverPublications.get(txId);
  if (
    previous?.membershipSignature === membershipSignature &&
    now - previous.publishedAt < 1_000
  )
    return;
  receiverPublications.set(txId, { membershipSignature, publishedAt: now });
  await (
    await getRedis()
  ).publish(RECEIVER_EVENT_CHANNEL, JSON.stringify(event));
}

async function publishReceiverEnd(txId: string): Promise<void> {
  receiverPublications.delete(txId);
  const event = { eventType: "end" as const, txId };
  applyReceiverEvent(event);
  await (
    await getRedis()
  ).publish(RECEIVER_EVENT_CHANNEL, JSON.stringify(event));
}

function rejectTx(
  state: ConnectionState,
  clientPttId: string,
  reason: string,
): void {
  voiceMetrics.transmissionsRejected++;
  send(state, "tx_rejected", { clientPttId, reason });
}

function slidingLimit(
  values: number[],
  now: number,
  windowMs: number,
  limit: number,
): boolean {
  while (values.length && (values[0] ?? now) <= now - windowMs) values.shift();
  if (values.length >= limit) return false;
  values.push(now);
  return true;
}

function aircraftFresh(aircraft: LiveAircraft, maximumAgeMs: number): boolean {
  const timestamp = Date.parse(aircraft.serverReceivedAtUtc);
  return Number.isFinite(timestamp) && Date.now() - timestamp <= maximumAgeMs;
}

function radioSignature(aircraft: LiveAircraft): string {
  const radio = aircraft.radioState;
  if (!radio) return "unavailable";
  return [
    radio.transmitRadio,
    radio.com1ActiveMhz,
    radio.com2ActiveMhz,
    radio.com1Receive,
    radio.com2Receive,
  ].join("|");
}

function observeRadio(aircraft: LiveAircraft): void {
  const signature = radioSignature(aircraft);
  const previous = radioStability.get(aircraft.networkSessionId);
  radioStability.set(aircraft.networkSessionId, {
    signature,
    consecutiveSamples:
      previous?.signature === signature
        ? Math.min(3, previous.consecutiveSamples + 1)
        : 1,
  });
}

async function endTx(state: ConnectionState, reason: string): Promise<void> {
  const active = state.activeTx;
  if (!active) return;
  state.activeTx = null;
  voiceMetrics.activeTransmissions = Math.max(
    0,
    voiceMetrics.activeTransmissions - 1,
  );
  const endedAt = Date.now();
  const cleanup: Promise<unknown>[] = [
    router.endTransmission(active.txId, reason),
    getRedis().then((redis) => redis.del(txKey(active.txId))),
    publishReceiverEnd(active.txId),
  ];
  if (state.ticket)
    cleanup.push(
      recordDutySlice(
        state.ticket.networkSessionId,
        active.txId,
        active.startedAt,
        endedAt,
      ),
    );
  await Promise.allSettled(cleanup);
  send(state, "tx_ended", { txId: active.txId, reason });
}

async function beginTx(
  state: ConnectionState,
  clientPttId: string,
): Promise<void> {
  if (!state.ticket || state.activeTx) {
    rejectTx(state, clientPttId, "TX_ALREADY_ACTIVE");
    return;
  }
  const now = Date.now();
  const redis = await getRedis();
  if (
    activeOwners.get(state.ticket.networkSessionId) !== state ||
    (await redis.get(ownerKey(state.ticket.networkSessionId))) !== state.id
  ) {
    rejectTx(state, clientPttId, "VOICE_OWNER_SUPERSEDED");
    send(state, "reconnect_required", { reason: "VOICE_OWNER_SUPERSEDED" });
    return;
  }
  if (
    !slidingLimit(state.pttRecent, now, 1_000, 2) ||
    !slidingLimit(state.pttTransitions, now, 10_000, 10) ||
    (await loadDutyUsed(state.ticket.networkSessionId, now)) >= 180_000
  ) {
    rejectTx(state, clientPttId, "VOICE_RATE_LIMITED");
    return;
  }
  const session = await getLiveSession(state.ticket.networkSessionId);
  if (!session || session.phase !== "connected") {
    rejectTx(state, clientPttId, "RADIO_STATE_STALE");
    return;
  }
  const transmitter = aircraftCache.get(session.id);
  if (
    !transmitter ||
    !aircraftFresh(transmitter, 2_000) ||
    (radioStability.get(session.id)?.consecutiveSamples ?? 0) < 2
  ) {
    rejectTx(state, clientPttId, "POSITION_UNAVAILABLE");
    return;
  }
  const channel = selectedTransmitChannel(transmitter.radioState);
  if (channel === null) {
    rejectTx(state, clientPttId, "NO_TRANSMIT_RADIO");
    return;
  }
  const aircraft = [...aircraftCache.values()];
  const routes = await resolveVoiceRoutes(
    routeReceivers(transmitter, aircraft, channel, now),
  );
  const txId = randomUUID();
  state.activeTx = {
    txId,
    clientPttId,
    channel,
    startedAt: now,
    keepaliveAt: now,
    lastRouteAt: now,
    routeUpdatePending: false,
  };
  const routerCommand = {
    txId,
    senderVoiceId: state.ticket.voiceId,
    channel,
    routes,
  };
  await redis.set(
    txKey(txId),
    JSON.stringify({ ...routerCommand, networkSessionId: session.id }),
    { EX: 3 },
  );
  try {
    await router.beginTransmission(routerCommand);
  } catch {
    state.activeTx = null;
    voiceMetrics.routerFailures++;
    await redis.del(txKey(txId));
    rejectTx(state, clientPttId, "VOICE_ROUTER_UNAVAILABLE");
    return;
  }
  if (
    state.activeTx?.txId !== txId ||
    state.socket.readyState !== WebSocket.OPEN
  ) {
    await router
      .endTransmission(txId, "control_state_changed")
      .catch(() => undefined);
    await redis.del(txKey(txId));
    return;
  }
  voiceMetrics.activeTransmissions++;
  voiceMetrics.transmissionsStarted++;
  await publishReceiverUpdate(transmitter, txId, channel, routes).catch(
    () => undefined,
  );
  send(state, "tx_granted", {
    clientPttId,
    txId,
    channel,
    maximumDurationSeconds: 120,
  });
}

async function authenticate(
  state: ConnectionState,
  ticket: string,
): Promise<void> {
  if (state.ticket) return;
  const record = await consumeVoiceTicket(ticket);
  if (!record) {
    send(state, "error", { code: "AUTHENTICATION_FAILED" });
    state.socket.close(1008, "Authentication failed");
    return;
  }
  const session = await getLiveSession(record.networkSessionId);
  if (
    !session ||
    session.phase !== "connected" ||
    session.userId !== record.userId ||
    session.authSessionId !== record.authSessionId ||
    session.clientInstanceHash !== record.clientInstanceHash ||
    session.clientVersion !== record.clientVersion
  ) {
    send(state, "error", { code: "VOICE_SESSION_UNAVAILABLE" });
    state.socket.close(1008, "Voice session unavailable");
    return;
  }
  if (state.socket.readyState !== WebSocket.OPEN) return;
  state.ticket = record;
  state.authenticatedAt = Date.now();
  state.lastHeartbeatAt = Date.now();
  const redis = await getRedis();
  const previousOwner = activeOwners.get(record.networkSessionId);
  activeOwners.set(record.networkSessionId, state);
  await redis.set(ownerKey(record.networkSessionId), state.id, { EX: 30 });
  await redis.publish(
    OWNER_EVENT_CHANNEL,
    JSON.stringify({
      networkSessionId: record.networkSessionId,
      ownerId: state.id,
    }),
  );
  if (previousOwner && previousOwner !== state) {
    await endTx(previousOwner, "owner_superseded");
    send(previousOwner, "reconnect_required", {
      reason: "VOICE_OWNER_SUPERSEDED",
    });
    setTimeout(() => {
      if (previousOwner.socket.readyState === WebSocket.OPEN)
        previousOwner.socket.close(1008, "Voice owner superseded");
    }, 5_000).unref();
  }
  if (state.socket.readyState !== WebSocket.OPEN) {
    if (activeOwners.get(record.networkSessionId) === state)
      activeOwners.delete(record.networkSessionId);
    if ((await redis.get(ownerKey(record.networkSessionId))) === state.id)
      await redis.del(ownerKey(record.networkSessionId));
    state.ticket = null;
    return;
  }
  const room = `voice-${record.voiceId}`;
  const [liveKit, routerLiveKit] = await Promise.all([
    issueLiveKitParticipantToken(record.voiceId, room),
    issueLiveKitRouterToken(record.voiceId, room),
  ]);
  try {
    await router.registerEndpoint({
      voiceId: record.voiceId,
      roomName: room,
      liveKitUrl: requireVoiceConfiguration().routerLiveKitUrl,
      routerToken: routerLiveKit.token,
      ownerId: state.id,
      ...state.audioPreferences,
    });
  } catch {
    voiceMetrics.routerFailures++;
    activeOwners.delete(record.networkSessionId);
    await redis.del(ownerKey(record.networkSessionId));
    state.ticket = null;
    send(state, "error", { code: "VOICE_ROUTER_UNAVAILABLE" });
    state.socket.close(1013, "Voice router unavailable");
    return;
  }
  if (state.socket.readyState !== WebSocket.OPEN) {
    await router
      .unregisterEndpoint(record.voiceId, state.id)
      .catch(() => undefined);
    return;
  }
  state.room = room;
  await redis.set(
    endpointKey(record.networkSessionId),
    JSON.stringify({
      voiceId: record.voiceId,
      ownerId: state.id,
    } satisfies StoredVoiceEndpoint),
    { EX: 30 },
  );
  send(state, "voice_ready", {
    liveKitUrl: requireVoiceConfiguration().liveKitUrl,
    token: liveKit.token,
    expiresAt: liveKit.expiresAt,
    settingsVersion: SETTINGS_VERSION,
  });
  sendReceiverSnapshot(state);
}

async function handleMessage(
  state: ConnectionState,
  raw: Buffer | ArrayBuffer | Buffer[],
): Promise<void> {
  const length = Array.isArray(raw)
    ? raw.reduce((sum, value) => sum + value.byteLength, 0)
    : raw.byteLength;
  if (length > VOICE_MAX_MESSAGE_BYTES) {
    state.socket.close(1009, "Message too large");
    return;
  }
  const now = Date.now();
  if (!slidingLimit(state.messages, now, 2_000, 40)) {
    state.socket.close(1008, "Control rate exceeded");
    return;
  }
  let input: unknown;
  try {
    const text = Array.isArray(raw)
      ? Buffer.concat(raw).toString("utf8")
      : raw instanceof ArrayBuffer
        ? Buffer.from(new Uint8Array(raw)).toString("utf8")
        : raw.toString("utf8");
    input = JSON.parse(text);
  } catch {
    input = null;
  }
  const parsed = voiceControlClientMessageSchema.safeParse(input);
  if (!parsed.success) {
    voiceMetrics.malformedMessages++;
    state.malformed.push(now);
    state.malformed = state.malformed.filter((value) => value > now - 10_000);
    send(state, "error", { code: "INVALID_CONTROL_MESSAGE" });
    if (state.malformed.length >= 5)
      state.socket.close(1008, "Malformed control messages");
    return;
  }
  const message: VoiceControlClientMessage = parsed.data;
  if (message.messageType === "authenticate") {
    await authenticate(state, message.ticket);
    return;
  }
  if (!state.ticket) {
    state.socket.close(1008, "Authenticate first");
    return;
  }
  switch (message.messageType) {
    case "heartbeat":
      state.lastHeartbeatAt = now;
      {
        const redis = await getRedis();
        if (
          (await redis.get(ownerKey(state.ticket.networkSessionId))) !==
          state.id
        ) {
          send(state, "reconnect_required", {
            reason: "VOICE_OWNER_SUPERSEDED",
          });
          state.socket.close(1008, "Voice owner superseded");
          break;
        }
        await redis
          .multi()
          .expire(ownerKey(state.ticket.networkSessionId), 30)
          .expire(endpointKey(state.ticket.networkSessionId), 30)
          .exec();
      }
      send(state, "voice_state", {
        connected: true,
        transmitting: Boolean(state.activeTx),
      });
      break;
    case "capabilities":
      if (message.clientProduct !== state.ticket.clientProduct) {
        state.socket.close(1008, "Client product mismatch");
        break;
      }
      if (message.audioPreferences) {
        state.audioPreferences = message.audioPreferences;
        await router.setEndpointPreferences({
          voiceId: state.ticket.voiceId,
          ownerId: state.id,
          ...state.audioPreferences,
        });
      }
      break;
    case "ptt_begin":
      await beginTx(state, message.clientPttId);
      break;
    case "ptt_keepalive":
      if (
        state.activeTx?.txId === message.txId &&
        state.activeTx.clientPttId === message.clientPttId
      ) {
        state.activeTx.keepaliveAt = now;
        await (await getRedis()).expire(txKey(message.txId), 3);
      }
      break;
    case "ptt_end":
      if (
        state.activeTx?.txId === message.txId &&
        state.activeTx.clientPttId === message.clientPttId
      )
        await endTx(state, "client_release");
      break;
  }
}

export async function startVoiceControl(): Promise<void> {
  const config = requireVoiceConfiguration();
  router = new VoiceRouterClient();
  await router.health();
  const server = createServer((request, response) => {
    if (request.url === VOICE_TICKET_PATH) {
      void forwardTicketRequest(request, response).catch(() => {
        if (!response.headersSent)
          response.writeHead(500, {
            "content-type": "application/problem+json",
            "cache-control": "no-store",
          });
        response.end(
          JSON.stringify({
            title: "Unexpected server error",
            status: 500,
            detail: "The request could not be completed.",
          }),
        );
      });
      return;
    }
    if (request.url === "/health") {
      response.writeHead(200, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      response.end(JSON.stringify({ status: "ok", service: "voice-control" }));
      return;
    }
    if (request.url === "/metrics") {
      response.writeHead(200, {
        "content-type": "text/plain; version=0.0.4; charset=utf-8",
        "cache-control": "no-store",
      });
      response.end(
        [
          `avl_voice_control_connections ${voiceMetrics.connections}`,
          `avl_voice_active_transmissions ${voiceMetrics.activeTransmissions}`,
          `avl_voice_transmissions_started_total ${voiceMetrics.transmissionsStarted}`,
          `avl_voice_transmissions_rejected_total ${voiceMetrics.transmissionsRejected}`,
          `avl_voice_malformed_messages_total ${voiceMetrics.malformedMessages}`,
          `avl_voice_router_failures_total ${voiceMetrics.routerFailures}`,
          "",
        ].join("\n"),
      );
      return;
    }
    response.writeHead(404).end();
  });
  const sockets = new Set<ConnectionState>();
  const ownerSubscriber = (await getRedis()).duplicate();
  await ownerSubscriber.connect();
  await ownerSubscriber.subscribe(OWNER_EVENT_CHANNEL, (raw) => {
    try {
      const event = JSON.parse(raw) as {
        networkSessionId?: string;
        ownerId?: string;
      };
      if (!event.networkSessionId || !event.ownerId) return;
      const owner = activeOwners.get(event.networkSessionId);
      if (owner && owner.id !== event.ownerId) {
        void endTx(owner, "owner_superseded");
        send(owner, "reconnect_required", { reason: "VOICE_OWNER_SUPERSEDED" });
        setTimeout(
          () => owner.socket.close(1008, "Voice owner superseded"),
          5_000,
        ).unref();
      }
    } catch {
      /* malformed internal event is ignored */
    }
  });
  await ownerSubscriber.subscribe(RECEIVER_EVENT_CHANNEL, (raw) => {
    try {
      const event = JSON.parse(raw) as
        | { eventType: "update"; transmission: ReceiverTransmissionUpdate }
        | { eventType: "end"; txId: string };
      if (
        (event.eventType === "update" && event.transmission?.txId) ||
        (event.eventType === "end" && event.txId)
      )
        applyReceiverEvent(event);
    } catch {
      /* malformed internal event is ignored */
    }
  });
  await ownerSubscriber.subscribe(NETWORK_CHANNEL, (raw) => {
    try {
      const event = JSON.parse(raw) as {
        type?: string;
        aircraft?: LiveAircraft;
        sessionId?: string;
      };
      if (event.type === "aircraft_update" && event.aircraft) {
        aircraftCache.set(event.aircraft.networkSessionId, event.aircraft);
        observeRadio(event.aircraft);
        const owner = activeOwners.get(event.aircraft.networkSessionId);
        if (
          owner?.activeTx &&
          selectedTransmitChannel(event.aircraft.radioState) !==
            owner.activeTx.channel
        )
          void endTx(owner, "radio_state_changed");
      } else if (event.type === "aircraft_removed" && event.sessionId) {
        aircraftCache.delete(event.sessionId);
        radioStability.delete(event.sessionId);
      }
    } catch {
      /* malformed shared realtime event is ignored */
    }
  });
  for (const aircraft of await listAircraft({ includeHistory: false })) {
    aircraftCache.set(aircraft.networkSessionId, aircraft);
    observeRadio(aircraft);
  }
  const webSockets = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: VOICE_MAX_MESSAGE_BYTES,
  });
  server.on("upgrade", (request, socket, head) => {
    if (request.url !== "/voice-control") {
      socket.destroy();
      return;
    }
    webSockets.handleUpgrade(request, socket, head, (webSocket) =>
      webSockets.emit("connection", webSocket),
    );
  });
  webSockets.on("connection", (socket) => {
    voiceMetrics.connections++;
    const state: ConnectionState = {
      id: randomUUID(),
      socket,
      ticket: null,
      room: null,
      authenticatedAt: 0,
      lastHeartbeatAt: Date.now(),
      malformed: [],
      messages: [],
      pttTransitions: [],
      pttRecent: [],
      activeTx: null,
      audioPreferences: {
        micGain: 1,
        receiveVolume: 1,
        dspIntensity: 1,
      },
      lastReceiverSnapshot: "",
      processing: Promise.resolve(),
    };
    sockets.add(state);
    const authenticationDeadline = setTimeout(() => {
      if (!state.ticket) socket.close(1008, "Authentication timeout");
    }, 5_000);
    socket.on("message", (data, binary) => {
      if (binary) {
        socket.close(1003, "Text control messages only");
        return;
      }
      state.processing = state.processing
        .then(() => handleMessage(state, data))
        .catch(() => socket.close(1011, "Voice control error"));
    });
    socket.on("close", () => {
      voiceMetrics.connections = Math.max(0, voiceMetrics.connections - 1);
      clearTimeout(authenticationDeadline);
      sockets.delete(state);
      void endTx(state, "control_disconnected");
      if (state.ticket)
        void (async () => {
          const redis = await getRedis();
          await router
            .unregisterEndpoint(state.ticket!.voiceId, state.id)
            .catch(() => undefined);
          if (activeOwners.get(state.ticket!.networkSessionId) === state)
            activeOwners.delete(state.ticket!.networkSessionId);
          if (
            (await redis.get(ownerKey(state.ticket!.networkSessionId))) ===
            state.id
          )
            await redis.del([
              ownerKey(state.ticket!.networkSessionId),
              endpointKey(state.ticket!.networkSessionId),
            ]);
        })();
    });
  });
  const watchdog = setInterval(() => {
    const now = Date.now();
    for (const state of sockets) {
      if (now - state.lastHeartbeatAt > 30_000)
        state.socket.close(1001, "Voice heartbeat timeout");
      const active = state.activeTx;
      if (
        active &&
        (now - active.keepaliveAt > 3_000 || now - active.startedAt >= 120_000)
      )
        void endTx(
          state,
          now - active.startedAt >= 120_000
            ? "maximum_duration"
            : "ptt_keepalive_timeout",
        );
      if (active && state.ticket) {
        const transmitter = aircraftCache.get(state.ticket.networkSessionId);
        if (
          !transmitter ||
          !aircraftFresh(transmitter, 3_000) ||
          selectedTransmitChannel(transmitter.radioState) !== active.channel
        ) {
          void endTx(state, "radio_state_changed_or_stale");
          continue;
        }
        if (now - active.lastRouteAt < 200 || active.routeUpdatePending)
          continue;
        active.lastRouteAt = now;
        active.routeUpdatePending = true;
        void (async () => {
          try {
            const routes = await resolveVoiceRoutes(
              routeReceivers(
                transmitter,
                [...aircraftCache.values()],
                active.channel,
                now,
              ),
            );
            if (state.activeTx?.txId === active.txId) {
              await router.updateRoutes(active.txId, active.channel, routes);
              await publishReceiverUpdate(
                transmitter,
                active.txId,
                active.channel,
                routes,
              ).catch(() => undefined);
            }
          } catch {
            await endTx(state, "voice_state_unavailable");
          } finally {
            if (state.activeTx?.txId === active.txId)
              active.routeUpdatePending = false;
          }
        })();
      }
    }
  }, 200);
  watchdog.unref();
  const shutdown = () => {
    clearInterval(watchdog);
    void ownerSubscriber.quit();
    for (const state of sockets) {
      void endTx(state, "server_shutdown");
      state.socket.close(1001, "Server shutdown");
    }
    server.close(() => process.exit(0));
    router.close();
    setTimeout(() => process.exit(1), 5_000).unref();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  await new Promise<void>((resolve) =>
    server.listen(config.bindPort, config.bindHost, resolve),
  );
  console.info("Voice control ready", {
    host: config.bindHost,
    port: config.bindPort,
  });
}
