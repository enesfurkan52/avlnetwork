import { config } from "dotenv";
import { z } from "zod";

import { createScriptDatabase } from "./database";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const inputSchema = z.object({
  service: z.string().trim().min(2).max(32),
  imageTag: z.string().trim().min(3).max(160),
  commitSha: z
    .string()
    .trim()
    .regex(/^[0-9a-f]{7,64}$/i),
  migrationChecksum: z
    .string()
    .trim()
    .regex(/^[0-9a-f]{64}$/i)
    .optional(),
  status: z.enum(["STARTED", "HEALTHY", "ROLLED_BACK", "FAILED"]),
  deployedBy: z.string().trim().max(80).optional(),
});

async function main() {
  const input = inputSchema.parse({
    service: process.argv[2],
    imageTag: process.argv[3],
    commitSha: process.argv[4],
    migrationChecksum: process.argv[5] || undefined,
    status: process.argv[6],
    deployedBy: process.env.USER || process.env.USERNAME || undefined,
  });
  const database = createScriptDatabase();
  try {
    const record = await database.deploymentRecord.create({
      data: {
        service: input.service,
        imageTag: input.imageTag,
        commitSha: input.commitSha,
        migrationChecksum: input.migrationChecksum ?? null,
        status: input.status,
        deployedBy: input.deployedBy ?? null,
        details: {
          visibility: "maintenance",
          source: "controlled-deployment",
        },
      },
    });
    process.stdout.write(`${record.id}\n`);
  } finally {
    await database.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Deployment recording failed.",
  );
  process.exitCode = 1;
});
