import type { LiveAircraft } from "./protocol";

export function compactAircraftUpdate(aircraft: LiveAircraft): LiveAircraft {
  const compact = { ...aircraft };
  delete compact.positionHistory;
  return compact;
}
