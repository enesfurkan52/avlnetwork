export type ConnectIdentityPlan = {
  callsign: string;
  aircraftIcao: string;
  airlineIcao: string | null;
};

export type ConnectIdentityConfirmed = {
  callsign: string;
  aircraftIcao: string;
  airlineIcao: string | null;
  liveryIdentifier?: string | undefined;
};

export type ConnectIdentityInput = {
  simulatorAircraftIcao?: string | undefined;
  simulatorAirline?: string | undefined;
  liveryIdentifier?: string | undefined;
  simulatorAircraftTitle?: string | undefined;
};

/** True when the paint token is the airline ICAO or clearly names that airline. */
export function paintTokenAgreesWithAirline(
  liveryIdentifier: string,
  airlineIcao: string,
): boolean {
  const airline = airlineIcao.trim().toUpperCase();
  if (!airline) return true;
  const livery = liveryIdentifier.trim().toUpperCase();
  if (!livery) return false;
  if (livery === airline) return true;
  return livery.split(/[^A-Z0-9]+/).includes(airline);
}

/**
 * Resolve callsign / type / airline / livery for an AVLpilot network connect.
 *
 * When an airline ICAO is known, reject paint tokens that belong to a different
 * airline (classic bug: client ExactIcao fallback sends "Germanwings", receivers
 * rank ExactIcaoLivery above ExactIcaoAirline and spawn the wrong paint).
 */
export function resolveNetworkConnectIdentity(
  plan: ConnectIdentityPlan,
  input: ConnectIdentityInput,
  confirmed?: ConnectIdentityConfirmed,
) {
  const callsign = confirmed?.callsign ?? plan.callsign;
  const aircraftIcao =
    confirmed?.aircraftIcao ?? input.simulatorAircraftIcao ?? plan.aircraftIcao;
  const airlineIcao = confirmed
    ? confirmed.airlineIcao || plan.airlineIcao || ""
    : (plan.airlineIcao ?? input.simulatorAirline ?? "");
  let liveryIdentifier = confirmed
    ? confirmed.liveryIdentifier ||
      input.liveryIdentifier ||
      airlineIcao ||
      plan.airlineIcao ||
      ""
    : (input.liveryIdentifier ??
      input.simulatorAircraftTitle ??
      plan.airlineIcao ??
      "");
  if (
    airlineIcao &&
    !paintTokenAgreesWithAirline(liveryIdentifier, airlineIcao)
  ) {
    liveryIdentifier = airlineIcao;
  }
  return { callsign, aircraftIcao, airlineIcao, liveryIdentifier };
}
