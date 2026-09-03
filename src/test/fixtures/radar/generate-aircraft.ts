import type {
  RadarAircraft,
  RadarAircraftPosition,
  RadarRoutePoint,
} from "@/features/radar/types/radar";
import { resolveAircraftVisualProfile } from "@/features/radar/aircraft/visual-profile";

const airports = [
  ["LTFM", 41.275, 28.752],
  ["LTAC", 40.128, 32.995],
  ["EGLL", 51.47, -0.454],
  ["EDDF", 50.038, 8.562],
  ["EHAM", 52.31, 4.768],
  ["LFPG", 49.01, 2.548],
  ["LEMD", 40.472, -3.561],
  ["LIRF", 41.8, 12.239],
  ["LOWW", 48.11, 16.57],
  ["ESSA", 59.652, 17.919],
  ["ENGM", 60.194, 11.1],
  ["EKCH", 55.618, 12.656],
  ["LGAV", 37.936, 23.947],
  ["LCLK", 34.875, 33.625],
  ["EPWA", 52.166, 20.967],
  ["LKPR", 50.101, 14.26],
  ["LHBP", 47.439, 19.262],
  ["LBSF", 42.696, 23.411],
] as const;

const aircraftTypes = [
  ["C172", "light"],
  ["DA42", "light"],
  ["DH8D", "turboprop"],
  ["AT76", "turboprop"],
  ["A20N", "narrow-body"],
  ["B738", "narrow-body"],
  ["A21N", "narrow-body"],
  ["B789", "wide-body"],
  ["A359", "wide-body"],
  ["B77L", "cargo"],
  ["B748", "cargo"],
  ["H145", "helicopter"],
] as const;

const airlines = [
  "AVL",
  "THY",
  "BAW",
  "DLH",
  "SAS",
  "KLM",
  "AFR",
  "RYR",
  "PGT",
  "LOT",
];
const pilotNames = [
  "Deniz Aydin",
  "Mira Novak",
  "Lena Fischer",
  "Owen Clarke",
  "Elif Kaya",
  "Noah Lind",
  "Sofia Marin",
  "Jakub Nowak",
];
const simulators = [
  "MSFS 2024",
  "MSFS 2020",
  "X-Plane 12",
  "Prepar3D",
] as const;

function seeded(seed: number) {
  const value = Math.sin(seed * 9301 + 49297) * 233280;
  return value - Math.floor(value);
}

function routePoints(
  departure: (typeof airports)[number],
  destination: (typeof airports)[number],
): readonly RadarRoutePoint[] {
  return [
    {
      id: `${departure[0]}-dep`,
      name: departure[0],
      latitude: departure[1],
      longitude: departure[2],
    },
    {
      id: `${departure[0]}-mid`,
      name: "AVL01",
      latitude: (departure[1] + destination[1]) / 2 + 1.2,
      longitude: (departure[2] + destination[2]) / 2,
    },
    {
      id: `${destination[0]}-arr`,
      name: destination[0],
      latitude: destination[1],
      longitude: destination[2],
    },
  ];
}

export function generateRadarFixture(count = 40): readonly RadarAircraft[] {
  const now = Date.now();
  return Array.from({ length: count }, (_, index) => {
    const departure = airports[index % airports.length]!;
    const destination = airports[(index * 7 + 5) % airports.length]!;
    const [aircraftIcao] = aircraftTypes[index % aircraftTypes.length]!;
    const wakeCategory = /^(A359|B7(?:48|7L|89))$/.test(aircraftIcao)
      ? "H"
      : aircraftIcao === "C172"
        ? "L"
        : "M";
    const visualProfile = resolveAircraftVisualProfile(
      aircraftIcao,
      wakeCategory,
    );
    const progress = 0.08 + seeded(index + 2) * 0.84;
    const onGround = index % 13 === 0;
    const latitude =
      departure[1] +
      (destination[1] - departure[1]) * progress +
      (seeded(index + 9) - 0.5) * 1.3;
    const longitude =
      departure[2] +
      (destination[2] - departure[2]) * progress +
      (seeded(index + 19) - 0.5) * 1.3;
    const verticalSpeed = onGround
      ? 0
      : index % 5 === 0
        ? 1600
        : index % 7 === 0
          ? -1200
          : 0;
    const altitude = onGround
      ? 100 + index * 7
      : 6_000 + Math.round(seeded(index + 31) * 33_000);
    const timestamp = new Date(now - (index % 11) * 170).toISOString();
    const heading = Math.round(seeded(index + 41) * 359);
    const groundSpeed = onGround
      ? 8 + (index % 12)
      : 190 + Math.round(seeded(index + 51) * 310);
    const position: RadarAircraftPosition = {
      latitude,
      longitude,
      pressureAltitude: altitude,
      flightLevel: Math.round(altitude / 100),
      groundSpeed,
      trueAirspeed: groundSpeed + (onGround ? 0 : 18),
      heading,
      track: heading,
      verticalSpeed,
      pitch: verticalSpeed / 700,
      bank: 0,
      onGround,
      timestamp,
    };
    const callsign = `${airlines[index % airlines.length]}${(110 + index * 17).toString()}`;
    const waypoints = routePoints(departure, destination);
    const history = Array.from({ length: 12 }, (_unused, historyIndex) => ({
      ...position,
      latitude:
        latitude - Math.cos((heading * Math.PI) / 180) * historyIndex * 0.015,
      longitude:
        longitude - Math.sin((heading * Math.PI) / 180) * historyIndex * 0.015,
      timestamp: new Date(now - historyIndex * 2_000).toISOString(),
    })).reverse();
    return {
      connectionId: `radar-${index.toString().padStart(4, "0")}`,
      networkSessionId: `radar-${index.toString().padStart(4, "0")}`,
      flightPlanId: `fixture-flight-${index}`,
      connectionStatus: "connected",
      callsign,
      pilotDisplayName: `${pilotNames[index % pilotNames.length]} ${Math.floor(index / pilotNames.length) + 1}`,
      pilotId: `AVL${(2200 + index).toString().padStart(4, "0")}`,
      aircraftIcao,
      aircraftCategory: visualProfile.category,
      wakeCategory,
      visualProfile,
      airlineIcao: airlines[index % airlines.length]!,
      registration: `AVL-${(100 + index).toString()}`,
      liveryIdentifier: `${airlines[index % airlines.length]}-STANDARD`,
      departureIcao: departure[0],
      destinationIcao: destination[0],
      alternateIcao: airports[(index + 3) % airports.length]![0],
      squawk: index === 7 ? "7700" : (2200 + index).toString(),
      simulator: simulators[index % simulators.length]!,
      onlineSince: new Date(now - (20 + index * 7) * 60_000).toISOString(),
      connectionQuality: (
        ["excellent", "good", "good", "fair", "poor"] as const
      )[index % 5]!,
      lastUpdateTimestamp: timestamp,
      flightPlanRoute: `${departure[0]} DCT AVL01 DCT ${destination[0]}`,
      estimatedArrivalTime: new Date(now + (35 + index) * 60_000).toISOString(),
      status: onGround
        ? "ground"
        : verticalSpeed > 500
          ? "climbing"
          : verticalSpeed < -500
            ? "descending"
            : progress > 0.75
              ? "arriving"
              : "enroute",
      modelMatching: {
        model: `${aircraftIcao} AVL`,
        source: "AVL Test Matcher",
        matched: index % 9 !== 0,
      },
      routeWaypoints: waypoints,
      recentPositionHistory: history,
      position,
      stale: false,
    } satisfies RadarAircraft;
  });
}
