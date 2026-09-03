import "server-only";

import { UserRole } from "@/generated/prisma/client";

import { hasAdminPermission } from "./admin-permissions";
import { getDatabase } from "./db";

export type AdminSearchCategory =
  "user" | "flight" | "ticket" | "audit" | "review";

export type AdminSearchResult = {
  id: string;
  category: AdminSearchCategory;
  title: string;
  subtitle: string;
  href: string;
};

export async function searchAdminRecords(
  role: UserRole,
  source: string,
): Promise<AdminSearchResult[]> {
  const query = source.trim().normalize("NFKC").slice(0, 80);
  if (query.length < 2) return [];

  const database = getDatabase();
  const upper = query.toUpperCase();
  const pilotCandidate = upper.replace(/^AVL/, "");
  const pilotNumber = /^\d{1,9}$/.test(pilotCandidate)
    ? Number(pilotCandidate)
    : null;
  const canReadUsers = hasAdminPermission(role, "users.read");
  const canReadSupport = hasAdminPermission(role, "support.manage");
  const canReadAudit = hasAdminPermission(role, "audit.read");
  const canReadReviews = hasAdminPermission(role, "reviews.read");

  const [users, flights, tickets, audits, reviews] = await Promise.all([
    canReadUsers
      ? database.user.findMany({
          where: {
            deletedAt: null,
            OR: [
              { email: { contains: query, mode: "insensitive" } },
              ...(pilotNumber === null
                ? []
                : [{ profile: { is: { pilotNumber } } }]),
              {
                profile: {
                  is: {
                    OR: [
                      {
                        displayName: {
                          contains: query,
                          mode: "insensitive",
                        },
                      },
                      {
                        realName: {
                          contains: query,
                          mode: "insensitive",
                        },
                      },
                    ],
                  },
                },
              },
            ],
          },
          select: {
            id: true,
            email: true,
            status: true,
            profile: {
              select: { pilotNumber: true, displayName: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 6,
        })
      : Promise.resolve([]),
    canReadUsers
      ? database.flightPlan.findMany({
          where: { callsign: { contains: upper, mode: "insensitive" } },
          select: {
            id: true,
            userId: true,
            callsign: true,
            departure: true,
            destination: true,
            status: true,
            user: {
              select: {
                profile: {
                  select: { pilotNumber: true, displayName: true },
                },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 5,
        })
      : Promise.resolve([]),
    canReadSupport
      ? database.supportTicket.findMany({
          where: {
            OR: [
              { reference: { contains: upper, mode: "insensitive" } },
              { subject: { contains: query, mode: "insensitive" } },
            ],
          },
          select: {
            id: true,
            reference: true,
            subject: true,
            status: true,
            severity: true,
          },
          orderBy: { updatedAt: "desc" },
          take: 5,
        })
      : Promise.resolve([]),
    canReadAudit
      ? database.auditLog.findMany({
          where: {
            OR: [
              ...(/^\d+$/.test(query)
                ? [{ id: { equals: BigInt(query) } }]
                : []),
              { event: { contains: upper, mode: "insensitive" } },
            ],
          },
          select: {
            id: true,
            event: true,
            outcome: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 5,
        })
      : Promise.resolve([]),
    canReadReviews &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      query,
    )
      ? database.duplicateReviewCase.findMany({
          where: { id: query },
          select: {
            id: true,
            status: true,
            riskScore: true,
            openedAt: true,
          },
          orderBy: { openedAt: "desc" },
          take: 5,
        })
      : Promise.resolve([]),
  ]);

  return [
    ...users.map((user) => ({
      id: user.id,
      category: "user" as const,
      title: user.profile
        ? `AVL${user.profile.pilotNumber} · ${user.profile.displayName}`
        : user.email,
      subtitle: `${user.email} · ${user.status}`,
      href: `/admin/users/${user.id}`,
    })),
    ...flights.map((flight) => ({
      id: flight.id,
      category: "flight" as const,
      title: `${flight.callsign} · ${flight.departure} → ${flight.destination}`,
      subtitle: `${
        flight.user.profile
          ? `AVL${flight.user.profile.pilotNumber} · ${flight.user.profile.displayName}`
          : "Unknown pilot"
      } · ${flight.status}`,
      href: `/admin/users/${flight.userId}`,
    })),
    ...tickets.map((ticket) => ({
      id: ticket.id,
      category: "ticket" as const,
      title: `${ticket.reference} · ${ticket.subject}`,
      subtitle: `${ticket.status} · ${ticket.severity}`,
      href: `/admin/support?ticket=${encodeURIComponent(ticket.reference)}`,
    })),
    ...audits.map((audit) => ({
      id: audit.id.toString(),
      category: "audit" as const,
      title: `Audit #${audit.id.toString()} · ${audit.event}`,
      subtitle: `${audit.outcome} · ${audit.createdAt.toISOString()}`,
      href: `/admin/retention?audit=${audit.id.toString()}`,
    })),
    ...reviews.map((review) => ({
      id: review.id,
      category: "review" as const,
      title: `Review ${review.id}`,
      subtitle: `${review.status} · risk ${review.riskScore}`,
      href: `/admin/reviews?case=${review.id}`,
    })),
  ].slice(0, 20);
}
