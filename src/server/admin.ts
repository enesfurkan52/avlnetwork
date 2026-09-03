import "server-only";

import semver from "semver";
import { z } from "zod";

import {
  AnnouncementCategory,
  FaqCategory,
  NotificationCategory,
  NotificationImportance,
  NotificationSource,
  PublicationStatus,
  SupportTicketSeverity,
  SupportTicketStatus,
  TicketEventType,
  type Prisma,
} from "@/generated/prisma/client";
import { parseOfficialInstallerUrl } from "@/domain/download-release";

import type { AuthenticatedRequest } from "./auth";
import { saveContentRevision } from "./admin-revisions";
import { structuredContentSchema } from "./content";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";
import { createInAppNotification } from "./notifications";
import { verifyProductionArtifactSet, verifyReleaseFeed } from "./release-feed";

const cleanText = (minimum: number, maximum: number) =>
  z
    .string()
    .trim()
    .min(minimum)
    .max(maximum)
    .refine(
      (value) => !/<\/?[a-z][^>]*>|javascript\s*:|on\w+\s*=/i.test(value),
      "Markup is not allowed.",
    );
const slug = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const adminAnnouncementSchema = z.object({
  sourceLocale: z.enum(["en", "tr"]).default("en"),
  slug,
  title: cleanText(3, 160),
  excerpt: cleanText(10, 320),
  category: z.enum([
    "network",
    "client",
    "operations",
    "maintenance",
    "community",
  ]),
  author: cleanText(2, 80).default("AVL Network Operations"),
  featured: z.boolean().default(false),
  content: structuredContentSchema,
});

export const adminAnnouncementUpdateSchema = adminAnnouncementSchema
  .partial()
  .extend({ revision: z.number().int().positive() });

const officialInstallerUrl = z
  .url()
  .max(2048)
  .refine(
    (value) => parseOfficialInstallerUrl(value) !== null,
    "Use an approved AVLpilot HTTPS installer URL.",
  );

const artifactPackageExtensions = {
  windowsInstaller: ".exe",
  appImage: ".AppImage",
  deb: ".deb",
  rpm: ".rpm",
  pacman: ".pkg.tar.zst",
  aurSource: ".tar.zst",
  simBridge: ".tar.zst",
} as const;
const releaseArtifactSchema = z
  .object({
    platform: z.enum(["windows", "linux"]),
    architecture: z.literal("x64"),
    packageType: z.enum([
      "windowsInstaller",
      "appImage",
      "deb",
      "rpm",
      "pacman",
      "aurSource",
      "simBridge",
    ]),
    url: z.url().max(2048),
    fileName: z.string().trim().min(1).max(255),
    sizeBytes: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    sha256: z.string().regex(/^[A-Fa-f0-9]{64}$/),
    signatureUrl: z.url().max(2048).nullable(),
    repositoryUrl: z.url().max(2048).nullable(),
  })
  .superRefine((artifact, context) => {
    const url = new URL(artifact.url);
    const expectedPlatform =
      artifact.packageType === "windowsInstaller" ? "windows" : "linux";
    if (
      url.protocol !== "https:" ||
      url.hostname !== "downloads.aviation-lounge.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !url.pathname.startsWith("/avlpilot/") ||
      decodeURIComponent(url.pathname.split("/").at(-1) ?? "") !==
        artifact.fileName ||
      artifact.platform !== expectedPlatform ||
      !artifact.fileName.endsWith(
        artifactPackageExtensions[artifact.packageType],
      )
    )
      context.addIssue({
        code: "custom",
        path: ["url"],
        message: "Artifact URL, filename, platform or package type is invalid.",
      });
    if (
      artifact.platform === "linux" &&
      artifact.signatureUrl !== `${artifact.url}.asc`
    )
      context.addIssue({
        code: "custom",
        path: ["signatureUrl"],
        message: "Linux artifacts require the matching detached signature URL.",
      });
    if (artifact.repositoryUrl) {
      const repositoryUrl = new URL(artifact.repositoryUrl);
      if (
        repositoryUrl.protocol !== "https:" ||
        repositoryUrl.hostname !== "downloads.aviation-lounge.com" ||
        !repositoryUrl.pathname.startsWith("/avlpilot/linux/") ||
        repositoryUrl.username ||
        repositoryUrl.password ||
        repositoryUrl.search ||
        repositoryUrl.hash
      )
        context.addIssue({
          code: "custom",
          path: ["repositoryUrl"],
          message: "Repository URL is not approved.",
        });
    }
  });

const adminReleaseFields = z.object({
  version: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
    .max(32),
  minimumSupportedVersion: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
    .max(32),
  fileSizeMb: z.number().int().positive().max(10_000).nullable(),
  downloadUrl: officialInstallerUrl.nullable(),
  changelog: z.array(cleanText(1, 500)).max(50),
  requirements: z
    .array(
      z.object({
        label: cleanText(1, 80),
        minimum: cleanText(1, 240),
        recommended: cleanText(1, 240),
      }),
    )
    .max(20),
  installationSteps: z
    .array(
      z.object({
        step: z.number().int().positive(),
        title: cleanText(1, 120),
        description: cleanText(1, 500),
      }),
    )
    .max(20),
  artifacts: z.array(releaseArtifactSchema).max(20).optional(),
});

function validateInstallerVersion(
  value: {
    version?: string | undefined;
    downloadUrl?: string | null | undefined;
  },
  context: z.RefinementCtx,
) {
  if (
    value.version &&
    value.downloadUrl &&
    !parseOfficialInstallerUrl(value.downloadUrl, value.version)
  )
    context.addIssue({
      code: "custom",
      path: ["downloadUrl"],
      message: "The installer filename must match the release version.",
    });
}

function validateMandatoryRelease(
  value: {
    version?: string | undefined;
    minimumSupportedVersion?: string | undefined;
  },
  context: z.RefinementCtx,
) {
  if (
    value.version &&
    value.minimumSupportedVersion &&
    value.version !== value.minimumSupportedVersion
  )
    context.addIssue({
      code: "custom",
      path: ["minimumSupportedVersion"],
      message:
        "Every AVLpilot release is mandatory; minimum must equal version.",
    });
}

function validateReleaseFields(
  value: {
    version?: string | undefined;
    minimumSupportedVersion?: string | undefined;
    downloadUrl?: string | null | undefined;
  },
  context: z.RefinementCtx,
) {
  validateInstallerVersion(value, context);
  validateMandatoryRelease(value, context);
}

export const adminReleaseSchema = adminReleaseFields.superRefine(
  validateReleaseFields,
);

export const adminReleaseUpdateSchema = adminReleaseFields
  .partial()
  .superRefine(validateReleaseFields);

export const adminFaqSchema = z.object({
  sourceLocale: z.enum(["en", "tr"]).default("en"),
  slug,
  category: z.enum([
    "account",
    "pilotClient",
    "flightOperations",
    "rules",
    "technical",
  ]),
  question: cleanText(3, 240),
  content: structuredContentSchema,
  keywords: z
    .array(cleanText(1, 60).transform((value) => value.toLowerCase()))
    .max(20),
  sortOrder: z.number().int().min(0).max(10_000),
});

export const adminFaqUpdateSchema = adminFaqSchema
  .partial()
  .extend({ revision: z.number().int().positive() });
export const publicationActionSchema = z.object({
  action: z.enum(["publish", "archive"]),
});
export const contentPublicationActionSchema = publicationActionSchema.extend({
  revision: z.number().int().positive(),
});
export const supportTicketAdminUpdateSchema = z
  .object({
    status: z
      .enum([
        "open",
        "inProgress",
        "waitingUser",
        "waitingStaff",
        "resolved",
        "closed",
      ])
      .optional(),
    priority: z.enum(["low", "normal", "high"]).optional(),
    assignToSelf: z.boolean().optional(),
    assignedToId: z.string().min(1).max(32).nullable().optional(),
    internalNote: cleanText(1, 4000).nullable().optional(),
    revision: z.number().int().positive().optional(),
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.priority !== undefined ||
      value.assignToSelf !== undefined ||
      value.assignedToId !== undefined ||
      value.internalNote !== undefined,
    "Provide a status, priority, assignment, or internal note.",
  );

const announcementCategory = {
  network: AnnouncementCategory.NETWORK,
  client: AnnouncementCategory.CLIENT,
  operations: AnnouncementCategory.OPERATIONS,
  maintenance: AnnouncementCategory.MAINTENANCE,
  community: AnnouncementCategory.COMMUNITY,
} as const;
const faqCategory = {
  account: FaqCategory.ACCOUNT,
  pilotClient: FaqCategory.PILOT_CLIENT,
  flightOperations: FaqCategory.FLIGHT_OPERATIONS,
  rules: FaqCategory.RULES,
  technical: FaqCategory.TECHNICAL,
} as const;
const ticketStatus = {
  open: SupportTicketStatus.OPEN,
  inProgress: SupportTicketStatus.IN_PROGRESS,
  waitingUser: SupportTicketStatus.WAITING_USER,
  waitingStaff: SupportTicketStatus.WAITING_STAFF,
  resolved: SupportTicketStatus.RESOLVED,
  closed: SupportTicketStatus.CLOSED,
} as const;

function announcementNotificationCategory(category: AnnouncementCategory) {
  if (category === AnnouncementCategory.CLIENT)
    return NotificationCategory.CLIENT_UPDATE;
  if (category === AnnouncementCategory.OPERATIONS)
    return NotificationCategory.OPERATIONS_NOTICE;
  if (category === AnnouncementCategory.COMMUNITY)
    return NotificationCategory.COMMUNITY;
  return NotificationCategory.NETWORK_ANNOUNCEMENT;
}

function assertMutable(status: PublicationStatus) {
  if (status === PublicationStatus.ARCHIVED)
    throw new HttpProblem(
      409,
      "Content archived",
      "Archived content is terminal and cannot be changed.",
    );
}

async function audit(
  transaction: Prisma.TransactionClient,
  auth: AuthenticatedRequest,
  event: string,
  metadata: Prisma.InputJsonObject,
) {
  await transaction.auditLog.create({
    data: {
      userId: auth.user.id,
      sessionId: auth.session.id,
      event,
      outcome: "SUCCESS",
      metadata,
    },
  });
}

export function listAdminAnnouncements() {
  return getDatabase().announcement.findMany({
    orderBy: { updatedAt: "desc" },
  });
}

export async function createAdminAnnouncement(
  auth: AuthenticatedRequest,
  input: z.infer<typeof adminAnnouncementSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const record = await transaction.announcement.create({
      data: {
        slug: input.slug,
        title: input.title,
        excerpt: input.excerpt,
        category: announcementCategory[input.category],
        authorLabel: input.author,
        featured: input.featured,
        content: input.content,
        sourceLocale: input.sourceLocale,
        translationStatus: "PENDING",
        createdById: auth.user.id,
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "announcement",
      record,
      "CREATE",
      auth.user.id,
    );
    await audit(transaction, auth, "ADMIN_ANNOUNCEMENT_CREATED", {
      announcementId: record.id,
    });
    return record;
  });
}

export async function updateAdminAnnouncement(
  auth: AuthenticatedRequest,
  id: string,
  input: z.infer<typeof adminAnnouncementUpdateSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.announcement.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Announcement not found",
        "The announcement does not exist.",
      );
    if (current.revision !== input.revision)
      throw new HttpProblem(
        409,
        "Announcement changed",
        "Another editor changed this announcement. Refresh before continuing.",
      );
    assertMutable(current.status);
    if (
      input.slug &&
      input.slug !== current.slug &&
      current.status !== PublicationStatus.DRAFT
    )
      throw new HttpProblem(
        409,
        "Slug locked",
        "The slug can only change while the announcement is a draft.",
      );
    await saveContentRevision(
      transaction,
      "announcement",
      current,
      "BASELINE",
      auth.user.id,
    );
    const translationInvalidated =
      input.sourceLocale !== undefined ||
      input.title !== undefined ||
      input.excerpt !== undefined ||
      input.content !== undefined;
    const record = await transaction.announcement.update({
      where: { id },
      data: {
        ...(input.slug ? { slug: input.slug } : {}),
        ...(input.title ? { title: input.title } : {}),
        ...(input.excerpt ? { excerpt: input.excerpt } : {}),
        ...(input.category
          ? { category: announcementCategory[input.category] }
          : {}),
        ...(input.author ? { authorLabel: input.author } : {}),
        ...(input.featured !== undefined ? { featured: input.featured } : {}),
        ...(input.content ? { content: input.content } : {}),
        ...(translationInvalidated
          ? {
              ...(input.sourceLocale
                ? { sourceLocale: input.sourceLocale }
                : {}),
              translations: {},
              translationStatus: "PENDING",
            }
          : {}),
        status: PublicationStatus.DRAFT,
        publishedAt: null,
        archivedAt: null,
        revision: { increment: 1 },
        updatedById: auth.user.id,
      },
    });
    if (current.status === PublicationStatus.PUBLISHED)
      await transaction.notification.updateMany({
        where: {
          sourceType: NotificationSource.ANNOUNCEMENT,
          sourceId: id,
        },
        data: { archivedAt: new Date() },
      });
    await saveContentRevision(
      transaction,
      "announcement",
      record,
      "UPDATE",
      auth.user.id,
    );
    await audit(transaction, auth, "ADMIN_ANNOUNCEMENT_UPDATED", {
      announcementId: id,
    });
    return record;
  });
}

export async function transitionAdminAnnouncement(
  auth: AuthenticatedRequest,
  id: string,
  action: "publish" | "archive",
  expectedRevision: number,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.announcement.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Announcement not found",
        "The announcement does not exist.",
      );
    if (current.revision !== expectedRevision)
      throw new HttpProblem(
        409,
        "Announcement changed",
        "Another editor changed this announcement. Refresh before continuing.",
      );
    assertMutable(current.status);
    await saveContentRevision(
      transaction,
      "announcement",
      current,
      "BASELINE",
      auth.user.id,
    );
    const now = new Date();
    if (action === "publish") {
      if (current.translationStatus !== "APPROVED")
        throw new HttpProblem(
          409,
          "Translation approval required",
          "Provide and approve both English and Turkish versions before publishing.",
        );
      const record = await transaction.announcement.update({
        where: { id },
        data: {
          status: PublicationStatus.PUBLISHED,
          publishedAt: current.publishedAt ?? now,
          archivedAt: null,
          revision: { increment: 1 },
          updatedById: auth.user.id,
        },
      });
      await saveContentRevision(
        transaction,
        "announcement",
        record,
        "PUBLISH",
        auth.user.id,
      );
      const existingAnnouncementNotification =
        await transaction.notification.findFirst({
          where: {
            recipientUserId: null,
            sourceType: NotificationSource.ANNOUNCEMENT,
            sourceId: id,
          },
          select: { id: true },
        });
      if (existingAnnouncementNotification) {
        await transaction.notification.update({
          where: { id: existingAnnouncementNotification.id },
          data: {
            archivedAt: null,
            category: announcementNotificationCategory(record.category),
            title: record.title,
            description: record.excerpt,
            href: `/announcements/${record.slug}`,
          },
        });
      } else {
        await transaction.notification.create({
          data: {
            recipientUserId: null,
            sourceType: NotificationSource.ANNOUNCEMENT,
            sourceId: id,
            category: announcementNotificationCategory(record.category),
            title: record.title,
            description: record.excerpt,
            href: `/announcements/${record.slug}`,
            publishedAt: record.publishedAt ?? now,
          },
        });
      }
      await audit(transaction, auth, "ADMIN_ANNOUNCEMENT_PUBLISHED", {
        announcementId: id,
      });
      return record;
    }
    const record = await transaction.announcement.update({
      where: { id },
      data: {
        status: PublicationStatus.ARCHIVED,
        archivedAt: now,
        revision: { increment: 1 },
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "announcement",
      record,
      "ARCHIVE",
      auth.user.id,
    );
    await transaction.notification.updateMany({
      where: { sourceType: NotificationSource.ANNOUNCEMENT, sourceId: id },
      data: { archivedAt: now },
    });
    await audit(transaction, auth, "ADMIN_ANNOUNCEMENT_ARCHIVED", {
      announcementId: id,
    });
    return record;
  });
}

export function listAdminReleases() {
  return getDatabase().clientRelease.findMany({
    orderBy: { updatedAt: "desc" },
  });
}
export async function createAdminRelease(
  auth: AuthenticatedRequest,
  input: z.infer<typeof adminReleaseSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const { artifacts = [], ...releaseInput } = input;
    const record = await transaction.clientRelease.create({
      data: {
        ...releaseInput,
        changelog: input.changelog,
        requirements: input.requirements,
        installationSteps: input.installationSteps,
        artifacts: {
          create: artifacts.map((artifact) => ({
            ...artifact,
            sizeBytes: BigInt(artifact.sizeBytes),
          })),
        },
        createdById: auth.user.id,
        updatedById: auth.user.id,
      },
    });
    await audit(transaction, auth, "ADMIN_RELEASE_CREATED", {
      releaseId: record.id,
      version: record.version,
    });
    return record;
  });
}
export async function updateAdminRelease(
  auth: AuthenticatedRequest,
  id: string,
  input: z.infer<typeof adminReleaseUpdateSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.clientRelease.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Release not found",
        "The release does not exist.",
      );
    const nextVersion = input.version ?? current.version;
    const nextMinimumVersion =
      input.minimumSupportedVersion ?? current.minimumSupportedVersion;
    const nextDownloadUrl =
      input.downloadUrl !== undefined ? input.downloadUrl : current.downloadUrl;
    if (
      nextDownloadUrl &&
      !parseOfficialInstallerUrl(nextDownloadUrl, nextVersion)
    )
      throw new HttpProblem(
        422,
        "Installer version mismatch",
        "The installer filename must match the release version.",
      );
    if (nextMinimumVersion !== nextVersion)
      throw new HttpProblem(
        422,
        "Mandatory version mismatch",
        "Every AVLpilot release is mandatory; minimum must equal version.",
      );
    if (current.status !== PublicationStatus.DRAFT)
      throw new HttpProblem(
        409,
        "Published release immutable",
        "Published and archived release records cannot be changed.",
      );
    const record = await transaction.clientRelease.update({
      where: { id },
      data: {
        ...(input.version !== undefined ? { version: input.version } : {}),
        ...(input.minimumSupportedVersion !== undefined
          ? { minimumSupportedVersion: input.minimumSupportedVersion }
          : {}),
        ...(input.fileSizeMb !== undefined
          ? { fileSizeMb: input.fileSizeMb }
          : {}),
        ...(input.downloadUrl !== undefined
          ? { downloadUrl: input.downloadUrl }
          : {}),
        ...(input.changelog !== undefined
          ? { changelog: input.changelog }
          : {}),
        ...(input.requirements !== undefined
          ? { requirements: input.requirements }
          : {}),
        ...(input.installationSteps !== undefined
          ? { installationSteps: input.installationSteps }
          : {}),
        updatedById: auth.user.id,
      },
    });
    if (input.artifacts !== undefined) {
      await transaction.clientReleaseArtifact.deleteMany({
        where: { releaseId: id },
      });
      if (input.artifacts.length)
        await transaction.clientReleaseArtifact.createMany({
          data: input.artifacts.map((artifact) => ({
            ...artifact,
            releaseId: id,
            sizeBytes: BigInt(artifact.sizeBytes),
          })),
        });
    }
    await audit(transaction, auth, "ADMIN_RELEASE_UPDATED", {
      releaseId: id,
      version: record.version,
    });
    return record;
  });
}
export async function transitionAdminRelease(
  auth: AuthenticatedRequest,
  id: string,
  action: "publish" | "archive",
) {
  const database = getDatabase();
  let verifiedCandidate: {
    version: string;
    minimumSupportedVersion: string;
    downloadUrl: string;
    artifactIdentity: string;
  } | null = null;
  if (action === "publish") {
    const candidate = await database.clientRelease.findUnique({
      where: { id },
      include: { artifacts: true },
    });
    if (!candidate)
      throw new HttpProblem(
        404,
        "Release not found",
        "The release does not exist.",
      );
    if (candidate.status !== PublicationStatus.DRAFT)
      throw new HttpProblem(
        409,
        "Release already finalized",
        "Only draft releases can be published.",
      );
    if (candidate.minimumSupportedVersion !== candidate.version)
      throw new HttpProblem(
        409,
        "Mandatory version mismatch",
        "Every AVLpilot release is mandatory; minimum must equal version.",
      );
    const verifiedFeed = await verifyReleaseFeed(candidate);
    const officialInstaller = parseOfficialInstallerUrl(
      candidate.downloadUrl,
      candidate.version,
    );
    if (officialInstaller?.distribution === "production")
      await verifyProductionArtifactSet(candidate.artifacts, verifiedFeed);
    verifiedCandidate = {
      version: candidate.version,
      minimumSupportedVersion: candidate.minimumSupportedVersion,
      downloadUrl: candidate.downloadUrl!,
      artifactIdentity: releaseArtifactIdentity(candidate.artifacts),
    };
  }

  return database.$transaction(async (transaction) => {
    const current = await transaction.clientRelease.findUnique({
      where: { id },
      include: { artifacts: true },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Release not found",
        "The release does not exist.",
      );
    assertMutable(current.status);
    const now = new Date();
    if (action === "publish") {
      if (current.status !== PublicationStatus.DRAFT)
        throw new HttpProblem(
          409,
          "Release already finalized",
          "Only draft releases can be published.",
        );
      if (
        !verifiedCandidate ||
        current.version !== verifiedCandidate.version ||
        current.minimumSupportedVersion !==
          verifiedCandidate.minimumSupportedVersion ||
        current.downloadUrl !== verifiedCandidate.downloadUrl ||
        releaseArtifactIdentity(current.artifacts) !==
          verifiedCandidate.artifactIdentity
      )
        throw new HttpProblem(
          409,
          "Release changed during verification",
          "The release changed while its update feed was being verified. Publish it again.",
        );
      if (!current.downloadUrl)
        throw new HttpProblem(
          409,
          "Installer URL required",
          "A release cannot be published without an official installer URL.",
        );
      if (current.minimumSupportedVersion !== current.version)
        throw new HttpProblem(
          409,
          "Mandatory version mismatch",
          "Every AVLpilot release is mandatory; minimum must equal version.",
        );
      const activePolicy = await transaction.clientPolicy.findUnique({
        where: { id: "avlpilot-stable" },
      });
      if (activePolicy && !semver.valid(activePolicy.latestVersion))
        throw new HttpProblem(
          503,
          "Client policy unavailable",
          "The active AVLpilot version policy is invalid.",
        );
      if (
        activePolicy &&
        !semver.gt(current.version, activePolicy.latestVersion)
      )
        throw new HttpProblem(
          409,
          "Release version is not newer",
          "A release must be newer than the active AVLpilot policy.",
          undefined,
          undefined,
          { code: "RELEASE_NOT_MONOTONIC" },
        );
      const record = await transaction.clientRelease.update({
        where: { id },
        data: {
          status: PublicationStatus.PUBLISHED,
          publishedAt: current.publishedAt ?? now,
          updatedById: auth.user.id,
        },
      });
      await transaction.clientPolicy.upsert({
        where: { id: "avlpilot-stable" },
        create: {
          id: "avlpilot-stable",
          latestVersion: record.version,
          minimumVersion: record.version,
          downloadUrl: record.downloadUrl,
        },
        update: {
          latestVersion: record.version,
          minimumVersion: record.version,
          downloadUrl: record.downloadUrl,
        },
      });
      const existingReleaseNotification =
        await transaction.notification.findFirst({
          where: {
            recipientUserId: null,
            sourceType: NotificationSource.CLIENT_RELEASE,
            sourceId: id,
          },
          select: { id: true },
        });
      if (existingReleaseNotification) {
        await transaction.notification.update({
          where: { id: existingReleaseNotification.id },
          data: {
            archivedAt: null,
            title: `AVLpilot ${record.version} released`,
          },
        });
      } else {
        await transaction.notification.create({
          data: {
            recipientUserId: null,
            sourceType: NotificationSource.CLIENT_RELEASE,
            sourceId: id,
            category: NotificationCategory.CLIENT_UPDATE,
            title: `AVLpilot ${record.version} released`,
            description: "A new stable AVLpilot release is available.",
            href: "/downloads",
            publishedAt: record.publishedAt ?? now,
          },
        });
      }
      await audit(transaction, auth, "ADMIN_RELEASE_PUBLISHED", {
        releaseId: id,
        version: record.version,
      });
      return record;
    }
    const activePolicy = await transaction.clientPolicy.findUnique({
      where: { id: "avlpilot-stable" },
    });
    if (
      current.status === PublicationStatus.PUBLISHED &&
      activePolicy?.latestVersion === current.version
    )
      throw new HttpProblem(
        409,
        "Active release cannot be archived",
        "Publish a newer AVLpilot release before archiving the active release.",
      );
    const record = await transaction.clientRelease.update({
      where: { id },
      data: {
        status: PublicationStatus.ARCHIVED,
        archivedAt: now,
        updatedById: auth.user.id,
      },
    });
    await transaction.notification.updateMany({
      where: { sourceType: NotificationSource.CLIENT_RELEASE, sourceId: id },
      data: { archivedAt: now },
    });
    await audit(transaction, auth, "ADMIN_RELEASE_ARCHIVED", {
      releaseId: id,
      version: record.version,
    });
    return record;
  });
}

function releaseArtifactIdentity(
  artifacts: readonly {
    platform: string;
    architecture: string;
    packageType: string;
    url: string;
    fileName: string;
    sizeBytes: bigint | null;
    sha256: string | null;
    signatureUrl: string | null;
    repositoryUrl: string | null;
  }[],
): string {
  return JSON.stringify(
    artifacts
      .map((artifact) => ({
        platform: artifact.platform,
        architecture: artifact.architecture,
        packageType: artifact.packageType,
        url: artifact.url,
        fileName: artifact.fileName,
        sizeBytes: artifact.sizeBytes?.toString() ?? null,
        sha256: artifact.sha256,
        signatureUrl: artifact.signatureUrl,
        repositoryUrl: artifact.repositoryUrl,
      }))
      .sort((left, right) =>
        `${left.platform}:${left.architecture}:${left.packageType}`.localeCompare(
          `${right.platform}:${right.architecture}:${right.packageType}`,
        ),
      ),
  );
}

export function listAdminFaqs() {
  return getDatabase().faqArticle.findMany({
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
  });
}
export async function createAdminFaq(
  auth: AuthenticatedRequest,
  input: z.infer<typeof adminFaqSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const record = await transaction.faqArticle.create({
      data: {
        ...input,
        category: faqCategory[input.category],
        content: input.content,
        sourceLocale: input.sourceLocale,
        translationStatus: "PENDING",
        keywords: input.keywords,
        createdById: auth.user.id,
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "faq",
      record,
      "CREATE",
      auth.user.id,
    );
    await audit(transaction, auth, "ADMIN_FAQ_CREATED", { faqId: record.id });
    return record;
  });
}
export async function updateAdminFaq(
  auth: AuthenticatedRequest,
  id: string,
  input: z.infer<typeof adminFaqUpdateSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.faqArticle.findUnique({ where: { id } });
    if (!current)
      throw new HttpProblem(
        404,
        "FAQ not found",
        "The FAQ article does not exist.",
      );
    if (current.revision !== input.revision)
      throw new HttpProblem(
        409,
        "FAQ changed",
        "Another editor changed this FAQ article. Refresh before continuing.",
      );
    assertMutable(current.status);
    if (
      input.slug &&
      input.slug !== current.slug &&
      current.status !== PublicationStatus.DRAFT
    )
      throw new HttpProblem(
        409,
        "Slug locked",
        "The slug can only change while the FAQ is a draft.",
      );
    await saveContentRevision(
      transaction,
      "faq",
      current,
      "BASELINE",
      auth.user.id,
    );
    const translationInvalidated =
      input.sourceLocale !== undefined ||
      input.question !== undefined ||
      input.content !== undefined ||
      input.keywords !== undefined;
    const record = await transaction.faqArticle.update({
      where: { id },
      data: {
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.question !== undefined ? { question: input.question } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(translationInvalidated
          ? {
              ...(input.sourceLocale
                ? { sourceLocale: input.sourceLocale }
                : {}),
              translations: {},
              translationStatus: "PENDING",
            }
          : {}),
        ...(input.keywords !== undefined ? { keywords: input.keywords } : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
        ...(input.category ? { category: faqCategory[input.category] } : {}),
        status: PublicationStatus.DRAFT,
        publishedAt: null,
        archivedAt: null,
        revision: { increment: 1 },
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "faq",
      record,
      "UPDATE",
      auth.user.id,
    );
    await audit(transaction, auth, "ADMIN_FAQ_UPDATED", { faqId: id });
    return record;
  });
}
export async function transitionAdminFaq(
  auth: AuthenticatedRequest,
  id: string,
  action: "publish" | "archive",
  expectedRevision: number,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.faqArticle.findUnique({ where: { id } });
    if (!current)
      throw new HttpProblem(
        404,
        "FAQ not found",
        "The FAQ article does not exist.",
      );
    if (current.revision !== expectedRevision)
      throw new HttpProblem(
        409,
        "FAQ changed",
        "Another editor changed this FAQ article. Refresh before continuing.",
      );
    assertMutable(current.status);
    await saveContentRevision(
      transaction,
      "faq",
      current,
      "BASELINE",
      auth.user.id,
    );
    const now = new Date();
    if (action === "publish" && current.translationStatus !== "APPROVED")
      throw new HttpProblem(
        409,
        "Translation approval required",
        "Provide and approve both English and Turkish versions before publishing.",
      );
    const record = await transaction.faqArticle.update({
      where: { id },
      data:
        action === "publish"
          ? {
              status: PublicationStatus.PUBLISHED,
              publishedAt: current.publishedAt ?? now,
              archivedAt: null,
              revision: { increment: 1 },
              updatedById: auth.user.id,
            }
          : {
              status: PublicationStatus.ARCHIVED,
              archivedAt: now,
              revision: { increment: 1 },
              updatedById: auth.user.id,
            },
    });
    await saveContentRevision(
      transaction,
      "faq",
      record,
      action === "publish" ? "PUBLISH" : "ARCHIVE",
      auth.user.id,
    );
    await audit(
      transaction,
      auth,
      action === "publish" ? "ADMIN_FAQ_PUBLISHED" : "ADMIN_FAQ_ARCHIVED",
      { faqId: id },
    );
    return record;
  });
}

export const adminSupportListSchema = z.object({
  cursor: z.string().uuid().optional(),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
  search: z.string().trim().max(120).optional(),
  status: z.nativeEnum(SupportTicketStatus).optional(),
  severity: z.nativeEnum(SupportTicketSeverity).optional(),
  assignedToId: z.string().uuid().optional(),
});

export async function listAdminSupportTickets(
  query: z.input<typeof adminSupportListSchema> = {},
) {
  const input = adminSupportListSchema.parse(query);
  const where: Prisma.SupportTicketWhereInput = {
    ...(input.search
      ? {
          OR: [
            {
              reference: {
                contains: input.search,
                mode: "insensitive" as const,
              },
            },
            {
              subject: {
                contains: input.search,
                mode: "insensitive" as const,
              },
            },
            {
              requesterEmail: {
                contains: input.search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.severity ? { severity: input.severity } : {}),
    ...(input.assignedToId ? { assignedToId: input.assignedToId } : {}),
  };
  const records = await getDatabase().supportTicket.findMany({
    where,
    orderBy: [{ resolutionDueAt: "asc" }, { createdAt: "desc" }],
    take: input.pageSize + 1,
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    include: {
      assignedTo: {
        select: {
          id: true,
          profile: { select: { displayName: true, pilotNumber: true } },
        },
      },
      tags: {
        include: { tag: true },
        orderBy: { assignedAt: "asc" },
      },
      _count: { select: { messages: true, events: true } },
    },
  });
  const hasMore = records.length > input.pageSize;
  const items = hasMore ? records.slice(0, input.pageSize) : records;
  return {
    items,
    nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    generatedAtMs: Date.now(),
  };
}
export async function updateAdminSupportTicket(
  auth: AuthenticatedRequest,
  id: string,
  input: z.infer<typeof supportTicketAdminUpdateSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.supportTicket.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Ticket not found",
        "The support ticket does not exist.",
      );
    if (input.revision !== undefined && input.revision !== current.revision)
      throw new HttpProblem(
        409,
        "Ticket changed",
        "Another support agent changed this ticket. Refresh before continuing.",
      );
    if (current.status === SupportTicketStatus.MERGED)
      throw new HttpProblem(
        409,
        "Ticket merged",
        "Merged tickets are read-only.",
      );
    const nextStatus = input.status
      ? ticketStatus[input.status]
      : current.status;
    const nextAssignee =
      input.assignedToId !== undefined
        ? input.assignedToId
        : input.assignToSelf
          ? auth.user.id
          : current.assignedToId;
    if (nextAssignee) {
      const assignee = await transaction.user.findFirst({
        where: {
          id: nextAssignee,
          status: "ACTIVE",
          role: {
            in: ["STAFF_ADMIN", "SUPER_ADMIN", "SUPPORT_AGENT"],
          },
        },
        select: { id: true },
      });
      if (!assignee)
        throw new HttpProblem(
          422,
          "Invalid assignee",
          "Assign tickets only to an active support administrator.",
        );
    }
    const record = await transaction.supportTicket.update({
      where: { id },
      data: {
        ...(input.status
          ? {
              status: nextStatus,
              resolvedAt:
                nextStatus === SupportTicketStatus.RESOLVED ||
                nextStatus === SupportTicketStatus.CLOSED
                  ? new Date()
                  : null,
              retentionExpiresAt:
                nextStatus === SupportTicketStatus.CLOSED
                  ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1_000)
                  : null,
            }
          : {}),
        ...(input.priority
          ? {
              severity:
                input.priority === "low"
                  ? SupportTicketSeverity.LOW
                  : input.priority === "high"
                    ? SupportTicketSeverity.HIGH
                    : SupportTicketSeverity.NORMAL,
            }
          : {}),
        ...(input.assignToSelf || input.assignedToId !== undefined
          ? { assignedToId: nextAssignee }
          : {}),
        revision: { increment: 1 },
        ...(current.status === SupportTicketStatus.RESOLVED &&
        nextStatus !== SupportTicketStatus.RESOLVED &&
        nextStatus !== SupportTicketStatus.CLOSED
          ? { reopenedAt: new Date() }
          : {}),
      },
    });
    const operationalChange =
      current.status !== record.status ||
      current.severity !== record.severity ||
      current.assignedToId !== record.assignedToId;
    const event = operationalChange
      ? await transaction.ticketEvent.create({
          data: {
            ticketId: id,
            actorUserId: auth.user.id,
            type:
              current.status !== record.status
                ? current.status === SupportTicketStatus.RESOLVED ||
                  current.status === SupportTicketStatus.CLOSED
                  ? TicketEventType.REOPENED
                  : TicketEventType.STATUS_CHANGED
                : TicketEventType.ASSIGNED,
            snapshot: {
              previousStatus: current.status,
              status: record.status,
              previousSeverity: current.severity,
              severity: record.severity,
              previousAssignedToId: current.assignedToId,
              assignedToId: record.assignedToId,
              revision: record.revision,
            },
          },
        })
      : null;
    if (input.internalNote) {
      const note = await transaction.ticketMessage.create({
        data: {
          ticketId: id,
          authorUserId: auth.user.id,
          body: input.internalNote,
          internal: true,
        },
      });
      await transaction.ticketEvent.create({
        data: {
          ticketId: id,
          actorUserId: auth.user.id,
          type: TicketEventType.INTERNAL_NOTE_ADDED,
          snapshot: {
            messageId: note.id,
            revision: record.revision,
            visibility: "staff",
          },
        },
      });
    }
    if (record.userId && current.status !== record.status && event) {
      const important =
        record.status === SupportTicketStatus.RESOLVED ||
        record.status === SupportTicketStatus.CLOSED;
      await createInAppNotification(transaction, {
        recipientUserId: record.userId,
        sourceType: NotificationSource.SUPPORT_TICKET,
        sourceId: event.id,
        category: NotificationCategory.SUPPORT,
        importance: important
          ? NotificationImportance.IMPORTANT
          : NotificationImportance.NORMAL,
        title: "Support ticket status changed",
        description: `Your ticket is now ${record.status.toLowerCase().replaceAll("_", " ")}.`,
        href: `/support/tickets/${record.id}`,
      });
    }
    await audit(transaction, auth, "ADMIN_SUPPORT_TICKET_UPDATED", {
      ticketId: id,
      reference: record.reference,
      status: record.status,
      noteChanged: input.internalNote !== undefined,
      priority: input.priority ?? current.severity,
      assignedToId: record.assignedToId,
      revision: record.revision,
    });
    return record;
  });
}
