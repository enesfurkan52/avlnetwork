import type { RadarAircraft, RadarFilterState } from "../types/radar";

const emergencySquawks = new Set(["7500", "7600", "7700"]);

export function filterAircraft(
  aircraft: readonly RadarAircraft[],
  filters: RadarFilterState,
) {
  if (!filters.enabled) return aircraft;
  const now = Date.now();
  return aircraft.filter((item) => {
    const { position } = item;
    if (filters.groundMode === "airborne" && position.onGround) return false;
    if (filters.groundMode === "ground" && !position.onGround) return false;
    if (
      filters.aircraftTypes.length &&
      !filters.aircraftTypes.includes(item.aircraftIcao)
    )
      return false;
    if (
      filters.categories.length &&
      !filters.categories.includes(item.aircraftCategory)
    )
      return false;
    if (
      filters.airlineIcao &&
      item.airlineIcao !== filters.airlineIcao.toUpperCase()
    )
      return false;
    if (
      filters.departureIcao &&
      item.departureIcao !== filters.departureIcao.toUpperCase()
    )
      return false;
    if (
      filters.destinationIcao &&
      item.destinationIcao !== filters.destinationIcao.toUpperCase()
    )
      return false;
    if (
      filters.simulators.length &&
      !filters.simulators.includes(item.simulator)
    )
      return false;
    if (
      filters.minimumAltitude !== null &&
      position.pressureAltitude < filters.minimumAltitude
    )
      return false;
    if (
      filters.maximumAltitude !== null &&
      position.pressureAltitude > filters.maximumAltitude
    )
      return false;
    if (
      filters.minimumSpeed !== null &&
      position.groundSpeed < filters.minimumSpeed
    )
      return false;
    if (
      filters.maximumSpeed !== null &&
      position.groundSpeed > filters.maximumSpeed
    )
      return false;
    if (filters.verticalProfile === "climbing" && position.verticalSpeed < 300)
      return false;
    if (
      filters.verticalProfile === "descending" &&
      position.verticalSpeed > -300
    )
      return false;
    if (
      filters.verticalProfile === "level" &&
      Math.abs(position.verticalSpeed) >= 300
    )
      return false;
    if (
      filters.minimumOnlineMinutes !== null &&
      (now - Date.parse(item.onlineSince)) / 60_000 <
        filters.minimumOnlineMinutes
    )
      return false;
    if (
      filters.connectionQualities.length &&
      !filters.connectionQualities.includes(item.connectionQuality)
    )
      return false;
    if (filters.emergencyOnly && !emergencySquawks.has(item.squawk))
      return false;
    if (filters.staleOnly && !item.stale) return false;
    return true;
  });
}

export function countActiveFilters(filters: RadarFilterState) {
  return [
    filters.groundMode !== "all",
    filters.aircraftTypes.length > 0,
    filters.categories.length > 0,
    Boolean(filters.airlineIcao),
    Boolean(filters.departureIcao),
    Boolean(filters.destinationIcao),
    filters.simulators.length > 0,
    filters.minimumAltitude !== null,
    filters.maximumAltitude !== null,
    filters.minimumSpeed !== null,
    filters.maximumSpeed !== null,
    filters.verticalProfile !== "all",
    filters.minimumOnlineMinutes !== null,
    filters.connectionQualities.length > 0,
    filters.emergencyOnly,
    filters.staleOnly,
  ].filter(Boolean).length;
}
