import { PrismaPg } from "@prisma/adapter-pg";
import { hash, argon2id } from "argon2";
import { config as loadEnvironment } from "dotenv";

import {
  AccountStatus,
  PrismaClient,
  Simulator,
} from "../src/generated/prisma/client";

loadEnvironment({ path: ".env.local", quiet: true });
loadEnvironment({ quiet: true });

const enabled = process.env.SEED_DEVELOPMENT_ACCOUNT === "true";
const password = process.env.DEV_SEED_PASSWORD ?? "";

if (process.env.NODE_ENV === "production") {
  throw new Error("The development account seed is disabled in production.");
}

if (!enabled) {
  throw new Error(
    "Set SEED_DEVELOPMENT_ACCOUNT=true to explicitly seed the development account.",
  );
}

if (password.length < 12) {
  throw new Error("DEV_SEED_PASSWORD must contain at least 12 characters.");
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to seed the development account.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function main() {
  const passwordHash = await hash(password, {
    type: argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
  const now = new Date();

  await prisma.user.upsert({
    where: { email: "pilot@avlnetwork.test" },
    update: {
      passwordHash,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: now,
      profile: {
        update: {
          realName: "Alex Morgan",
          displayName: "Alex Morgan",
          countryCode: "TR",
          preferredSimulator: Simulator.MSFS_2024,
          avatarUrl: "/images/avl-profile.webp",
          bio: "Long-haul enthusiast focused on disciplined virtual operations and precise dispatch planning.",
        },
      },
    },
    create: {
      id: "usr_demo_001",
      email: "pilot@avlnetwork.test",
      passwordHash,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: now,
      rulesAcceptedAt: now,
      profile: {
        create: {
          pilotNumber: 1042,
          realName: "Alex Morgan",
          displayName: "Alex Morgan",
          countryCode: "TR",
          preferredSimulator: Simulator.MSFS_2024,
          avatarUrl: "/images/avl-profile.webp",
          bio: "Long-haul enthusiast focused on disciplined virtual operations and precise dispatch planning.",
          joinedAt: new Date("2025-11-18T14:30:00.000Z"),
          lastSeenAt: now,
        },
      },
    },
  });

  await prisma.$executeRawUnsafe(
    `SELECT setval('"PilotProfile_pilotNumber_seq"', GREATEST((SELECT MAX("pilotNumber") FROM "PilotProfile"), 1042), true)`,
  );

  console.info(
    "Seeded development-only account pilot@avlnetwork.test (AVL1042).",
  );
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
