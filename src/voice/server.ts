import { startVoiceControl } from "./control-runtime";

void startVoiceControl().catch((error: unknown) => {
  console.error("Voice control failed", {
    message: error instanceof Error ? error.message : "Unknown error",
  });
  process.exitCode = 1;
});
