import "server-only";

import { z } from "zod";

import { PublicationStatus, type Prisma } from "@/generated/prisma/client";

import type { AuthenticatedRequest } from "./auth";
import { saveContentRevision } from "./admin-revisions";
import { structuredContentSchema } from "./content";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";

const revisionSchema = z.number().int().positive();
const localeSchema = z.enum(["en", "tr"]);
const safeTitle = z.string().trim().min(3).max(240);

const saveTranslationSchema = z.object({
  action: z.literal("save"),
  revision: revisionSchema,
  locale: localeSchema,
  title: safeTitle.optional(),
  excerpt: z.string().trim().min(3).max(320).optional(),
  question: safeTitle.optional(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  content: structuredContentSchema,
});

export const translationActionSchema = z.discriminatedUnion("action", [
  saveTranslationSchema,
  z.object({ action: z.literal("approve"), revision: revisionSchema }),
]);

export type TranslationAction = z.infer<typeof translationActionSchema>;

const announcementTranslationSchema = z.object({
  title: safeTitle.max(160),
  excerpt: z.string().trim().min(3).max(320),
  content: structuredContentSchema,
});

const faqTranslationSchema = z.object({
  question: safeTitle,
  keywords: z.array(z.string().trim().min(1).max(60)).max(20),
  content: structuredContentSchema,
});

function jsonObject(value: Prisma.JsonValue): Prisma.JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Prisma.JsonObject)
    : {};
}

function targetLocale(sourceLocale: string) {
  return sourceLocale === "tr" ? ("en" as const) : ("tr" as const);
}

function assertRevision(current: number, expected: number) {
  if (current !== expected)
    throw new HttpProblem(
      409,
      "Content changed",
      "Another editor changed this content. Refresh before continuing.",
    );
}

function assertMutable(status: PublicationStatus) {
  if (status === PublicationStatus.ARCHIVED)
    throw new HttpProblem(
      409,
      "Content archived",
      "Restore archived content as a draft before editing its translation.",
    );
}

function assertManualTarget(sourceLocale: string, locale: "en" | "tr") {
  if (locale !== targetLocale(sourceLocale))
    throw new HttpProblem(
      400,
      "Invalid translation locale",
      "Edit the language opposite to the source language.",
    );
}

async function auditTranslation(
  transaction: Prisma.TransactionClient,
  auth: AuthenticatedRequest,
  event: string,
  resourceId: string,
  revision: number,
) {
  await transaction.auditLog.create({
    data: {
      userId: auth.user.id,
      sessionId: auth.session.id,
      event,
      outcome: "SUCCESS",
      metadata: { resourceId, revision, translationMode: "MANUAL" },
    },
  });
}

export async function translateAnnouncement(
  auth: AuthenticatedRequest,
  id: string,
  input: TranslationAction,
) {
  const database = getDatabase();
  const record = await database.announcement.findUnique({ where: { id } });
  if (!record)
    throw new HttpProblem(
      404,
      "Announcement not found",
      "The announcement does not exist.",
    );
  assertMutable(record.status);
  assertRevision(record.revision, input.revision);
  const locale = targetLocale(record.sourceLocale);

  if (input.action === "save") {
    assertManualTarget(record.sourceLocale, input.locale);
    const translation = announcementTranslationSchema.parse({
      title: input.title,
      excerpt: input.excerpt,
      content: input.content,
    });
    return database.$transaction(async (transaction) => {
      const current = await transaction.announcement.findUnique({
        where: { id },
      });
      if (!current)
        throw new HttpProblem(
          404,
          "Announcement not found",
          "The announcement does not exist.",
        );
      assertRevision(current.revision, input.revision);
      await saveContentRevision(
        transaction,
        "announcement",
        current,
        "BASELINE",
        auth.user.id,
      );
      const updated = await transaction.announcement.update({
        where: { id },
        data: {
          translations: {
            ...jsonObject(current.translations),
            [locale]: translation,
          },
          translationStatus: "GENERATED",
          revision: { increment: 1 },
          updatedById: auth.user.id,
        },
      });
      await saveContentRevision(
        transaction,
        "announcement",
        updated,
        "TRANSLATION_SAVED",
        auth.user.id,
      );
      await auditTranslation(
        transaction,
        auth,
        "ADMIN_ANNOUNCEMENT_TRANSLATION_SAVED",
        id,
        updated.revision,
      );
      return updated;
    });
  }

  const candidate = announcementTranslationSchema.safeParse(
    jsonObject(record.translations)[locale],
  );
  if (!candidate.success)
    throw new HttpProblem(
      409,
      "Translation incomplete",
      "Provide a complete English and Turkish version before approval.",
    );
  return database.$transaction(async (transaction) => {
    const current = await transaction.announcement.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Announcement not found",
        "The announcement does not exist.",
      );
    assertRevision(current.revision, input.revision);
    await saveContentRevision(
      transaction,
      "announcement",
      current,
      "BASELINE",
      auth.user.id,
    );
    const updated = await transaction.announcement.update({
      where: { id },
      data: {
        translationStatus: "APPROVED",
        revision: { increment: 1 },
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "announcement",
      updated,
      "TRANSLATION_APPROVED",
      auth.user.id,
    );
    await auditTranslation(
      transaction,
      auth,
      "ADMIN_ANNOUNCEMENT_TRANSLATION_APPROVED",
      id,
      updated.revision,
    );
    return updated;
  });
}

export async function translateFaq(
  auth: AuthenticatedRequest,
  id: string,
  input: TranslationAction,
) {
  const database = getDatabase();
  const record = await database.faqArticle.findUnique({ where: { id } });
  if (!record)
    throw new HttpProblem(
      404,
      "FAQ not found",
      "The FAQ article does not exist.",
    );
  assertMutable(record.status);
  assertRevision(record.revision, input.revision);
  const locale = targetLocale(record.sourceLocale);

  if (input.action === "save") {
    assertManualTarget(record.sourceLocale, input.locale);
    const translation = faqTranslationSchema.parse({
      question: input.question,
      keywords: input.keywords ?? [],
      content: input.content,
    });
    return database.$transaction(async (transaction) => {
      const current = await transaction.faqArticle.findUnique({
        where: { id },
      });
      if (!current)
        throw new HttpProblem(
          404,
          "FAQ not found",
          "The FAQ article does not exist.",
        );
      assertRevision(current.revision, input.revision);
      await saveContentRevision(
        transaction,
        "faq",
        current,
        "BASELINE",
        auth.user.id,
      );
      const updated = await transaction.faqArticle.update({
        where: { id },
        data: {
          translations: {
            ...jsonObject(current.translations),
            [locale]: translation,
          },
          translationStatus: "GENERATED",
          revision: { increment: 1 },
          updatedById: auth.user.id,
        },
      });
      await saveContentRevision(
        transaction,
        "faq",
        updated,
        "TRANSLATION_SAVED",
        auth.user.id,
      );
      await auditTranslation(
        transaction,
        auth,
        "ADMIN_FAQ_TRANSLATION_SAVED",
        id,
        updated.revision,
      );
      return updated;
    });
  }

  const candidate = faqTranslationSchema.safeParse(
    jsonObject(record.translations)[locale],
  );
  if (!candidate.success)
    throw new HttpProblem(
      409,
      "Translation incomplete",
      "Provide a complete English and Turkish version before approval.",
    );
  return database.$transaction(async (transaction) => {
    const current = await transaction.faqArticle.findUnique({ where: { id } });
    if (!current)
      throw new HttpProblem(
        404,
        "FAQ not found",
        "The FAQ article does not exist.",
      );
    assertRevision(current.revision, input.revision);
    await saveContentRevision(
      transaction,
      "faq",
      current,
      "BASELINE",
      auth.user.id,
    );
    const updated = await transaction.faqArticle.update({
      where: { id },
      data: {
        translationStatus: "APPROVED",
        revision: { increment: 1 },
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "faq",
      updated,
      "TRANSLATION_APPROVED",
      auth.user.id,
    );
    await auditTranslation(
      transaction,
      auth,
      "ADMIN_FAQ_TRANSLATION_APPROVED",
      id,
      updated.revision,
    );
    return updated;
  });
}
