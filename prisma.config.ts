import { config as loadEnvironment } from "dotenv";
import { defineConfig } from "prisma/config";

loadEnvironment({ path: ".env.local", quiet: true });
loadEnvironment({ quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Code generation must also work before local secrets are provisioned.
    // Runtime access still validates DATABASE_URL in src/server/env.ts.
    url:
      process.env.DATABASE_URL ??
      "postgresql://avl_network:unconfigured@localhost:5432/avl_network",
  },
});
