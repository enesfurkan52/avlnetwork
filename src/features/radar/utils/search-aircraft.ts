import type { RadarAircraft } from "../types/radar";

export function searchAircraft(
  aircraft: readonly RadarAircraft[],
  query: string,
  limit = 20,
) {
  const needle = query.trim().toLocaleUpperCase("en-US");
  if (!needle) return [];
  return aircraft
    .map((item) => {
      const fields = [
        item.callsign,
        item.pilotDisplayName,
        item.pilotId,
        item.aircraftIcao,
        item.airlineIcao,
        item.registration,
        item.departureIcao,
        item.destinationIcao,
      ];
      const exact = fields.some(
        (field) => field.toLocaleUpperCase("en-US") === needle,
      );
      const starts = fields.some((field) =>
        field.toLocaleUpperCase("en-US").startsWith(needle),
      );
      const includes = fields.some((field) =>
        field.toLocaleUpperCase("en-US").includes(needle),
      );
      return { item, score: exact ? 3 : starts ? 2 : includes ? 1 : 0 };
    })
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        b.score - a.score || a.item.callsign.localeCompare(b.item.callsign),
    )
    .slice(0, limit)
    .map(({ item }) => item);
}
