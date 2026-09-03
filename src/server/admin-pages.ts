import "server-only";

import { z } from "zod";

import { PublicationStatus, type Prisma } from "@/generated/prisma/client";

import { saveContentRevision } from "./admin-revisions";
import type { AuthenticatedRequest } from "./auth";
import { structuredContentSchema } from "./content";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";

export const adminPageSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(3).max(160),
  sourceLocale: z.enum(["en", "tr"]),
  content: structuredContentSchema,
});

const pageRevisionSchema = z.number().int().positive();
export const adminPageActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.enum(["publish", "archive", "approveTranslation"]),
    revision: pageRevisionSchema,
  }),
  z.object({
    action: z.literal("saveTranslation"),
    revision: pageRevisionSchema,
    locale: z.enum(["en", "tr"]),
    title: z.string().trim().min(3).max(160),
    content: structuredContentSchema,
  }),
]);

export const adminPageUpdateSchema = adminPageSchema
  .partial()
  .extend({ revision: z.number().int().positive() });

export function listAdminPages() {
  return getDatabase().managedPage.findMany({
    orderBy: { updatedAt: "desc" },
  });
}

async function auditPage(
  transaction: Prisma.TransactionClient,
  auth: AuthenticatedRequest,
  event: string,
  pageId: string,
  revision: number,
) {
  await transaction.auditLog.create({
    data: {
      userId: auth.user.id,
      sessionId: auth.session.id,
      event,
      outcome: "SUCCESS",
      metadata: { pageId, revision },
    },
  });
}

export async function createAdminPage(
  auth: AuthenticatedRequest,
  input: z.infer<typeof adminPageSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const record = await transaction.managedPage.create({
      data: {
        ...input,
        createdById: auth.user.id,
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "documentation",
      record,
      "CREATE",
      auth.user.id,
    );
    await auditPage(
      transaction,
      auth,
      "ADMIN_DOCUMENTATION_CREATED",
      record.id,
      record.revision,
    );
    return record;
  });
}

export async function updateAdminPage(
  auth: AuthenticatedRequest,
  id: string,
  input: z.infer<typeof adminPageUpdateSchema>,
) {
  return getDatabase().$transaction(async (transaction) => {
    const current = await transaction.managedPage.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Page not found",
        "The documentation page does not exist.",
      );
    if (current.revision !== input.revision)
      throw new HttpProblem(
        409,
        "Page changed",
        "Another editor changed this page. Refresh before continuing.",
      );
    if (
      input.slug &&
      input.slug !== current.slug &&
      current.status !== PublicationStatus.DRAFT
    )
      throw new HttpProblem(
        409,
        "Slug locked",
        "The slug can only change while the page is a draft.",
      );
    await saveContentRevision(
      transaction,
      "documentation",
      current,
      "BASELINE",
      auth.user.id,
    );
    const translationInvalidated =
      input.sourceLocale !== undefined ||
      input.title !== undefined ||
      input.content !== undefined;
    const record = await transaction.managedPage.update({
      where: { id },
      data: {
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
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
        status: PublicationStatus.DRAFT,
        publishedAt: null,
        archivedAt: null,
        revision: { increment: 1 },
        updatedById: auth.user.id,
      },
    });
    await saveContentRevision(
      transaction,
      "documentation",
      record,
      "UPDATE",
      auth.user.id,
    );
    await auditPage(
      transaction,
      auth,
      "ADMIN_DOCUMENTATION_UPDATED",
      record.id,
      record.revision,
    );
    return record;
  });
}

export async function transitionAdminPage(
  auth: AuthenticatedRequest,
  id: string,
  input: z.infer<typeof adminPageActionSchema>,
) {
  const database = getDatabase();
  const page = await database.managedPage.findUnique({ where: { id } });
  if (!page)
    throw new HttpProblem(
      404,
      "Page not found",
      "The documentation page does not exist.",
    );
  if (page.revision !== input.revision)
    throw new HttpProblem(
      409,
      "Page changed",
      "Another editor changed this page. Refresh before continuing.",
    );
  if (page.status === PublicationStatus.ARCHIVED)
    throw new HttpProblem(
      409,
      "Content archived",
      "Restore this page as a draft before changing it.",
    );
  const targetLocale = page.sourceLocale === "tr" ? "en" : "tr";
  if (input.action === "saveTranslation" && input.locale !== targetLocale) {
    throw new HttpProblem(
      400,
      "Invalid translation locale",
      "Edit the language opposite to the source language.",
    );
  }
  if (input.action === "approveTranslation") {
    const translations =
      page.translations &&
      typeof page.translations === "object" &&
      !Array.isArray(page.translations)
        ? (page.translations as Prisma.JsonObject)
        : {};
    const valid = z
      .object({
        title: z.string().trim().min(3).max(160),
        content: structuredContentSchema,
      })
      .safeParse(translations[targetLocale]);
    if (!valid.success)
      throw new HttpProblem(
        409,
        "Translation incomplete",
        "Provide a complete English and Turkish version before approval.",
      );
  }
  if (input.action === "publish" && page.translationStatus !== "APPROVED") {
    throw new HttpProblem(
      409,
      "Translation approval required",
      "Approve both language versions before publishing.",
    );
  }
  return database.$transaction(async (transaction) => {
    const current = await transaction.managedPage.findUnique({
      where: { id },
    });
    if (!current)
      throw new HttpProblem(
        404,
        "Page not found",
        "The documentation page does not exist.",
      );
    if (current.revision !== input.revision)
      throw new HttpProblem(
        409,
        "Page changed",
        "Another editor changed this page. Refresh before continuing.",
      );
    await saveContentRevision(
      transaction,
      "documentation",
      current,
      "BASELINE",
      auth.user.id,
    );
    const data =
      input.action === "saveTranslation"
        ? {
            translations: {
              ...(current.translations &&
              typeof current.translations === "object" &&
              !Array.isArray(current.translations)
                ? (current.translations as Prisma.JsonObject)
                : {}),
              [targetLocale]: {
                title: input.title,
                content: input.content,
              },
            },
            translationStatus: "GENERATED",
            revision: { increment: 1 },
            updatedById: auth.user.id,
          }
        : input.action === "approveTranslation"
          ? {
              translationStatus: "APPROVED",
              revision: { increment: 1 },
              updatedById: auth.user.id,
            }
          : input.action === "publish"
            ? {
                status: PublicationStatus.PUBLISHED,
                publishedAt: current.publishedAt ?? new Date(),
                archivedAt: null,
                revision: { increment: 1 },
                updatedById: auth.user.id,
              }
            : {
                status: PublicationStatus.ARCHIVED,
                archivedAt: new Date(),
                revision: { increment: 1 },
                updatedById: auth.user.id,
              };
    const record = await transaction.managedPage.update({
      where: { id },
      data,
    });
    const action =
      input.action === "saveTranslation"
        ? "TRANSLATION_SAVED"
        : input.action === "approveTranslation"
          ? "TRANSLATION_APPROVED"
          : input.action === "publish"
            ? "PUBLISH"
            : "ARCHIVE";
    await saveContentRevision(
      transaction,
      "documentation",
      record,
      action,
      auth.user.id,
    );
    await auditPage(
      transaction,
      auth,
      `ADMIN_DOCUMENTATION_${action}`,
      record.id,
      record.revision,
    );
    return record;
  });
}
