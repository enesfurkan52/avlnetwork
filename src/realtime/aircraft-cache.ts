export interface IdentifiedAircraft {
  networkSessionId: string;
}

export function hydrateAircraftSnapshot<T extends IdentifiedAircraft>(
  cache: Map<string, T>,
  aircraft: readonly T[],
): void {
  for (const value of aircraft) cache.set(value.networkSessionId, value);
}

export function reconcileAuthoritativeAircraft<T extends IdentifiedAircraft>(
  cache: Map<string, T>,
  aircraft: readonly T[],
): string[] {
  hydrateAircraftSnapshot(cache, aircraft);
  const activeIds = new Set(aircraft.map((value) => value.networkSessionId));
  return [...cache.keys()].filter((id) => !activeIds.has(id));
}
