import type { PrismaClient } from "@/generated/prisma/client";
import { describe, expect, it, vi } from "vitest";

import {
  DmTargetUnavailableError,
  findDirectMessageReceipt,
  getDmHistory,
  listBlockedUserIds,
  listDmConversations,
  persistDirectMessage,
  publicDmConversation,
  publicDmHistory,
  purgeExpiredDmMessages,
  resolveConversationPeer,
  setUserBlock,
  type DmConversationSummary,
  type DmHistoryResult,
} from "./dm-store";
import { directMessageTargetAvailable } from "./handler";

const asDatabase = (value: object) => value as unknown as PrismaClient;

describe("persistent direct messages", () => {
  it("reconciles a successful client message across realtime session changes", async () => {
    const database = asDatabase({
      pilotDmMessage: {
        findUnique: vi.fn().mockResolvedValue({
          id: "server-message",
          conversationId: "opaque-conversation",
          createdAt: new Date("2026-08-08T12:00:00.000Z"),
        }),
      },
    });

    await expect(
      findDirectMessageReceipt(
        database,
        "stable-user",
        "11111111-1111-4111-8111-111111111111",
      ),
    ).resolves.toEqual({
      messageId: "server-message",
      conversationId: "opaque-conversation",
      serverTimestamp: "2026-08-08T12:00:00.000Z",
    });
  });

  it("requires conversation membership before resolving a peer or history", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const messageFindMany = vi.fn();
    const database = asDatabase({
      pilotDmConversation: { findFirst },
      pilotDmMessage: { findMany: messageFindMany },
    });

    await expect(
      resolveConversationPeer(database, "conversation", "intruder"),
    ).resolves.toBeNull();
    await expect(
      getDmHistory(database, "intruder", "conversation", undefined, 20),
    ).resolves.toBeNull();
    expect(messageFindMany).not.toHaveBeenCalled();
    expect(findFirst.mock.calls[0]![0].where).toEqual({
      id: "conversation",
      participants: { some: { userId: "intruder" } },
    });
  });

  it("removes internal user and peer-block fields from every public response", () => {
    const conversation: DmConversationSummary = {
      conversationId: "opaque-conversation",
      peerUserId: "secret-user-id",
      peerPilotId: "AVL1002",
      peerDisplayName: "Peer",
      peerCallsign: "THY42",
      lastMessage: "hello",
      lastMessageAt: "2026-08-08T12:00:00.000Z",
      unreadCount: 1,
      blockedByMe: false,
      blockedByPeer: true,
    };
    const history: DmHistoryResult = {
      ...conversation,
      messages: [],
      nextCursor: null,
    };

    expect(JSON.stringify(publicDmConversation(conversation))).not.toContain(
      "secret-user-id",
    );
    expect(JSON.stringify(publicDmConversation(conversation))).not.toContain(
      "blockedByPeer",
    );
    expect(JSON.stringify(publicDmHistory(history))).not.toContain(
      "secret-user-id",
    );
    expect(JSON.stringify(publicDmHistory(history))).not.toContain(
      "blockedByPeer",
    );
  });

  it("treats blocks in either direction as unavailable while leaving proximity explicit", () => {
    expect(
      directMessageTargetAvailable(
        { blockedByMe: false, blockedByPeer: false },
        "near",
      ),
    ).toBe(true);
    expect(
      directMessageTargetAvailable(
        { blockedByMe: false, blockedByPeer: false },
        "medium",
      ),
    ).toBe(true);
    expect(
      directMessageTargetAvailable(
        { blockedByMe: true, blockedByPeer: false },
        "near",
      ),
    ).toBe(false);
    expect(
      directMessageTargetAvailable(
        { blockedByMe: false, blockedByPeer: true },
        "near",
      ),
    ).toBe(false);
    expect(
      directMessageTargetAvailable(
        { blockedByMe: false, blockedByPeer: false },
        "far",
      ),
    ).toBe(false);
  });

  it("filters Nearby in both block directions", async () => {
    const database = asDatabase({
      pilotChatBlock: {
        findMany: vi.fn().mockResolvedValue([
          { blockerUserId: "me", blockedUserId: "blocked-by-me" },
          { blockerUserId: "blocked-me", blockedUserId: "me" },
        ]),
      },
    });

    await expect(listBlockedUserIds(database, "me")).resolves.toEqual(
      new Set(["blocked-by-me", "blocked-me"]),
    );
  });

  it("bounds conversation and history cursor pages", async () => {
    const conversationFindMany = vi.fn().mockResolvedValue([]);
    const messageFindMany = vi.fn().mockResolvedValue([]);
    const database = asDatabase({
      pilotDmConversation: {
        findMany: conversationFindMany,
        findFirst: vi.fn().mockResolvedValue({
          participants: [
            { userId: "me" },
            {
              userId: "peer",
              pilotId: "AVL1002",
              displayName: "Peer",
              lastCallsign: "THY42",
            },
          ],
        }),
      },
      pilotDmMessage: { findMany: messageFindMany },
      pilotChatBlock: { findMany: vi.fn().mockResolvedValue([]) },
    });

    await listDmConversations(database, "me", "conversation-cursor", 5_000);
    await getDmHistory(database, "me", "conversation", "message-cursor", 5_000);
    expect(conversationFindMany.mock.calls[0]![0]).toMatchObject({
      take: 51,
      cursor: { id: "conversation-cursor" },
      skip: 1,
    });
    expect(messageFindMany.mock.calls[0]![0]).toMatchObject({
      take: 51,
      cursor: { id: "message-cursor" },
      skip: 1,
    });
  });

  it("purges expired messages in bounded batches and removes empty conversations", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-08T12:00:00.000Z"));
    const findMany = vi
      .fn()
      .mockResolvedValue([{ id: "old-1" }, { id: "old-2" }]);
    const deleteMessages = vi.fn().mockResolvedValue({ count: 2 });
    const deleteConversations = vi.fn().mockResolvedValue({ count: 1 });
    const database = asDatabase({
      pilotDmMessage: { findMany, deleteMany: deleteMessages },
      pilotDmConversation: { deleteMany: deleteConversations },
    });

    await expect(purgeExpiredDmMessages(database, 50_000)).resolves.toBe(2);
    expect(findMany.mock.calls[0]![0].take).toBe(1_000);
    expect(findMany.mock.calls[0]![0].where.createdAt.lt).toEqual(
      new Date("2026-05-10T12:00:00.000Z"),
    );
    expect(deleteMessages).toHaveBeenCalledWith({
      where: { id: { in: ["old-1", "old-2"] } },
    });
    expect(deleteConversations).toHaveBeenCalledWith({
      where: { messages: { none: {} } },
    });
    vi.useRealTimers();
  });

  it("serializes a concurrent block before send and stores no message", async () => {
    const blocks = new Set<string>();
    const lockTails = new Map<string, Promise<void>>();
    let createdMessages = 0;
    let firstLockSignalled = false;
    let signalFirstLock!: () => void;
    const firstLock = new Promise<void>((resolve) => {
      signalFirstLock = resolve;
    });
    let allowBlockWrite!: () => void;
    const blockWriteGate = new Promise<void>((resolve) => {
      allowBlockWrite = resolve;
    });

    const database = asDatabase({
      $transaction: async (
        callback: (transaction: Record<string, unknown>) => Promise<unknown>,
      ) => {
        let releaseLock: (() => void) | undefined;
        const transaction = {
          $executeRaw: async (
            _strings: TemplateStringsArray,
            participantKey: string,
          ) => {
            const previous = lockTails.get(participantKey) ?? Promise.resolve();
            let release!: () => void;
            const held = new Promise<void>((resolve) => {
              release = resolve;
            });
            lockTails.set(
              participantKey,
              previous.then(() => held),
            );
            await previous;
            releaseLock = release;
            if (!firstLockSignalled) {
              firstLockSignalled = true;
              signalFirstLock();
            }
            return 1;
          },
          pilotChatBlock: {
            findFirst: async () =>
              blocks.size > 0 ? { blockerUserId: "me" } : null,
            upsert: async ({
              create,
            }: {
              create: { blockerUserId: string; blockedUserId: string };
            }) => {
              await blockWriteGate;
              blocks.add(`${create.blockerUserId}:${create.blockedUserId}`);
              return create;
            },
            deleteMany: async () => ({ count: 0 }),
          },
          pilotDmMessage: {
            findUnique: async () => null,
            create: async () => {
              createdMessages += 1;
              return {
                id: "message",
                createdAt: new Date("2026-08-08T12:00:00.000Z"),
              };
            },
          },
          pilotDmConversation: { upsert: async () => ({ id: "conversation" }) },
          pilotDmParticipant: { upsert: async () => ({}) },
        };
        try {
          return await callback(transaction);
        } finally {
          releaseLock?.();
        }
      },
    });

    const blockPromise = setUserBlock(database, "me", "peer", true);
    await firstLock;
    const sendPromise = persistDirectMessage(database, {
      sender: {
        userId: "me",
        pilotId: "AVL1001",
        displayName: "Me",
        callsign: "DLH1",
      },
      recipient: {
        userId: "peer",
        pilotId: "AVL1002",
        displayName: "Peer",
        callsign: "THY2",
      },
      clientMessageId: "11111111-1111-4111-8111-111111111111",
      text: "hello",
    });
    const rejected = expect(sendPromise).rejects.toBeInstanceOf(
      DmTargetUnavailableError,
    );
    allowBlockWrite();

    await Promise.all([blockPromise, rejected]);
    expect(createdMessages).toBe(0);
  });
});
