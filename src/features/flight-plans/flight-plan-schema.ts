import { z } from "zod";

import type {
  FileFlightPlanRequest,
  FlightPlanDraftDto,
  FlightPlanFieldsDto,
  SaveFlightPlanDraftRequest,
} from "@/contracts";

const advancedKeys = [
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

export type AdvancedIcaoKey = (typeof advancedKeys)[number];
export const advancedIcaoKeys: readonly AdvancedIcaoKey[] = advancedKeys;

const optionalText = z
  .string()
  .trim()
  .max(120, "Keep this field under 120 characters.");
const optionalLongText = z
  .string()
  .trim()
  .max(500, "Keep this field under 500 characters.");
const optionalCode = (message: string, pattern: RegExp) =>
  z
    .string()
    .trim()
    .refine((value) => value.length === 0 || pattern.test(value), message);
const requiredCode = (message: string, pattern: RegExp) =>
  z.string().trim().regex(pattern, message);
const integerRange = (
  label: string,
  minimum: number,
  maximum: number,
  required = true,
) =>
  z
    .string()
    .trim()
    .refine(
      (value) => !required || value.length > 0,
      `Enter ${label.toLocaleLowerCase("en-US")}.`,
    )
    .refine(
      (value) => value.length === 0 || /^\d+$/.test(value),
      `${label} must be a whole number.`,
    )
    .refine(
      (value) => {
        if (!value) return !required;
        const number = Number(value);
        return number >= minimum && number <= maximum;
      },
      `${label} must be between ${minimum.toLocaleString("en-US")} and ${maximum.toLocaleString("en-US")}.`,
    );
const duration = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || /^\d{4}$/.test(value),
      `${label} must use HHMM.`,
    );

export const flightPlanSchema = z
  .object({
    callsign: requiredCode(
      "Use 2-10 letters or numbers.",
      /^[A-Za-z0-9]{2,10}$/,
    ),
    flightNumber: optionalCode(
      "Flight number can use up to 8 letters or numbers.",
      /^[A-Za-z0-9]{1,8}$/,
    ),
    airlineIcao: optionalCode(
      "Airline ICAO must contain 3 letters.",
      /^[A-Za-z]{3}$/,
    ),
    aircraftIcao: requiredCode(
      "Enter a valid 2-4 character aircraft ICAO code.",
      /^[A-Za-z0-9]{2,4}$/,
    ),
    registration: optionalCode(
      "Enter a valid aircraft registration.",
      /^[A-Za-z0-9-]{2,12}$/,
    ),
    wakeCategory: z.enum(["L", "M", "H", "J"]),
    flightRules: z.enum(["I", "V", "Y", "Z"]),
    typeOfFlight: z.enum(["S", "N", "G", "M", "X"]),
    numberOfAircraft: integerRange("Number of aircraft", 1, 99, false),
    equipmentCode: optionalCode(
      "Use ICAO equipment capability letters and numbers.",
      /^[A-Za-z0-9]{1,30}$/,
    ),
    surveillanceCapability: optionalCode(
      "Use ICAO surveillance capability letters and numbers.",
      /^[A-Za-z0-9]{1,30}$/,
    ),
    navigationCapabilities: optionalText,
    performanceCategory: optionalCode(
      "Use a valid performance category.",
      /^[A-Za-z]{1}$/,
    ),
    dataLinkCapability: optionalText,
    adsbCapability: optionalText,
    selcal: optionalCode(
      "SELCAL must be four letters when provided.",
      /^[A-Za-z]{4}$/,
    ),
    modeSAddress: optionalCode(
      "Mode S address must be six hexadecimal characters.",
      /^[A-Fa-f0-9]{6}$/,
    ),
    pbnCode: optionalText,
    departure: requiredCode(
      "Enter a 4-letter departure ICAO code.",
      /^[A-Za-z]{4}$/,
    ),
    destination: requiredCode(
      "Enter a 4-letter destination ICAO code.",
      /^[A-Za-z]{4}$/,
    ),
    alternate: optionalCode(
      "Enter a 4-letter alternate ICAO code.",
      /^[A-Za-z]{4}$/,
    ),
    secondaryAlternate: optionalCode(
      "Enter a 4-letter secondary alternate ICAO code.",
      /^[A-Za-z]{4}$/,
    ),
    eobtUtc: duration("EOBT"),
    estimatedEnrouteTime: duration("Estimated enroute time"),
    fuelEndurance: duration("Fuel endurance"),
    personsOnBoard: integerRange("Persons on board", 1, 999, false),
    cruiseAltitudeFt: integerRange("Cruise altitude", 1_000, 60_000),
    cruiseSpeedKts: integerRange("Cruise speed", 50, 700),
    departureRunway: optionalCode(
      "Use a valid runway identifier.",
      /^[A-Za-z0-9]{1,4}$/,
    ),
    arrivalRunway: optionalCode(
      "Use a valid runway identifier.",
      /^[A-Za-z0-9]{1,4}$/,
    ),
    sid: optionalCode(
      "Use letters and numbers for SID.",
      /^[A-Za-z0-9]{1,12}$/,
    ),
    star: optionalCode(
      "Use letters and numbers for STAR.",
      /^[A-Za-z0-9]{1,12}$/,
    ),
    approach: optionalText,
    route: z
      .string()
      .trim()
      .min(3, "Enter a route containing at least 3 characters.")
      .max(700, "Route cannot exceed 700 characters."),
    routeRemarks: optionalLongText,
    remarks: optionalLongText,
    advancedIcao: z.object(
      Object.fromEntries(
        advancedKeys.map((key) => [key, optionalLongText]),
      ) as Record<AdvancedIcaoKey, z.ZodString>,
    ),
    voiceCapability: z.enum(["voice", "receive", "text"]),
    preferredLanguage: optionalText,
    simulator: z.enum(["MSFS2020", "MSFS2024", "XP11", "XP12"]),
    modelMatchingStatus: z.enum(["ready", "partial", "unavailable"]),
    networkRulesAccepted: z
      .boolean()
      .refine(Boolean, "Accept the network rules before filing."),
    pilotClientEligibility: z.enum(["eligible", "review", "unavailable"]),
  })
  .superRefine((value, context) => {
    const airports = [
      normalizeCode(value.departure),
      normalizeCode(value.destination),
    ];
    if (airports[0] && airports[0] === airports[1]) {
      context.addIssue({
        code: "custom",
        message: "Destination must differ from departure.",
        path: ["destination"],
      });
    }
    for (const field of ["alternate", "secondaryAlternate"] as const) {
      const normalized = normalizeCode(value[field]);
      if (normalized && airports.includes(normalized)) {
        context.addIssue({
          code: "custom",
          message:
            "Alternate airports must differ from departure and destination.",
          path: [field],
        });
      }
    }
  });

export type FlightPlanFormValues = z.infer<typeof flightPlanSchema>;

export function deriveWakeCategory(
  aircraftIcao: string,
): FlightPlanFormValues["wakeCategory"] {
  const icao = normalizeCode(aircraftIcao);
  if (icao === "A388" || icao === "AN225") return "J";
  if (
    /^(A3[3-5]|B7[4-8]|BLCF|DC10|IL96|MD11)$/.test(icao) ||
    /^(A33|A34|A35|B74|B76|B77|B78)/.test(icao) ||
    /^(C5M|C17|AN22|AN124)$/.test(icao)
  )
    return "H";
  if (
    /^(C1(50|52|62|72|82)|C2(06|08|10)|P46T|PC12|TBM[789]|BE(20|30|35|36|40|55|58|90))$/.test(
      icao,
    )
  )
    return "L";
  return "M";
}

export function createFlightPlanDefaults(callsign = ""): FlightPlanFormValues {
  return {
    callsign,
    flightNumber: "",
    airlineIcao: "",
    aircraftIcao: "",
    registration: "",
    wakeCategory: "M",
    flightRules: "I",
    typeOfFlight: "S",
    numberOfAircraft: "1",
    equipmentCode: "",
    surveillanceCapability: "",
    navigationCapabilities: "",
    performanceCategory: "",
    dataLinkCapability: "",
    adsbCapability: "",
    selcal: "",
    modeSAddress: "",
    pbnCode: "",
    departure: "",
    destination: "",
    alternate: "",
    secondaryAlternate: "",
    eobtUtc: "",
    estimatedEnrouteTime: "",
    fuelEndurance: "",
    personsOnBoard: "",
    cruiseAltitudeFt: "",
    cruiseSpeedKts: "",
    departureRunway: "",
    arrivalRunway: "",
    sid: "",
    star: "",
    approach: "",
    route: "",
    routeRemarks: "",
    remarks: "",
    advancedIcao: Object.fromEntries(
      advancedKeys.map((key) => [key, ""]),
    ) as Record<AdvancedIcaoKey, string>,
    voiceCapability: "voice",
    preferredLanguage: "English",
    simulator: "MSFS2024",
    modelMatchingStatus: "ready",
    networkRulesAccepted: false,
    pilotClientEligibility: "eligible",
  };
}

export function normalizeCode(value: string): string {
  return value.trim().toLocaleUpperCase("en-US");
}

const nullableCode = (value: string): string | null =>
  normalizeCode(value) || null;
const nullableText = (value: string): string | null => value.trim() || null;
const optionalNumber = (value: string): number | null =>
  value.trim() && Number.isFinite(Number(value))
    ? Math.trunc(Number(value))
    : null;

export function toDraftRequest(
  values: FlightPlanFormValues,
): SaveFlightPlanDraftRequest {
  return normalizeForRequest(values);
}

export function toFileRequest(
  values: FlightPlanFormValues,
): FileFlightPlanRequest {
  return {
    ...normalizeForRequest(values),
    cruiseAltitudeFt: Number(values.cruiseAltitudeFt),
    cruiseSpeedKts: Number(values.cruiseSpeedKts),
  };
}

function normalizeForRequest(
  values: FlightPlanFormValues,
): FlightPlanFieldsDto {
  return {
    callsign: normalizeCode(values.callsign),
    flightNumber: nullableCode(values.flightNumber),
    aircraftIcao: normalizeCode(values.aircraftIcao),
    airlineIcao: nullableCode(values.airlineIcao),
    registration: nullableCode(values.registration),
    wakeCategory: values.wakeCategory,
    flightRules: values.flightRules,
    typeOfFlight: values.typeOfFlight,
    numberOfAircraft: optionalNumber(values.numberOfAircraft),
    equipmentCode: nullableCode(values.equipmentCode),
    surveillanceCapability: nullableCode(values.surveillanceCapability),
    navigationCapabilities: nullableText(values.navigationCapabilities),
    performanceCategory: nullableCode(values.performanceCategory),
    dataLinkCapability: nullableText(values.dataLinkCapability),
    adsbCapability: nullableText(values.adsbCapability),
    selcal: nullableCode(values.selcal),
    modeSAddress: nullableCode(values.modeSAddress),
    pbnCode: nullableText(values.pbnCode),
    departure: normalizeCode(values.departure),
    destination: normalizeCode(values.destination),
    alternate: nullableCode(values.alternate),
    secondaryAlternate: nullableCode(values.secondaryAlternate),
    eobtUtc: nullableText(values.eobtUtc),
    estimatedEnrouteTime: nullableText(values.estimatedEnrouteTime),
    fuelEndurance: nullableText(values.fuelEndurance),
    personsOnBoard: optionalNumber(values.personsOnBoard),
    cruiseAltitudeFt: optionalNumber(values.cruiseAltitudeFt),
    cruiseSpeedKts: optionalNumber(values.cruiseSpeedKts),
    departureRunway: nullableCode(values.departureRunway),
    arrivalRunway: nullableCode(values.arrivalRunway),
    sid: nullableCode(values.sid),
    star: nullableCode(values.star),
    approach: nullableText(values.approach),
    route: normalizeCode(values.route).replaceAll(/\s+/g, " "),
    routeRemarks: values.routeRemarks.trim(),
    remarks: values.remarks.trim(),
    advancedIcao: Object.fromEntries(
      Object.entries(values.advancedIcao).flatMap(([key, value]) => {
        const normalized = value.trim();
        return normalized ? [[key, normalized] as const] : [];
      }),
    ),
    voiceCapability: values.voiceCapability,
    preferredLanguage: nullableText(values.preferredLanguage),
    simulator: values.simulator,
    modelMatchingStatus: values.modelMatchingStatus,
    networkRulesAccepted: values.networkRulesAccepted,
    pilotClientEligibility: values.pilotClientEligibility,
  };
}

export function draftToFormValues(
  draft: Partial<FlightPlanDraftDto>,
): FlightPlanFormValues {
  const defaults = createFlightPlanDefaults(draft.callsign ?? "");
  return {
    ...defaults,
    ...draft,
    flightNumber: draft.flightNumber ?? "",
    airlineIcao: draft.airlineIcao ?? "",
    registration: draft.registration ?? "",
    wakeCategory: draft.wakeCategory ?? defaults.wakeCategory,
    numberOfAircraft:
      draft.numberOfAircraft?.toString() ?? defaults.numberOfAircraft,
    equipmentCode: draft.equipmentCode ?? "",
    surveillanceCapability: draft.surveillanceCapability ?? "",
    navigationCapabilities: draft.navigationCapabilities ?? "",
    performanceCategory: draft.performanceCategory ?? "",
    dataLinkCapability: draft.dataLinkCapability ?? "",
    adsbCapability: draft.adsbCapability ?? "",
    selcal: draft.selcal ?? "",
    modeSAddress: draft.modeSAddress ?? "",
    pbnCode: draft.pbnCode ?? "",
    alternate: draft.alternate ?? "",
    secondaryAlternate: draft.secondaryAlternate ?? "",
    eobtUtc: draft.eobtUtc ?? "",
    estimatedEnrouteTime: draft.estimatedEnrouteTime ?? "",
    fuelEndurance: draft.fuelEndurance ?? "",
    personsOnBoard: draft.personsOnBoard?.toString() ?? "",
    cruiseAltitudeFt: draft.cruiseAltitudeFt?.toString() ?? "",
    cruiseSpeedKts: draft.cruiseSpeedKts?.toString() ?? "",
    departureRunway: draft.departureRunway ?? "",
    arrivalRunway: draft.arrivalRunway ?? "",
    sid: draft.sid ?? "",
    star: draft.star ?? "",
    approach: draft.approach ?? "",
    routeRemarks: draft.routeRemarks ?? "",
    advancedIcao: { ...defaults.advancedIcao, ...(draft.advancedIcao ?? {}) },
    preferredLanguage: draft.preferredLanguage ?? defaults.preferredLanguage,
    simulator: draft.simulator ?? defaults.simulator,
    modelMatchingStatus:
      draft.modelMatchingStatus ?? defaults.modelMatchingStatus,
    networkRulesAccepted: draft.networkRulesAccepted ?? false,
    pilotClientEligibility:
      draft.pilotClientEligibility ?? defaults.pilotClientEligibility,
  };
}
