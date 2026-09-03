import { randomUUID } from "node:crypto";

import {
  activeSessionForUser,
  getRedis,
  getLiveSession,
  type LiveNetworkSession,
} from "../network-state";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  frequencyKhzToMhz,
  serverMessage,
  type ChatDmSendPayload,
  type ChatFrequencySendPayload,
} from "../protocol";
import {
  canReceiveFrequency,
  normalizeChatText,
  resolveTransmitFrequencyKhz,
} from "./frequency";
import { listSessionsOnFrequency } from "./frequency-index";
import {
  claimClientMessageId,
  checkDuplicateText,
  enforceChatRateLimits,
  releasePendingClientMessageId,
  storeClientMessageId,
} from "./rate-limit";
import { isPositionFresh, isWithinRadioRange } from "./range";
import { realtimeConfig } from "../config";
import { haversineNm, interestTier } from "../interest";
import {
  DmTargetUnavailableError,
  findDirectMessageReceipt,
  getBlockState,
  persistDirectMessage,
  resolveConversationPeer,
} from "./dm-store";

export const CHAT_CHANNEL = "avl:chat:events:v1";

export type ChatPubSubEvent =
  | {
      type: "frequency_message";
      messageId: string;
      clientMessageId: string;
      senderSessionId: string;
      callsign: string;
      frequencyKhz: number;
      text: string;
      serverTimestamp: string;
      recipientSessionIds: string[];
    }
  | {
      type: "dm_message";
      messageId: string;
      clientMessageId: string;
      conversationId: string;
      senderSessionId: string;
      senderUserId: string;
      fromCallsign: string;
      fromPilotId: string;
      fromDisplayName: string;
      targetNetworkSessionId: string;
      targetUserId: string;
      targetCallsign: string;
      targetPilotId: string;
      targetDisplayName: string;
      text: string;
      serverTimestamp: string;
    }
  | {
      type: "block_changed";
      blockerUserId: string;
      blockedUserId: string;
    };

export type ChatHandlerResult =
  | {
      kind: "ack";
      clientMessageId: string;
      messageId: string;
      channel: "frequency" | "dm";
      conversationId?: string;
    }
  | {
      kind: "error";
      clientMessageId?: string;
      code: string;
      detail: string;
      retryAfterMs?: number;
    }
  | { kind: "noop" };

export function directMessageTargetAvailable(
  block: { blockedByMe: boolean; blockedByPeer: boolean },
  tier: string | null,
): boolean {
  return (
    !block.blockedByMe &&
    !block.blockedByPeer &&
    (tier === "near" || tier === "medium")
  );
}

function chatError(
  code: string,
  detail: string,
  clientMessageId?: string,
  retryAfterMs?: number,
): ChatHandlerResult {
  return {
    kind: "error",
    code,
    detail,
    ...(clientMessageId !== undefined ? { clientMessageId } : {}),
    ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
  };
}

export async function handleFrequencyChatSend(
  session: LiveNetworkSession,
  payload: ChatFrequencySendPayload,
): Promise<ChatHandlerResult> {
  if (session.phase !== "connected") {
    return chatError(
      "NOT_CONNECTED",
      "Connect to AVL Network before sending chat.",
      payload.clientMessageId,
    );
  }

  const idem = await claimClientMessageId(session.id, payload.clientMessageId);
  if (!idem.fresh) {
    if (!idem.existingMessageId || idem.existingMessageId === "pending") {
      return chatError(
        "MESSAGE_PENDING",
        "That message is still being processed.",
        payload.clientMessageId,
        250,
      );
    }
    return {
      kind: "ack",
      clientMessageId: payload.clientMessageId,
      messageId: idem.existingMessageId!,
      channel: "frequency",
    };
  }

  const rate = await enforceChatRateLimits(session.id, "frequency");
  if (!rate.ok) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "RATE_LIMITED",
      "Slow down — frequency chat rate limit reached.",
      payload.clientMessageId,
      rate.retryAfterMs,
    );
  }

  const tx = resolveTransmitFrequencyKhz(session.radioState);
  if (!tx.ok) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(tx.code, tx.detail, payload.clientMessageId);
  }

  if (
    !session.lastPosition ||
    !isPositionFresh(
      session.lastPositionServerReceivedAtUtc ?? session.lastHeartbeatAt,
    )
  ) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "STALE_POSITION",
      "A fresh simulator position is required before transmitting.",
      payload.clientMessageId,
    );
  }

  const normalized = normalizeChatText(payload.text);
  if (
    await checkDuplicateText(session.id, `freq:${tx.frequencyKhz}`, normalized)
  ) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "DUPLICATE_TEXT",
      "Identical frequency message was sent too recently.",
      payload.clientMessageId,
      5_000,
    );
  }

  const candidates = await listSessionsOnFrequency(tx.frequencyKhz);
  const recipients: string[] = [];
  for (const candidateId of candidates) {
    if (candidateId === session.id) continue;
    const peer = await getLiveSession(candidateId);
    if (!peer || peer.phase !== "connected") continue;
    if (!canReceiveFrequency(peer.radioState, tx.frequencyKhz)) continue;
    if (
      !peer.lastPosition ||
      !isPositionFresh(
        peer.lastPositionServerReceivedAtUtc ?? peer.lastHeartbeatAt,
      )
    ) {
      continue;
    }
    if (!isWithinRadioRange(session.lastPosition, peer.lastPosition)) continue;
    recipients.push(candidateId);
  }

  const messageId = randomUUID();
  const serverTimestamp = new Date().toISOString();
  await storeClientMessageId(session.id, payload.clientMessageId, messageId);

  const event: ChatPubSubEvent = {
    type: "frequency_message",
    messageId,
    clientMessageId: payload.clientMessageId,
    senderSessionId: session.id,
    callsign: session.callsign,
    frequencyKhz: tx.frequencyKhz,
    text: payload.text.normalize("NFC").trim(),
    serverTimestamp,
    recipientSessionIds: recipients,
  };
  await publishChatEvent(event);

  return {
    kind: "ack",
    clientMessageId: payload.clientMessageId,
    messageId,
    channel: "frequency",
  };
}

export async function handleDmChatSend(
  session: LiveNetworkSession,
  payload: ChatDmSendPayload,
  database: PrismaClient,
): Promise<ChatHandlerResult> {
  if (session.phase !== "connected") {
    return chatError(
      "NOT_CONNECTED",
      "Connect to AVL Network before sending chat.",
      payload.clientMessageId,
    );
  }
  if (payload.targetNetworkSessionId === session.id) {
    return chatError(
      "SELF_DM",
      "You cannot send a direct message to yourself.",
      payload.clientMessageId,
    );
  }

  const idem = await claimClientMessageId(session.id, payload.clientMessageId);
  if (!idem.fresh) {
    if (!idem.existingMessageId || idem.existingMessageId === "pending") {
      return chatError(
        "MESSAGE_PENDING",
        "That message is still being processed.",
        payload.clientMessageId,
        250,
      );
    }
    return {
      kind: "ack",
      clientMessageId: payload.clientMessageId,
      messageId: idem.existingMessageId!,
      channel: "dm",
    };
  }

  const persistedReceipt = await findDirectMessageReceipt(
    database,
    session.userId,
    payload.clientMessageId,
  );
  if (persistedReceipt) {
    await storeClientMessageId(
      session.id,
      payload.clientMessageId,
      persistedReceipt.messageId,
    );
    return {
      kind: "ack",
      clientMessageId: payload.clientMessageId,
      messageId: persistedReceipt.messageId,
      channel: "dm",
      conversationId: persistedReceipt.conversationId,
    };
  }

  const rate = await enforceChatRateLimits(session.id, "dm");
  if (!rate.ok) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "RATE_LIMITED",
      "Slow down — direct message rate limit reached.",
      payload.clientMessageId,
      rate.retryAfterMs,
    );
  }

  let targetNetworkSessionId = payload.targetNetworkSessionId;
  if (!targetNetworkSessionId && payload.conversationId) {
    const peer = await resolveConversationPeer(
      database,
      payload.conversationId,
      session.userId,
    );
    targetNetworkSessionId = peer
      ? ((await activeSessionForUser(peer.userId)) ?? undefined)
      : undefined;
  }
  const target = targetNetworkSessionId
    ? await getLiveSession(targetNetworkSessionId)
    : null;
  if (!target || target.phase !== "connected") {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "TARGET_UNAVAILABLE",
      "That pilot is unavailable for direct messages.",
      payload.clientMessageId,
    );
  }
  if (target.userId === session.userId) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "SELF_DM",
      "You cannot send a direct message to yourself.",
      payload.clientMessageId,
    );
  }
  const block = await getBlockState(database, session.userId, target.userId);
  const tier =
    session.lastPosition && target.lastPosition
      ? interestTier(
          haversineNm(session.lastPosition, target.lastPosition),
          null,
          realtimeConfig,
        )
      : null;
  if (!directMessageTargetAvailable(block, tier)) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "TARGET_UNAVAILABLE",
      "That pilot is unavailable for direct messages.",
      payload.clientMessageId,
    );
  }

  const normalized = normalizeChatText(payload.text);
  if (await checkDuplicateText(session.id, `dm:${target.userId}`, normalized)) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    return chatError(
      "DUPLICATE_TEXT",
      "Identical direct message was sent too recently.",
      payload.clientMessageId,
      5_000,
    );
  }

  let persisted: Awaited<ReturnType<typeof persistDirectMessage>>;
  try {
    persisted = await persistDirectMessage(database, {
      sender: {
        userId: session.userId,
        pilotId: session.pilotId,
        displayName: session.displayName,
        callsign: session.callsign,
      },
      recipient: {
        userId: target.userId,
        pilotId: target.pilotId,
        displayName: target.displayName,
        callsign: target.callsign,
      },
      clientMessageId: payload.clientMessageId,
      text: payload.text.normalize("NFC").trim(),
    });
  } catch (error) {
    await releasePendingClientMessageId(session.id, payload.clientMessageId);
    if (error instanceof DmTargetUnavailableError) {
      return chatError(
        "TARGET_UNAVAILABLE",
        "That pilot is unavailable for direct messages.",
        payload.clientMessageId,
      );
    }
    throw error;
  }
  const { messageId, conversationId, serverTimestamp } = persisted;
  await storeClientMessageId(session.id, payload.clientMessageId, messageId);

  const event: ChatPubSubEvent = {
    type: "dm_message",
    messageId,
    clientMessageId: payload.clientMessageId,
    conversationId,
    senderSessionId: session.id,
    senderUserId: session.userId,
    fromCallsign: session.callsign,
    fromPilotId: session.pilotId,
    fromDisplayName: session.displayName,
    targetNetworkSessionId: target.id,
    targetUserId: target.userId,
    targetCallsign: target.callsign,
    targetPilotId: target.pilotId,
    targetDisplayName: target.displayName,
    text: payload.text.normalize("NFC").trim(),
    serverTimestamp,
  };
  await publishChatEvent(event);

  return {
    kind: "ack",
    clientMessageId: payload.clientMessageId,
    messageId,
    channel: "dm",
    conversationId,
  };
}

export async function publishChatEvent(event: ChatPubSubEvent): Promise<void> {
  const redis = await getRedis();
  await redis.publish(CHAT_CHANNEL, JSON.stringify(event));
}

export function buildNearbyPilotsPayload(
  peers: Array<{
    networkSessionId: string;
    pilotId: string;
    displayName: string;
    callsign: string;
    distanceNm: number;
  }>,
) {
  return {
    pilots: peers
      .slice()
      .sort(
        (a, b) =>
          a.distanceNm - b.distanceNm || a.callsign.localeCompare(b.callsign),
      )
      .slice(0, 40)
      .map((peer) => ({
        networkSessionId: peer.networkSessionId,
        pilotId: peer.pilotId,
        displayName: peer.displayName,
        callsign: peer.callsign,
        distanceNm: Math.round(peer.distanceNm * 10) / 10,
      })),
    serverTimestamp: new Date().toISOString(),
  };
}

export function encodeFrequencyDeliverable(
  event: Extract<ChatPubSubEvent, { type: "frequency_message" }>,
) {
  return {
    messageId: event.messageId,
    clientMessageId: event.clientMessageId,
    callsign: event.callsign,
    frequencyKhz: event.frequencyKhz,
    frequencyMhz: frequencyKhzToMhz(event.frequencyKhz),
    text: event.text,
    serverTimestamp: event.serverTimestamp,
  };
}

export function encodeDmDeliverable(
  event: Extract<ChatPubSubEvent, { type: "dm_message" }>,
  viewerSessionId: string,
) {
  const outgoing = viewerSessionId === event.senderSessionId;
  return {
    messageId: event.messageId,
    clientMessageId: event.clientMessageId,
    conversationId: event.conversationId,
    direction: outgoing ? "outgoing" : "incoming",
    peerCallsign: outgoing ? event.targetCallsign : event.fromCallsign,
    peerPilotId: outgoing ? event.targetPilotId : event.fromPilotId,
    peerDisplayName: outgoing ? event.targetDisplayName : event.fromDisplayName,
    fromCallsign: event.fromCallsign,
    fromNetworkSessionId: event.senderSessionId,
    toNetworkSessionId: event.targetNetworkSessionId,
    text: event.text,
    serverTimestamp: event.serverTimestamp,
  };
}

export function chatAckPayload(
  clientMessageId: string,
  messageId: string,
  channel: "frequency" | "dm",
  conversationId?: string,
) {
  return {
    clientMessageId,
    messageId,
    channel,
    ...(conversationId ? { conversationId } : {}),
  };
}

export { serverMessage };
