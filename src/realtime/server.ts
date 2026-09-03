import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

async function main(): Promise<void> {
  await import("./runtime");
}

void main().catch((error: unknown) => {
  console.error("AVL realtime service failed to start", {
    message: error instanceof Error ? error.message : "unknown",
  });
  process.exitCode = 1;
});
