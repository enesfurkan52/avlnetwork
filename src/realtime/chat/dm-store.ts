import type { PrismaClient } from "@/generated/prisma/client";

const DM_RETENTION_MILLISECONDS = 90 * 24 * 60 * 60 * 1_000;
export const DM_PAGE_LIMIT = 50;

export class DmTargetUnavailableError extends Error {
  constructor() {
    super("TARGET_UNAVAILABLE");
    this.name = "DmTargetUnavailableError";
  }
}

type ParticipantSnapshot = {
  userId: string;
  pilotId: string;
  displayName: string;
  callsign: string;
};

export type DmConversationSummary = {
  conversationId: string;
  peerUserId: string;
  peerPilotId: string;
  peerDisplayName: string;
  peerCallsign: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  blockedByMe: boolean;
  blockedByPeer: boolean;
};

export type DmHistoryResult = {
  conversationId: string;
  peerUserId: string;
  peerPilotId: string;
  peerDisplayName: string;
  peerCallsign: string;
  blockedByMe: boolean;
  blockedByPeer: boolean;
  messages: Array<{
    messageId: string;
    clientMessageId: string;
    callsign: string;
    text: string;
    direction: "incoming" | "outgoing";
    serverTimestamp: string;
  }>;
  nextCursor: string | null;
};

export function publicDmConversation(summary: DmConversationSummary) {
  return {
    conversationId: summary.conversationId,
    peerPilotId: summary.peerPilotId,
    peerDisplayName: summary.peerDisplayName,
    peerCallsign: summary.peerCallsign,
    lastMessage: summary.lastMessage,
    lastMessageAt: summary.lastMessageAt,
    unreadCount: summary.unreadCount,
    blockedByMe: summary.blockedByMe,
  };
}

export function publicDmHistory(history: DmHistoryResult) {
  return {
    conversationId: history.conversationId,
    peerPilotId: history.peerPilotId,
    peerDisplayName: history.peerDisplayName,
    peerCallsign: history.peerCallsign,
    blockedByMe: history.blockedByMe,
    messages: history.messages,
    nextCursor: history.nextCursor,
  };
}

export function canonicalParticipantKey(
  leftUserId: string,
  rightUserId: string,
): string {
  return [leftUserId, rightUserId]
    .sort((left, right) => left.localeCompare(right))
    .join(":");
}

export async function findDirectMessageReceipt(
  database: PrismaClient,
  senderUserId: string,
  clientMessageId: string,
): Promise<{
  messageId: string;
  conversationId: string;
  serverTimestamp: string;
} | null> {
  const message = await database.pilotDmMessage.findUnique({
    where: { senderUserId_clientMessageId: { senderUserId, clientMessageId } },
    select: { id: true, conversationId: true, createdAt: true },
  });
  return message
    ? {
        messageId: message.id,
        conversationId: message.conversationId,
        serverTimestamp: message.createdAt.toISOString(),
      }
    : null;
}

function retentionCutoff(): Date {
  return new Date(Date.now() - DM_RETENTION_MILLISECONDS);
}

export async function persistDirectMessage(
  database: PrismaClient,
  input: {
    sender: ParticipantSnapshot;
    recipient: ParticipantSnapshot;
    clientMessageId: string;
    text: string;
  },
): Promise<{
  messageId: string;
  conversationId: string;
  serverTimestamp: string;
}> {
  return database.$transaction(async (transaction) => {
    const duplicate = await transaction.pilotDmMessage.findUnique({
      where: {
        senderUserId_clientMessageId: {
          senderUserId: input.sender.userId,
          clientMessageId: input.clientMessageId,
        },
      },
      select: { id: true, conversationId: true, createdAt: true },
    });
    if (duplicate) {
      return {
        messageId: duplicate.id,
        conversationId: duplicate.conversationId,
        serverTimestamp: duplicate.createdAt.toISOString(),
      };
    }

    const now = new Date();
    const participantKey = canonicalParticipantKey(
      input.sender.userId,
      input.recipient.userId,
    );
    // Blocking and sending use the same transaction-scoped pair lock. This
    // linearizes a concurrent block/send race: either the message commits
    // before the block, or the sender observes the block and stores nothing.
    await transaction.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended(${participantKey}, 0))
    `;
    const blocked = await transaction.pilotChatBlock.findFirst({
      where: {
        OR: [
          {
            blockerUserId: input.sender.userId,
            blockedUserId: input.recipient.userId,
          },
          {
            blockerUserId: input.recipient.userId,
            blockedUserId: input.sender.userId,
          },
        ],
      },
      select: { blockerUserId: true },
    });
    if (blocked) throw new DmTargetUnavailableError();

    const conversation = await transaction.pilotDmConversation.upsert({
      where: { participantKey },
      create: {
        participantKey,
        lastMessageAt: now,
        participants: {
          create: [input.sender, input.recipient].map((participant) => ({
            userId: participant.userId,
            pilotId: participant.pilotId,
            displayName: participant.displayName,
            lastCallsign: participant.callsign,
          })),
        },
      },
      update: { lastMessageAt: now },
      select: { id: true },
    });

    for (const participant of [input.sender, input.recipient]) {
      await transaction.pilotDmParticipant.upsert({
        where: {
          conversationId_userId: {
            conversationId: conversation.id,
            userId: participant.userId,
          },
        },
        create: {
          conversationId: conversation.id,
          userId: participant.userId,
          pilotId: participant.pilotId,
          displayName: participant.displayName,
          lastCallsign: participant.callsign,
        },
        update: {
          pilotId: participant.pilotId,
          displayName: participant.displayName,
          lastCallsign: participant.callsign,
        },
      });
    }

    const message = await transaction.pilotDmMessage.create({
      data: {
        conversationId: conversation.id,
        senderUserId: input.sender.userId,
        clientMessageId: input.clientMessageId,
        senderCallsign: input.sender.callsign,
        text: input.text,
        createdAt: now,
      },
      select: { id: true, createdAt: true },
    });
    return {
      messageId: message.id,
      conversationId: conversation.id,
      serverTimestamp: message.createdAt.toISOString(),
    };
  });
}

export async function resolveConversationPeer(
  database: PrismaClient,
  conversationId: string,
  userId: string,
): Promise<{
  userId: string;
  pilotId: string;
  displayName: string;
  callsign: string;
} | null> {
  const conversation = await database.pilotDmConversation.findFirst({
    where: { id: conversationId, participants: { some: { userId } } },
    select: {
      participants: {
        where: { userId: { not: userId } },
        take: 1,
        select: {
          userId: true,
          pilotId: true,
          displayName: true,
          lastCallsign: true,
        },
      },
    },
  });
  const peer = conversation?.participants[0];
  return peer
    ? {
        userId: peer.userId,
        pilotId: peer.pilotId,
        displayName: peer.displayName,
        callsign: peer.lastCallsign,
      }
    : null;
}

export async function getBlockState(
  database: PrismaClient,
  userId: string,
  peerUserId: string,
): Promise<{ blockedByMe: boolean; blockedByPeer: boolean }> {
  const blocks = await database.pilotChatBlock.findMany({
    where: {
      OR: [
        { blockerUserId: userId, blockedUserId: peerUserId },
        { blockerUserId: peerUserId, blockedUserId: userId },
      ],
    },
    select: { blockerUserId: true },
  });
  return {
    blockedByMe: blocks.some((block) => block.blockerUserId === userId),
    blockedByPeer: blocks.some((block) => block.blockerUserId === peerUserId),
  };
}

export async function listBlockedUserIds(
  database: PrismaClient,
  userId: string,
): Promise<Set<string>> {
  const blocks = await database.pilotChatBlock.findMany({
    where: { OR: [{ blockerUserId: userId }, { blockedUserId: userId }] },
    select: { blockerUserId: true, blockedUserId: true },
  });
  return new Set(
    blocks.map((block) =>
      block.blockerUserId === userId
        ? block.blockedUserId
        : block.blockerUserId,
    ),
  );
}

export async function setUserBlock(
  database: PrismaClient,
  blockerUserId: string,
  blockedUserId: string,
  blocked: boolean,
): Promise<void> {
  if (blockerUserId === blockedUserId) throw new Error("SELF_BLOCK");
  const participantKey = canonicalParticipantKey(blockerUserId, blockedUserId);
  await database.$transaction(async (transaction) => {
    await transaction.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended(${participantKey}, 0))
    `;
    if (blocked) {
      await transaction.pilotChatBlock.upsert({
        where: {
          blockerUserId_blockedUserId: { blockerUserId, blockedUserId },
        },
        create: { blockerUserId, blockedUserId },
        update: {},
      });
    } else {
      await transaction.pilotChatBlock.deleteMany({
        where: { blockerUserId, blockedUserId },
      });
    }
  });
}

export async function listDmConversations(
  database: PrismaClient,
  userId: string,
  cursor: string | undefined,
  requestedLimit: number,
): Promise<{
  conversations: DmConversationSummary[];
  nextCursor: string | null;
}> {
  const limit = Math.min(DM_PAGE_LIMIT, Math.max(1, requestedLimit));
  const cutoff = retentionCutoff();
  const conversations = await database.pilotDmConversation.findMany({
    where: {
      participants: { some: { userId } },
      messages: { some: { createdAt: { gte: cutoff } } },
    },
    orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      participants: true,
      messages: {
        where: { createdAt: { gte: cutoff } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
      },
    },
  });
  const page = conversations.slice(0, limit);
  const blocks = await database.pilotChatBlock.findMany({
    where: { OR: [{ blockerUserId: userId }, { blockedUserId: userId }] },
    select: { blockerUserId: true, blockedUserId: true },
  });
  const summaries = await Promise.all(
    page.map(async (conversation) => {
      const me = conversation.participants.find(
        (participant) => participant.userId === userId,
      )!;
      const peer = conversation.participants.find(
        (participant) => participant.userId !== userId,
      )!;
      const lastMessage = conversation.messages[0];
      const unreadCount = await database.pilotDmMessage.count({
        where: {
          conversationId: conversation.id,
          senderUserId: { not: userId },
          createdAt: { gt: me.lastReadAt ?? new Date(0), gte: cutoff },
        },
      });
      return {
        conversationId: conversation.id,
        peerUserId: peer.userId,
        peerPilotId: peer.pilotId,
        peerDisplayName: peer.displayName,
        peerCallsign: peer.lastCallsign,
        lastMessage: lastMessage?.text ?? "",
        lastMessageAt: (
          lastMessage?.createdAt ?? conversation.lastMessageAt
        ).toISOString(),
        unreadCount,
        blockedByMe: blocks.some(
          (block) =>
            block.blockerUserId === userId &&
            block.blockedUserId === peer.userId,
        ),
        blockedByPeer: blocks.some(
          (block) =>
            block.blockerUserId === peer.userId &&
            block.blockedUserId === userId,
        ),
      } satisfies DmConversationSummary;
    }),
  );
  return {
    conversations: summaries,
    nextCursor: conversations.length > limit ? (page.at(-1)?.id ?? null) : null,
  };
}

export async function getDmHistory(
  database: PrismaClient,
  userId: string,
  conversationId: string,
  beforeMessageId: string | undefined,
  requestedLimit: number,
): Promise<DmHistoryResult | null> {
  const limit = Math.min(DM_PAGE_LIMIT, Math.max(1, requestedLimit));
  const conversation = await database.pilotDmConversation.findFirst({
    where: { id: conversationId, participants: { some: { userId } } },
    include: { participants: true },
  });
  if (!conversation) return null;
  const peer = conversation.participants.find(
    (participant) => participant.userId !== userId,
  );
  if (!peer) return null;
  const messages = await database.pilotDmMessage.findMany({
    where: { conversationId, createdAt: { gte: retentionCutoff() } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(beforeMessageId ? { cursor: { id: beforeMessageId }, skip: 1 } : {}),
  });
  const page = messages.slice(0, limit);
  const block = await getBlockState(database, userId, peer.userId);
  return {
    conversationId,
    peerUserId: peer.userId,
    peerPilotId: peer.pilotId,
    peerDisplayName: peer.displayName,
    peerCallsign: peer.lastCallsign,
    ...block,
    messages: page
      .map((message) => ({
        messageId: message.id,
        clientMessageId: message.clientMessageId,
        callsign: message.senderCallsign,
        text: message.text,
        direction:
          message.senderUserId === userId
            ? ("outgoing" as const)
            : ("incoming" as const),
        serverTimestamp: message.createdAt.toISOString(),
      }))
      .reverse(),
    nextCursor: messages.length > limit ? (page.at(-1)?.id ?? null) : null,
  };
}

export async function markDmRead(
  database: PrismaClient,
  userId: string,
  conversationId: string,
  throughMessageId: string,
): Promise<boolean> {
  const message = await database.pilotDmMessage.findFirst({
    where: {
      id: throughMessageId,
      conversationId,
      conversation: { participants: { some: { userId } } },
    },
    select: { createdAt: true },
  });
  if (!message) return false;
  const participant = await database.pilotDmParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { lastReadAt: true },
  });
  if (!participant) return false;
  if (participant.lastReadAt && participant.lastReadAt >= message.createdAt)
    return true;
  await database.pilotDmParticipant.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: message.createdAt },
  });
  return true;
}

export async function purgeExpiredDmMessages(
  database: PrismaClient,
  batchSize = 500,
): Promise<number> {
  const expired = await database.pilotDmMessage.findMany({
    where: { createdAt: { lt: retentionCutoff() } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: Math.min(1_000, Math.max(1, batchSize)),
    select: { id: true },
  });
  if (expired.length === 0) return 0;
  await database.pilotDmMessage.deleteMany({
    where: { id: { in: expired.map((message) => message.id) } },
  });
  await database.pilotDmConversation.deleteMany({
    where: { messages: { none: {} } },
  });
  return expired.length;
}
