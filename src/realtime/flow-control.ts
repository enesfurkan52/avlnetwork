export type OutboundFlowDecision = "send" | "drop" | "close";

export interface OutboundFlowResult {
  decision: OutboundFlowDecision;
  pressureStartedAt: number | null;
}

export function decideOutboundFlow(input: {
  bufferedBytes: number;
  pressureStartedAt: number | null;
  nowMilliseconds: number;
  lossy: boolean;
  softLimitBytes: number;
  maxPressureMilliseconds: number;
}): OutboundFlowResult {
  if (input.bufferedBytes <= input.softLimitBytes) {
    return { decision: "send", pressureStartedAt: null };
  }

  const pressureStartedAt = input.pressureStartedAt ?? input.nowMilliseconds;
  const hardLimitBytes = input.softLimitBytes * 4;
  if (
    input.bufferedBytes >= hardLimitBytes ||
    input.nowMilliseconds - pressureStartedAt >= input.maxPressureMilliseconds
  ) {
    return { decision: "close", pressureStartedAt };
  }

  return {
    decision: input.lossy ? "drop" : "send",
    pressureStartedAt,
  };
}
