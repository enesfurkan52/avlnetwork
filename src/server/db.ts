import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

import { getServerEnvironment } from "./env";

const globalDatabase = globalThis as unknown as {
  avlPrisma?: PrismaClient;
};

export function getDatabase(): PrismaClient {
  if (!globalDatabase.avlPrisma) {
    const environment = getServerEnvironment();
    globalDatabase.avlPrisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: environment.databaseUrl }),
    });
  }
  return globalDatabase.avlPrisma;
}
