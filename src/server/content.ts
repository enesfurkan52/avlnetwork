import "server-only";

import { headers } from "next/headers";
import { z } from "zod";

import type {
  AnnouncementContentBlockDto,
  AnnouncementDto,
  AnnouncementQuery,
  CurrentDownloadDto,
  DownloadReleaseDto,
  FaqDto,
  PagedResult,
} from "@/contracts";
import {
  AnnouncementCategory as DatabaseAnnouncementCategory,
  FaqCategory,
  PublicationStatus,
  type Prisma,
} from "@/generated/prisma/client";
import { parseOfficialInstallerUrl } from "@/domain/download-release";

import { getDatabase } from "./db";
import { HttpProblem } from "./http";

const forbiddenMarkup = /<\/?[a-z][^>]*>|javascript\s*:|on\w+\s*=/i;

function safeText(max: number) {
  return z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !forbiddenMarkup.test(value), "Markup is not allowed.");
}

export const structuredContentSchema = z
  .array(
    z.object({
      heading: safeText(120).nullable().optional().default(null),
      paragraphs: z.array(safeText(2000)).min(1).max(6),
      bullets: z.array(safeText(300)).max(12).optional(),
    }),
  )
  .min(1)
  .max(20)
  .superRefine((blocks, context) => {
    const size = new TextEncoder().encode(JSON.stringify(blocks)).byteLength;
    if (size > 16 * 1024) {
      context.addIssue({
        code: "custom",
        message: "Structured content exceeds 16 KiB.",
      });
    }
  });

export function readStructuredContent(value: Prisma.JsonValue) {
  const parsed = structuredContentSchema.safeParse(value);
  if (!parsed.success) {
    throw new HttpProblem(
      500,
      "Published content unavailable",
      "A published content record is invalid.",
    );
  }
  return parsed.data satisfies readonly AnnouncementContentBlockDto[];
}

const announcementCategoryFromDatabase = {
  [DatabaseAnnouncementCategory.NETWORK]: "network",
  [DatabaseAnnouncementCategory.CLIENT]: "client",
  [DatabaseAnnouncementCategory.OPERATIONS]: "operations",
  [DatabaseAnnouncementCategory.MAINTENANCE]: "maintenance",
  [DatabaseAnnouncementCategory.COMMUNITY]: "community",
} as const;

const announcementCategoryToDatabase = {
  network: DatabaseAnnouncementCategory.NETWORK,
  client: DatabaseAnnouncementCategory.CLIENT,
  operations: DatabaseAnnouncementCategory.OPERATIONS,
  maintenance: DatabaseAnnouncementCategory.MAINTENANCE,
  community: DatabaseAnnouncementCategory.COMMUNITY,
} as const;

async function contentLocale() {
  try {
    return (await headers()).get("x-avl-locale") === "tr" ? "tr" : "en";
  } catch {
    // Content helpers are also used by offline jobs and integration tests
    // where Next.js has no request store. English is the documented fallback
    // for unknown/non-request locale contexts.
    return "en";
  }
}

const localizedAnnouncementSchema = z.object({
  title: safeText(160),
  excerpt: safeText(320),
  content: structuredContentSchema,
});

const localizedFaqSchema = z.object({
  question: safeText(240),
  content: structuredContentSchema,
  keywords: z.array(safeText(60)).max(20),
});

function approvedTranslation(
  translations: Prisma.JsonValue,
  locale: "en" | "tr",
  status: string,
) {
  if (status !== "APPROVED" || !translations || Array.isArray(translations))
    return undefined;
  return (translations as Prisma.JsonObject)[locale];
}

async function announcementDto(record: {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: DatabaseAnnouncementCategory;
  authorLabel: string;
  content: Prisma.JsonValue;
  featured: boolean;
  publishedAt: Date | null;
  sourceLocale: string;
  translations: Prisma.JsonValue;
  translationStatus: string;
}): Promise<AnnouncementDto> {
  if (!record.publishedAt) {
    throw new HttpProblem(
      404,
      "Announcement not found",
      "The announcement is not published.",
    );
  }
  const locale = await contentLocale();
  const translated =
    locale !== record.sourceLocale
      ? localizedAnnouncementSchema.safeParse(
          approvedTranslation(
            record.translations,
            locale,
            record.translationStatus,
          ),
        )
      : undefined;
  const selected = translated?.success ? translated.data : null;
  const content = selected?.content ?? readStructuredContent(record.content);
  const words = content
    .flatMap((block) => [...block.paragraphs, ...(block.bullets ?? [])])
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  return {
    id: record.id,
    slug: record.slug,
    title: selected?.title ?? record.title,
    excerpt: selected?.excerpt ?? record.excerpt,
    category: announcementCategoryFromDatabase[record.category],
    author: record.authorLabel,
    publishedAtUtc: record.publishedAt.toISOString(),
    readTimeMinutes: Math.max(1, Math.ceil(words / 220)),
    featured: record.featured,
    content,
  };
}

export async function getPublishedAnnouncements(
  query: AnnouncementQuery,
): Promise<PagedResult<AnnouncementDto>> {
  const page = Math.max(1, Math.floor(query.page));
  const pageSize = Math.min(50, Math.max(1, Math.floor(query.pageSize)));
  const search = query.search?.trim();
  const where: Prisma.AnnouncementWhereInput = {
    status: PublicationStatus.PUBLISHED,
    publishedAt: { lte: new Date() },
    ...(query.category
      ? { category: announcementCategoryToDatabase[query.category] }
      : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { excerpt: { contains: search, mode: "insensitive" } },
            { authorLabel: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const database = getDatabase();
  const [records, totalCount] = await database.$transaction([
    database.announcement.findMany({
      where,
      orderBy: [{ featured: "desc" }, { publishedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    database.announcement.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  return {
    items: await Promise.all(records.map(announcementDto)),
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}

export async function getPublishedAnnouncement(slug: string) {
  const record = await getDatabase().announcement.findFirst({
    where: {
      slug,
      status: PublicationStatus.PUBLISHED,
      publishedAt: { lte: new Date() },
    },
  });
  if (!record) {
    throw new HttpProblem(
      404,
      "Announcement not found",
      "This announcement is unavailable.",
    );
  }
  return announcementDto(record);
}

const faqCategoryFromDatabase = {
  [FaqCategory.ACCOUNT]: "account",
  [FaqCategory.PILOT_CLIENT]: "pilotClient",
  [FaqCategory.FLIGHT_OPERATIONS]: "flightOperations",
  [FaqCategory.RULES]: "rules",
  [FaqCategory.TECHNICAL]: "technical",
} as const;

export async function getPublishedFaqs(search?: string): Promise<FaqDto[]> {
  const term = search?.trim();
  const records = await getDatabase().faqArticle.findMany({
    where: {
      status: PublicationStatus.PUBLISHED,
      publishedAt: { lte: new Date() },
      ...(term
        ? {
            OR: [
              { question: { contains: term, mode: "insensitive" } },
              { keywords: { has: term.toLowerCase() } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { question: "asc" }],
  });
  const locale = await contentLocale();
  return records.map((record) => {
    const translated =
      locale !== record.sourceLocale
        ? localizedFaqSchema.safeParse(
            approvedTranslation(
              record.translations,
              locale,
              record.translationStatus,
            ),
          )
        : undefined;
    const selected = translated?.success ? translated.data : null;
    return {
      id: record.id,
      slug: record.slug,
      category: faqCategoryFromDatabase[record.category],
      question: selected?.question ?? record.question,
      content: selected?.content ?? readStructuredContent(record.content),
      keywords: selected?.keywords ?? record.keywords,
    };
  });
}

function readStringArray(value: Prisma.JsonValue): string[] {
  return z.array(safeText(500)).max(50).parse(value);
}

function readRequirements(value: Prisma.JsonValue) {
  return z
    .array(
      z.object({
        label: safeText(80),
        minimum: safeText(240),
        recommended: safeText(240),
      }),
    )
    .max(20)
    .parse(value);
}

function readInstallationSteps(value: Prisma.JsonValue) {
  return z
    .array(
      z.object({
        step: z.number().int().positive(),
        title: safeText(120),
        description: safeText(500),
      }),
    )
    .max(20)
    .parse(value);
}

export async function getCurrentDownload(): Promise<CurrentDownloadDto> {
  const [policy, record] = await Promise.all([
    getDatabase().clientPolicy.findUnique({ where: { id: "avlpilot-stable" } }),
    getDatabase().clientRelease.findFirst({
      where: {
        status: PublicationStatus.PUBLISHED,
        publishedAt: { lte: new Date() },
      },
      orderBy: { publishedAt: "desc" },
      include: { artifacts: true },
    }),
  ]);
  if (!policy) {
    throw new HttpProblem(
      503,
      "Client policy unavailable",
      "AVLpilot release policy is unavailable.",
    );
  }
  const installer = record?.downloadUrl
    ? parseOfficialInstallerUrl(record.downloadUrl, record.version)
    : null;
  const release: DownloadReleaseDto | null = record?.publishedAt
    ? {
        productName: "AVLpilot",
        version: record.version,
        channel: "stable",
        distribution: installer?.distribution ?? "production",
        platform: "windows",
        architecture: "x64",
        fileSizeMb: record.fileSizeMb,
        publishedAtUtc: record.publishedAt.toISOString(),
        downloadUrl: installer?.downloadUrl ?? null,
        isDownloadConfigured: Boolean(installer),
        changelog: readStringArray(record.changelog),
        requirements: readRequirements(record.requirements),
        installationSteps: readInstallationSteps(record.installationSteps),
        artifacts: record.artifacts.map((artifact) => ({
          platform: artifact.platform as "windows" | "linux",
          architecture: artifact.architecture as "x64",
          packageType: artifact.packageType as
            | "windowsInstaller"
            | "appImage"
            | "deb"
            | "rpm"
            | "pacman"
            | "aurSource"
            | "simBridge",
          url: artifact.url,
          fileName: artifact.fileName,
          sizeBytes:
            artifact.sizeBytes === null ? null : Number(artifact.sizeBytes),
          sha256: artifact.sha256,
          signatureUrl: artifact.signatureUrl,
          repositoryUrl: artifact.repositoryUrl,
        })),
      }
    : null;
  return {
    policy: {
      minimumVersion: policy.minimumVersion,
      latestVersion: policy.latestVersion,
      downloadUrl: policy.downloadUrl,
      message: policy.message,
      updatedAtUtc: policy.updatedAt.toISOString(),
    },
    release,
  };
}
