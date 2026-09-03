import "server-only";

import { z } from "zod";

import type {
  SimBriefFlightPlanFieldsDto,
  SimBriefIdentifierType,
  SimBriefImportResultDto,
} from "@/contracts";

import type { AuthenticatedRequest } from "./auth";
import { writeAudit } from "./audit";
import { getDatabase } from "./db";
import { HttpProblem } from "./http";
import { enforceRateLimit } from "./rate-limit";

const SIMBRIEF_ENDPOINT = "https://www.simbrief.com/api/xml.fetcher.php";
const FIFTEEN_MINUTES = 15 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 12_000;
const MAX_UPSTREAM_BYTES = 10 * 1024 * 1024;

const advancedIcaoKeys = [
  "PBN",
  "NAV",
  "COM",
  "DAT",
  "SUR",
  "DEP",
  "DEST",
  "DOF",
  "REG",
  "EET",
  "SEL",
  "TYP",
  "CODE",
  "DLE",
  "OPR",
  "ORGN",
  "PER",
  "ALTN",
  "RALT",
  "TALT",
  "RIF",
  "RMK",
] as const;

const supportedFields = [
  "callsign",
  "flightNumber",
  "airlineIcao",
  "aircraftIcao",
  "registration",
  "departure",
  "destination",
  "alternate",
  "secondaryAlternate",
  "cruiseAltitudeFt",
  "cruiseSpeedKts",
  "route",
  "eobtUtc",
  "estimatedEnrouteTime",
  "fuelEndurance",
  "personsOnBoard",
  "equipmentCode",
  "surveillanceCapability",
  "wakeCategory",
  "flightRules",
  "typeOfFlight",
  "numberOfAircraft",
  "navigationCapabilities",
  "performanceCategory",
  "dataLinkCapability",
  "adsbCapability",
  "selcal",
  "modeSAddress",
  "pbnCode",
  "sid",
  "star",
  "departureRunway",
  "arrivalRunway",
  "approach",
  "routeRemarks",
  "remarks",
  "advancedIcao",
] as const;

export const simBriefImportRequestSchema = z
  .object({
    identifier: z
      .string()
      .transform((value) => value.trim())
      .pipe(
        z
          .string()
          .min(1, "Enter a Navigraph Alias or SimBrief Pilot ID.")
          .max(64, "Keep the SimBrief identifier under 64 characters.")
          .refine(
            (value) => !/[\u0000-\u001f\u007f]/.test(value),
            "The SimBrief identifier contains unsupported characters.",
          ),
      ),
  })
  .strict();

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function pathValue(root: unknown, path: string): unknown {
  let value = root;
  for (const segment of path.split(".")) {
    if (/^\d+$/.test(segment)) {
      if (!Array.isArray(value)) return undefined;
      value = value[Number(segment)];
      continue;
    }
    const current = record(value);
    if (!current) return undefined;
    value = current[segment];
  }
  return value;
}

function firstString(root: unknown, ...paths: string[]): string | undefined {
  for (const path of paths) {
    const value = pathValue(root, path);
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value))
      return String(value);
  }
  return undefined;
}

function firstNumber(root: unknown, ...paths: string[]): number | undefined {
  const value = firstString(root, ...paths);
  if (value === undefined || !/^-?\d+(?:\.\d+)?$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function code(value: string | undefined): string | undefined {
  return value?.trim().toLocaleUpperCase("en-US") || undefined;
}

function secondsToHhmm(value: number | undefined): string | undefined {
  if (value === undefined || value < 0) return undefined;
  const totalMinutes = Math.round(value / 60);
  return `${Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, "0")}${(totalMinutes % 60).toString().padStart(2, "0")}`;
}

function timestampToUtc(value: number | undefined): string | undefined {
  if (value === undefined) return undefined;
  const date = new Date(value * 1000);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.getUTCHours().toString().padStart(2, "0")}${date.getUTCMinutes().toString().padStart(2, "0")}`;
}

function timestampToIso(value: number | undefined): string | null {
  if (value === undefined) return null;
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function normalizeSimBriefIdentifier(identifier: string): {
  identifier: string;
  type: SimBriefIdentifierType;
} {
  const parsed = simBriefImportRequestSchema.safeParse({ identifier });
  if (!parsed.success) {
    throw new HttpProblem(
      400,
      "Invalid SimBrief identifier",
      parsed.error.issues[0]?.message ?? "Enter a valid SimBrief identifier.",
      { identifier: parsed.error.issues.map((issue) => issue.message) },
    );
  }
  return {
    identifier: parsed.data.identifier,
    type: /^\d{1,7}$/.test(parsed.data.identifier) ? "pilotId" : "alias",
  };
}

function parseField18(
  ...sources: Array<string | undefined>
): Record<string, string> {
  const result: Record<string, string> = {};
  const keys = advancedIcaoKeys.join("|");
  const expression = new RegExp(
    `(?:^|\\s)(?:${keys})\\/.*?(?=\\s(?:${keys})\\/|$)`,
    "gi",
  );
  for (const source of sources) {
    for (const match of source?.match(expression) ?? []) {
      const separator = match.indexOf("/");
      const key = match.slice(0, separator).trim().toUpperCase();
      const value = match
        .slice(separator + 1)
        .trim()
        .replace(/\)+$/, "");
      if (
        advancedIcaoKeys.includes(key as (typeof advancedIcaoKeys)[number]) &&
        value
      ) {
        result[key] = value.slice(0, 500);
      }
    }
  }
  return result;
}

export function mapSimBriefJson(
  payload: unknown,
  normalizedIdentifier: string,
  identifierType: SimBriefIdentifierType,
  now = new Date(),
): SimBriefImportResultDto {
  if (!record(payload)) {
    throw new HttpProblem(
      502,
      "Invalid SimBrief response",
      "SimBrief returned an unexpected flight-plan response.",
    );
  }

  const values: SimBriefFlightPlanFieldsDto = {};
  const warnings: string[] = [];
  const assignCode = <K extends keyof SimBriefFlightPlanFieldsDto>(
    key: K,
    value: string | undefined,
    pattern: RegExp,
    label: string,
  ) => {
    const normalized = code(value);
    if (!normalized) return;
    if (!pattern.test(normalized)) {
      warnings.push(
        `${label} was not imported because its value is not supported by AVL Network.`,
      );
      return;
    }
    (values as Record<string, unknown>)[key] = normalized;
  };
  const assignText = <K extends keyof SimBriefFlightPlanFieldsDto>(
    key: K,
    value: string | undefined,
    maximum: number,
    label: string,
  ) => {
    const normalized = value?.trim();
    if (!normalized) return;
    if (normalized.length > maximum) {
      warnings.push(`${label} was shortened to fit the AVL Network form.`);
    }
    (values as Record<string, unknown>)[key] = normalized.slice(0, maximum);
  };
  const assignInteger = <K extends keyof SimBriefFlightPlanFieldsDto>(
    key: K,
    value: number | undefined,
    minimum: number,
    maximum: number,
    label: string,
  ) => {
    if (value === undefined) return;
    const normalized = Math.trunc(value);
    if (normalized < minimum || normalized > maximum) {
      warnings.push(
        `${label} was not imported because it is outside the supported range.`,
      );
      return;
    }
    (values as Record<string, unknown>)[key] = normalized;
  };

  const airline = firstString(
    payload,
    "general.icao_airline",
    "general.airline_icao",
  );
  const flightNumber = firstString(
    payload,
    "general.flight_number",
    "general.fltnum",
  );
  assignCode(
    "callsign",
    firstString(payload, "atc.callsign", "general.callsign") ??
      (airline && flightNumber ? `${airline}${flightNumber}` : undefined),
    /^[A-Z0-9]{2,10}$/,
    "Callsign",
  );
  assignCode("flightNumber", flightNumber, /^[A-Z0-9]{1,8}$/, "Flight number");
  assignCode("airlineIcao", airline, /^[A-Z]{3}$/, "Airline ICAO");
  assignCode(
    "aircraftIcao",
    firstString(payload, "aircraft.icaocode", "aircraft.icao_code"),
    /^[A-Z0-9]{2,4}$/,
    "Aircraft ICAO",
  );
  assignCode(
    "registration",
    firstString(payload, "aircraft.reg", "aircraft.registration"),
    /^[A-Z0-9-]{2,12}$/,
    "Registration",
  );
  assignCode(
    "departure",
    firstString(payload, "origin.icao_code", "origin.icao"),
    /^[A-Z]{4}$/,
    "Departure",
  );
  assignCode(
    "destination",
    firstString(payload, "destination.icao_code", "destination.icao"),
    /^[A-Z]{4}$/,
    "Destination",
  );
  assignCode(
    "alternate",
    firstString(
      payload,
      "alternate.icao_code",
      "alternates.0.icao_code",
      "alternate.0.icao_code",
    ),
    /^[A-Z]{4}$/,
    "Alternate",
  );
  assignCode(
    "secondaryAlternate",
    firstString(payload, "alternates.1.icao_code", "alternate.1.icao_code"),
    /^[A-Z]{4}$/,
    "Second alternate",
  );
  assignInteger(
    "cruiseAltitudeFt",
    firstNumber(
      payload,
      "general.initial_altitude",
      "general.cruise_altitude",
      "params.cruise_altitude",
    ),
    1_000,
    60_000,
    "Cruise altitude",
  );
  assignInteger(
    "cruiseSpeedKts",
    firstNumber(payload, "aircraft.cruise_tas", "general.cruise_tas"),
    50,
    700,
    "Cruise speed",
  );
  assignText(
    "route",
    code(firstString(payload, "general.route", "atc.route"))?.replaceAll(
      /\s+/g,
      " ",
    ),
    700,
    "Route",
  );

  const scheduledOut = firstNumber(payload, "times.sched_out", "times.est_out");
  const eobt = timestampToUtc(scheduledOut);
  if (eobt) values.eobtUtc = eobt;
  const enroute = secondsToHhmm(
    firstNumber(payload, "times.est_time_enroute", "times.sched_time_enroute"),
  );
  if (enroute) values.estimatedEnrouteTime = enroute;
  const endurance = secondsToHhmm(firstNumber(payload, "times.endurance"));
  if (endurance) values.fuelEndurance = endurance;

  const passengers = firstNumber(
    payload,
    "weights.pax_count_actual",
    "weights.pax_count",
    "general.passengers",
  );
  const pilots = firstNumber(payload, "crew.pilots", "crew.pilot_count");
  const cabinCrew = firstNumber(payload, "crew.cabin", "crew.cabin_count");
  if (passengers !== undefined) {
    assignInteger(
      "personsOnBoard",
      passengers + (pilots ?? 0) + (cabinCrew ?? 0),
      1,
      999,
      "Persons on board",
    );
    if (pilots === undefined && cabinCrew === undefined) {
      warnings.push(
        "Crew count was unavailable; persons on board reflects passengers only.",
      );
    }
  }

  assignCode(
    "equipmentCode",
    firstString(payload, "aircraft.equip", "aircraft.equipment"),
    /^[A-Z0-9]{1,30}$/,
    "Equipment code",
  );
  assignCode(
    "surveillanceCapability",
    firstString(payload, "aircraft.transponder", "aircraft.surveillance"),
    /^[A-Z0-9]{1,30}$/,
    "Surveillance capability",
  );
  const wake = code(
    firstString(payload, "aircraft.cat", "aircraft.wake_category"),
  );
  if (wake && ["L", "M", "H", "J"].includes(wake))
    values.wakeCategory = wake as NonNullable<
      SimBriefFlightPlanFieldsDto["wakeCategory"]
    >;
  const rules =
    code(firstString(payload, "general.flight_rules", "atc.flight_rules")) ??
    "I";
  if (["I", "V", "Y", "Z"].includes(rules))
    values.flightRules = rules as NonNullable<
      SimBriefFlightPlanFieldsDto["flightRules"]
    >;
  const flightType = code(
    firstString(payload, "general.flight_type", "atc.flight_type"),
  );
  if (flightType && ["S", "N", "G", "M", "X"].includes(flightType))
    values.typeOfFlight = flightType as NonNullable<
      SimBriefFlightPlanFieldsDto["typeOfFlight"]
    >;
  values.numberOfAircraft = 1;

  const pbn = code(firstString(payload, "aircraft.pbn"))?.replace(/^PBN\//, "");
  assignText("pbnCode", pbn, 120, "PBN code");
  assignText(
    "navigationCapabilities",
    firstString(payload, "aircraft.nav", "atc.navigation_capabilities"),
    120,
    "Navigation capabilities",
  );
  assignCode(
    "performanceCategory",
    firstString(payload, "aircraft.per"),
    /^[A-Z]$/,
    "Performance category",
  );
  assignText(
    "dataLinkCapability",
    firstString(payload, "aircraft.dat"),
    120,
    "Data-link capability",
  );
  assignText(
    "adsbCapability",
    firstString(payload, "aircraft.adsb"),
    120,
    "ADS-B capability",
  );
  assignCode(
    "selcal",
    firstString(payload, "aircraft.selcal"),
    /^[A-Z]{4}$/,
    "SELCAL",
  );
  assignCode(
    "modeSAddress",
    firstString(payload, "aircraft.hexcode", "aircraft.hex_code"),
    /^[A-F0-9]{6}$/,
    "Mode S address",
  );
  assignCode(
    "sid",
    firstString(payload, "general.sid_ident", "origin.sid"),
    /^[A-Z0-9]{1,12}$/,
    "SID",
  );
  assignCode(
    "star",
    firstString(payload, "general.star_ident", "destination.star"),
    /^[A-Z0-9]{1,12}$/,
    "STAR",
  );
  assignCode(
    "departureRunway",
    firstString(payload, "origin.plan_rwy", "origin.runway"),
    /^[A-Z0-9]{1,4}$/,
    "Departure runway",
  );
  assignCode(
    "arrivalRunway",
    firstString(payload, "destination.plan_rwy", "destination.runway"),
    /^[A-Z0-9]{1,4}$/,
    "Arrival runway",
  );
  assignText(
    "approach",
    firstString(payload, "destination.plan_approach", "general.approach"),
    120,
    "Approach",
  );
  assignText(
    "routeRemarks",
    firstString(payload, "general.route_ifps", "atc.route_remarks"),
    500,
    "Route remarks",
  );
  assignText(
    "remarks",
    firstString(payload, "general.dx_rmk", "atc.remarks"),
    500,
    "Remarks",
  );

  const field18 = parseField18(
    firstString(payload, "atc.flightplan_text"),
    firstString(payload, "aircraft.extrarmk"),
    firstString(payload, "general.dx_rmk"),
  );
  const directAdvanced: Record<string, string | undefined> = {
    PBN: pbn,
    DEP: code(firstString(payload, "origin.icao_code")),
    DEST: code(firstString(payload, "destination.icao_code")),
    REG: code(firstString(payload, "aircraft.reg"))?.replaceAll("-", ""),
    SEL: code(firstString(payload, "aircraft.selcal")),
    TYP: code(firstString(payload, "aircraft.icaocode")),
    CODE: code(firstString(payload, "aircraft.hexcode", "aircraft.hex_code")),
    PER: code(firstString(payload, "aircraft.per")),
    ALTN: code(
      firstString(payload, "alternate.icao_code", "alternates.0.icao_code"),
    ),
  };
  const scheduledDate =
    scheduledOut === undefined ? null : new Date(scheduledOut * 1000);
  if (scheduledDate && !Number.isNaN(scheduledDate.getTime())) {
    directAdvanced.DOF = scheduledDate
      .toISOString()
      .slice(2, 10)
      .replaceAll("-", "");
  }
  const advancedIcao = { ...field18 };
  for (const [key, value] of Object.entries(directAdvanced)) {
    if (value) advancedIcao[key] = value.slice(0, 500);
  }
  if (Object.keys(advancedIcao).length) values.advancedIcao = advancedIcao;

  const importedFields = Object.keys(values);
  if (
    !importedFields.some(
      (field) => field !== "flightRules" && field !== "numberOfAircraft",
    )
  ) {
    throw new HttpProblem(
      502,
      "Invalid SimBrief response",
      "SimBrief returned a response without a usable flight plan.",
    );
  }

  return {
    identifier: normalizedIdentifier,
    identifierType,
    importedAtUtc: now.toISOString(),
    ofpGeneratedAtUtc: timestampToIso(
      firstNumber(
        payload,
        "params.time_generated",
        "general.time_generated",
        "fetch.time",
      ),
    ),
    values,
    importedFields,
    unavailableFields: supportedFields.filter(
      (field) => !importedFields.includes(field),
    ),
    warnings,
  };
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_UPSTREAM_BYTES) {
    throw new HttpProblem(
      502,
      "SimBrief response too large",
      "SimBrief returned more flight-plan data than AVL Network can safely process.",
    );
  }
  const reader = response.body?.getReader();
  if (!reader) return response.json();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_UPSTREAM_BYTES) {
      await reader.cancel();
      throw new HttpProblem(
        502,
        "SimBrief response too large",
        "SimBrief returned more flight-plan data than AVL Network can safely process.",
      );
    }
    chunks.push(value);
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw new HttpProblem(
      502,
      "Invalid SimBrief response",
      "SimBrief returned an unreadable flight-plan response.",
    );
  }
}

async function fetchUpstream(
  identifier: string,
  type: SimBriefIdentifierType,
  fetcher: typeof fetch,
): Promise<unknown> {
  const url = new URL(SIMBRIEF_ENDPOINT);
  url.searchParams.set(type === "pilotId" ? "userid" : "username", identifier);
  url.searchParams.set("json", "v2");
  let response: Response;
  try {
    response = await fetcher(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new HttpProblem(
        504,
        "SimBrief request timed out",
        "SimBrief did not respond in time. Try refreshing again.",
      );
    }
    throw new HttpProblem(
      502,
      "SimBrief unavailable",
      "AVL Network could not reach SimBrief. Try again shortly.",
    );
  }
  if (response.status === 400 || response.status === 404) {
    throw new HttpProblem(
      404,
      "SimBrief flight plan not found",
      "No generated SimBrief flight plan was found for this identifier.",
    );
  }
  if (response.status === 429) {
    throw new HttpProblem(
      429,
      "SimBrief request limit reached",
      "Wait before requesting another SimBrief flight plan.",
      undefined,
      { "Retry-After": response.headers.get("retry-after") ?? "60" },
    );
  }
  if (!response.ok) {
    throw new HttpProblem(
      502,
      "SimBrief unavailable",
      "SimBrief could not provide the latest flight plan. Try again shortly.",
    );
  }
  return readJsonResponse(response);
}

export async function importLatestSimBriefPlan(
  auth: AuthenticatedRequest,
  identifierInput: string,
  ip: string,
  fetcher: typeof fetch = fetch,
): Promise<SimBriefImportResultDto> {
  const normalized = normalizeSimBriefIdentifier(identifierInput);
  const rateOptions = {
    event: "SIMBRIEF_RATE_LIMITED",
    title: "Too many SimBrief requests",
    detail: "Wait before refreshing the SimBrief flight plan again.",
    userId: auth.user.id,
    sessionId: auth.session.id,
  } as const;
  await Promise.all([
    enforceRateLimit(
      "simbrief:import:user",
      auth.user.id,
      10,
      FIFTEEN_MINUTES,
      rateOptions,
    ),
    enforceRateLimit(
      "simbrief:import:ip",
      ip,
      30,
      FIFTEEN_MINUTES,
      rateOptions,
    ),
  ]);
  try {
    const payload = await fetchUpstream(
      normalized.identifier,
      normalized.type,
      fetcher,
    );
    const result = mapSimBriefJson(
      payload,
      normalized.identifier,
      normalized.type,
    );
    await getDatabase().pilotProfile.update({
      where: { userId: auth.user.id },
      data: { simBriefIdentifier: normalized.identifier },
    });
    await writeAudit({
      event: "SIMBRIEF_IMPORT_SUCCEEDED",
      outcome: "SUCCESS",
      userId: auth.user.id,
      sessionId: auth.session.id,
      ip,
      metadata: {
        identifierType: normalized.type,
        importedFieldCount: result.importedFields.length,
        warningCount: result.warnings.length,
      },
    });
    return result;
  } catch (error) {
    await writeAudit({
      event: "SIMBRIEF_IMPORT_FAILED",
      outcome: "FAILURE",
      userId: auth.user.id,
      sessionId: auth.session.id,
      ip,
      metadata: {
        identifierType: normalized.type,
        category:
          error instanceof HttpProblem ? error.title : "Unexpected failure",
      },
    });
    throw error;
  }
}

export async function forgetSimBriefIdentifier(
  auth: AuthenticatedRequest,
  ip: string,
): Promise<void> {
  await getDatabase().pilotProfile.update({
    where: { userId: auth.user.id },
    data: { simBriefIdentifier: null },
  });
  await writeAudit({
    event: "SIMBRIEF_IDENTIFIER_CLEARED",
    outcome: "SUCCESS",
    userId: auth.user.id,
    sessionId: auth.session.id,
    ip,
  });
}
