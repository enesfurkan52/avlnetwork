import fs from "node:fs";

const en = JSON.parse(fs.readFileSync("messages/en.json", "utf8"));
const tr = JSON.parse(fs.readFileSync("messages/tr.json", "utf8"));

function keys(value, prefix = "") {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return [prefix];
  return Object.entries(value).flatMap(([key, item]) =>
    keys(item, prefix ? `${prefix}.${key}` : key),
  );
}

const enKeys = keys(en).sort();
const trKeys = keys(tr).sort();
if (JSON.stringify(enKeys) !== JSON.stringify(trKeys)) {
  const enSet = new Set(enKeys);
  const trSet = new Set(trKeys);
  throw new Error(
    `Locale keys differ.\nMissing in tr: ${enKeys
      .filter((key) => !trSet.has(key))
      .join(", ")}\nMissing in en: ${trKeys
      .filter((key) => !enSet.has(key))
      .join(", ")}`,
  );
}

if ("StaticCopy" in en || "StaticCopy" in tr) {
  throw new Error("Legacy StaticCopy catalogs are not allowed.");
}
for (const locale of [en, tr]) {
  for (const key of Object.keys(locale.Copy ?? {})) {
    if (/^c_[0-9a-f]{8}$/i.test(key))
      throw new Error(`Hash-only copy key is not allowed: ${key}`);
  }
}

const sourceFiles = fs
  .readdirSync("src", { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name))
  .map((entry) => fs.readFileSync(`${entry.parentPath}/${entry.name}`, "utf8"));
if (
  sourceFiles.some(
    (source) =>
      source.includes("useStaticCopy") || source.includes("@/i18n/static-copy"),
  )
) {
  throw new Error("Legacy static-copy usage remains in source.");
}

const protectedTerms = [
  "Flight Plan",
  "Callsign",
  "FILED",
  "Route",
  "SID",
  "STAR",
  "SQUAWK",
  "ICAO",
  "AVLpilot",
];
const enText = JSON.stringify(en);
const trText = JSON.stringify(tr);
for (const term of protectedTerms) {
  if (enText.includes(term) && !trText.includes(term))
    throw new Error(`Protected aviation term is missing from tr: ${term}`);
}
console.log(`Locale catalogs match (${enKeys.length} leaf keys).`);
