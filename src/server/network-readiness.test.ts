import { beforeEach, describe, expect, it, vi } from "vitest";

const hasReadyRealtimeMock = vi.hoisted(() => vi.fn());

vi.mock("@/realtime/network-state", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/realtime/network-state")>()),
  hasReadyRealtime: hasReadyRealtimeMock,
}));

import { requireRealtimeAvailable } from "./network";

describe("realtime availability guard", () => {
  beforeEach(() => hasReadyRealtimeMock.mockReset());

  it("allows network operations when a realtime instance is ready", async () => {
    hasReadyRealtimeMock.mockResolvedValueOnce(true);

    await expect(requireRealtimeAvailable()).resolves.toBeUndefined();
  });

  it("returns a safe service-unavailable problem without exposing infrastructure", async () => {
    hasReadyRealtimeMock.mockResolvedValueOnce(false);

    await expect(requireRealtimeAvailable()).rejects.toMatchObject({
      status: 503,
      detail:
        "AVL realtime service is temporarily unavailable. Please try again.",
      extensions: { code: "realtime_unavailable" },
    });
  });
});
