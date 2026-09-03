import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import {
  geometryCenter,
  geometryPolygons,
  normalizeIdentifier,
  parseDmsCoordinate,
  parseSections,
  unique,
} from "./common.mjs";

function sourceFeature(source, boundaryId, region, geometry, extra = {}) {
  const [labelLongitude, labelLatitude] = geometryCenter(geometry);
  return {
    type: "Feature",
    id: boundaryId,
    properties: {
      boundaryId,
      region,
      division: "",
      labelLatitude,
      labelLongitude,
      oceanic: false,
      sourceId: source.id,
      sourcePriority: source.priority,
      verticalMinimum: null,
      verticalMaximum: null,
      ...extra,
    },
    geometry,
  };
}

function baseEntry(source, values) {
  return {
    sourceId: source.id,
    sourcePriority: source.priority,
    aliases: [],
    prefixes: [],
    suffixes: [],
    frequencies: [],
    parentId: "",
    labelLatitude: 0,
    labelLongitude: 0,
    verticalLimits: null,
    geometryRefs: [],
    ownershipRules: [],
    provenance: {
      sourceId: source.id,
      sourceName: source.name,
      repository: source.repository,
      modified: true,
    },
    ...values,
  };
}

function findParentBoundary(boundaryId, featureIds) {
  const candidates = boundaryId.split(/[-_]/);
  while (candidates.length > 1) {
    candidates.pop();
    for (const candidate of [candidates.join("-"), candidates.join("_")]) {
      if (featureIds.has(candidate)) return candidate;
    }
  }
  return boundaryId;
}

export async function loadVatSpySource(source, root) {
  const boundaryCollection = JSON.parse(
    await readFile(path.join(root, "Boundaries.geojson"), "utf8"),
  );
  if (boundaryCollection.type !== "FeatureCollection") {
    throw new Error("VATSpy boundaries are not a GeoJSON FeatureCollection.");
  }
  const metadata = parseSections(
    await readFile(path.join(root, "VATSpy.dat"), "utf8"),
  );
  const featureByUpstreamId = new Map();
  for (const rawFeature of boundaryCollection.features) {
    const upstreamId = String(rawFeature.properties?.id ?? "").trim();
    if (!upstreamId) throw new Error("VATSpy sector feature is missing an id.");
    const region = String(
      rawFeature.properties?.region ?? "GLOBAL",
    ).toUpperCase();
    const boundaryId = `vatspy:${upstreamId}`;
    const existing = featureByUpstreamId.get(upstreamId);
    if (existing) {
      existing.geometry = {
        type: "MultiPolygon",
        coordinates: [
          ...geometryPolygons(existing.geometry),
          ...geometryPolygons(rawFeature.geometry),
        ],
      };
      continue;
    }
    featureByUpstreamId.set(
      upstreamId,
      sourceFeature(source, boundaryId, region, rawFeature.geometry, {
        division: String(rawFeature.properties?.division ?? ""),
        labelLatitude: Number(rawFeature.properties?.label_lat ?? 0),
        labelLongitude: Number(rawFeature.properties?.label_lon ?? 0),
        oceanic: String(rawFeature.properties?.oceanic ?? "0") === "1",
      }),
    );
  }

  const upstreamIds = new Set(featureByUpstreamId.keys());
  const entriesByBoundary = new Map();
  const firBoundaryIds = new Set();
  for (const row of metadata.get("FIRs") ?? []) {
    const [icao, name, callsignPrefix, rawBoundaryId] = row;
    const upstreamId = rawBoundaryId || icao;
    const feature = featureByUpstreamId.get(upstreamId);
    if (!feature) continue;
    const boundaryId = feature.properties.boundaryId;
    const prefix = normalizeIdentifier(callsignPrefix || icao);
    const isFir = upstreamId === icao && !callsignPrefix;
    if (isFir) firBoundaryIds.add(boundaryId);
    const existing =
      entriesByBoundary.get(boundaryId) ??
      baseEntry(source, {
        id: `${boundaryId}:entry`,
        boundaryId,
        name: name || upstreamId,
        facility: isFir ? "FIR" : "ACC",
        parentId: `vatspy:${findParentBoundary(upstreamId, upstreamIds)}`,
        chunkId: `vatspy:${feature.properties.region}`,
        labelLatitude: feature.properties.labelLatitude,
        labelLongitude: feature.properties.labelLongitude,
        suffixes: ["CTR", "FSS"],
      });
    existing.prefixes = unique([...existing.prefixes, prefix]);
    existing.aliases = unique([
      ...existing.aliases,
      `${prefix}_CTR`,
      `${prefix}_FSS`,
    ]);
    entriesByBoundary.set(boundaryId, existing);
  }

  const airportParents = {};
  const airports = [];
  for (const row of metadata.get("Airports") ?? []) {
    const [icao, name, latitude, longitude, , fir, pseudo] = row;
    if (
      !icao ||
      !Number.isFinite(Number(latitude)) ||
      !Number.isFinite(Number(longitude))
    ) {
      continue;
    }
    const normalizedIcao = normalizeIdentifier(icao);
    if (fir) airportParents[normalizedIcao] = `vatspy:${fir}`;
    if (pseudo === "1") continue;
    airports.push({
      icao: normalizedIcao,
      name: name || normalizedIcao,
      latitude: Number(latitude),
      longitude: Number(longitude),
      sourceIds: [source.id],
      sourcePriority: source.priority,
    });
  }

  return {
    features: [...featureByUpstreamId.values()],
    entries: [...entriesByBoundary.values()],
    airports,
    airportParents,
    firBoundaryIds,
  };
}

function simAwareFacility(rawSuffix) {
  const suffix = normalizeIdentifier(rawSuffix || "APP");
  if (suffix.endsWith("DEP")) return "DEP";
  if (suffix.endsWith("TWR")) return "TWR";
  return "APP";
}

async function jsonFiles(root) {
  const values = await readdir(root, { recursive: true, withFileTypes: true });
  return values
    .filter((item) => item.isFile() && item.name.endsWith(".json"))
    .map((item) => path.join(item.parentPath ?? item.path, item.name))
    .sort();
}

export async function loadSimAwareSource(source, root) {
  const boundariesRoot = path.join(root, "Boundaries");
  const features = [];
  const entries = [];
  for (const file of await jsonFiles(boundariesRoot)) {
    const feature = JSON.parse(await readFile(file, "utf8"));
    if (feature.type !== "Feature" || !feature.geometry) {
      throw new Error(`SimAware boundary is invalid: ${file}.`);
    }
    const relative = path.relative(boundariesRoot, file).replaceAll("\\", "/");
    const slug = relative
      .replace(/\.json$/i, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .toLowerCase();
    const directory = relative.split("/")[0] ?? "global";
    const region = `SIM-${normalizeIdentifier(directory).slice(0, 1) || "GLOBAL"}`;
    const boundaryId = `simaware:${slug}`;
    const normalized = sourceFeature(
      source,
      boundaryId,
      region,
      feature.geometry,
    );
    features.push(normalized);
    const rawPrefixes = Array.isArray(feature.properties?.prefix)
      ? feature.properties.prefix
      : [feature.properties?.prefix ?? feature.properties?.id];
    const prefixes = unique(rawPrefixes.map(normalizeIdentifier));
    const facility = simAwareFacility(feature.properties?.suffix);
    const suffixes = unique([
      facility,
      normalizeIdentifier(feature.properties?.suffix || facility),
    ]);
    entries.push(
      baseEntry(source, {
        id: `${boundaryId}:entry`,
        boundaryId,
        name: String(
          feature.properties?.name ?? feature.properties?.id ?? directory,
        ),
        facility,
        aliases: prefixes.flatMap((prefix) =>
          suffixes.map((suffix) => `${prefix}_${suffix}`),
        ),
        prefixes,
        suffixes,
        chunkId: `simaware:${region}`,
        labelLatitude: normalized.properties.labelLatitude,
        labelLongitude: normalized.properties.labelLongitude,
      }),
    );
  }
  return {
    features,
    entries,
    airports: [],
    airportParents: {},
    firBoundaryIds: new Set(),
  };
}

function asEntries(value) {
  if (Array.isArray(value)) {
    return value.map((item, index) => [
      `${item.id ?? "airspace"}__${index}`,
      item,
    ]);
  }
  return Object.entries(value ?? {});
}

function collectStrings(value, result = []) {
  if (typeof value === "string") result.push(value);
  else if (Array.isArray(value))
    value.forEach((item) => collectStrings(item, result));
  else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectStrings(item, result));
  }
  return result;
}

function facilityFromPosition(position) {
  const value = normalizeIdentifier(position?.type);
  if (
    ["FIR", "ACC", "CTR", "APP", "DEP", "TWR", "GND", "ATIS"].includes(value)
  ) {
    return value === "ACC" ? "CTR" : value;
  }
  return null;
}

function vatGlassesGeometry(points) {
  return {
    type: "Polygon",
    coordinates: [
      points.map(([latitude, longitude]) => [
        parseDmsCoordinate(longitude, true),
        parseDmsCoordinate(latitude, false),
      ]),
    ],
  };
}

function addAirportPositionPrefixes(
  positionPrefixes,
  airports,
  ownershipAirports = {},
) {
  for (const [icao, airport] of Object.entries(airports ?? {})) {
    const owners = unique(
      [
        ...(Array.isArray(airport?.topdown) ? airport.topdown : []),
        airport?.parent?.position,
        ownershipAirports?.[icao]?.sector,
        ownershipAirports?.[icao]?.position,
      ].map(normalizeIdentifier),
    );
    for (const owner of owners) {
      const values = positionPrefixes.get(owner) ?? [];
      positionPrefixes.set(
        owner,
        unique([...values, normalizeIdentifier(icao)]),
      );
    }
  }
}

async function loadOwnership(directory) {
  const ownershipDirectory = path.join(directory, "ownership");
  try {
    const files = (await readdir(ownershipDirectory))
      .filter((file) => file.endsWith(".json"))
      .sort();
    const profiles = [];
    for (const file of files) {
      const value = JSON.parse(
        await readFile(path.join(ownershipDirectory, file), "utf8"),
      );
      profiles.push({ id: file.replace(/\.json$/i, ""), value });
    }
    return profiles;
  } catch {
    return [];
  }
}

function mergeVatGlassesRegion(
  source,
  region,
  document,
  positionsDocument,
  ownershipProfiles,
) {
  const positions = positionsDocument?.positions ?? document.positions ?? {};
  const airports = document.airports ?? {};
  const ownerProfiles = new Map();
  const ownershipAirports = {};
  for (const profile of ownershipProfiles) {
    for (const [airspaceId, owners] of Object.entries(
      profile.value.airspace ?? {},
    )) {
      const current = ownerProfiles.get(normalizeIdentifier(airspaceId)) ?? [];
      current.push({
        profile: profile.id,
        owners: unique(collectStrings(owners).map(normalizeIdentifier)),
      });
      ownerProfiles.set(normalizeIdentifier(airspaceId), current);
    }
    Object.assign(ownershipAirports, profile.value.airports ?? {});
  }
  const positionPrefixes = new Map();
  for (const [positionId, position] of Object.entries(positions)) {
    positionPrefixes.set(
      normalizeIdentifier(positionId),
      unique([
        normalizeIdentifier(positionId),
        ...(Array.isArray(position.pre) ? position.pre : [position.pre]).map(
          normalizeIdentifier,
        ),
      ]),
    );
  }
  addAirportPositionPrefixes(positionPrefixes, airports, ownershipAirports);

  const features = [];
  const entriesByOwner = new Map();
  for (const [rawAirspaceId, airspace] of asEntries(document.airspace)) {
    const airspaceId = normalizeIdentifier(airspace.id || rawAirspaceId);
    const uniqueAirspaceId = normalizeIdentifier(rawAirspaceId || airspace.id);
    const directOwners = unique(
      (airspace.owner ?? []).map(normalizeIdentifier),
    );
    const profileRules = ownerProfiles.get(airspaceId) ?? [];
    const owners = unique([
      ...directOwners,
      ...profileRules.flatMap((rule) => rule.owners),
    ]);
    for (const [volumeIndex, volume] of (airspace.sectors ?? []).entries()) {
      if (!Array.isArray(volume.points) || volume.points.length < 3) continue;
      const boundaryId =
        `vatglasses:${region}:${uniqueAirspaceId}:${volumeIndex}`.toLowerCase();
      const geometry = vatGlassesGeometry(volume.points);
      const rawMinimum = Number(volume.min);
      const rawMaximum = Number(volume.max);
      const hasVerticalLimits =
        Number.isFinite(rawMinimum) && Number.isFinite(rawMaximum);
      const normalized = sourceFeature(
        source,
        boundaryId,
        `VG-${region}`,
        geometry,
        {
          verticalMinimum: hasVerticalLimits
            ? Math.min(rawMinimum, rawMaximum)
            : null,
          verticalMaximum: hasVerticalLimits
            ? Math.max(rawMinimum, rawMaximum)
            : null,
        },
      );
      features.push(normalized);
      for (const owner of owners) {
        const position =
          positions[owner] ??
          Object.entries(positions).find(
            ([key]) => normalizeIdentifier(key) === owner,
          )?.[1];
        const facility = facilityFromPosition(position);
        if (!facility) continue;
        const prefixes = positionPrefixes.get(owner) ?? [owner];
        const suffixes = [facility];
        const ownerKey = `${owner}:${facility}`;
        const existing =
          entriesByOwner.get(ownerKey) ??
          baseEntry(source, {
            id: `${boundaryId}:${owner}`,
            boundaryId,
            name: String(airspace.id ?? rawAirspaceId ?? airspaceId),
            facility,
            aliases: prefixes.map((prefix) =>
              prefix.endsWith(`_${facility}`)
                ? prefix
                : `${prefix}_${facility}`,
            ),
            prefixes,
            suffixes,
            frequencies: unique([String(position?.frequency ?? "").trim()]),
            chunkId: `vatglasses:VG-${region}`,
            labelLatitude: normalized.properties.labelLatitude,
            labelLongitude: normalized.properties.labelLongitude,
            verticalLimits: null,
            ownershipRules: [
              {
                positionId: owner,
                profiles: profileRules.map((rule) => rule.profile),
              },
            ],
          });
        existing.aliases = unique([
          ...existing.aliases,
          ...prefixes.map((prefix) =>
            prefix.endsWith(`_${facility}`) ? prefix : `${prefix}_${facility}`,
          ),
        ]);
        existing.prefixes = unique([...existing.prefixes, ...prefixes]);
        existing.frequencies = unique([
          ...existing.frequencies,
          String(position?.frequency ?? "").trim(),
        ]);
        existing.geometryRefs.push({
          boundaryId,
          verticalLimits: {
            minimumFlightLevel: normalized.properties.verticalMinimum ?? 0,
            maximumFlightLevel: normalized.properties.verticalMaximum ?? 999,
          },
        });
        const minimums = existing.geometryRefs.map(
          (reference) => reference.verticalLimits.minimumFlightLevel,
        );
        const maximums = existing.geometryRefs.map(
          (reference) => reference.verticalLimits.maximumFlightLevel,
        );
        existing.verticalLimits = {
          minimumFlightLevel: Math.min(...minimums),
          maximumFlightLevel: Math.max(...maximums),
        };
        entriesByOwner.set(ownerKey, existing);
      }
    }
  }

  const normalizedAirports = Object.entries(airports).flatMap(
    ([icao, airport]) => {
      const coordinate = airport?.coord;
      if (!Array.isArray(coordinate) || coordinate.length < 2) return [];
      const latitude = Number(coordinate[0]);
      const longitude = Number(coordinate[1]);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
      return [
        {
          icao: normalizeIdentifier(icao),
          name: String(airport.callsign ?? icao),
          latitude,
          longitude,
          sourceIds: [source.id],
          sourcePriority: source.priority,
        },
      ];
    },
  );
  return {
    features,
    entries: [...entriesByOwner.values()],
    airports: normalizedAirports,
  };
}

export async function loadVatGlassesSource(source, root) {
  const dataRoot = path.join(root, "data");
  const features = [];
  const entries = [];
  const airports = [];
  const rootItems = await readdir(dataRoot, { withFileTypes: true });
  for (const item of rootItems.sort((a, b) => a.name.localeCompare(b.name))) {
    if (item.isFile() && item.name.endsWith(".json")) {
      const document = JSON.parse(
        await readFile(path.join(dataRoot, item.name), "utf8"),
      );
      if (!document?.airspace) continue;
      const region = normalizeIdentifier(item.name.replace(/\.json$/i, ""));
      const result = mergeVatGlassesRegion(source, region, document, null, []);
      features.push(...result.features);
      entries.push(...result.entries);
      airports.push(...result.airports);
    }
    if (item.isDirectory()) {
      const directory = path.join(dataRoot, item.name);
      let airspaceDocument;
      try {
        airspaceDocument = JSON.parse(
          await readFile(path.join(directory, "airspace.json"), "utf8"),
        );
      } catch {
        continue;
      }
      let positionsDocument = null;
      try {
        positionsDocument = JSON.parse(
          await readFile(path.join(directory, "positions.json"), "utf8"),
        );
      } catch {
        // Some regions keep positions in the monolithic airspace document.
      }
      const result = mergeVatGlassesRegion(
        source,
        normalizeIdentifier(item.name),
        airspaceDocument,
        positionsDocument,
        await loadOwnership(directory),
      );
      features.push(...result.features);
      entries.push(...result.entries);
      airports.push(...result.airports);
    }
  }
  return {
    features,
    entries,
    airports,
    airportParents: {},
    firBoundaryIds: new Set(),
  };
}
