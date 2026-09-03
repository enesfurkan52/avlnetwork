import airportData from "airports-json";

import { haversineNm } from "@/realtime/interest";

interface AirportPosition {
  icao: string;
  latitude: number;
  longitude: number;
}

const airports = airportData.airports.flatMap((record) => {
  const icao = (record.gps_code || record.ident).trim().toUpperCase();
  const latitude = Number(record.latitude_deg);
  const longitude = Number(record.longitude_deg);
  if (
    !/^[A-Z]{4}$/.test(icao) ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return [];
  }
  return [{ icao, latitude, longitude } satisfies AirportPosition];
});

const byIcao = new Map(airports.map((airport) => [airport.icao, airport]));

export function airportPosition(icao: string): AirportPosition | null {
  return byIcao.get(icao.toUpperCase()) ?? null;
}

export function nearestAirport(
  position: { latitude: number; longitude: number },
  maximumDistanceNm = 8,
): { airport: AirportPosition; distanceNm: number } | null {
  let nearest: { airport: AirportPosition; distanceNm: number } | null = null;
  for (const airport of airports) {
    if (
      Math.abs(airport.latitude - position.latitude) > 0.25 ||
      Math.abs(airport.longitude - position.longitude) > 0.4
    ) {
      continue;
    }
    const distanceNm = haversineNm(position, airport);
    if (
      distanceNm <= maximumDistanceNm &&
      (!nearest || distanceNm < nearest.distanceNm)
    ) {
      nearest = { airport, distanceNm };
    }
  }
  return nearest;
}
