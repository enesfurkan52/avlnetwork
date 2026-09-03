import "server-only";

import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";

import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";

import {
  AccountStatus,
  FlightPlanStatus,
  Prisma,
  RegistrationApplicationStatus,
  ReviewCaseStatus,
  SessionClientType,
  SupportTicketStatus,
} from "@/generated/prisma/client";
import {
  getRedis,
  hasReadyRealtime,
  listAircraft,
} from "@/realtime/network-state";

import { getDatabase } from "./db";
import { getServerEnvironment } from "./env";

const rangeConfiguration = {
  "24h": {
    milliseconds: 24 * 60 * 60 * 1000,
    buckets: 24,
    granularity: "hour",
  },
  "7d": {
    milliseconds: 7 * 24 * 60 * 60 * 1000,
    buckets: 7,
    granularity: "day",
  },
  "30d": {
    milliseconds: 30 * 24 * 60 * 60 * 1000,
    buckets: 30,
    granularity: "day",
  },
} as const;

export type AdminOverviewRange = keyof typeof rangeConfiguration;
export type AdminOverviewVisibility = {
  users: boolean;
  support: boolean;
  audit: boolean;
  deployments: boolean;
};

type CountRow = {
  bucket: Date;
  count: bigint | number;
};

type ActivityRow = {
  bucket: Date;
  actors: bigint | number;
};

type AuditAggregateRow = {
  bucket: Date;
  event: string;
  outcome: string;
  count: bigint | number;
};

type TicketTimingRow = {
  firstResponseMinutes: number | null;
  resolutionMinutes: number | null;
};

type SupportWorkloadRow = {
  userId: string | null;
  label: string;
  open: bigint | number;
  overdue: bigint | number;
};

const openTicketStatuses = [
  SupportTicketStatus.OPEN,
  SupportTicketStatus.IN_PROGRESS,
  SupportTicketStatus.WAITING_STAFF,
  SupportTicketStatus.WAITING_USER,
] as const;

const unresolvedTicketStatuses = [
  SupportTicketStatus.OPEN,
  SupportTicketStatus.IN_PROGRESS,
  SupportTicketStatus.WAITING_STAFF,
] as const;

function numberValue(value: bigint | number | null | undefined) {
  return typeof value === "bigint" ? Number(value) : (value ?? 0);
}

function floorBucket(value: Date, granularity: "hour" | "day") {
  const bucket = new Date(value);
  if (granularity === "hour") bucket.setUTCMinutes(0, 0, 0);
  else bucket.setUTCHours(0, 0, 0, 0);
  return bucket;
}

function addBucket(value: Date, amount: number, granularity: "hour" | "day") {
  const result = new Date(value);
  if (granularity === "hour") result.setUTCHours(result.getUTCHours() + amount);
  else result.setUTCDate(result.getUTCDate() + amount);
  return result;
}

function isSuccessfulLogin(event: string) {
  return event === "LOGIN_SUCCEEDED";
}

function isFailedLogin(event: string) {
  return event === "LOGIN_FAILED" || event.startsWith("LOGIN_DENIED_");
}

function isRateLimitEvent(event: string) {
  return event.includes("RATE_LIMIT");
}

function isSuspiciousLogin(event: string) {
  return (
    event === "REFRESH_TOKEN_REUSED" ||
    event === "TOKEN_REUSE_DETECTED" ||
    event === "ADMIN_ACCESS_DENIED" ||
    event === "LOGIN_DENIED_BAN" ||
    event === "LOGIN_DENIED_STATUS"
  );
}

function isSecurityEvent(event: string) {
  return (
    isSuspiciousLogin(event) ||
    isRateLimitEvent(event) ||
    event.includes("SECURITY") ||
    event.includes("REPLAY") ||
    event.includes("BREAK_GLASS") ||
    event.includes("ACCOUNT_REVIEW")
  );
}

function sumCounts<T extends { bucket: Date; count: bigint | number }>(
  rows: readonly T[],
  start: Date,
  end: Date,
  predicate: (row: T) => boolean = () => true,
) {
  return rows.reduce(
    (total, row) =>
      row.bucket >= start && row.bucket < end && predicate(row)
        ? total + numberValue(row.count)
        : total,
    0,
  );
}

function comparison(current: number, previous: number) {
  return {
    current,
    previous,
    changePercent:
      previous === 0
        ? current === 0
          ? 0
          : null
        : ((current - previous) / previous) * 100,
  };
}

async function dependencyHealth() {
  const databaseStart = performance.now();
  let databaseHealthy = false;
  try {
    await getDatabase().$queryRaw`SELECT 1`;
    databaseHealthy = true;
  } catch {
    databaseHealthy = false;
  }
  const databaseLatencyMs = performance.now() - databaseStart;

  const redisStart = performance.now();
  let redisHealthy = false;
  try {
    redisHealthy = (await (await getRedis()).ping()) === "PONG";
  } catch {
    redisHealthy = false;
  }
  const redisLatencyMs = performance.now() - redisStart;

  let realtimeHealthy = false;
  try {
    realtimeHealthy = await hasReadyRealtime();
  } catch {
    realtimeHealthy = false;
  }

  return {
    api: { healthy: true, latencyMs: 0 },
    database: { healthy: databaseHealthy, latencyMs: databaseLatencyMs },
    redis: { healthy: redisHealthy, latencyMs: redisLatencyMs },
    realtime: { healthy: realtimeHealthy },
    websocket: { healthy: realtimeHealthy },
  };
}

type AuditExportHealth = {
  state: "healthy" | "unavailable" | "not_configured";
  checkedAtUtc: string;
  lastModifiedAtUtc: string | null;
};

let auditExportHealthCache:
  { expiresAt: number; value: AuditExportHealth } | undefined;

async function auditExportHealth(now: Date): Promise<AuditExportHealth> {
  const cached = auditExportHealthCache;
  if (cached && cached.expiresAt > now.getTime()) return cached.value;

  const environment = getServerEnvironment();
  const checkedAtUtc = now.toISOString();
  if (
    !environment.securityAuditBucket ||
    !environment.objectStorageEndpoint ||
    !environment.objectStorageRegion ||
    !environment.objectStorageAccessKeyId ||
    !environment.objectStorageSecretAccessKey
  ) {
    return {
      state: "not_configured",
      checkedAtUtc,
      lastModifiedAtUtc: null,
    };
  }

  const client = new S3Client({
    endpoint: environment.objectStorageEndpoint,
    region: environment.objectStorageRegion,
    forcePathStyle: true,
    credentials: {
      accessKeyId: environment.objectStorageAccessKeyId,
      secretAccessKey: environment.objectStorageSecretAccessKey,
    },
  });
  let value: AuditExportHealth = {
    state: "unavailable",
    checkedAtUtc,
    lastModifiedAtUtc: null,
  };
  for (const ageDays of [1, 2]) {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - ageDays);
    const day = date.toISOString().slice(0, 10).replaceAll("-", "/");
    try {
      const response = await client.send(
        new HeadObjectCommand({
          Bucket: environment.securityAuditBucket,
          Key: `account-review-audit/${day}/manifest.json`,
        }),
        { abortSignal: AbortSignal.timeout(2_000) },
      );
      value = {
        state: "healthy",
        checkedAtUtc,
        lastModifiedAtUtc: response.LastModified?.toISOString() ?? null,
      };
      break;
    } catch {
      // A missing or unreachable manifest is reported without exposing storage
      // details to the browser.
    }
  }
  auditExportHealthCache = {
    expiresAt: now.getTime() + 5 * 60 * 1000,
    value,
  };
  return value;
}

function buildTimeline(
  range: AdminOverviewRange,
  now: Date,
  userRows: readonly CountRow[],
  applicationRows: readonly CountRow[],
  activityRows: readonly ActivityRow[],
  auditRows: readonly AuditAggregateRow[],
  flightPlanRows: readonly CountRow[],
  ticketRows: readonly CountRow[],
) {
  const configuration = rangeConfiguration[range];
  const end = addBucket(
    floorBucket(now, configuration.granularity),
    1,
    configuration.granularity,
  );
  const start = addBucket(
    end,
    -configuration.buckets,
    configuration.granularity,
  );
  const byBucket = new Map<
    string,
    {
      registrations: number;
      applications: number;
      activeUsers: number;
      successfulLogins: number;
      failedLogins: number;
      securityEvents: number;
      rateLimitEvents: number;
      flightPlans: number;
      tickets: number;
    }
  >();

  for (let index = 0; index < configuration.buckets; index += 1) {
    byBucket.set(
      addBucket(start, index, configuration.granularity).toISOString(),
      {
        registrations: 0,
        applications: 0,
        activeUsers: 0,
        successfulLogins: 0,
        failedLogins: 0,
        securityEvents: 0,
        rateLimitEvents: 0,
        flightPlans: 0,
        tickets: 0,
      },
    );
  }

  function bucketFor(value: Date) {
    return byBucket.get(
      floorBucket(value, configuration.granularity).toISOString(),
    );
  }
  for (const row of userRows) {
    const target = bucketFor(row.bucket);
    if (target) target.registrations += numberValue(row.count);
  }
  for (const row of applicationRows) {
    const target = bucketFor(row.bucket);
    if (target) target.applications += numberValue(row.count);
  }
  for (const row of activityRows) {
    const target = bucketFor(row.bucket);
    if (target) target.activeUsers = numberValue(row.actors);
  }
  for (const row of auditRows) {
    const target = bucketFor(row.bucket);
    if (!target) continue;
    const count = numberValue(row.count);
    if (isSuccessfulLogin(row.event)) target.successfulLogins += count;
    if (isFailedLogin(row.event)) target.failedLogins += count;
    if (isSecurityEvent(row.event)) target.securityEvents += count;
    if (isRateLimitEvent(row.event)) target.rateLimitEvents += count;
  }
  for (const row of flightPlanRows) {
    const target = bucketFor(row.bucket);
    if (target) target.flightPlans += numberValue(row.count);
  }
  for (const row of ticketRows) {
    const target = bucketFor(row.bucket);
    if (target) target.tickets += numberValue(row.count);
  }

  return [...byBucket.entries()].map(([bucketStartUtc, values]) => ({
    bucketStartUtc,
    ...values,
  }));
}

export async function getAdminOverview(
  range: AdminOverviewRange,
  visibility: AdminOverviewVisibility,
) {
  const database = getDatabase();
  const now = new Date();
  const configuration = rangeConfiguration[range];
  const since = new Date(now.getTime() - configuration.milliseconds);
  const previousSince = new Date(since.getTime() - configuration.milliseconds);
  const granularity = configuration.granularity;

  const [
    users,
    verifiedUsers,
    suspendedAccounts,
    activeUsers,
    dailyActiveUsers,
    weeklyActiveUsers,
    monthlyActiveUsers,
    activeSessions,
    activeAvlpilotSessions,
    pendingAccounts,
    duplicateReviews,
    activePilots,
    openTickets,
    overdueTickets,
    activeFlightPlans,
    activeFlights,
    ticketStatusGroups,
    ticketPriorityGroups,
    ticketTimingRows,
    supportWorkloadRows,
    latestDeployments,
    latestMigration,
    latestRelease,
    clientPolicy,
    operationalMetrics,
    recentAdminActions,
    userRows,
    applicationRows,
    activityRows,
    auditRows,
    flightPlanRows,
    ticketRows,
    health,
    auditExport,
  ] = await Promise.all([
    database.user.count({ where: { deletedAt: null } }),
    database.user.count({
      where: { deletedAt: null, emailVerifiedAt: { not: null } },
    }),
    database.user.count({
      where: { deletedAt: null, status: AccountStatus.SUSPENDED },
    }),
    database.pilotProfile.count({ where: { lastSeenAt: { gte: since } } }),
    database.pilotProfile.count({
      where: { lastSeenAt: { gte: new Date(now.getTime() - 86_400_000) } },
    }),
    database.pilotProfile.count({
      where: { lastSeenAt: { gte: new Date(now.getTime() - 7 * 86_400_000) } },
    }),
    database.pilotProfile.count({
      where: { lastSeenAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } },
    }),
    database.session.count({
      where: { revokedAt: null, expiresAt: { gt: now } },
    }),
    database.session.count({
      where: {
        clientType: SessionClientType.AVLPILOT,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    }),
    database.registrationApplication.count({
      where: {
        status: RegistrationApplicationStatus.PENDING_VERIFICATION,
        expiresAt: { gt: now },
      },
    }),
    database.duplicateReviewCase.count({
      where: { status: ReviewCaseStatus.OPEN, expiresAt: { gt: now } },
    }),
    listAircraft().then((aircraft) => aircraft.length),
    database.supportTicket.count({
      where: { status: { in: [...openTicketStatuses] } },
    }),
    database.supportTicket.count({
      where: {
        status: { in: [...unresolvedTicketStatuses] },
        OR: [
          {
            firstRespondedAt: null,
            firstResponseDueAt: { lt: now },
          },
          { resolutionDueAt: { lt: now } },
        ],
      },
    }),
    database.flightPlan.count({
      where: {
        status: FlightPlanStatus.FILED,
        completedAt: null,
        cancelledAt: null,
      },
    }),
    database.flightPlan.count({
      where: {
        status: FlightPlanStatus.FILED,
        departedAt: { not: null },
        completedAt: null,
        cancelledAt: null,
      },
    }),
    database.supportTicket.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    database.supportTicket.groupBy({
      by: ["severity"],
      where: { status: { in: [...openTicketStatuses] } },
      _count: { _all: true },
    }),
    database.$queryRaw<TicketTimingRow[]>(Prisma.sql`
      SELECT
        AVG(EXTRACT(EPOCH FROM ("firstRespondedAt" - "createdAt")) / 60)::double precision AS "firstResponseMinutes",
        AVG(EXTRACT(EPOCH FROM ("resolvedAt" - "createdAt")) / 60)::double precision AS "resolutionMinutes"
      FROM "SupportTicket"
      WHERE "createdAt" >= ${since}
    `),
    database.$queryRaw<SupportWorkloadRow[]>(Prisma.sql`
      SELECT
        ticket."assignedToId" AS "userId",
        COALESCE(profile."displayName", 'Unassigned') AS "label",
        COUNT(*)::bigint AS "open",
        COUNT(*) FILTER (
          WHERE (
            (ticket."firstRespondedAt" IS NULL AND ticket."firstResponseDueAt" < ${now})
            OR ticket."resolutionDueAt" < ${now}
          )
        )::bigint AS "overdue"
      FROM "SupportTicket" ticket
      LEFT JOIN "PilotProfile" profile ON profile."userId" = ticket."assignedToId"
      WHERE ticket."status"::text IN ('OPEN', 'IN_PROGRESS', 'WAITING_STAFF', 'WAITING_USER')
      GROUP BY ticket."assignedToId", profile."displayName"
      ORDER BY "open" DESC
      LIMIT 12
    `),
    database.deploymentRecord.findMany({
      orderBy: { deployedAt: "desc" },
      distinct: ["service"],
      take: 8,
    }),
    database.$queryRaw<
      Array<{
        migration_name: string;
        finished_at: Date | null;
        checksum: string;
      }>
    >(Prisma.sql`
      SELECT "migration_name", "finished_at", "checksum"
      FROM "_prisma_migrations"
      WHERE "rolled_back_at" IS NULL
      ORDER BY "finished_at" DESC NULLS LAST
      LIMIT 1
    `),
    database.clientRelease.findFirst({
      where: { status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      select: { version: true, publishedAt: true, channel: true },
    }),
    database.clientPolicy.findFirst({
      orderBy: { updatedAt: "desc" },
      select: {
        minimumVersion: true,
        latestVersion: true,
        updatedAt: true,
      },
    }),
    database.operationalMetricRollup.findMany({
      where: { bucketStart: { gte: since }, expiresAt: { gt: now } },
      orderBy: { bucketStart: "asc" },
      take: 720,
    }),
    database.auditLog.findMany({
      where: { event: { startsWith: "ADMIN_" } },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        event: true,
        outcome: true,
        createdAt: true,
        user: {
          select: {
            profile: {
              select: { pilotNumber: true, displayName: true },
            },
          },
        },
      },
    }),
    database.$queryRaw<CountRow[]>(Prisma.sql`
      SELECT date_trunc(${granularity}, "createdAt") AS "bucket", COUNT(*)::bigint AS "count"
      FROM "User"
      WHERE "deletedAt" IS NULL AND "createdAt" >= ${previousSince} AND "createdAt" < ${now}
      GROUP BY 1
      ORDER BY 1
    `),
    database.$queryRaw<CountRow[]>(Prisma.sql`
      SELECT date_trunc(${granularity}, "createdAt") AS "bucket", COUNT(*)::bigint AS "count"
      FROM "RegistrationApplication"
      WHERE "createdAt" >= ${previousSince} AND "createdAt" < ${now}
      GROUP BY 1
      ORDER BY 1
    `),
    database.$queryRaw<ActivityRow[]>(Prisma.sql`
      SELECT
        date_trunc(${granularity}, "createdAt") AS "bucket",
        COUNT(DISTINCT "userId") FILTER (WHERE "userId" IS NOT NULL)::bigint AS "actors"
      FROM "AuditLog"
      WHERE "createdAt" >= ${since} AND "createdAt" < ${now}
      GROUP BY 1
      ORDER BY 1
    `),
    database.$queryRaw<AuditAggregateRow[]>(Prisma.sql`
      SELECT
        date_trunc(${granularity}, "createdAt") AS "bucket",
        "event",
        "outcome"::text AS "outcome",
        COUNT(*)::bigint AS "count"
      FROM "AuditLog"
      WHERE "createdAt" >= ${previousSince} AND "createdAt" < ${now}
      GROUP BY 1, 2, 3
      ORDER BY 1
    `),
    database.$queryRaw<CountRow[]>(Prisma.sql`
      SELECT date_trunc(${granularity}, "filedAt") AS "bucket", COUNT(*)::bigint AS "count"
      FROM "FlightPlan"
      WHERE "filedAt" >= ${previousSince} AND "filedAt" < ${now}
      GROUP BY 1
      ORDER BY 1
    `),
    database.$queryRaw<CountRow[]>(Prisma.sql`
      SELECT date_trunc(${granularity}, "createdAt") AS "bucket", COUNT(*)::bigint AS "count"
      FROM "SupportTicket"
      WHERE "createdAt" >= ${previousSince} AND "createdAt" < ${now}
      GROUP BY 1
      ORDER BY 1
    `),
    dependencyHealth(),
    visibility.audit
      ? auditExportHealth(now)
      : Promise.resolve<AuditExportHealth | null>(null),
  ]);

  const currentAuthSuccesses = auditRows
    .filter((row) => row.bucket >= since && isSuccessfulLogin(row.event))
    .reduce((total, row) => total + numberValue(row.count), 0);
  const previousAuthSuccesses = auditRows
    .filter(
      (row) =>
        row.bucket >= previousSince &&
        row.bucket < since &&
        isSuccessfulLogin(row.event),
    )
    .reduce((total, row) => total + numberValue(row.count), 0);
  const currentAuthFailures = auditRows
    .filter((row) => row.bucket >= since && isFailedLogin(row.event))
    .reduce((total, row) => total + numberValue(row.count), 0);
  const previousAuthFailures = auditRows
    .filter(
      (row) =>
        row.bucket >= previousSince &&
        row.bucket < since &&
        isFailedLogin(row.event),
    )
    .reduce((total, row) => total + numberValue(row.count), 0);
  const suspiciousLogins = auditRows
    .filter((row) => row.bucket >= since && isSuspiciousLogin(row.event))
    .reduce((total, row) => total + numberValue(row.count), 0);
  const rateLimitEvents = auditRows
    .filter((row) => row.bucket >= since && isRateLimitEvent(row.event))
    .reduce((total, row) => total + numberValue(row.count), 0);
  const securityEvents = auditRows
    .filter((row) => row.bucket >= since && isSecurityEvent(row.event))
    .reduce((total, row) => total + numberValue(row.count), 0);
  const newRegistrations = sumCounts(userRows, since, now);
  const previousRegistrations = sumCounts(userRows, previousSince, since);
  const newApplications = sumCounts(applicationRows, since, now);
  const previousApplications = sumCounts(applicationRows, previousSince, since);
  const ticketsCreated = sumCounts(ticketRows, since, now);
  const previousTicketsCreated = sumCounts(ticketRows, previousSince, since);
  const flightPlansFiled = sumCounts(flightPlanRows, since, now);
  const previousFlightPlansFiled = sumCounts(
    flightPlanRows,
    previousSince,
    since,
  );
  const memory = process.memoryUsage();
  const ticketTiming = ticketTimingRows[0];
  const latestOperationalBucket =
    operationalMetrics.at(-1)?.bucketStart.toISOString() ?? null;
  const timeline = buildTimeline(
    range,
    now,
    userRows,
    applicationRows,
    activityRows,
    auditRows,
    flightPlanRows,
    ticketRows,
  ).map((bucket) => ({
    ...bucket,
    registrations: visibility.users ? bucket.registrations : null,
    applications: visibility.users ? bucket.applications : null,
    activeUsers: visibility.users ? bucket.activeUsers : null,
    successfulLogins: visibility.audit ? bucket.successfulLogins : null,
    failedLogins: visibility.audit ? bucket.failedLogins : null,
    securityEvents: visibility.audit ? bucket.securityEvents : null,
    rateLimitEvents: visibility.audit ? bucket.rateLimitEvents : null,
    tickets: visibility.support ? bucket.tickets : null,
  }));

  return {
    generatedAtUtc: now.toISOString(),
    range,
    dataFreshness: {
      liveGeneratedAtUtc: now.toISOString(),
      latestOperationalBucketUtc: latestOperationalBucket,
    },
    totals: {
      users: visibility.users ? users : null,
      verifiedUsers: visibility.users ? verifiedUsers : null,
      emailVerificationRate: visibility.users
        ? users === 0
          ? 0
          : Math.round((verifiedUsers / users) * 10_000) / 100
        : null,
      activeUsers: visibility.users ? activeUsers : null,
      dailyActiveUsers: visibility.users ? dailyActiveUsers : null,
      weeklyActiveUsers: visibility.users ? weeklyActiveUsers : null,
      monthlyActiveUsers: visibility.users ? monthlyActiveUsers : null,
      activeSessions,
      activeAvlpilotSessions,
      pendingAccounts: visibility.users ? pendingAccounts : null,
      duplicateReviews: visibility.users ? duplicateReviews : null,
      suspendedAccounts: visibility.users ? suspendedAccounts : null,
      activePilots,
      activeFlights,
      activeFlightPlans,
      newRegistrations: visibility.users ? newRegistrations : null,
      newApplications: visibility.users ? newApplications : null,
      successfulLogins: visibility.audit ? currentAuthSuccesses : null,
      failedLogins: visibility.audit ? currentAuthFailures : null,
      authFailures: visibility.audit ? currentAuthFailures : null,
      suspiciousLogins: visibility.audit ? suspiciousLogins : null,
      rateLimitEvents: visibility.audit ? rateLimitEvents : null,
      securityEvents: visibility.audit ? securityEvents : null,
      openTickets: visibility.support ? openTickets : null,
      overdueTickets: visibility.support ? overdueTickets : null,
      ticketsCreated: visibility.support ? ticketsCreated : null,
      flightPlansFiled,
    },
    comparisons: {
      registrations: visibility.users
        ? comparison(newRegistrations, previousRegistrations)
        : null,
      applications: visibility.users
        ? comparison(newApplications, previousApplications)
        : null,
      successfulLogins: visibility.audit
        ? comparison(currentAuthSuccesses, previousAuthSuccesses)
        : null,
      failedLogins: visibility.audit
        ? comparison(currentAuthFailures, previousAuthFailures)
        : null,
      tickets: visibility.support
        ? comparison(ticketsCreated, previousTicketsCreated)
        : null,
      flightPlans: comparison(flightPlansFiled, previousFlightPlansFiled),
    },
    timeline,
    ticketStatuses: visibility.support
      ? ticketStatusGroups.map((item) => ({
          status: item.status,
          count: item._count._all,
        }))
      : [],
    ticketPriorities: visibility.support
      ? ticketPriorityGroups.map((item) => ({
          severity: item.severity,
          count: item._count._all,
        }))
      : [],
    ticketPerformance: visibility.support
      ? {
          averageFirstResponseMinutes:
            ticketTiming?.firstResponseMinutes ?? null,
          averageResolutionMinutes: ticketTiming?.resolutionMinutes ?? null,
          slaBreaches: overdueTickets,
        }
      : null,
    supportWorkload: visibility.support
      ? supportWorkloadRows.map((item) => ({
          userId: item.userId,
          label: item.label,
          open: numberValue(item.open),
          overdue: numberValue(item.overdue),
        }))
      : [],
    health,
    auditExport: visibility.audit ? auditExport : null,
    process: {
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      uptimeSeconds: process.uptime(),
    },
    release: latestRelease
      ? {
          version: latestRelease.version,
          channel: latestRelease.channel,
          publishedAtUtc: latestRelease.publishedAt?.toISOString() ?? null,
        }
      : null,
    clientPolicy: clientPolicy
      ? {
          minimumVersion: clientPolicy.minimumVersion,
          latestVersion: clientPolicy.latestVersion,
          updatedAtUtc: clientPolicy.updatedAt.toISOString(),
        }
      : null,
    deployments: visibility.deployments
      ? latestDeployments.map((deployment) => ({
          id: deployment.id,
          service: deployment.service,
          imageTag: deployment.imageTag,
          commitSha: deployment.commitSha.slice(0, 12),
          status: deployment.status,
          deployedAtUtc: deployment.deployedAt.toISOString(),
        }))
      : [],
    migration:
      visibility.deployments && latestMigration[0]
        ? {
            name: latestMigration[0].migration_name,
            finishedAtUtc:
              latestMigration[0].finished_at?.toISOString() ?? null,
            checksum: createHash("sha256")
              .update(latestMigration[0].checksum)
              .digest("hex")
              .slice(0, 16),
          }
        : null,
    metrics: operationalMetrics.map((metric) => ({
      bucketStartUtc: metric.bucketStart.toISOString(),
      service: metric.service,
      metric: metric.metric,
      sampleCount: metric.sampleCount,
      minimum: metric.minimum,
      maximum: metric.maximum,
      p95: metric.p95,
    })),
    recentAdminActions: visibility.audit
      ? recentAdminActions.map((entry) => ({
          id: entry.id.toString(),
          event: entry.event,
          outcome: entry.outcome,
          createdAtUtc: entry.createdAt.toISOString(),
          actor: entry.user?.profile
            ? {
                pilotNumber: entry.user.profile.pilotNumber,
                displayName: entry.user.profile.displayName,
              }
            : null,
        }))
      : [],
  };
}
