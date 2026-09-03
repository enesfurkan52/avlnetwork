import "server-only";

import { z } from "zod";

import {
  AnnouncementCategory,
  FaqCategory,
  PublicationStatus,
  type Prisma,
} from "@/generated/prisma/client";

import type { AuthenticatedRequest } from "./auth";
import { structuredContentSchema } from "./content";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";

export const contentResourceSchema = z.enum([
  "announcement",
  "faq",
  "documentation",
]);
export type ContentResource = z.infer<typeof contentResourceSchema>;

export const rollbackContentRevisionSchema = z.object({
  revision: z.number().int().positive(),
  expectedRevision: z.number().int().positive(),
});

type RevisionRecord = {
  id: string;
  revision: number;
};

function jsonSnapshot(record: RevisionRecord): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(record)) as Prisma.InputJsonValue;
}

export async function saveContentRevision(
  transaction: Prisma.TransactionClient,
  resourceType: ContentResource,
  record: RevisionRecord,
  action: string,
  createdById: string,
) {
  return transaction.contentRevision.createMany({
    data: [
      {
        resourceType,
        resourceId: record.id,
        revision: record.revision,
        action,
        snapshot: jsonSnapshot(record),
        createdById,
      },
    ],
    skipDuplicates: true,
  });
}

export function listContentRevisions(
  resourceType: ContentResource,
  resourceId: string,
) {
  return getDatabase().contentRevision.findMany({
    where: { resourceType, resourceId },
    select: {
      id: true,
      revision: true,
      action: true,
      createdById: true,
      createdAt: true,
    },
    orderBy: { revision: "desc" },
    take: 100,
  });
}

const announcementSnapshotSchema = z.object({
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  category: z.enum(AnnouncementCategory),
  authorLabel: z.string(),
  content: structuredContentSchema,
  featured: z.boolean(),
  sourceLocale: z.enum(["en", "tr"]),
  translations: z.record(z.string(), z.unknown()),
  translationStatus: z.string(),
});

const faqSnapshotSchema = z.object({
  slug: z.string(),
  category: z.enum(FaqCategory),
  question: z.string(),
  content: structuredContentSchema,
  keywords: z.array(z.string()),
  sortOrder: z.number().int(),
  sourceLocale: z.enum(["en", "tr"]),
  translations: z.record(z.string(), z.unknown()),
  translationStatus: z.string(),
});

const pageSnapshotSchema = z.object({
  slug: z.string(),
  title: z.string(),
  content: structuredContentSchema,
  sourceLocale: z.enum(["en", "tr"]),
  translations: z.record(z.string(), z.unknown()),
  translationStatus: z.string(),
});

function assertExpectedRevision(current: number, expected: number) {
  if (current !== expected)
    throw new HttpProblem(
      409,
      "Content changed",
      "Another editor changed this content. Refresh before rolling it back.",
    );
}

function invalidSnapshot(): never {
  throw new HttpProblem(
    409,
    "Revision unavailable",
    "The selected revision cannot be restored safely.",
  );
}

export async function rollbackContentRevision(
  auth: AuthenticatedRequest,
  resourceType: ContentResource,
  resourceId: string,
  input: z.infer<typeof rollbackContentRevisionSchema>,
) {
  const database = getDatabase();
  return database.$transaction(async (transaction) => {
    const target = await transaction.contentRevision.findUnique({
      where: {
        resourceType_resourceId_revision: {
          resourceType,
          resourceId,
          revision: input.revision,
        },
      },
    });
    if (!target)
      throw new HttpProblem(
        404,
        "Revision not found",
        "The selected content revision does not exist.",
      );

    if (resourceType === "announcement") {
      const current = await transaction.announcement.findUnique({
        where: { id: resourceId },
      });
      if (!current)
        throw new HttpProblem(
          404,
          "Announcement not found",
          "The announcement does not exist.",
        );
      assertExpectedRevision(current.revision, input.expectedRevision);
      const snapshot = announcementSnapshotSchema.safeParse(target.snapshot);
      if (!snapshot.success) invalidSnapshot();
      const record = await transaction.announcement.update({
        where: { id: resourceId },
        data: {
          ...snapshot.data,
          translations: snapshot.data.translations as Prisma.InputJsonValue,
          status: PublicationStatus.DRAFT,
          publishedAt: null,
          archivedAt: null,
          revision: { increment: 1 },
          updatedById: auth.user.id,
        },
      });
      await saveContentRevision(
        transaction,
        resourceType,
        record,
        "ROLLBACK",
        auth.user.id,
      );
      await transaction.auditLog.create({
        data: {
          userId: auth.user.id,
          sessionId: auth.session.id,
          event: "ADMIN_CONTENT_ROLLED_BACK",
          outcome: "SUCCESS",
          metadata: {
            resourceType,
            resourceId,
            restoredRevision: input.revision,
            resultingRevision: record.revision,
          },
        },
      });
      return record;
    }

    if (resourceType === "faq") {
      const current = await transaction.faqArticle.findUnique({
        where: { id: resourceId },
      });
      if (!current)
        throw new HttpProblem(
          404,
          "FAQ not found",
          "The FAQ article does not exist.",
        );
      assertExpectedRevision(current.revision, input.expectedRevision);
      const snapshot = faqSnapshotSchema.safeParse(target.snapshot);
      if (!snapshot.success) invalidSnapshot();
      const record = await transaction.faqArticle.update({
        where: { id: resourceId },
        data: {
          ...snapshot.data,
          translations: snapshot.data.translations as Prisma.InputJsonValue,
          status: PublicationStatus.DRAFT,
          publishedAt: null,
          archivedAt: null,
          revision: { increment: 1 },
          updatedById: auth.user.id,
        },
      });
      await saveContentRevision(
        transaction,
        resourceType,
        record,
        "ROLLBACK",
        auth.user.id,
      );
      await transaction.auditLog.create({
        data: {
          userId: auth.user.id,
          sessionId: auth.session.id,
          event: "ADMIN_CONTENT_ROLLED_BACK",
          outcome: "SUCCESS",
          metadata: {
            resourceType,
            resourceId,
            restoredRevision: input.revision,
            resultingRevision: record.revision,
          },
        },
      });
      return record;
    }

    const current = await transaction.managedPage.findUnique({
      where: { id: resourceId },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Page not found",
        "The documentation page does not exist.",
      );
    assertExpectedRevision(current.revision, input.expectedRevision);
    const snapshot = pageSnapshotSchema.safeParse(target.snapshot);
    if (!snapshot.success) invalidSnapshot();
    const record = await transaction.managedPage.update({
      where: { id: resourceId },
      data: {
        ...snapshot.data,
        translations: snapshot.data.translations as Prisma.InputJsonValue,
        status: PublicationStatus.DRAFT,
        publishedAt: null,
        archivedAt: null,
        revision: { increment: 1 },
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      resourceType,
      record,
      "ROLLBACK",
      auth.user.id,
    );
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_CONTENT_ROLLED_BACK",
        outcome: "SUCCESS",
        metadata: {
          resourceType,
          resourceId,
          restoredRevision: input.revision,
          resultingRevision: record.revision,
        },
      },
    });
    return record;
  });
}
