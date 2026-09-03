import type {
  Coordinate,
  XPlaneAirportRecord,
  XPlaneApronRecord,
  XPlaneGateRecord,
  XPlaneRunwayRecord,
  XPlaneTaxiwayRecord,
} from "./types";

type MutableGate = Omit<XPlaneGateRecord, "airlines"> & { airlines: string[] };

type Pavement = {
  name: string | null;
  surfaceCode: number | null;
  rings: Coordinate[][];
  currentRing: Coordinate[];
};

type AirportBuilder = {
  aptIdentifier: string;
  metadataIcao: string | null;
  name: string;
  facilityType: XPlaneAirportRecord["facilityType"];
  elevationFt: number | null;
  runways: XPlaneRunwayRecord[];
  taxiways: XPlaneTaxiwayRecord[];
  aprons: XPlaneApronRecord[];
  gates: MutableGate[];
  taxiNodes: Map<string, Coordinate>;
  referenceCoordinates: Coordinate[];
  pavement: Pavement | null;
};

const ICAO_PATTERN = /^[A-Z0-9]{4}$/;
const APRON_NAME_PATTERN = /(?:apron|ramp|parking|terminal|gate|stand)/i;

export const xPlaneGeometryLimits = {
  ringsPerPolygon: 64,
  verticesPerRing: 2_048,
  verticesPerPolygon: 8_192,
} as const;

function finiteNumber(value: string | undefined): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function integer(value: string | undefined): number | null {
  const parsed = finiteNumber(value);
  return parsed === null ? null : Math.trunc(parsed);
}

function coordinate(
  latitudeValue: string | undefined,
  longitudeValue: string | undefined,
): Coordinate | null {
  const latitude = finiteNumber(latitudeValue);
  const longitude = finiteNumber(longitudeValue);
  if (
    latitude === null ||
    longitude === null ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return [longitude, latitude];
}

function closeRing(ring: Coordinate[]): Coordinate[] | null {
  if (ring.length < 3) return null;
  const first = ring[0]!;
  const last = ring.at(-1)!;
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
  return ring.length >= 4 ? ring : null;
}

function sameCoordinate(left: Coordinate, right: Coordinate): boolean {
  return left[0] === right[0] && left[1] === right[1];
}

function removeConsecutiveDuplicates(
  ring: readonly Coordinate[],
): Coordinate[] {
  const result: Coordinate[] = [];
  for (const point of ring) {
    if (!result.length || !sameCoordinate(result.at(-1)!, point)) {
      result.push(point);
    }
  }
  if (result.length > 1 && sameCoordinate(result[0]!, result.at(-1)!)) {
    result.pop();
  }
  return result;
}

function thinClosedRing(
  ring: readonly Coordinate[],
  maximumVertices: number,
): Coordinate[] | null {
  const open = removeConsecutiveDuplicates(ring);
  if (open.length < 3) return null;
  const targetOpenVertices = Math.max(3, maximumVertices - 1);
  if (open.length <= targetOpenVertices) return [...open, open[0]!];

  const thinned: Coordinate[] = [];
  for (let index = 0; index < targetOpenVertices; index += 1) {
    const sourceIndex = Math.round(
      (index * (open.length - 1)) / (targetOpenVertices - 1),
    );
    const point = open[sourceIndex]!;
    if (!thinned.length || !sameCoordinate(thinned.at(-1)!, point)) {
      thinned.push(point);
    }
  }
  return thinned.length >= 3 ? [...thinned, thinned[0]!] : null;
}

export function boundPolygonRings(
  rings: readonly (readonly Coordinate[])[],
): readonly (readonly Coordinate[])[] {
  const candidates = rings
    .slice(0, xPlaneGeometryLimits.ringsPerPolygon)
    .filter((ring) => removeConsecutiveDuplicates(ring).length >= 3);
  const bounded: Coordinate[][] = [];
  let remainingVertices = xPlaneGeometryLimits.verticesPerPolygon;
  for (let index = 0; index < candidates.length; index += 1) {
    const remainingRings = candidates.length - index;
    const fairShare = Math.floor(remainingVertices / remainingRings);
    const maximumVertices = Math.max(
      4,
      Math.min(xPlaneGeometryLimits.verticesPerRing, fairShare),
    );
    const ring = thinClosedRing(candidates[index]!, maximumVertices);
    if (!ring) continue;
    bounded.push(ring);
    remainingVertices -= ring.length;
  }
  return bounded;
}

function finishPavement(builder: AirportBuilder) {
  const pavement = builder.pavement;
  if (!pavement) return;
  const finalRing = closeRing(pavement.currentRing);
  if (finalRing) pavement.rings.push(finalRing);
  builder.pavement = null;
  if (pavement.rings.length === 0) return;
  const originalVertexCount = pavement.rings.reduce(
    (sum, ring) => sum + ring.length,
    0,
  );
  const boundedRings = boundPolygonRings(pavement.rings);
  if (boundedRings.length === 0) return;
  const storedVertexCount = boundedRings.reduce(
    (sum, ring) => sum + ring.length,
    0,
  );
  const geometry = {
    type: "Polygon" as const,
    coordinates: boundedRings,
  };
  const common = {
    sequence: builder.taxiways.length + builder.aprons.length + 1,
    name: pavement.name,
    surfaceCode: pavement.surfaceCode,
    geometry,
    details: {
      geometryOriginalVertices: originalVertexCount,
      geometryStoredVertices: storedVertexCount,
      geometrySimplified: storedVertexCount < originalVertexCount,
    },
  };
  if (pavement.name && APRON_NAME_PATTERN.test(pavement.name)) {
    builder.aprons.push(common as XPlaneApronRecord);
  } else {
    builder.taxiways.push({
      ...common,
      featureKind: "PAVEMENT",
      widthClass: null,
    });
  }
}

function builderFromHeader(tokens: readonly string[]): AirportBuilder | null {
  const rowCode = tokens[0];
  const facilityType =
    rowCode === "1"
      ? "LAND"
      : rowCode === "16"
        ? "SEAPLANE"
        : rowCode === "17"
          ? "HELIPORT"
          : null;
  if (!facilityType) return null;
  const aptIdentifier = (tokens[4] ?? "").trim().toUpperCase();
  if (!aptIdentifier) return null;
  return {
    aptIdentifier,
    metadataIcao: null,
    name: tokens.slice(5).join(" ").trim() || aptIdentifier,
    facilityType,
    elevationFt: integer(tokens[1]),
    runways: [],
    taxiways: [],
    aprons: [],
    gates: [],
    taxiNodes: new Map(),
    referenceCoordinates: [],
    pavement: null,
  };
}

function averageCoordinate(
  coordinates: readonly Coordinate[],
): Coordinate | null {
  if (coordinates.length === 0) return null;
  const [longitude, latitude] = coordinates.reduce(
    ([longitudeSum, latitudeSum], value) => [
      longitudeSum + value[0],
      latitudeSum + value[1],
    ],
    [0, 0],
  );
  return [longitude / coordinates.length, latitude / coordinates.length];
}

function finishAirport(builder: AirportBuilder): XPlaneAirportRecord | null {
  finishPavement(builder);
  const icaoCandidate = (builder.metadataIcao ?? builder.aptIdentifier)
    .trim()
    .toUpperCase();
  if (!ICAO_PATTERN.test(icaoCandidate)) return null;
  return {
    icao: icaoCandidate,
    aptIdentifier: builder.aptIdentifier,
    name: builder.name,
    facilityType: builder.facilityType,
    elevationFt: builder.elevationFt,
    location: averageCoordinate(builder.referenceCoordinates),
    runways: builder.runways,
    taxiways: builder.taxiways,
    aprons: builder.aprons,
    gates: builder.gates,
  };
}

function parseRunway(builder: AirportBuilder, tokens: readonly string[]) {
  const low = coordinate(tokens[9], tokens[10]);
  const high = coordinate(tokens[18], tokens[19]);
  const widthM = finiteNumber(tokens[1]);
  if (!low || !high || widthM === null || !tokens[8] || !tokens[17]) return;
  builder.referenceCoordinates.push(low, high);
  builder.runways.push({
    sequence: builder.runways.length + 1,
    lowIdent: tokens[8],
    highIdent: tokens[17],
    widthM,
    surfaceCode: integer(tokens[2]),
    geometry: [low, high],
    details: {
      lowDisplacedThresholdM: finiteNumber(tokens[11]),
      highDisplacedThresholdM: finiteNumber(tokens[20]),
      shoulderCode: integer(tokens[3]),
      smoothness: finiteNumber(tokens[4]),
      centerlineLights: integer(tokens[5]),
      edgeLights: integer(tokens[6]),
    },
  });
}

function parsePavementNode(
  builder: AirportBuilder,
  tokens: readonly string[],
  closesRing: boolean,
) {
  const pavement = builder.pavement;
  const point = coordinate(tokens[1], tokens[2]);
  if (!pavement || !point) return;
  pavement.currentRing.push(point);
  builder.referenceCoordinates.push(point);
  if (closesRing) {
    const ring = closeRing(pavement.currentRing);
    if (ring) pavement.rings.push(ring);
    pavement.currentRing = [];
  }
}

function parseGate(builder: AirportBuilder, tokens: readonly string[]) {
  const point = coordinate(tokens[1], tokens[2]);
  const headingDeg = finiteNumber(tokens[3]);
  if (!point || headingDeg === null) return;
  builder.referenceCoordinates.push(point);
  builder.gates.push({
    sequence: builder.gates.length + 1,
    name:
      tokens.slice(6).join(" ").trim() || `Gate ${builder.gates.length + 1}`,
    headingDeg,
    gateType: tokens[4] ?? "misc",
    aircraftTypes: (tokens[5] ?? "")
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean),
    airlines: [],
    coordinate: point,
    details: {},
  });
}

function parseLine(builder: AirportBuilder, tokens: readonly string[]) {
  switch (tokens[0]) {
    case "100":
      parseRunway(builder, tokens);
      break;
    case "110":
      finishPavement(builder);
      builder.pavement = {
        surfaceCode: integer(tokens[1]),
        name: tokens.slice(4).join(" ").trim() || null,
        rings: [],
        currentRing: [],
      };
      break;
    case "111":
    case "112":
      parsePavementNode(builder, tokens, false);
      break;
    case "113":
    case "114":
      parsePavementNode(builder, tokens, true);
      break;
    case "1201": {
      const point = coordinate(tokens[1], tokens[2]);
      const nodeId = tokens[4];
      if (point && nodeId) {
        builder.taxiNodes.set(nodeId, point);
        builder.referenceCoordinates.push(point);
      }
      break;
    }
    case "1202": {
      const start = builder.taxiNodes.get(tokens[1] ?? "");
      const end = builder.taxiNodes.get(tokens[2] ?? "");
      if (!start || !end) break;
      builder.taxiways.push({
        sequence: builder.taxiways.length + builder.aprons.length + 1,
        name: tokens.slice(6).join(" ").trim() || null,
        featureKind: "ROUTE_EDGE",
        surfaceCode: null,
        widthClass: tokens[5] ?? null,
        geometry: { type: "LineString", coordinates: [start, end] },
        details: {
          direction: tokens[3] ?? null,
          routeType: tokens[4] ?? null,
          startNodeId: tokens[1] ?? null,
          endNodeId: tokens[2] ?? null,
        },
      });
      break;
    }
    case "1300":
      parseGate(builder, tokens);
      break;
    case "1301": {
      const gate = builder.gates.at(-1);
      if (gate && tokens[1] === "D" && tokens[2] === "airline") {
        gate.airlines.push(
          ...tokens
            .slice(3)
            .flatMap((value) => value.split("|"))
            .map((value) => value.trim().toUpperCase())
            .filter(Boolean),
        );
      }
      break;
    }
    case "1302":
      if (tokens[1] === "icao_code" && tokens[2]) {
        builder.metadataIcao = tokens[2].toUpperCase();
      }
      break;
  }
}

export async function* parseXPlaneApt(
  lines: AsyncIterable<string>,
): AsyncGenerator<XPlaneAirportRecord> {
  let builder: AirportBuilder | null = null;
  for await (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === "I" || line === "A" || line.startsWith("#")) continue;
    const tokens = line.split(/\s+/);
    if (["1", "16", "17"].includes(tokens[0] ?? "")) {
      if (builder) {
        const airport = finishAirport(builder);
        if (airport) yield airport;
      }
      builder = builderFromHeader(tokens);
      continue;
    }
    if (tokens[0] === "99") break;
    if (builder) parseLine(builder, tokens);
  }
  if (builder) {
    const airport = finishAirport(builder);
    if (airport) yield airport;
  }
}
