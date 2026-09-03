import "server-only";

import { z } from "zod";

import type {
  FlightDto,
  FlightHistoryQuery,
  FlightHistorySummaryDto,
  FlightPlanDraftDto,
  FlightPlanDto,
  FlightPlanFieldsDto,
  NetworkStatisticsDto,
  PagedResult,
  PilotStatisticsDto,
} from "@/contracts";
import { invalidateActiveFlightPlanCache } from "./active-flight-plan-cache";
import {
  AccountStatus,
  FlightPlanStatus as DatabaseFlightPlanStatus,
  type FlightPlan,
  type Prisma,
} from "@/generated/prisma/client";

import type { AuthenticatedRequest } from "./auth";
import { writeAudit } from "./audit";
import { airportPosition, nearestAirport } from "./airport-directory";
import { getDatabase } from "./db";
import { resolveAirlineIcao } from "./flight-plan-airline";
import { HttpProblem } from "./http";
import { activeSessionForUser } from "@/realtime/network-state";
import { haversineNm } from "@/realtime/interest";

const nullableCode = (length: number, pattern: RegExp) =>
  z.string().trim().max(length).regex(pattern).nullable();
const nullableText = (length: number) =>
  z.string().trim().max(length).nullable();

export const flightPlanRequestSchema = z
  .object({
    callsign: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{2,10}$/),
    flightNumber: nullableCode(10, /^[A-Za-z0-9]{1,10}$/),
    aircraftIcao: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{2,4}$/),
    airlineIcao: nullableCode(3, /^[A-Za-z]{3}$/),
    registration: nullableCode(12, /^[A-Za-z0-9-]{2,12}$/),
    wakeCategory: z.enum(["L", "M", "H", "J"]).nullable(),
    flightRules: z.enum(["I", "V", "Y", "Z"]),
    typeOfFlight: z.enum(["S", "N", "G", "M", "X"]),
    numberOfAircraft: z.number().int().min(1).max(99).nullable(),
    equipmentCode: nullableCode(32, /^[A-Za-z0-9]{1,32}$/),
    surveillanceCapability: nullableCode(32, /^[A-Za-z0-9]{1,32}$/),
    navigationCapabilities: nullableText(128),
    performanceCategory: nullableCode(16, /^[A-Za-z]{1,16}$/),
    dataLinkCapability: nullableText(64),
    adsbCapability: nullableText(64),
    selcal: nullableCode(8, /^[A-Za-z]{4,8}$/),
    modeSAddress: nullableCode(6, /^[A-Fa-f0-9]{6}$/),
    pbnCode: nullableText(64),
    departure: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{4}$/),
    destination: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{4}$/),
    alternate: nullableCode(4, /^[A-Za-z]{4}$/),
    secondaryAlternate: nullableCode(4, /^[A-Za-z]{4}$/),
    eobtUtc: nullableCode(4, /^\d{4}$/),
    estimatedEnrouteTime: nullableCode(4, /^\d{4}$/),
    fuelEndurance: nullableCode(4, /^\d{4}$/),
    personsOnBoard: z.number().int().min(1).max(999).nullable(),
    cruiseAltitudeFt: z.number().int().min(1_000).max(60_000).nullable(),
    cruiseSpeedKts: z.number().int().min(50).max(700).nullable(),
    departureRunway: nullableCode(8, /^[A-Za-z0-9]{1,8}$/),
    arrivalRunway: nullableCode(8, /^[A-Za-z0-9]{1,8}$/),
    sid: nullableCode(16, /^[A-Za-z0-9]{1,16}$/),
    star: nullableCode(16, /^[A-Za-z0-9]{1,16}$/),
    approach: nullableText(16),
    routeRemarks: z.string().trim().max(500),
    route: z.string().trim().min(3).max(700),
    remarks: z.string().trim().max(500),
    advancedIcao: z.record(z.string(), z.string().trim().max(500)),
    voiceCapability: z.enum(["voice", "receive", "text"]),
    preferredLanguage: nullableText(40),
    simulator: z.enum(["MSFS2020", "MSFS2024", "XP11", "XP12"]).nullable(),
    modelMatchingStatus: z.enum(["ready", "partial", "unavailable"]).nullable(),
    networkRulesAccepted: z.boolean(),
    pilotClientEligibility: z
      .enum(["eligible", "review", "unavailable"])
      .nullable(),
  })
  .superRefine((value, context) => {
    const departure = value.departure.toUpperCase();
    const destination = value.destination.toUpperCase();
    if (departure === destination) {
      context.addIssue({
        code: "custom",
        path: ["destination"],
        message: "Destination must differ from departure.",
      });
    }
    for (const field of ["alternate", "secondaryAlternate"] as const) {
      const airport = value[field]?.toUpperCase();
      if (airport && (airport === departure || airport === destination)) {
        context.addIssue({
          code: "custom",
          path: [field],
          message:
            "Alternate airports must differ from departure and destination.",
        });
      }
    }
  });

export const filedFlightPlanRequestSchema = flightPlanRequestSchema.superRefine(
  (value, context) => {
    if (!value.networkRulesAccepted)
      context.addIssue({
        code: "custom",
        path: ["networkRulesAccepted"],
        message: "Accept the network rules before filing.",
      });
    if (value.cruiseAltitudeFt === null)
      context.addIssue({
        code: "custom",
        path: ["cruiseAltitudeFt"],
        message: "Cruise altitude is required.",
      });
    if (value.cruiseSpeedKts === null)
      context.addIssue({
        code: "custom",
        path: ["cruiseSpeedKts"],
        message: "Cruise speed is required.",
      });
  },
);

type FlightPlanInput = z.infer<typeof flightPlanRequestSchema>;

function code(value: string | null): string | null {
  return value?.toUpperCase() ?? null;
}

function planData(
  input: FlightPlanInput,
): Omit<Prisma.FlightPlanUncheckedCreateInput, "id" | "userId"> {
  const callsign = input.callsign.toUpperCase();
  return {
    status: DatabaseFlightPlanStatus.DRAFT,
    callsign,
    flightNumber: code(input.flightNumber),
    aircraftIcao: input.aircraftIcao.toUpperCase(),
    airlineIcao: resolveAirlineIcao(code(input.airlineIcao), callsign),
    registration: code(input.registration),
    wakeCategory: input.wakeCategory,
    flightRules: input.flightRules,
    typeOfFlight: input.typeOfFlight,
    numberOfAircraft: input.numberOfAircraft,
    equipmentCode: code(input.equipmentCode),
    surveillanceCapability: code(input.surveillanceCapability),
    navigationCapabilities: input.navigationCapabilities,
    performanceCategory: code(input.performanceCategory),
    dataLinkCapability: input.dataLinkCapability,
    adsbCapability: input.adsbCapability,
    selcal: code(input.selcal),
    modeSAddress: code(input.modeSAddress),
    pbnCode: input.pbnCode,
    departure: input.departure.toUpperCase(),
    destination: input.destination.toUpperCase(),
    alternate: code(input.alternate),
    secondaryAlternate: code(input.secondaryAlternate),
    eobtUtc: input.eobtUtc,
    estimatedEnrouteTime: input.estimatedEnrouteTime,
    fuelEndurance: input.fuelEndurance,
    personsOnBoard: input.personsOnBoard,
    cruiseAltitudeFt: input.cruiseAltitudeFt,
    cruiseSpeedKts: input.cruiseSpeedKts,
    departureRunway: code(input.departureRunway),
    arrivalRunway: code(input.arrivalRunway),
    sid: code(input.sid),
    star: code(input.star),
    approach: input.approach,
    routeRemarks: input.routeRemarks,
    route: input.route.toUpperCase().replaceAll(/\s+/g, " "),
    remarks: input.remarks,
    advancedIcao: input.advancedIcao,
    voiceCapability: input.voiceCapability,
    preferredLanguage: input.preferredLanguage,
    simulator: input.simulator,
    modelMatchingStatus: input.modelMatchingStatus,
    networkRulesAccepted: input.networkRulesAccepted,
    pilotClientEligibility: input.pilotClientEligibility,
  };
}

function fields(plan: FlightPlan): FlightPlanFieldsDto {
  return {
    callsign: plan.callsign,
    flightNumber: plan.flightNumber,
    aircraftIcao: plan.aircraftIcao,
    // Backfill for older filed rows and website files that left airline blank.
    // AVLpilot connect dialog prefills Airline ICAO from this field.
    airlineIcao: resolveAirlineIcao(plan.airlineIcao, plan.callsign),
    registration: plan.registration,
    wakeCategory: plan.wakeCategory as FlightPlanFieldsDto["wakeCategory"],
    flightRules: plan.flightRules as FlightPlanFieldsDto["flightRules"],
    typeOfFlight: plan.typeOfFlight as FlightPlanFieldsDto["typeOfFlight"],
    numberOfAircraft: plan.numberOfAircraft,
    equipmentCode: plan.equipmentCode,
    surveillanceCapability: plan.surveillanceCapability,
    navigationCapabilities: plan.navigationCapabilities,
    performanceCategory: plan.performanceCategory,
    dataLinkCapability: plan.dataLinkCapability,
    adsbCapability: plan.adsbCapability,
    selcal: plan.selcal,
    modeSAddress: plan.modeSAddress,
    pbnCode: plan.pbnCode,
    departure: plan.departure,
    destination: plan.destination,
    alternate: plan.alternate,
    secondaryAlternate: plan.secondaryAlternate,
    eobtUtc: plan.eobtUtc,
    estimatedEnrouteTime: plan.estimatedEnrouteTime,
    fuelEndurance: plan.fuelEndurance,
    personsOnBoard: plan.personsOnBoard,
    cruiseAltitudeFt: plan.cruiseAltitudeFt,
    cruiseSpeedKts: plan.cruiseSpeedKts,
    departureRunway: plan.departureRunway,
    arrivalRunway: plan.arrivalRunway,
    sid: plan.sid,
    star: plan.star,
    approach: plan.approach,
    routeRemarks: plan.routeRemarks,
    route: plan.route,
    remarks: plan.remarks,
    advancedIcao: plan.advancedIcao as Record<string, string>,
    voiceCapability:
      plan.voiceCapability as FlightPlanFieldsDto["voiceCapability"],
    preferredLanguage: plan.preferredLanguage,
    simulator: plan.simulator as FlightPlanFieldsDto["simulator"],
    modelMatchingStatus:
      plan.modelMatchingStatus as FlightPlanFieldsDto["modelMatchingStatus"],
    networkRulesAccepted: plan.networkRulesAccepted,
    pilotClientEligibility:
      plan.pilotClientEligibility as FlightPlanFieldsDto["pilotClientEligibility"],
  };
}

export function toDraftDto(plan: FlightPlan): FlightPlanDraftDto {
  return {
    ...fields(plan),
    id: plan.id,
    userId: plan.userId,
    savedAtUtc: plan.updatedAt.toISOString(),
  };
}

export function toFlightPlanDto(plan: FlightPlan): FlightPlanDto {
  if (
    !plan.reference ||
    !plan.filedAt ||
    plan.cruiseAltitudeFt === null ||
    plan.cruiseSpeedKts === null
  ) {
    throw new HttpProblem(
      500,
      "Flight plan unavailable",
      "The filed flight plan is incomplete.",
    );
  }
  return {
    ...fields(plan),
    cruiseAltitudeFt: plan.cruiseAltitudeFt,
    cruiseSpeedKts: plan.cruiseSpeedKts,
    id: plan.id,
    reference: plan.reference,
    userId: plan.userId,
    status: plan.status.toLowerCase() as FlightPlanDto["status"],
    filedAtUtc: plan.filedAt.toISOString(),
    updatedAtUtc: plan.updatedAt.toISOString(),
  };
}

export async function getDraft(
  auth: AuthenticatedRequest,
): Promise<FlightPlanDraftDto | null> {
  const plan = await getDatabase().flightPlan.findFirst({
    where: { userId: auth.user.id, status: DatabaseFlightPlanStatus.DRAFT },
  });
  return plan ? toDraftDto(plan) : null;
}

export async function saveDraft(
  auth: AuthenticatedRequest,
  input: FlightPlanInput,
  ip: string,
): Promise<FlightPlanDraftDto> {
  const database = getDatabase();
  const existing = await database.flightPlan.findFirst({
    where: { userId: auth.user.id, status: DatabaseFlightPlanStatus.DRAFT },
    select: { id: true },
  });
  const data = planData(input);
  const plan = existing
    ? await database.flightPlan.update({ where: { id: existing.id }, data })
    : await database.flightPlan.create({
        data: { ...data, userId: auth.user.id },
      });
  await writeAudit({
    event: "FLIGHT_PLAN_DRAFT_SAVED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
  });
  return toDraftDto(plan);
}

export async function deleteDraft(
  auth: AuthenticatedRequest,
  ip: string,
): Promise<void> {
  await getDatabase().flightPlan.deleteMany({
    where: { userId: auth.user.id, status: DatabaseFlightPlanStatus.DRAFT },
  });
  await writeAudit({
    event: "FLIGHT_PLAN_DRAFT_DELETED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
  });
}

async function nextReference(
  now: Date,
  database: Pick<Prisma.TransactionClient, "$queryRaw"> = getDatabase(),
): Promise<string> {
  const [row] = await database.$queryRaw<
    Array<{ value: bigint }>
  >`SELECT nextval('"FlightPlan_reference_seq"') AS value`;
  if (!row) throw new Error("Flight plan reference sequence unavailable.");
  const date = now.toISOString().slice(2, 10).replaceAll("-", "");
  return `FPL-${date}-${row.value.toString().padStart(6, "0")}`;
}

async function archiveStartedPlan(
  transaction: Prisma.TransactionClient,
  plan: FlightPlan,
): Promise<FlightPlan> {
  const recent = await transaction.networkSessionRecord.findFirst({
    where: { flightPlanId: plan.id },
    orderBy: { endedAt: "desc" },
    select: {
      endedAt: true,
      distanceNm: true,
      finalLatitude: true,
      finalLongitude: true,
    },
  });
  const finalPosition =
    recent?.finalLatitude != null && recent.finalLongitude != null
      ? {
          latitude: recent.finalLatitude,
          longitude: recent.finalLongitude,
        }
      : null;
  const destination = airportPosition(plan.destination);
  const destinationDistance =
    finalPosition && destination
      ? haversineNm(finalPosition, destination)
      : Infinity;
  const nearby = finalPosition ? nearestAirport(finalPosition, 8) : null;
  const completed =
    destinationDistance <= 8 ||
    nearby?.airport.icao === plan.destination.trim().toUpperCase();
  const endedAt = recent?.endedAt ?? new Date();
  const departedAt = plan.departedAt ?? plan.filedAt ?? plan.createdAt;

  return transaction.flightPlan.update({
    where: { id: plan.id },
    data: completed
      ? {
          status: DatabaseFlightPlanStatus.COMPLETED,
          arrivedAt: endedAt,
          completedAt: endedAt,
          cancelledAt: null,
          divertedAt: null,
          durationMinutes: Math.max(
            1,
            Math.round((endedAt.getTime() - departedAt.getTime()) / 60_000),
          ),
          ...(recent?.distanceNm != null
            ? { distanceNm: Math.max(0, Math.round(recent.distanceNm)) }
            : {}),
        }
      : {
          status: DatabaseFlightPlanStatus.CANCELLED,
          cancelledAt: endedAt,
          completedAt: null,
          divertedAt: null,
        },
  });
}

async function createFiledPlan(
  transaction: Prisma.TransactionClient,
  userId: string,
  input: FlightPlanInput,
  now: Date,
): Promise<FlightPlan> {
  const draft = await transaction.flightPlan.findFirst({
    where: { userId, status: DatabaseFlightPlanStatus.DRAFT },
    select: { id: true },
  });
  const data = {
    ...planData(input),
    status: DatabaseFlightPlanStatus.FILED,
    filedAt: now,
    reference: await nextReference(now, transaction),
  };
  return draft
    ? transaction.flightPlan.update({ where: { id: draft.id }, data })
    : transaction.flightPlan.create({ data: { ...data, userId } });
}

export async function filePlan(
  auth: AuthenticatedRequest,
  input: FlightPlanInput,
  ip: string,
): Promise<FlightPlanDto> {
  const database = getDatabase();
  const result = await database.$transaction(async (transaction) => {
    await transaction.$queryRaw<
      Array<{ id: string }>
    >`SELECT id FROM "User" WHERE id = ${auth.user.id} FOR UPDATE`;

    const existing = await transaction.flightPlan.findFirst({
      where: { userId: auth.user.id, status: DatabaseFlightPlanStatus.FILED },
    });
    if (existing) {
      if (await activeSessionForUser(auth.user.id))
        throw new HttpProblem(
          409,
          "Flight in progress",
          "Disconnect from AVL Network before replacing the active flight plan.",
          undefined,
          undefined,
          { code: "FLIGHT_PLAN_IN_PROGRESS" },
        );
      if (existing.departedAt) {
        const archived = await archiveStartedPlan(transaction, existing);
        const plan = await createFiledPlan(
          transaction,
          auth.user.id,
          input,
          new Date(),
        );
        await writeAudit(
          {
            event: "FLIGHT_PLAN_ARCHIVED_FOR_REPLACEMENT",
            outcome: "SUCCESS",
            userId: auth.user.id,
            sessionId: auth.session.id,
            ip,
            metadata: {
              previousFlightPlanId: archived.id,
              previousReference: archived.reference ?? "",
              previousStatus: archived.status,
              nextFlightPlanId: plan.id,
              nextReference: plan.reference ?? "",
            },
          },
          transaction,
        );
        return toFlightPlanDto(plan);
      }
      const replacement = {
        ...planData(input),
        status: DatabaseFlightPlanStatus.FILED,
        // Replacing a pre-flight plan keeps the original filing identity and
        // filing time. The mutation is represented by updatedAt and the audit
        // event, not as a second filed flight.
        filedAt: existing.filedAt ?? new Date(),
        cancelledAt: null,
        completedAt: null,
        departedAt: null,
        arrivedAt: null,
        divertedAt: null,
        durationMinutes: null,
        distanceNm: null,
      };
      await transaction.networkSessionRecord.deleteMany({
        where: { flightPlanId: existing.id },
      });
      const plan = await transaction.flightPlan.update({
        where: { id: existing.id },
        data: replacement,
      });
      await transaction.flightPlan.deleteMany({
        where: {
          userId: auth.user.id,
          status: DatabaseFlightPlanStatus.DRAFT,
        },
      });
      await writeAudit(
        {
          event: "FLIGHT_PLAN_REPLACED",
          outcome: "SUCCESS",
          userId: auth.user.id,
          sessionId: auth.session.id,
          ip,
          metadata: {
            flightPlanId: plan.id,
            reference: plan.reference ?? "",
            previous: {
              callsign: existing.callsign,
              aircraftIcao: existing.aircraftIcao,
              departure: existing.departure,
              destination: existing.destination,
            },
            next: {
              callsign: plan.callsign,
              aircraftIcao: plan.aircraftIcao,
              departure: plan.departure,
              destination: plan.destination,
            },
          },
        },
        transaction,
      );
      return toFlightPlanDto(plan);
    }

    const plan = await createFiledPlan(
      transaction,
      auth.user.id,
      input,
      new Date(),
    );
    await writeAudit(
      {
        event: "FLIGHT_PLAN_FILED",
        outcome: "SUCCESS",
        userId: auth.user.id,
        sessionId: auth.session.id,
        ip,
        metadata: { flightPlanId: plan.id },
      },
      transaction,
    );
    return toFlightPlanDto(plan);
  });
  await invalidateActiveFlightPlanCache(auth.user.id);
  return result;
}

export async function deleteActivePlan(
  auth: AuthenticatedRequest,
  id: string,
  ip: string,
): Promise<void> {
  if (await activeSessionForUser(auth.user.id)) {
    throw new HttpProblem(
      409,
      "Flight in progress",
      "Disconnect from AVL Network before deleting the active flight plan.",
      undefined,
      undefined,
      { code: "FLIGHT_PLAN_IN_PROGRESS" },
    );
  }

  const database = getDatabase();
  await database.$transaction(async (transaction) => {
    await transaction.$queryRaw<
      Array<{ id: string }>
    >`SELECT id FROM "User" WHERE id = ${auth.user.id} FOR UPDATE`;
    const plan = await transaction.flightPlan.findFirst({
      where: {
        id,
        userId: auth.user.id,
        status: DatabaseFlightPlanStatus.FILED,
      },
    });
    if (!plan) {
      throw new HttpProblem(
        404,
        "Flight plan not found",
        "The active FILED flight plan is no longer available.",
      );
    }

    await transaction.networkSessionRecord.deleteMany({
      where: { flightPlanId: plan.id },
    });
    await transaction.flightPlan.delete({ where: { id: plan.id } });
    await writeAudit(
      {
        event: "FLIGHT_PLAN_DELETED",
        outcome: "SUCCESS",
        userId: auth.user.id,
        sessionId: auth.session.id,
        ip,
        metadata: {
          flightPlanId: plan.id,
          reference: plan.reference ?? "",
        },
      },
      transaction,
    );
  });
  await invalidateActiveFlightPlanCache(auth.user.id);
}

export async function getPlan(
  auth: AuthenticatedRequest,
  id: string,
): Promise<FlightPlanDto> {
  const plan = await getDatabase().flightPlan.findFirst({
    where: {
      id,
      userId: auth.user.id,
      status: { not: DatabaseFlightPlanStatus.DRAFT },
    },
  });
  if (!plan)
    throw new HttpProblem(
      404,
      "Flight plan not found",
      "The requested flight plan is not available for this pilot.",
    );
  return toFlightPlanDto(plan);
}

export async function getActivePlan(
  auth: AuthenticatedRequest,
): Promise<FlightPlanDto | null> {
  const plan = await getDatabase().flightPlan.findFirst({
    where: { userId: auth.user.id, status: DatabaseFlightPlanStatus.FILED },
  });
  return plan ? toFlightPlanDto(plan) : null;
}

export async function updateActivePlan(
  auth: AuthenticatedRequest,
  id: string,
  input: FlightPlanInput,
  ip: string,
): Promise<FlightPlanDto> {
  if (await activeSessionForUser(auth.user.id)) {
    throw new HttpProblem(
      409,
      "Flight in progress",
      "Disconnect from AVL Network before updating the active flight plan.",
    );
  }
  const database = getDatabase();
  const current = await database.flightPlan.findFirst({
    where: { id, userId: auth.user.id, status: DatabaseFlightPlanStatus.FILED },
  });
  if (!current)
    throw new HttpProblem(
      409,
      "Flight plan unavailable",
      "Only the active FILED flight plan can be updated.",
    );
  const data = { ...planData(input), status: DatabaseFlightPlanStatus.FILED };
  const updated = await database.flightPlan.update({ where: { id }, data });
  await writeAudit({
    event: "FLIGHT_PLAN_UPDATED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
    metadata: { flightPlanId: id },
  });
  await invalidateActiveFlightPlanCache(auth.user.id);
  return toFlightPlanDto(updated);
}

export async function changePlanStatus(
  auth: AuthenticatedRequest,
  id: string,
  status: "CANCELLED" | "COMPLETED",
  ip: string,
): Promise<FlightPlanDto> {
  if (await activeSessionForUser(auth.user.id)) {
    throw new HttpProblem(
      409,
      "Flight in progress",
      "Disconnect from AVL Network before changing the active flight plan.",
    );
  }
  const database = getDatabase();
  const plan = await database.flightPlan.findFirst({
    where: { id, userId: auth.user.id, status: DatabaseFlightPlanStatus.FILED },
  });
  if (!plan)
    throw new HttpProblem(
      409,
      "Flight plan unavailable",
      "Only the active FILED flight plan can be changed.",
    );
  const now = new Date();
  const recent =
    status === "COMPLETED"
      ? await database.networkSessionRecord.findFirst({
          where: { flightPlanId: id },
          orderBy: { endedAt: "desc" },
        })
      : null;
  const updated = await database.flightPlan.update({
    where: { id },
    data:
      status === "CANCELLED"
        ? { status: DatabaseFlightPlanStatus.CANCELLED, cancelledAt: now }
        : {
            status: DatabaseFlightPlanStatus.COMPLETED,
            completedAt: now,
            arrivedAt: recent?.endedAt ?? now,
            departedAt: recent?.startedAt ?? plan.filedAt,
            durationMinutes: recent
              ? Math.max(0, Math.round(recent.durationSeconds / 60))
              : null,
            distanceNm: recent
              ? Math.max(0, Math.round(recent.distanceNm))
              : null,
          },
  });
  await writeAudit({
    event: `FLIGHT_PLAN_${status}`,
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
    metadata: { flightPlanId: id },
  });
  await invalidateActiveFlightPlanCache(auth.user.id);
  return toFlightPlanDto(updated);
}

function toFlightDto(plan: FlightPlan): FlightDto {
  return {
    id: plan.id,
    flightPlanReference: plan.reference ?? "DRAFT",
    userId: plan.userId,
    callsign: plan.callsign,
    aircraftIcao: plan.aircraftIcao,
    airlineIcao: plan.airlineIcao,
    registration: plan.registration,
    departure: plan.departure,
    destination: plan.destination,
    alternate: plan.alternate,
    cruiseAltitudeFt: plan.cruiseAltitudeFt ?? 0,
    cruiseSpeedKts: plan.cruiseSpeedKts ?? 0,
    route: plan.route,
    remarks: plan.remarks,
    status: plan.status.toLowerCase() as FlightDto["status"],
    filedAtUtc: (plan.filedAt ?? plan.createdAt).toISOString(),
    departedAtUtc: plan.departedAt?.toISOString() ?? null,
    arrivedAtUtc: plan.arrivedAt?.toISOString() ?? null,
    durationMinutes: plan.durationMinutes,
    distanceNm: plan.distanceNm,
  };
}

export async function getFlightHistory(
  auth: AuthenticatedRequest,
  query: FlightHistoryQuery,
): Promise<PagedResult<FlightDto>> {
  const where: Prisma.FlightPlanWhereInput = {
    userId: auth.user.id,
    status: { not: DatabaseFlightPlanStatus.DRAFT },
    ...(query.statuses?.length
      ? {
          status: {
            in: query.statuses.map(
              (value) => value.toUpperCase() as DatabaseFlightPlanStatus,
            ),
          },
        }
      : {}),
    ...(query.aircraftIcao
      ? { aircraftIcao: query.aircraftIcao.toUpperCase() }
      : {}),
    ...(query.search
      ? {
          OR: [
            "callsign",
            "aircraftIcao",
            "departure",
            "destination",
            "reference",
          ].map((field) => ({
            [field]: { contains: query.search, mode: "insensitive" },
          })),
        }
      : {}),
    ...(query.dateFrom || query.dateTo
      ? {
          filedAt: {
            ...(query.dateFrom
              ? { gte: new Date(`${query.dateFrom}T00:00:00.000Z`) }
              : {}),
            ...(query.dateTo
              ? { lte: new Date(`${query.dateTo}T23:59:59.999Z`) }
              : {}),
          },
        }
      : {}),
  };
  const page = Math.max(1, query.page);
  const pageSize = Math.min(100, Math.max(1, query.pageSize));
  const orderField =
    {
      filedAt: "filedAt",
      callsign: "callsign",
      departure: "departure",
      destination: "destination",
      aircraft: "aircraftIcao",
      duration: "durationMinutes",
      distance: "distanceNm",
      status: "status",
    }[query.sortBy ?? "filedAt"] ?? "filedAt";
  const orderBy = {
    [orderField]: query.sortDirection === "asc" ? "asc" : "desc",
  } as Prisma.FlightPlanOrderByWithRelationInput;
  const [items, totalCount] = await getDatabase().$transaction([
    getDatabase().flightPlan.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getDatabase().flightPlan.count({ where }),
  ]);
  const totalPages = Math.ceil(totalCount / pageSize);
  return {
    items: items.map(toFlightDto),
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}

export async function getFlight(
  auth: AuthenticatedRequest,
  id: string,
): Promise<FlightDto> {
  const plan = await getDatabase().flightPlan.findFirst({
    where: {
      id,
      userId: auth.user.id,
      status: { not: DatabaseFlightPlanStatus.DRAFT },
    },
  });
  if (!plan)
    throw new HttpProblem(
      404,
      "Flight not found",
      "The requested flight is not available.",
    );
  return toFlightDto(plan);
}

export async function getFlightSummary(
  auth: AuthenticatedRequest,
): Promise<FlightHistorySummaryDto> {
  const plans = await getDatabase().flightPlan.findMany({
    where: {
      userId: auth.user.id,
      status: { not: DatabaseFlightPlanStatus.DRAFT },
    },
  });
  const completed = plans.filter(
    (plan) => plan.status === DatabaseFlightPlanStatus.COMPLETED,
  );
  const minutes = completed.reduce(
    (sum, plan) => sum + (plan.durationMinutes ?? 0),
    0,
  );
  return {
    totalFlights: plans.length,
    completedFlights: completed.length,
    divertedFlights: plans.filter(
      (plan) => plan.status === DatabaseFlightPlanStatus.DIVERTED,
    ).length,
    cancelledFlights: plans.filter(
      (plan) => plan.status === DatabaseFlightPlanStatus.CANCELLED,
    ).length,
    filedFlights: plans.filter(
      (plan) => plan.status === DatabaseFlightPlanStatus.FILED,
    ).length,
    totalHours: Math.round((minutes / 60) * 10) / 10,
    totalDistanceNm: completed.reduce(
      (sum, plan) => sum + (plan.distanceNm ?? 0),
      0,
    ),
    completionRate: plans.length
      ? Math.round((completed.length / plans.length) * 1000) / 10
      : 0,
  };
}

export async function getPilotStatistics(
  auth: AuthenticatedRequest,
): Promise<PilotStatisticsDto> {
  return getPilotStatisticsForUserId(auth.user.id);
}

export async function getPilotStatisticsForUserId(
  userId: string,
): Promise<PilotStatisticsDto> {
  const [plans, recordedSessions] = await Promise.all([
    getDatabase().flightPlan.findMany({
      where: {
        userId,
        status: { not: DatabaseFlightPlanStatus.DRAFT },
      },
    }),
    getDatabase().networkSessionRecord.findMany({
      where: {
        userId,
        flightPlan: { status: DatabaseFlightPlanStatus.COMPLETED },
      },
      orderBy: { endedAt: "desc" },
      select: {
        flightPlanId: true,
        actualAircraftIcao: true,
        aircraftIcao: true,
        airlineIcao: true,
      },
    }),
  ]);
  const completed = plans.filter(
    (plan) => plan.status === DatabaseFlightPlanStatus.COMPLETED,
  );
  const totalMinutes = completed.reduce(
    (sum, plan) => sum + (plan.durationMinutes ?? 0),
    0,
  );
  const totalDistance = completed.reduce(
    (sum, plan) => sum + (plan.distanceNm ?? 0),
    0,
  );
  const now = new Date();
  const monthlyActivity = Array.from({ length: 6 }, (_unused, index) => {
    const month = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - index), 1),
    );
    const nextMonth = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1),
    );
    const items = completed.filter((plan) => {
      const date = plan.completedAt ?? plan.arrivedAt ?? plan.filedAt;
      return date && date >= month && date < nextMonth;
    });
    const minutes = items.reduce(
      (sum, plan) => sum + (plan.durationMinutes ?? 0),
      0,
    );
    return {
      month: month.toISOString().slice(0, 7),
      label: month.toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      }),
      flights: items.length,
      hours: Math.round((minutes / 60) * 10) / 10,
      distanceNm: items.reduce((sum, plan) => sum + (plan.distanceNm ?? 0), 0),
    };
  });
  const ranked = (values: string[]) => {
    const counts = new Map<string, number>();
    for (const rawValue of values) {
      const value = rawValue.trim().toUpperCase();
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const sorted = [...counts].sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
    );
    const visible = sorted.slice(0, 5);
    const other = sorted.slice(5).reduce((sum, item) => sum + item[1], 0);
    if (other) visible.push(["Other", other]);
    const total = visible.reduce((sum, item) => sum + item[1], 0);
    return visible.map(([codeValue, flights]) => ({
      code: codeValue,
      label: codeValue,
      flights,
      percentage: total ? Math.round((flights / total) * 1000) / 10 : 0,
    }));
  };
  const latestSessionByPlan = new Map(
    recordedSessions.map((session) => [session.flightPlanId, session]),
  );
  return {
    totalFlights: plans.length,
    completedFlights: completed.length,
    totalHours: Math.round((totalMinutes / 60) * 10) / 10,
    totalDistanceNm: totalDistance,
    completionRate: plans.length
      ? Math.round((completed.length / plans.length) * 1000) / 10
      : 0,
    averageFlightMinutes: completed.length
      ? Math.round(totalMinutes / completed.length)
      : 0,
    longestFlightNm: completed.reduce(
      (max, plan) => Math.max(max, plan.distanceNm ?? 0),
      0,
    ),
    monthlyActivity,
    favoriteAircraft: ranked(
      completed.map((plan) => {
        const session = latestSessionByPlan.get(plan.id);
        return (
          session?.actualAircraftIcao ??
          session?.aircraftIcao ??
          plan.aircraftIcao
        );
      }),
    ),
    favoriteAirlines: ranked(
      completed.flatMap((plan) => {
        const airline =
          latestSessionByPlan.get(plan.id)?.airlineIcao ?? plan.airlineIcao;
        return airline ? [airline] : [];
      }),
    ),
    favoriteAirports: ranked(
      completed.flatMap((plan) => [plan.departure, plan.destination]),
    ),
    updatedAtUtc: new Date().toISOString(),
  };
}

export async function getNetworkStatistics(): Promise<NetworkStatisticsDto> {
  const [registeredPilots, completed] = await Promise.all([
    getDatabase().user.count({
      where: { status: AccountStatus.ACTIVE, deletedAt: null },
    }),
    getDatabase().flightPlan.findMany({
      where: { status: DatabaseFlightPlanStatus.COMPLETED },
      select: { durationMinutes: true, distanceNm: true },
    }),
  ]);
  return {
    registeredPilots,
    flightsCompleted: completed.length,
    flightHours: Math.round(
      completed.reduce((sum, plan) => sum + (plan.durationMinutes ?? 0), 0) /
        60,
    ),
    distanceNm: completed.reduce(
      (sum, plan) => sum + (plan.distanceNm ?? 0),
      0,
    ),
    supportedSimulators: 2,
    updatedAtUtc: new Date().toISOString(),
  };
}
