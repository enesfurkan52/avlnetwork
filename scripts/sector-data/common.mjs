import { createHash } from "node:crypto";

const allowedLicenses = new Set(["CC-BY-4.0", "CC-BY-SA-4.0"]);

export function validateSources(sources, environment = process.env) {
  const ids = new Set();
  for (const source of sources) {
    if (!source?.id || ids.has(source.id)) {
      throw new Error(
        `Sector source id is missing or duplicated: ${source?.id ?? "unknown"}.`,
      );
    }
    ids.add(source.id);
    if (source.requiresPermissionReference) {
      if (!environment.VATGLASSES_COMMERCIAL_PERMISSION_REFERENCE?.trim()) {
        throw new Error(
          `Source ${source.id} requires VATGLASSES_COMMERCIAL_PERMISSION_REFERENCE for commercial redistribution.`,
        );
      }
      continue;
    }
    if (
      !source.commercialRedistribution ||
      !allowedLicenses.has(source.license)
    ) {
      throw new Error(
        `Source ${source.id} is not approved for commercial redistribution.`,
      );
    }
  }
  return sources;
}

export function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function contentHash(value) {
  return createHash("sha256")
    .update(stableJson(value))
    .digest("hex")
    .slice(0, 16);
}

export function normalizeIdentifier(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replaceAll("-", "_")
    .replace(/\s+/g, "_");
}

function normalizeLongitude(value) {
  const wrapped = ((((value + 180) % 360) + 360) % 360) - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

function squaredDistance(point, start, end) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (dx === 0 && dy === 0) {
    return (point[0] - start[0]) ** 2 + (point[1] - start[1]) ** 2;
  }
  const t = Math.max(
    0,
    Math.min(
      1,
      ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) /
        (dx * dx + dy * dy),
    ),
  );
  const x = start[0] + t * dx;
  const y = start[1] + t * dy;
  return (point[0] - x) ** 2 + (point[1] - y) ** 2;
}

function simplifyOpenLine(points, tolerance) {
  if (points.length <= 2 || tolerance <= 0) return points;
  let maximum = 0;
  let index = 0;
  for (let cursor = 1; cursor < points.length - 1; cursor += 1) {
    const distance = squaredDistance(
      points[cursor],
      points[0],
      points[points.length - 1],
    );
    if (distance > maximum) {
      maximum = distance;
      index = cursor;
    }
  }
  if (maximum <= tolerance * tolerance) return [points[0], points.at(-1)];
  return [
    ...simplifyOpenLine(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplifyOpenLine(points.slice(index), tolerance),
  ];
}

export function normalizeRing(rawRing, tolerance) {
  const normalized = [];
  for (const rawPoint of rawRing) {
    if (!Array.isArray(rawPoint) || rawPoint.length < 2) {
      throw new Error("Sector ring contains an invalid coordinate.");
    }
    const longitude = Number(rawPoint[0]);
    const latitude = Number(rawPoint[1]);
    if (
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      throw new Error("Sector ring contains an out-of-range coordinate.");
    }
    let unwrappedLongitude = normalizeLongitude(longitude);
    const previous = normalized.at(-1);
    if (previous) {
      while (unwrappedLongitude - previous[0] > 180) unwrappedLongitude -= 360;
      while (unwrappedLongitude - previous[0] < -180) unwrappedLongitude += 360;
    }
    const point = [unwrappedLongitude, latitude];
    if (!previous || previous[0] !== point[0] || previous[1] !== point[1]) {
      normalized.push(point);
    }
  }
  if (normalized.length < 3) throw new Error("Sector ring has too few points.");
  const first = normalized[0];
  const last = normalized.at(-1);
  if (first[0] !== last[0] || first[1] !== last[1]) normalized.push([...first]);
  const simplified = simplifyOpenLine(normalized.slice(0, -1), tolerance);
  if (simplified.length < 3) return normalized;
  simplified.push([...simplified[0]]);
  return simplified;
}

export function normalizeGeometry(geometry, tolerance) {
  if (!geometry || !["Polygon", "MultiPolygon"].includes(geometry.type)) {
    throw new Error(
      "Only Polygon and MultiPolygon sector geometry is supported.",
    );
  }
  if (geometry.type === "Polygon") {
    return {
      type: "Polygon",
      coordinates: geometry.coordinates.map((ring) =>
        normalizeRing(ring, tolerance),
      ),
    };
  }
  return {
    type: "MultiPolygon",
    coordinates: geometry.coordinates.map((polygon) =>
      polygon.map((ring) => normalizeRing(ring, tolerance)),
    ),
  };
}

export function geometryPolygons(geometry) {
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  throw new Error(
    "Only Polygon and MultiPolygon sector geometry is supported.",
  );
}

export function geometryCenter(geometry) {
  const ring = geometryPolygons(geometry)[0]?.[0] ?? [];
  if (!ring.length) return [0, 0];
  const total = ring.reduce(
    (result, point) => [
      result[0] + Number(point[0]),
      result[1] + Number(point[1]),
    ],
    [0, 0],
  );
  return [total[0] / ring.length, total[1] / ring.length];
}

export function parseSections(text) {
  const sections = new Map();
  let current = "";
  for (const rawLine of text.replaceAll("\r", "").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith(";")) continue;
    if (line.startsWith("[") && line.endsWith("]")) {
      current = line.slice(1, -1);
      sections.set(current, []);
      continue;
    }
    sections.get(current)?.push(line.split("|").map((part) => part.trim()));
  }
  return sections;
}

export function parseDmsCoordinate(raw, longitude = false) {
  if (typeof raw === "number") return raw;
  const value = String(raw ?? "").trim();
  if (!value) throw new Error("VATGlasses coordinate is empty.");
  if (value.includes(".")) {
    const decimal = Number(value);
    if (Number.isFinite(decimal)) return decimal;
  }
  const sign = value.startsWith("-") ? -1 : 1;
  const digits = value.replace(/^[-+]/, "").padStart(longitude ? 7 : 6, "0");
  const degreeDigits = longitude ? 3 : 2;
  const degrees = Number(digits.slice(0, degreeDigits));
  const minutes = Number(digits.slice(degreeDigits, degreeDigits + 2));
  const seconds = Number(digits.slice(degreeDigits + 2));
  const result = sign * (degrees + minutes / 60 + seconds / 3600);
  if (!Number.isFinite(result) || (!longitude && Math.abs(result) > 90)) {
    throw new Error(`VATGlasses coordinate is invalid: ${value}.`);
  }
  return result;
}

export function unique(values) {
  return [...new Set(values.filter(Boolean))];
}
