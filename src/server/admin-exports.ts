import "server-only";

import { AuditOutcome } from "@/generated/prisma/client";

import type { AuthenticatedRequest } from "./auth";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";
import { formatPilotId } from "./security";

const MAXIMUM_RANGE_MS = 31 * 24 * 60 * 60 * 1000;
const MAXIMUM_ROWS = 10_000;

function safeCsvCell(value: unknown): string {
  const text = String(value ?? "")
    .replaceAll("\r", " ")
    .replaceAll("\n", " ");
  const neutralized = /^[\t ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

export async function exportAdminUsers(
  auth: AuthenticatedRequest,
  from: Date,
  to: Date,
) {
  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    from >= to
  )
    throw new HttpProblem(
      422,
      "Invalid export range",
      "Provide a valid start and end date.",
    );
  if (to.getTime() - from.getTime() > MAXIMUM_RANGE_MS)
    throw new HttpProblem(
      422,
      "Export range too wide",
      "User exports are limited to 31 days.",
    );

  const rows = await getDatabase().$transaction(async (transaction) => {
    const records = await transaction.user.findMany({
      where: {
        deletedAt: null,
        createdAt: { gte: from, lt: to },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: MAXIMUM_ROWS + 1,
      select: {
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
            countryCode: true,
            preferredSimulator: true,
            lastSeenAt: true,
          },
        },
      },
    });
    if (records.length > MAXIMUM_ROWS)
      throw new HttpProblem(
        413,
        "Export too large",
        "Narrow the date range before exporting.",
      );
    await transaction.auditLog.create({
      data: {
        userId: auth.user.id,
        sessionId: auth.session.id,
        event: "ADMIN_USERS_EXPORTED",
        outcome: AuditOutcome.SUCCESS,
        metadata: {
          from: from.toISOString(),
          to: to.toISOString(),
          rowCount: records.length,
          columns:
            "pilotId,email,status,role,displayName,country,simulator,createdAt,emailVerifiedAt,lastSeenAt",
        },
      },
    });
    return records;
  });

  const headers = [
    "pilotId",
    "email",
    "status",
    "role",
    "displayName",
    "country",
    "simulator",
    "createdAt",
    "emailVerifiedAt",
    "lastSeenAt",
  ];
  return [
    headers.map(safeCsvCell).join(","),
    ...rows.map((user) =>
      [
        user.profile ? formatPilotId(user.profile.pilotNumber) : "",
        user.email,
        user.status,
        user.role,
        user.profile?.displayName ?? "",
        user.profile?.countryCode ?? "",
        user.profile?.preferredSimulator ?? "",
        user.createdAt.toISOString(),
        user.emailVerifiedAt?.toISOString() ?? "",
        user.profile?.lastSeenAt.toISOString() ?? "",
      ]
        .map(safeCsvCell)
        .join(","),
    ),
  ].join("\r\n");
}
