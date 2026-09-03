import "server-only";

import type { NotificationFeedDto } from "@/contracts";
import {
  NotificationChannel,
  NotificationCategory,
  NotificationImportance,
  NotificationSource,
  type Prisma,
} from "@/generated/prisma/client";

import { getDatabase } from "./db";
import { writeAudit } from "./audit";

const categoryFromDatabase = {
  [NotificationCategory.NETWORK_ANNOUNCEMENT]: "networkAnnouncement",
  [NotificationCategory.CLIENT_UPDATE]: "clientUpdate",
  [NotificationCategory.OPERATIONS_NOTICE]: "operationsNotice",
  [NotificationCategory.COMMUNITY]: "community",
  [NotificationCategory.SUPPORT]: "support",
  [NotificationCategory.ACCOUNT_SECURITY]: "accountSecurity",
} as const;

const importanceFromDatabase = {
  [NotificationImportance.NORMAL]: "normal",
  [NotificationImportance.IMPORTANT]: "important",
  [NotificationImportance.CRITICAL]: "critical",
} as const;

async function eligibleCategories(userId: string) {
  const preference = await getDatabase().userPreference.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
  const categories: NotificationCategory[] = [];
  if (preference.networkAnnouncements)
    categories.push(NotificationCategory.NETWORK_ANNOUNCEMENT);
  if (preference.clientUpdates)
    categories.push(NotificationCategory.CLIENT_UPDATE);
  if (preference.operationsNotices)
    categories.push(NotificationCategory.OPERATIONS_NOTICE);
  if (preference.communityDigest)
    categories.push(NotificationCategory.COMMUNITY);
  if (preference.supportNotifications)
    categories.push(NotificationCategory.SUPPORT);
  categories.push(NotificationCategory.ACCOUNT_SECURITY);
  return categories;
}

export async function getNotificationFeed(
  userId: string,
  options: { cursor?: string; pageSize?: number } = {},
): Promise<NotificationFeedDto> {
  const categories = await eligibleCategories(userId);
  if (!categories.length)
    return { items: [], unreadCount: 0, nextCursor: null };
  const pageSize = Math.min(Math.max(options.pageSize ?? 20, 1), 100);
  const now = new Date();
  const where: Prisma.NotificationWhereInput = {
    archivedAt: null,
    channel: NotificationChannel.IN_APP,
    category: { in: categories },
    OR: [{ recipientUserId: null }, { recipientUserId: userId }],
    AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
  };
  const database = getDatabase();
  const [notifications, unreadCount] = await database.$transaction([
    database.notification.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: pageSize + 1,
      ...(options.cursor
        ? { cursor: { id: options.cursor }, skip: 1 }
        : undefined),
      include: { reads: { where: { userId }, select: { userId: true } } },
    }),
    database.notification.count({
      where: { ...where, reads: { none: { userId } } },
    }),
  ]);
  const hasMore = notifications.length > pageSize;
  const items = hasMore ? notifications.slice(0, pageSize) : notifications;
  return {
    items: items.map((item) => ({
      id: item.id,
      category: categoryFromDatabase[item.category],
      importance: importanceFromDatabase[item.importance],
      critical: item.critical,
      title: item.title,
      description: item.description,
      href: item.href,
      publishedAtUtc: item.publishedAt.toISOString(),
      read: item.reads.length > 0,
    })),
    unreadCount,
    nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
  };
}

export async function markAllNotificationsRead(
  userId: string,
): Promise<NotificationFeedDto> {
  const categories = await eligibleCategories(userId);
  if (!categories.length)
    return { items: [], unreadCount: 0, nextCursor: null };
  const database = getDatabase();
  await database.$transaction(async (transaction) => {
    const notifications = await transaction.notification.findMany({
      where: {
        archivedAt: null,
        channel: NotificationChannel.IN_APP,
        category: { in: categories },
        OR: [{ recipientUserId: null }, { recipientUserId: userId }],
      },
      select: { id: true, sourceId: true, sourceType: true },
    });
    if (!notifications.length) return;
    await transaction.notificationRead.createMany({
      data: notifications.map((item) => ({ userId, notificationId: item.id })),
      skipDuplicates: true,
    });
    const announcementIds = notifications
      .filter((item) => item.sourceType === NotificationSource.ANNOUNCEMENT)
      .map((item) => item.sourceId);
    if (announcementIds.length)
      await transaction.announcementRead.createMany({
        data: announcementIds.map((announcementId) => ({
          userId,
          announcementId,
        })),
        skipDuplicates: true,
      });
  });
  await writeAudit({
    event: "NOTIFICATIONS_READ_ALL",
    outcome: "SUCCESS",
    userId,
  });
  return getNotificationFeed(userId);
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<void> {
  const notification = await getDatabase().notification.findFirst({
    where: {
      id: notificationId,
      archivedAt: null,
      channel: NotificationChannel.IN_APP,
      OR: [{ recipientUserId: null }, { recipientUserId: userId }],
    },
    select: { id: true },
  });
  if (!notification) return;
  await getDatabase().notificationRead.upsert({
    where: { userId_notificationId: { userId, notificationId } },
    create: { userId, notificationId },
    update: { readAt: new Date() },
  });
}

type NotificationWriter = Pick<Prisma.TransactionClient, "notification">;

export async function createInAppNotification(
  database: NotificationWriter,
  input: {
    recipientUserId: string;
    sourceType: NotificationSource;
    sourceId: string;
    category: NotificationCategory;
    title: string;
    description: string;
    href: string;
    importance?: NotificationImportance;
    critical?: boolean;
    expiresAt?: Date;
  },
): Promise<void> {
  const existing = await database.notification.findFirst({
    where: {
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      recipientUserId: input.recipientUserId,
      channel: NotificationChannel.IN_APP,
    },
    select: { id: true },
  });
  if (existing) return;
  await database.notification.create({
    data: {
      recipientUserId: input.recipientUserId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      category: input.category,
      channel: NotificationChannel.IN_APP,
      importance: input.importance ?? NotificationImportance.NORMAL,
      critical: input.critical ?? false,
      title: input.title,
      description: input.description,
      href: input.href,
      ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
    },
  });
}
