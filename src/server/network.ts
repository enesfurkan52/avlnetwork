import "server-only";

import { z } from "zod";

import type { NetworkConnectResultDto, RadarTicketDto } from "@/contracts";
import { SessionClientType } from "@/generated/prisma/client";
import {
  activeSessionForUser,
  endNetworkSession,
  getLiveSession,
  hasReadyRealtime,
  issueNetworkReconnectTicket,
  issueFlightPlanControlTicket,
  issueRadarTicket,
  networkTiming,
  reserveNetworkSession,
  type LiveNetworkSession,
} from "@/realtime/network-state";
import { PROTOCOL_VERSION } from "@/realtime/protocol";
import type { WakeCategory } from "@/realtime/protocol";

import type { AuthenticatedRequest } from "./auth";
import { writeAudit } from "./audit";
import { acquireAvlpilotSessionLock } from "./avlpilot-session-lock";
import { readClientPolicy, requireSupportedClient } from "./client-policy";
import { getDatabase } from "./db";
import { getServerEnvironment } from "./env";
import { finalizeFlightLifecycle } from "./flight-lifecycle";
import { HttpProblem } from "./http";
import { resolveNetworkConnectIdentity } from "./network-connect-identity";
import { enforceRateLimit } from "./rate-limit";
import { hashSecret } from "./security";

export async function requireRealtimeAvailable(): Promise<void> {
  if (await hasReadyRealtime()) return;
  throw new HttpProblem(
    503,
    "Realtime service unavailable",
    "AVL realtime service is temporarily unavailable. Please try again.",
    undefined,
    undefined,
    { code: "realtime_unavailable" },
  );
}

export const networkConnectSchema = z.object({
  flightPlanId: z.string().uuid(),
  callsign: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/),
  aircraftIcao: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,4}$/),
  confirmedIdentity: z
    .object({
      callsign: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9]{2,10}$/),
      aircraftIcao: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9]{2,4}$/),
      airlineIcao: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{3}$/)
        .nullable(),
      liveryIdentifier: z
        .string()
        .trim()
        .max(160)
        .nullable()
        .optional()
        .transform((value) => value || undefined),
    })
    .optional(),
  simulatorAircraftIcao: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,4}$/)
    .nullable()
    .optional()
    .transform((value) => value ?? undefined),
  simulatorAircraftTitle: z
    .string()
    .trim()
    .max(160)
    .nullable()
    .optional()
    .transform((value) => value || undefined),
  simulatorAirline: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,4}$/)
    .nullable()
    .optional()
    .transform((value) => value ?? undefined),
  liveryIdentifier: z
    .string()
    .trim()
    .max(160)
    .nullable()
    .optional()
    .transform((value) => value || undefined),
  simulator: z.enum(["MSFS2020", "MSFS2024", "XP11", "XP12"]),
  clientVersion: z.string().trim().min(1).max(32),
  instanceId: z.string().uuid(),
  // MSFS clients set SimConnect; X-Plane clients set the same semantic flag once the
  // plugin pipe is live (AVLxPilot maps plugin-connected → simConnectConnected).
  simConnectConnected: z.literal(true),
});

export const networkDisconnectSchema = z.object({
  networkSessionId: z.string().uuid(),
  reason: z.string().trim().max(80).default("client-disconnect"),
});

export const networkReconnectSchema = z.object({
  networkSessionId: z.string().uuid(),
  clientVersion: z.string().trim().min(1).max(32),
  instanceId: z.string().uuid(),
});

export async function connectNetwork(
  auth: AuthenticatedRequest,
  input: z.infer<typeof networkConnectSchema>,
  ip: string,
): Promise<NetworkConnectResultDto> {
  if (auth.session.clientType !== SessionClientType.AVLPILOT) {
    throw new HttpProblem(
      403,
      "AVLpilot session required",
      "Sign in through AVLpilot before connecting.",
      undefined,
      undefined,
      { code: "avlpilot_session_required" },
    );
  }
  const clientProduct =
    input.simulator === "XP11" || input.simulator === "XP12"
      ? "AVLXPILOT"
      : "AVLPILOT";
  await requireSupportedClient(input.clientVersion, clientProduct);
  await requireRealtimeAvailable();
  await enforceRateLimit(
    "network:connect:user",
    auth.user.id,
    10,
    15 * 60 * 1000,
    {
      userId: auth.user.id,
      sessionId: auth.session.id,
      event: "NETWORK_CONNECT_RATE_LIMITED",
      title: "Too many network connection attempts",
      detail:
        "Too many AVL Network connection attempts. Wait before trying again.",
    },
  );
  if (
    auth.session.clientVersion !== input.clientVersion ||
    auth.session.clientInstanceHash !==
      hashSecret(`instance:${input.instanceId}`)
  ) {
    throw new HttpProblem(
      403,
      "Client identity rejected",
      "Sign in again before connecting.",
      undefined,
      undefined,
      { code: "client_identity_mismatch" },
    );
  }
  const plan = await getDatabase().flightPlan.findFirst({
    where: { id: input.flightPlanId, userId: auth.user.id, status: "FILED" },
  });
  if (!plan)
    throw new HttpProblem(
      409,
      "Flight plan unavailable",
      "Select your active FILED flight plan before connecting.",
      undefined,
      undefined,
      { code: "filed_flight_plan_required" },
    );
  if (
    !input.confirmedIdentity &&
    (plan.callsign !== input.callsign ||
      plan.aircraftIcao !== input.aircraftIcao)
  ) {
    throw new HttpProblem(
      409,
      "Flight plan mismatch",
      "Callsign and aircraft type must match the active flight plan.",
      undefined,
      undefined,
      { code: "flight_plan_mismatch" },
    );
  }
  const confirmed = input.confirmedIdentity;
  const { callsign, aircraftIcao, airlineIcao, liveryIdentifier } =
    resolveNetworkConnectIdentity(plan, input, confirmed);
  const releaseSessionLock = await acquireAvlpilotSessionLock(auth.user.id);
  try {
    // Same client instance reconnecting via Connect (not Reconnect) must reclaim
    // its Redis user lock. WS drops / realtime restarts leave phase=reconnecting
    // for reconnectGraceSeconds (~10m) and otherwise hard-block with 409.
    const instanceHash =
      auth.session.clientInstanceHash ??
      hashSecret(`instance:${input.instanceId}`);
    const existingSessionId = await activeSessionForUser(auth.user.id);
    if (existingSessionId) {
      const existing = await getLiveSession(existingSessionId);
      if (existing && existing.clientInstanceHash === instanceHash) {
        const ended = await endNetworkSession(
          existingSessionId,
          "superseded-by-connect",
        );
        if (ended) await persistEndedSession(ended, "superseded-by-connect");
        await writeAudit({
          event: "NETWORK_SESSION_ENDED",
          outcome: "SUCCESS",
          userId: auth.user.id,
          sessionId: auth.session.id,
          ip,
          metadata: {
            networkSessionId: existingSessionId,
            reason: "superseded-by-connect",
          },
        });
      }
    }
    const reserved = await reserveNetworkSession({
      userId: auth.user.id,
      authSessionId: auth.session.id,
      pilotId: auth.session.user.profile
        ? `AVL${auth.session.user.profile.pilotNumber.toString().padStart(4, "0")}`
        : "",
      displayName: auth.session.user.profile?.displayName ?? "Pilot",
      flightPlanId: plan.id,
      callsign,
      aircraftIcao,
      wakeCategory: plan.wakeCategory as WakeCategory | null,
      // The filed ICAO airline is authoritative. ATC AIRLINE is a spoken
      // airline name in many third-party aircraft, not an ICAO designator.
      // Accept simulatorAirline only when the plan does not carry one.
      airlineIcao,
      liveryIdentifier,
      registration: plan.registration ?? "",
      departure: plan.departure,
      destination: plan.destination,
      alternate: plan.alternate ?? "",
      route: plan.route,
      simulator: input.simulator,
      clientVersion: input.clientVersion,
      clientInstanceHash:
        auth.session.clientInstanceHash ??
        hashSecret(`instance:${input.instanceId}`),
    });
    await writeAudit({
      event: "NETWORK_SESSION_RESERVED",
      outcome: "SUCCESS",
      userId: auth.user.id,
      sessionId: auth.session.id,
      ip,
      metadata: {
        networkSessionId: reserved.session.id,
        flightPlanId: plan.id,
        identitySource: confirmed ? "pilot_confirmed" : "legacy",
        callsign,
        aircraftIcao,
        airlineIcao,
        liveryIdentifier,
      },
    });
    return {
      networkSessionId: reserved.session.id,
      webSocketUrl: getServerEnvironment().webSocketPublicUrl,
      ticket: reserved.ticket,
      ticketExpiresAtUtc: reserved.expiresAtUtc,
      protocolVersion: PROTOCOL_VERSION,
      heartbeatIntervalSeconds: networkTiming.heartbeatIntervalSeconds,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "NETWORK_USER_CONFLICT") {
      throw new HttpProblem(
        409,
        "Pilot already connected",
        "This pilot already has an active network session.",
        undefined,
        undefined,
        { code: "duplicate_pilot" },
      );
    }
    if (
      error instanceof Error &&
      error.message === "NETWORK_CALLSIGN_CONFLICT"
    ) {
      throw new HttpProblem(
        409,
        "Callsign unavailable",
        "This callsign is already in use.",
        undefined,
        undefined,
        { code: "duplicate_callsign" },
      );
    }
    throw error;
  } finally {
    await releaseSessionLock();
  }
}

export async function reconnectNetwork(
  auth: AuthenticatedRequest,
  input: z.infer<typeof networkReconnectSchema>,
  ip: string,
): Promise<NetworkConnectResultDto> {
  // Older sessions may predate the persisted product marker. Version ranges
  // remain isolated, so probe AVLxPilot first before falling back to AVLpilot.
  const avlxPolicy = await readClientPolicy(
    input.clientVersion,
    "AVLXPILOT",
  ).catch(() => null);
  if (!avlxPolicy?.supported) {
    await requireSupportedClient(input.clientVersion, "AVLPILOT");
  }
  await requireRealtimeAvailable();
  await enforceRateLimit(
    "network:reconnect:user",
    auth.user.id,
    12,
    60 * 1000,
    {
      userId: auth.user.id,
      sessionId: auth.session.id,
      event: "NETWORK_RECONNECT_RATE_LIMITED",
      title: "Too many realtime reconnect attempts",
      detail: "AVL realtime reconnect attempts are temporarily limited.",
    },
  );

  const session = await getLiveSession(input.networkSessionId);
  if (
    !session ||
    session.phase !== "reconnecting" ||
    session.userId !== auth.user.id ||
    session.authSessionId !== auth.session.id ||
    session.clientVersion !== input.clientVersion ||
    session.clientInstanceHash !== hashSecret(`instance:${input.instanceId}`)
  ) {
    throw new HttpProblem(
      409,
      "Realtime session unavailable",
      "The previous realtime session can no longer be resumed.",
      undefined,
      undefined,
      { code: "network_reconnect_unavailable" },
    );
  }

  const issued = await issueNetworkReconnectTicket(session);
  await writeAudit({
    event: "NETWORK_SESSION_RECONNECT_ISSUED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
    metadata: { networkSessionId: session.id },
  });
  return {
    networkSessionId: session.id,
    webSocketUrl: getServerEnvironment().webSocketPublicUrl,
    ticket: issued.ticket,
    ticketExpiresAtUtc: issued.expiresAtUtc,
    protocolVersion: PROTOCOL_VERSION,
    heartbeatIntervalSeconds: networkTiming.heartbeatIntervalSeconds,
  };
}

export async function persistEndedSession(
  session: LiveNetworkSession,
  reason: string,
): Promise<void> {
  await finalizeFlightLifecycle(getDatabase(), session, reason);
  const endedAt = new Date();
  await getDatabase().networkSessionRecord.upsert({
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
        Math.round((endedAt.getTime() - Date.parse(session.startedAt)) / 1000),
      ),
      distanceNm: session.distanceNm,
      finalLatitude: session.lastPosition?.latitude ?? null,
      finalLongitude: session.lastPosition?.longitude ?? null,
      finalAltitudeFt: session.lastPosition?.altitudeFeet ?? null,
      actualAircraftIcao: session.aircraftIcao,
      airlineIcao: session.airlineIcao || null,
      livery: session.liveryIdentifier || null,
    },
  });
}

export async function disconnectNetwork(
  auth: AuthenticatedRequest,
  networkSessionId: string,
  reason: string,
  ip: string,
): Promise<void> {
  const existing = await getLiveSession(networkSessionId);
  if (!existing) return;
  if (
    existing.userId !== auth.user.id ||
    existing.authSessionId !== auth.session.id
  ) {
    throw new HttpProblem(
      403,
      "Network session rejected",
      "This network session does not belong to the signed-in pilot.",
      undefined,
      undefined,
      { code: "network_session_owner_mismatch" },
    );
  }
  const session = await endNetworkSession(networkSessionId, reason);
  if (!session) return;
  await persistEndedSession(session, reason);
  await writeAudit({
    event: "NETWORK_SESSION_ENDED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
    metadata: { networkSessionId, reason },
  });
}

export async function createRadarTicket(
  auth: AuthenticatedRequest,
): Promise<RadarTicketDto> {
  await requireRealtimeAvailable();
  const issued = await issueRadarTicket(auth.user.id, auth.session.id);
  return {
    webSocketUrl: getServerEnvironment().webSocketPublicUrl,
    ticket: issued.ticket,
    ticketExpiresAtUtc: issued.expiresAtUtc,
    protocolVersion: PROTOCOL_VERSION,
  };
}

export async function createFlightPlanControlTicket(
  auth: AuthenticatedRequest,
): Promise<RadarTicketDto> {
  await requireRealtimeAvailable();
  const issued = await issueFlightPlanControlTicket(
    auth.user.id,
    auth.session.id,
  );
  return {
    webSocketUrl: getServerEnvironment().webSocketPublicUrl,
    ticket: issued.ticket,
    ticketExpiresAtUtc: issued.expiresAtUtc,
    protocolVersion: PROTOCOL_VERSION,
  };
}
