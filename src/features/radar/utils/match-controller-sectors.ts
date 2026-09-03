import type {
  MultiPolygon as ClippingMultiPolygon,
  Pair as ClippingPair,
  Polygon as ClippingPolygon,
} from "polygon-clipping";
import * as polygonClipping from "polygon-clipping";
import type { MultiPolygon, Polygon, Position } from "geojson";

import type {
  RadarController,
  RadarSectorFeature,
  RadarSectorGeometryFeature,
  RadarSectorIndex,
  RadarSectorIndexEntry,
  RadarSectorMatch,
  RadarSectorMatchQuality,
} from "../types/radar";

function normalize(value: string) {
  return value.trim().toUpperCase().replaceAll("-", "_");
}

function callsignStem(callsign: string) {
  return normalize(callsign).split("_").slice(0, -1).join("_");
}

function isFacilityCompatible(
  controller: RadarController,
  entry: RadarSectorIndexEntry,
) {
  return (
    controller.facility === entry.facility ||
    (controller.facility === "CTR" &&
      ["FIR", "ACC"].includes(entry.facility)) ||
    (controller.facility === "FIR" && ["FIR", "ACC"].includes(entry.facility))
  );
}

const matchQualityPriority: Readonly<Record<RadarSectorMatchQuality, number>> =
  {
    exact: 3,
    ownership: 2,
    prefix: 1,
  };

interface MatchCandidate {
  entry: RadarSectorIndexEntry;
  quality: RadarSectorMatchQuality;
  prefixLength: number;
}

function compareCandidates(left: MatchCandidate, right: MatchCandidate) {
  return (
    right.entry.sourcePriority - left.entry.sourcePriority ||
    matchQualityPriority[right.quality] - matchQualityPriority[left.quality] ||
    right.prefixLength - left.prefixLength ||
    left.entry.id.localeCompare(right.entry.id)
  );
}

export function matchControllerSectors(
  controller: RadarController,
  index: RadarSectorIndex,
): readonly RadarSectorMatch[] {
  const callsign = normalize(controller.callsign);
  const stem = callsignStem(callsign);
  const candidates: MatchCandidate[] = [];

  for (const entry of index.entries) {
    if (!isFacilityCompatible(controller, entry)) continue;

    if (entry.aliases.some((alias) => normalize(alias) === callsign)) {
      candidates.push({
        entry,
        quality: "exact",
        prefixLength: callsign.length,
      });
    }

    const ownsCallsign = entry.ownershipRules.some(({ positionId }) => {
      const position = normalize(positionId);
      return stem === position || stem.startsWith(`${position}_`);
    });
    if (ownsCallsign && entry.frequencies.includes(controller.frequency)) {
      candidates.push({ entry, quality: "ownership", prefixLength: 0 });
    }

    for (const rawPrefix of entry.prefixes) {
      const prefix = normalize(rawPrefix);
      if (
        (stem === prefix || stem.startsWith(`${prefix}_`)) &&
        (entry.suffixes.length === 0 ||
          entry.suffixes.some((suffix) =>
            callsign.endsWith(`_${normalize(suffix)}`),
          ))
      ) {
        candidates.push({
          entry,
          quality: "prefix",
          prefixLength: prefix.length,
        });
      }
    }
  }

  const selected = candidates.sort(compareCandidates)[0];
  return selected
    ? [{ controller, entry: selected.entry, quality: selected.quality }]
    : [];
}

function geometryPolygons(geometry: Polygon | MultiPolygon): Position[][][] {
  return geometry.type === "Polygon"
    ? [geometry.coordinates]
    : geometry.coordinates;
}

function isClosedRing(ring: Position[]) {
  if (ring.length < 4) return false;
  const first = ring[0];
  const last = ring.at(-1);
  return (
    first !== undefined &&
    last !== undefined &&
    Number.isFinite(first[0]) &&
    Number.isFinite(first[1]) &&
    first[0] === last[0] &&
    first[1] === last[1] &&
    ring.every(
      (position) =>
        position.length >= 2 &&
        Number.isFinite(position[0]) &&
        Number.isFinite(position[1]),
    )
  );
}

function canonicalRing(ring: Position[]) {
  const points = ring
    .slice(0, -1)
    .map(
      (position) =>
        `${Number(position[0]).toFixed(7)},${Number(position[1]).toFixed(7)}`,
    );
  if (!points.length) return "";
  const candidates: string[] = [];
  const minimum = [...points].sort()[0];
  for (const direction of [points, [...points].reverse()]) {
    direction.forEach((point, index) => {
      if (point !== minimum) return;
      candidates.push(
        [...direction.slice(index), ...direction.slice(0, index)].join(";"),
      );
    });
  }
  return candidates.sort()[0] ?? "";
}

function canonicalPolygon(polygon: Position[][]) {
  const [outer, ...holes] = polygon;
  if (!outer) return "";
  return `${canonicalRing(outer)}|${holes.map(canonicalRing).sort().join("|")}`;
}

function toClippingPolygon(polygon: Position[][]): ClippingPolygon {
  return polygon.map((ring) =>
    ring.map(
      (position) => [position[0] ?? 0, position[1] ?? 0] as ClippingPair,
    ),
  );
}

function dissolveVerifiedGeometry(
  entry: RadarSectorIndexEntry,
  geometryById: ReadonlyMap<string, RadarSectorGeometryFeature>,
): Polygon | MultiPolygon | null {
  const boundaryIds = [
    entry.boundaryId,
    ...entry.geometryRefs.map((reference) => reference.boundaryId),
  ];
  const polygonSignatures = new Set<string>();
  const polygons: ClippingPolygon[] = [];

  for (const boundaryId of new Set(boundaryIds)) {
    const feature = geometryById.get(boundaryId);
    if (!feature || feature.properties.sourceId !== entry.sourceId) continue;
    for (const polygon of geometryPolygons(feature.geometry)) {
      if (!polygon.length || polygon.some((ring) => !isClosedRing(ring))) {
        return null;
      }
      const signature = canonicalPolygon(polygon);
      if (!signature || polygonSignatures.has(signature)) continue;
      polygonSignatures.add(signature);
      polygons.push(toClippingPolygon(polygon));
    }
  }

  const [first, ...rest] = polygons;
  if (!first) return null;
  let dissolved: ClippingMultiPolygon;
  try {
    dissolved = polygonClipping.union(first, ...rest);
  } catch {
    return null;
  }
  if (!dissolved.length) return null;

  const coordinates = dissolved.map((polygon) =>
    polygon.map((ring) =>
      ring.map(([longitude, latitude]) => [longitude, latitude]),
    ),
  );
  return coordinates.length === 1 && coordinates[0]
    ? { type: "Polygon", coordinates: coordinates[0] }
    : { type: "MultiPolygon", coordinates };
}

interface RingCentroid {
  area: number;
  longitude: number;
  latitude: number;
}

function unwrapLongitude(longitude: number, reference: number) {
  let result = longitude;
  while (result - reference > 180) result -= 360;
  while (result - reference < -180) result += 360;
  return result;
}

function ringCentroid(ring: Position[]): RingCentroid | null {
  const first = ring[0];
  if (!first) return null;
  const points: [number, number][] = [];
  for (const position of ring) {
    const previous = points.at(-1)?.[0];
    points.push([
      previous === undefined
        ? (position[0] ?? 0)
        : unwrapLongitude(position[0] ?? 0, previous),
      position[1] ?? 0,
    ]);
  }
  let twiceArea = 0;
  let longitudeTotal = 0;
  let latitudeTotal = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    if (!current || !next) continue;
    const cross = current[0] * next[1] - next[0] * current[1];
    twiceArea += cross;
    longitudeTotal += (current[0] + next[0]) * cross;
    latitudeTotal += (current[1] + next[1]) * cross;
  }
  if (Math.abs(twiceArea) < 1e-12) return null;
  return {
    area: Math.abs(twiceArea / 2),
    longitude: longitudeTotal / (3 * twiceArea),
    latitude: latitudeTotal / (3 * twiceArea),
  };
}

function polygonCentroid(polygon: Position[][]): RingCentroid | null {
  const outer = polygon[0] ? ringCentroid(polygon[0]) : null;
  if (!outer) return null;
  let area = outer.area;
  let longitudeTotal = outer.longitude * outer.area;
  let latitudeTotal = outer.latitude * outer.area;
  for (const hole of polygon.slice(1)) {
    const centroid = ringCentroid(hole);
    if (!centroid) continue;
    area -= centroid.area;
    longitudeTotal -=
      unwrapLongitude(centroid.longitude, outer.longitude) * centroid.area;
    latitudeTotal -= centroid.latitude * centroid.area;
  }
  if (area <= 1e-12) return null;
  return {
    area,
    longitude: longitudeTotal / area,
    latitude: latitudeTotal / area,
  };
}

function geometryCentroid(geometry: Polygon | MultiPolygon) {
  const centroids = geometryPolygons(geometry)
    .map(polygonCentroid)
    .filter((centroid): centroid is RingCentroid => centroid !== null);
  const first = centroids[0];
  if (!first) return null;
  const area = centroids.reduce((total, centroid) => total + centroid.area, 0);
  const longitude =
    centroids.reduce(
      (total, centroid) =>
        total +
        unwrapLongitude(centroid.longitude, first.longitude) * centroid.area,
      0,
    ) / area;
  const latitude =
    centroids.reduce(
      (total, centroid) => total + centroid.latitude * centroid.area,
      0,
    ) / area;
  const wrappedLongitude = ((((longitude + 180) % 360) + 360) % 360) - 180;
  return { longitude: wrappedLongitude, latitude };
}

function bestMatch(matches: readonly RadarSectorMatch[]) {
  return [...matches]
    .map((match) => ({
      ...match,
      prefixLength:
        match.quality === "prefix"
          ? Math.max(
              0,
              ...match.entry.prefixes.map((prefix) => normalize(prefix).length),
            )
          : 0,
    }))
    .sort(compareCandidates)[0];
}

export function buildActiveSectorFeatures(
  matches: readonly RadarSectorMatch[],
  geometryById: ReadonlyMap<string, RadarSectorGeometryFeature>,
  datasetVersion: string,
  stale: boolean,
): readonly RadarSectorFeature[] {
  const groups = new Map<string, RadarSectorMatch[]>();
  for (const match of matches) {
    const key = normalize(match.controller.callsign);
    const group = groups.get(key) ?? [];
    group.push(match);
    groups.set(key, group);
  }

  const features: RadarSectorFeature[] = [];
  for (const group of groups.values()) {
    const selected = bestMatch(group);
    if (!selected) continue;
    const geometry = dissolveVerifiedGeometry(selected.entry, geometryById);
    if (!geometry) continue;
    const centroid = geometryCentroid(geometry);
    if (!centroid) continue;
    const { controller, entry, quality } = selected;
    features.push({
      type: "Feature",
      id: controller.callsign,
      properties: {
        id: controller.callsign,
        boundaryId: entry.boundaryId,
        name: entry.name,
        callsign: controller.callsign,
        frequency: controller.frequency,
        facility: controller.facility,
        matchQuality: quality,
        stale,
        label: `${controller.callsign} · ${controller.frequency}`,
        centroidLatitude: centroid.latitude,
        centroidLongitude: centroid.longitude,
        datasetVersion,
        sourceId: entry.sourceId,
        sourceName: entry.provenance.sourceName,
        sourceRepository: entry.provenance.repository,
        verticalMinimum: entry.verticalLimits?.minimumFlightLevel ?? null,
        verticalMaximum: entry.verticalLimits?.maximumFlightLevel ?? null,
      },
      geometry,
    });
  }
  return features;
}

export function collectMatchedChunkIds(matches: readonly RadarSectorMatch[]) {
  return new Set(matches.map((match) => match.entry.chunkId));
}
