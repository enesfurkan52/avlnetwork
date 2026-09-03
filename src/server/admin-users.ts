import "server-only";

import { z } from "zod";

import {
  AccountStatus,
  AuditOutcome,
  BanScope,
  Prisma,
  RefreshTokenStatus,
  SessionClientType,
  UserRole,
} from "@/generated/prisma/client";
import {
  activeSessionForUser,
  endNetworkSession,
} from "@/realtime/network-state";

import type { AuthenticatedRequest } from "./auth";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";

export interface AdminUserListOptions {
  search?: string;
  status?: string;
  role?: string;
  sort?: string;
  cursor?: string;
  pageSize?: number;
}

export type AdminUserSort =
  "newest" | "oldest" | "lastSeen" | "pilotId" | "name";

export const adminRoleSchema = z.object({
  role: z.enum([
    "pilot",
    "superAdmin",
    "userAdmin",
    "contentEditor",
    "supportAgent",
  ]),
  reason: z.string().trim().min(5).max(500),
});

export const adminBanSchema = z
  .object({
    scope: z.enum(["account", "network"]),
    reason: z.string().trim().min(5).max(500),
    expiresAt: z.iso.datetime().nullable(),
  })
  .superRefine((value, context) => {
    if (!value.expiresAt) return;
    const expiresAt = new Date(value.expiresAt).getTime();
    const now = Date.now();
    if (expiresAt < now + 5 * 60 * 1000) {
      context.addIssue({
        code: "custom",
        path: ["expiresAt"],
        message: "A temporary ban must last at least five minutes.",
      });
    }
    if (expiresAt > now + 366 * 24 * 60 * 60 * 1000) {
      context.addIssue({
        code: "custom",
        path: ["expiresAt"],
        message: "Use a permanent ban for restrictions longer than one year.",
      });
    }
  });

export const adminKickSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const adminUnbanSchema = z.object({
  banId: z.string().uuid(),
  reason: z.string().trim().min(5).max(500),
});

const roleByInput = {
  pilot: UserRole.PILOT,
  superAdmin: UserRole.SUPER_ADMIN,
  userAdmin: UserRole.USER_ADMIN,
  contentEditor: UserRole.CONTENT_EDITOR,
  supportAgent: UserRole.SUPPORT_AGENT,
} as const;

function isSuperAdministrator(role: UserRole) {
  return role === UserRole.SUPER_ADMIN || role === UserRole.STAFF_ADMIN;
}

function adminUserSelect(now = new Date()) {
  return {
    id: true,
    email: true,
    status: true,
    role: true,
    createdAt: true,
    emailVerifiedAt: true,
    profile: {
      select: {
        pilotNumber: true,
        displayName: true,
        realName: true,
        countryCode: true,
        preferredSimulator: true,
        lastSeenAt: true,
      },
    },
    sessions: {
      where: { revokedAt: null, expiresAt: { gt: now } },
      select: {
        id: true,
        clientType: true,
        createdAt: true,
        clientVersion: true,
      },
    },
    bans: {
      where: {
        revokedAt: null,
        startsAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { createdAt: "desc" },
    },
  } as const satisfies Prisma.UserSelect;
}

function userOrderBy(
  sort: AdminUserSort,
): Prisma.UserOrderByWithRelationInput[] {
  switch (sort) {
    case "oldest":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "lastSeen":
      return [{ profile: { lastSeenAt: "desc" } }, { id: "desc" }];
    case "pilotId":
      return [{ profile: { pilotNumber: "desc" } }, { id: "desc" }];
    case "name":
      return [{ profile: { displayName: "asc" } }, { id: "asc" }];
    default:
      return [{ createdAt: "desc" }, { id: "desc" }];
  }
}

export async function listAdminUsersPage(options: AdminUserListOptions = {}) {
  const pageSize = Math.min(Math.max(options.pageSize ?? 50, 1), 200);
  const now = new Date();
  const search = options.search?.trim().normalize("NFKC").slice(0, 120);
  const pilotNumberMatch = /^(?:AVL)?(\d{4,})$/i.exec(search ?? "");
  const pilotNumber = pilotNumberMatch
    ? Number(pilotNumberMatch[1])
    : undefined;
  const status = Object.values(AccountStatus).includes(
    options.status as AccountStatus,
  )
    ? (options.status as AccountStatus)
    : undefined;
  const role = Object.values(UserRole).includes(options.role as UserRole)
    ? (options.role as UserRole)
    : undefined;
  const sort: AdminUserSort = [
    "newest",
    "oldest",
    "lastSeen",
    "pilotId",
    "name",
  ].includes(options.sort ?? "")
    ? (options.sort as AdminUserSort)
    : "newest";
  const searchFilters: Prisma.UserWhereInput[] = [];
  if (search) {
    const profileFilters: Prisma.PilotProfileWhereInput[] = [
      { displayName: { contains: search, mode: "insensitive" } },
      { realName: { contains: search, mode: "insensitive" } },
    ];
    if (pilotNumber !== undefined && Number.isSafeInteger(pilotNumber)) {
      profileFilters.push({ pilotNumber });
    }
    searchFilters.push(
      { email: { contains: search, mode: "insensitive" } },
      { profile: { is: { OR: profileFilters } } },
    );
  }
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    ...(status ? { status } : {}),
    ...(role ? { role } : {}),
    ...(searchFilters.length ? { OR: searchFilters } : {}),
  };
  const database = getDatabase();
  const [users, totalFiltered] = await Promise.all([
    database.user.findMany({
      where,
      select: adminUserSelect(now),
      orderBy: userOrderBy(sort),
      take: pageSize + 1,
      ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    }),
    database.user.count({ where }),
  ]);
  const hasMore = users.length > pageSize;
  const items = hasMore ? users.slice(0, pageSize) : users;
  return {
    items,
    nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    pageSize,
    totalFiltered,
    sort,
  };
}

export async function listAdminUsers() {
  return (await listAdminUsersPage()).items;
}

type DailyRegistrationRow = {
  day: Date;
  count: bigint | number;
};

function numeric(value: bigint | number) {
  return typeof value === "bigint" ? Number(value) : value;
}

export async function getAdminUserManagementSummary() {
  const database = getDatabase();
  const now = new Date();
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setUTCHours(0, 0, 0, 0);
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);
  const recentlyActiveSince = new Date(now.getTime() - 15 * 60 * 1000);

  const [
    total,
    verified,
    statusGroups,
    roleGroups,
    sessionGroups,
    recentlyActive,
    activeBans,
    registrationRows,
  ] = await Promise.all([
    database.user.count({ where: { deletedAt: null } }),
    database.user.count({
      where: { deletedAt: null, emailVerifiedAt: { not: null } },
    }),
    database.user.groupBy({
      by: ["status"],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    database.user.groupBy({
      by: ["role"],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    database.session.groupBy({
      by: ["clientType"],
      where: { revokedAt: null, expiresAt: { gt: now } },
      _count: { _all: true },
    }),
    database.pilotProfile.count({
      where: {
        lastSeenAt: { gte: recentlyActiveSince },
        user: { deletedAt: null, status: AccountStatus.ACTIVE },
      },
    }),
    database.ban.groupBy({
      by: ["scope"],
      where: {
        revokedAt: null,
        startsAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      _count: { _all: true },
    }),
    database.$queryRaw<DailyRegistrationRow[]>(Prisma.sql`
      SELECT
        date_trunc('day', "createdAt") AS "day",
        COUNT(*)::bigint AS "count"
      FROM "User"
      WHERE "deletedAt" IS NULL
        AND "createdAt" >= ${thirtyDaysAgo}
        AND "createdAt" <= ${now}
      GROUP BY 1
      ORDER BY 1
    `),
  ]);

  const countsByDay = new Map(
    registrationRows.map((row) => [
      row.day.toISOString().slice(0, 10),
      numeric(row.count),
    ]),
  );
  const registrations = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(thirtyDaysAgo);
    day.setUTCDate(day.getUTCDate() + index);
    const date = day.toISOString().slice(0, 10);
    return { date, registrations: countsByDay.get(date) ?? 0 };
  }).map((entry, index, values) => {
    const sample = values.slice(Math.max(0, index - 6), index + 1);
    return {
      ...entry,
      movingAverage:
        Math.round(
          (sample.reduce((sum, item) => sum + item.registrations, 0) /
            sample.length) *
            100,
        ) / 100,
    };
  });

  return {
    generatedAtUtc: now.toISOString(),
    totals: {
      users: total,
      verified,
      verificationRate:
        total === 0 ? 0 : Math.round((verified / total) * 10_000) / 100,
      recentlyActive,
      activeSessions: sessionGroups.reduce(
        (sum, item) => sum + item._count._all,
        0,
      ),
      activeAvlpilotSessions:
        sessionGroups.find(
          (item) => item.clientType === SessionClientType.AVLPILOT,
        )?._count._all ?? 0,
      activeBans: activeBans.reduce((sum, item) => sum + item._count._all, 0),
      newUsers30d: registrations.reduce(
        (sum, item) => sum + item.registrations,
        0,
      ),
    },
    statuses: statusGroups.map((item) => ({
      status: item.status,
      count: item._count._all,
    })),
    roles: roleGroups.map((item) => ({
      role: item.role,
      count: item._count._all,
    })),
    sessions: sessionGroups.map((item) => ({
      clientType: item.clientType,
      count: item._count._all,
    })),
    bans: activeBans.map((item) => ({
      scope: item.scope,
      count: item._count._all,
    })),
    registrations,
  };
}

function redactAuditMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditMetadata);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      /(token|password|cookie|secret|dpop|thumbprint|fingerprint|iphash)/i.test(
        key,
      )
        ? "[REDACTED]"
        : redactAuditMetadata(item),
    ]),
  );
}

export async function getAdminUserDetail(userId: string) {
  const database = getDatabase();
  const user = await database.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      ...adminUserSelect(),
      preference: true,
      sessions: {
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          clientType: true,
          createdAt: true,
          expiresAt: true,
          lastRefreshedAt: true,
          revokedAt: true,
          revokeReason: true,
          rememberMe: true,
          clientVersion: true,
        },
      },
      networkSessionRecords: {
        orderBy: { endedAt: "desc" },
        take: 20,
        select: {
          id: true,
          callsign: true,
          aircraftIcao: true,
          actualAircraftIcao: true,
          aircraftTitle: true,
          airlineIcao: true,
          livery: true,
          simulator: true,
          clientVersion: true,
          startedAt: true,
          endedAt: true,
          endReason: true,
          durationSeconds: true,
          distanceNm: true,
          lifecycleOutcome: true,
        },
      },
      flightPlans: {
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          reference: true,
          callsign: true,
          departure: true,
          destination: true,
          status: true,
          distanceNm: true,
          filedAt: true,
          departedAt: true,
          completedAt: true,
        },
      },
      supportTickets: {
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          reference: true,
          subject: true,
          status: true,
          severity: true,
          updatedAt: true,
        },
      },
      riskSignals: {
        where: { expiresAt: { gt: new Date() } },
        orderBy: { lastSeenAt: "desc" },
        take: 30,
        select: {
          id: true,
          family: true,
          type: true,
          confidence: true,
          firstSeenAt: true,
          lastSeenAt: true,
          expiresAt: true,
        },
      },
      reviewTargets: {
        orderBy: { openedAt: "desc" },
        take: 20,
        select: {
          id: true,
          status: true,
          riskScore: true,
          riskFamilies: true,
          resolution: true,
          openedAt: true,
          closedAt: true,
          updatedAt: true,
        },
      },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          event: true,
          outcome: true,
          metadata: true,
          createdAt: true,
        },
      },
    },
  });
  if (!user)
    throw new HttpProblem(404, "User not found", "The user does not exist.");
  return {
    ...user,
    auditLogs: user.auditLogs.map((entry) => ({
      ...entry,
      metadata: redactAuditMetadata(entry.metadata),
    })),
  };
}

export async function updateAdminUserRole(
  auth: AuthenticatedRequest,
  userId: string,
  input: z.infer<typeof adminRoleSchema>,
) {
  if (!isSuperAdministrator(auth.user.role))
    throw new HttpProblem(
      403,
      "Role management denied",
      "Only a Super Admin can assign administrative roles.",
    );
  if (auth.user.id === userId)
    throw new HttpProblem(
      409,
      "Self-management rejected",
      "You cannot change your own administrative role.",
    );
  const database = getDatabase();
  return database.$transaction(async (transaction) => {
    const target = await transaction.user.findUnique({ where: { id: userId } });
    if (!target)
      throw new HttpProblem(404, "User not found", "The user does not exist.");
    const nextRole = roleByInput[input.role];
    if (isSuperAdministrator(target.role) && !isSuperAdministrator(nextRole)) {
      const remaining = await transaction.user.count({
        where: {
          id: { not: userId },
          status: "ACTIVE",
          role: { in: [UserRole.STAFF_ADMIN, UserRole.SUPER_ADMIN] },
          deletedAt: null,
        },
      });
      if (remaining === 0)
        throw new HttpProblem(
          409,
          "Last Super Admin protected",
          "At least one active Super Admin must remain.",
        );
    }
    const updated = await transaction.user.update({
      where: { id: userId },
      data: { role: nextRole },
      select: { id: true, role: true },
    });
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_USER_ROLE_CHANGED",
        outcome: AuditOutcome.SUCCESS,
        metadata: {
          targetUserId: userId,
          previousRole: target.role,
          role: nextRole,
          reason: input.reason,
        },
      },
    });
    return updated;
  });
}

export async function kickAdminUser(
  auth: AuthenticatedRequest,
  userId: string,
  reason: string,
) {
  if (auth.user.id === userId)
    throw new HttpProblem(
      409,
      "Self-management rejected",
      "You cannot kick your own active session.",
    );
  const database = getDatabase();
  const networkSessionId = await activeSessionForUser(userId);
  if (networkSessionId) await endNetworkSession(networkSessionId, "staff_kick");
  return database.$transaction(async (transaction) => {
    const target = await transaction.user.findUnique({ where: { id: userId } });
    if (!target)
      throw new HttpProblem(404, "User not found", "The user does not exist.");
    const sessions = await transaction.session.findMany({
      where: { userId, revokedAt: null },
      select: { id: true },
    });
    const sessionIds = sessions.map(({ id }) => id);
    await transaction.session.updateMany({
      where: { id: { in: sessionIds } },
      data: {
        revokedAt: new Date(),
        revokeReason: "staff_kick",
      },
    });
    await transaction.sessionRefreshToken.updateMany({
      where: {
        sessionId: { in: sessionIds },
        status: RefreshTokenStatus.CURRENT,
      },
      data: { status: RefreshTokenStatus.REVOKED },
    });
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_USER_KICKED",
        outcome: AuditOutcome.SUCCESS,
        metadata: { targetUserId: userId, reason, networkSessionId },
      },
    });
    return { kicked: true, revokedSessions: sessionIds.length };
  });
}

export async function banAdminUser(
  auth: AuthenticatedRequest,
  userId: string,
  input: z.infer<typeof adminBanSchema>,
) {
  if (auth.user.id === userId)
    throw new HttpProblem(
      409,
      "Self-management rejected",
      "You cannot ban your own account.",
    );
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresAt && expiresAt <= new Date())
    throw new HttpProblem(
      422,
      "Invalid expiry",
      "A ban expiry must be in the future.",
    );
  const database = getDatabase();
  const networkSessionId = await activeSessionForUser(userId);
  const result = await database.$transaction(async (transaction) => {
    const target = await transaction.user.findUnique({
      where: { id: userId },
    });
    if (!target)
      throw new HttpProblem(404, "User not found", "The user does not exist.");
    if (isSuperAdministrator(target.role))
      throw new HttpProblem(
        409,
        "Super Admin protected",
        "Remove the administrative role before banning this account.",
      );
    const sessions = await transaction.session.findMany({
      where: { userId, revokedAt: null },
      select: { id: true },
    });
    const sessionIds = sessions.map(({ id }) => id);
    const record = await transaction.ban.create({
      data: {
        userId,
        scope: input.scope === "account" ? BanScope.ACCOUNT : BanScope.NETWORK,
        reasonCode: input.reason,
        expiresAt,
      },
    });
    await transaction.session.updateMany({
      where: { id: { in: sessionIds } },
      data: {
        revokedAt: new Date(),
        revokeReason: "staff_ban",
      },
    });
    await transaction.sessionRefreshToken.updateMany({
      where: {
        sessionId: { in: sessionIds },
        status: RefreshTokenStatus.CURRENT,
      },
      data: { status: RefreshTokenStatus.REVOKED },
    });
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_USER_BANNED",
        outcome: AuditOutcome.SUCCESS,
        metadata: {
          targetUserId: userId,
          banId: record.id,
          scope: record.scope,
          reason: input.reason,
          expiresAt: expiresAt?.toISOString() ?? null,
          revokedSessions: sessionIds.length,
          networkSessionId,
        },
      },
    });
    return { record, revokedSessions: sessionIds.length };
  });
  if (networkSessionId) {
    try {
      await endNetworkSession(networkSessionId, "staff_ban");
    } catch {
      await database.auditLog.create({
        data: {
          userId: auth.user.id,
          sessionId: auth.session.id,
          event: "ADMIN_NETWORK_SESSION_END_FAILED",
          outcome: AuditOutcome.FAILURE,
          metadata: {
            targetUserId: userId,
            banId: result.record.id,
            networkSessionId,
          },
        },
      });
    }
  }
  return result.record;
}

export async function unbanAdminUser(
  auth: AuthenticatedRequest,
  userId: string,
  input: z.infer<typeof adminUnbanSchema>,
) {
  const database = getDatabase();
  return database.$transaction(async (transaction) => {
    const ban = await transaction.ban.findFirst({
      where: { id: input.banId, userId, revokedAt: null },
    });
    if (!ban)
      throw new HttpProblem(
        404,
        "Ban not found",
        "The active ban no longer exists.",
      );
    const updated = await transaction.ban.update({
      where: { id: ban.id },
      data: { revokedAt: new Date(), revokedByUserId: auth.user.id },
    });
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_USER_UNBANNED",
        outcome: AuditOutcome.SUCCESS,
        metadata: {
          targetUserId: userId,
          banId: ban.id,
          scope: ban.scope,
          reason: input.reason,
        },
      },
    });
    return updated;
  });
}
