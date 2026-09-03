import { OurAirportsImporter } from "./airport-data/ourairports-importer";
import { XPlaneGatewayImporter } from "./airport-data/gateway-importer";
import { PostgisAirportDataWriter } from "./airport-data/postgis-writer";
import type { AirportDatasetImporter } from "./airport-data/types";
import { XPlaneAptImporter } from "./airport-data/xplane-importer";

function argument(name: string): string | null {
  const index = process.argv.indexOf(name);
  if (index < 0) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${name} requires a value.`);
  }
  return value;
}

async function runImporter(
  writer: PostgisAirportDataWriter,
  importer: AirportDatasetImporter,
  resumeImportId: string | null,
) {
  const run = resumeImportId
    ? await writer.resumeImport(resumeImportId, importer.source)
    : await writer.beginImport(
        importer.source,
        importer.sourceUri,
        importer.formatVersion,
      );
  console.info(`Starting ${importer.source} airport import`, {
    importId: run.id,
  });
  try {
    const reportedCounts = await importer.import(writer, run);
    const counts = {
      ...reportedCounts,
      ...(await writer.summarizeImport(run)),
    };
    await writer.activateImport(run, counts);
    console.info(`Activated ${importer.source} airport import`, {
      importId: run.id,
      counts,
    });
  } catch (error) {
    await writer.failImport(run, error);
    throw error;
  }
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required.");
  const importers: AirportDatasetImporter[] = [];
  if (!process.argv.includes("--skip-ourairports")) {
    importers.push(
      new OurAirportsImporter(
        argument("--ourairports-airports-url") ?? undefined,
        argument("--ourairports-frequencies-url") ?? undefined,
      ),
    );
  }
  const aptUrl = argument("--apt-url");
  if (aptUrl) importers.push(new XPlaneAptImporter(aptUrl));
  if (process.argv.includes("--xplane-gateway")) {
    if (aptUrl) throw new Error("Choose either --apt-url or --xplane-gateway.");
    const limitValue = argument("--gateway-limit");
    const limit = limitValue ? Number(limitValue) : null;
    if (limit !== null && (!Number.isSafeInteger(limit) || limit < 1)) {
      throw new Error("--gateway-limit must be a positive integer.");
    }
    importers.push(new XPlaneGatewayImporter(limit));
  }
  if (importers.length === 0) {
    throw new Error("No airport dataset importer was selected.");
  }
  const resumeImportId = argument("--resume-import-id");
  if (resumeImportId && importers.length !== 1) {
    throw new Error("--resume-import-id requires exactly one importer.");
  }

  const writer = new PostgisAirportDataWriter(databaseUrl);
  try {
    for (const importer of importers) {
      await runImporter(writer, importer, resumeImportId);
    }
  } finally {
    await writer.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
