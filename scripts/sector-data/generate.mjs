import { execFile } from "node:child_process";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import {
  contentHash,
  normalizeGeometry,
  normalizeRing,
  stableJson,
  validateSources,
} from "./common.mjs";
import {
  loadSimAwareSource,
  loadVatGlassesSource,
  loadVatSpySource,
} from "./source-adapters.mjs";

export { contentHash, normalizeGeometry, normalizeRing, validateSources };

const execFileAsync = promisify(execFile);
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, "../..");
const finalOutputDirectory = path.resolve(
  projectDirectory,
  process.argv[2] ?? "public/radar/sectors",
);
const detailTolerances = { high: 0, medium: 0.015, low: 0.06 };

const adapters = {
  vatspy: loadVatSpySource,
  simaware: loadSimAwareSource,
  vatglasses: loadVatGlassesSource,
};

async function cloneSources(sources) {
  const configuredRoot = process.env.RADAR_SECTOR_SOURCE_ROOT?.trim();
  if (configuredRoot) {
    return new Map(
      sources.map((source) => [
        source.id,
        path.resolve(configuredRoot, source.id),
      ]),
    );
  }
  const root = path.join(
    os.tmpdir(),
    `avl-radar-sector-sources-${process.pid}`,
  );
  await rm(root, { recursive: true, force: true });
  await mkdir(root, { recursive: true });
  const values = new Map();
  for (const source of sources) {
    const destination = path.join(root, source.id);
    await execFileAsync("git", [
      "clone",
      "--depth",
      "1",
      "--branch",
      source.defaultBranch,
      source.repository,
      destination,
    ]);
    values.set(source.id, destination);
  }
  return values;
}

async function sourceRevision(root) {
  const { stdout } = await execFileAsync("git", [
    "-C",
    root,
    "rev-parse",
    "HEAD",
  ]);
  return stdout.trim();
}

function mergeAirports(results) {
  const byIcao = new Map();
  for (const result of results) {
    for (const airport of result.airports) {
      const existing = byIcao.get(airport.icao);
      if (!existing || airport.sourcePriority > existing.sourcePriority) {
        byIcao.set(airport.icao, {
          ...airport,
          sourceIds: [
            ...new Set([...(existing?.sourceIds ?? []), ...airport.sourceIds]),
          ],
        });
      } else {
        existing.sourceIds = [
          ...new Set([...existing.sourceIds, ...airport.sourceIds]),
        ];
      }
    }
  }
  return [...byIcao.values()].sort((a, b) => a.icao.localeCompare(b.icao));
}

function validateDataset(results) {
  const featureIds = new Set();
  const entryIds = new Set();
  for (const result of results) {
    for (const feature of result.features) {
      const id = feature.properties.boundaryId;
      if (featureIds.has(id))
        throw new Error(`Duplicate sector geometry id: ${id}.`);
      normalizeGeometry(feature.geometry, 0);
      featureIds.add(id);
    }
    for (const entry of result.entries) {
      if (entryIds.has(entry.id))
        throw new Error(`Duplicate sector index id: ${entry.id}.`);
      if (!featureIds.has(entry.boundaryId)) {
        throw new Error(
          `Sector index ${entry.id} references missing geometry.`,
        );
      }
      for (const reference of entry.geometryRefs) {
        if (!featureIds.has(reference.boundaryId)) {
          throw new Error(
            `Sector index ${entry.id} references missing ownership geometry.`,
          );
        }
      }
      if (
        entry.verticalLimits &&
        entry.verticalLimits.minimumFlightLevel >
          entry.verticalLimits.maximumFlightLevel
      ) {
        throw new Error(`Sector ${entry.id} has inverted vertical limits.`);
      }
      entryIds.add(entry.id);
    }
  }
}

async function writeHashedJson(outputDirectory, prefix, value) {
  const fileName = `${prefix}.${contentHash(value)}.json`;
  await writeFile(
    path.join(outputDirectory, fileName),
    `${stableJson(value)}\n`,
  );
  return fileName.replaceAll("\\", "/");
}

async function writeDataset(outputDirectory, sources, revisions, results) {
  validateDataset(results);
  const features = results.flatMap((result) => result.features);
  const entries = results.flatMap((result) => result.entries);
  const featureById = new Map(
    features.map((feature) => [feature.properties.boundaryId, feature]),
  );
  const chunkByBoundary = new Map(
    entries.map((entry) => [entry.boundaryId, entry.chunkId]),
  );
  const featuresByChunk = new Map();
  for (const feature of features) {
    const chunkId =
      chunkByBoundary.get(feature.properties.boundaryId) ??
      `${feature.properties.sourceId}:${feature.properties.region}`;
    const values = featuresByChunk.get(chunkId) ?? [];
    values.push(feature);
    featuresByChunk.set(chunkId, values);
  }

  await mkdir(path.join(outputDirectory, "chunks"), { recursive: true });
  const chunks = [];
  for (const [chunkId, rawFeatures] of [...featuresByChunk].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const safeId = chunkId.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const details = {};
    for (const [detail, tolerance] of Object.entries(detailTolerances)) {
      const collection = {
        type: "FeatureCollection",
        features: rawFeatures.map((feature) => ({
          ...feature,
          geometry: normalizeGeometry(feature.geometry, tolerance),
        })),
      };
      details[detail] = await writeHashedJson(
        outputDirectory,
        `chunks/${safeId}.${detail}`,
        collection,
      );
    }
    const [sourceId, ...regionParts] = chunkId.split(":");
    chunks.push({
      id: chunkId,
      sourceId,
      region: regionParts.join(":"),
      featureCount: rawFeatures.length,
      details,
    });
  }

  const airportParents = Object.assign(
    {},
    ...results.map((value) => value.airportParents),
  );
  const revisionsValue = Object.fromEntries(
    [...revisions.entries()].sort(([a], [b]) => a.localeCompare(b)),
  );
  const datasetVersion = `avl-nav-${contentHash(revisionsValue)}`;
  const index = {
    schemaVersion: 2,
    datasetVersion,
    entries: entries.sort(
      (a, b) => b.sourcePriority - a.sourcePriority || a.id.localeCompare(b.id),
    ),
    airportParents,
  };
  const indexUrl = await writeHashedJson(outputDirectory, "index", index);

  const firBoundaryIds = new Set(
    results.flatMap((result) => [...result.firBoundaryIds]),
  );
  const entryByBoundary = new Map(
    entries.map((entry) => [entry.boundaryId, entry]),
  );
  const navigation = {
    schemaVersion: 2,
    datasetVersion,
    firBoundaries: {
      type: "FeatureCollection",
      features: [...firBoundaryIds].flatMap((boundaryId) => {
        const feature = featureById.get(boundaryId);
        if (!feature) return [];
        const entry = entryByBoundary.get(boundaryId);
        return [
          {
            type: "Feature",
            id: boundaryId,
            properties: {
              id: boundaryId,
              name: entry?.name ?? boundaryId,
              sourceId: feature.properties.sourceId,
            },
            geometry: normalizeGeometry(
              feature.geometry,
              detailTolerances.medium,
            ),
          },
        ];
      }),
    },
    airports: {
      type: "FeatureCollection",
      features: mergeAirports(results).map((airport) => ({
        type: "Feature",
        id: airport.icao,
        properties: {
          icao: airport.icao,
          name: airport.name,
          sourceIds: airport.sourceIds.join(","),
        },
        geometry: {
          type: "Point",
          coordinates: [airport.longitude, airport.latitude],
        },
      })),
    },
  };
  const navigationUrl = await writeHashedJson(
    outputDirectory,
    "navigation",
    navigation,
  );

  const manifestSources = sources.map((source) => ({
    id: source.id,
    name: source.name,
    repository: source.repository,
    revision: revisions.get(source.id),
    priority: source.priority,
    license: source.license,
    licenseUrl: source.licenseUrl,
    commercialRedistribution: true,
    permission: source.requiresPermissionReference
      ? "commercial-permission"
      : "license",
    modified: true,
  }));
  const manifest = {
    schemaVersion: 2,
    datasetVersion,
    generatedAt: new Date().toISOString(),
    sourceRevisions: revisionsValue,
    indexUrl,
    navigationUrl,
    chunks,
    attributions: manifestSources.map((source) => ({
      sourceId: source.id,
      label: `${source.name} - modified for AVL Network`,
      url: source.repository,
      license: source.license,
      licenseUrl: source.licenseUrl,
      permission: source.permission,
    })),
    sources: manifestSources,
  };
  await writeFile(
    path.join(outputDirectory, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return {
    datasetVersion,
    featureCount: features.length,
    chunks: chunks.length,
  };
}

export async function generateSectorDataset({
  outputDirectory = finalOutputDirectory,
  environment = process.env,
} = {}) {
  const registry = JSON.parse(
    await readFile(path.join(scriptDirectory, "sources.json"), "utf8"),
  );
  const sources = validateSources(registry.sources, environment);
  const roots = await cloneSources(sources);
  const revisions = new Map();
  const results = [];
  for (const source of sources) {
    const root = roots.get(source.id);
    const adapter = adapters[source.adapter];
    if (!root || !adapter)
      throw new Error(`Sector adapter is missing for ${source.id}.`);
    revisions.set(source.id, await sourceRevision(root));
    results.push(await adapter(source, root));
  }

  const temporaryOutput = `${outputDirectory}.tmp-${process.pid}`;
  await rm(temporaryOutput, { recursive: true, force: true });
  await mkdir(temporaryOutput, { recursive: true });
  try {
    const summary = await writeDataset(
      temporaryOutput,
      sources,
      revisions,
      results,
    );
    await rm(outputDirectory, { recursive: true, force: true });
    await rename(temporaryOutput, outputDirectory);
    return summary;
  } catch (error) {
    await rm(temporaryOutput, { recursive: true, force: true });
    throw error;
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const summary = await generateSectorDataset();
  console.log(
    `Generated ${summary.featureCount} sector features in ${summary.chunks} chunks (${summary.datasetVersion}).`,
  );
}
