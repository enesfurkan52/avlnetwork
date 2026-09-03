import type {
  SimBriefFlightPlanFieldsDto,
  SimBriefImportResultDto,
} from "@/contracts";

import type { FlightPlanFormValues } from "./flight-plan-schema";

function stringNumber(value: number | undefined): string | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.trunc(value).toString()
    : undefined;
}

export function simBriefFieldsToFormValues(
  fields: SimBriefFlightPlanFieldsDto,
): Partial<FlightPlanFormValues> {
  return {
    ...fields,
    ...(fields.cruiseAltitudeFt !== undefined
      ? { cruiseAltitudeFt: stringNumber(fields.cruiseAltitudeFt) }
      : {}),
    ...(fields.cruiseSpeedKts !== undefined
      ? { cruiseSpeedKts: stringNumber(fields.cruiseSpeedKts) }
      : {}),
    ...(fields.personsOnBoard !== undefined
      ? { personsOnBoard: stringNumber(fields.personsOnBoard) }
      : {}),
    ...(fields.numberOfAircraft !== undefined
      ? { numberOfAircraft: stringNumber(fields.numberOfAircraft) }
      : {}),
    ...(fields.advancedIcao
      ? {
          advancedIcao:
            fields.advancedIcao as FlightPlanFormValues["advancedIcao"],
        }
      : {}),
  } as Partial<FlightPlanFormValues>;
}

export function simBriefResultToFormValues(
  result: SimBriefImportResultDto,
): Partial<FlightPlanFormValues> {
  return simBriefFieldsToFormValues(result.values);
}
