import { afterEach, describe, expect, it, vi } from "vitest";

import {
  controllerPollIntervalMs,
  parseVatsimControllers,
  VatsimControllerDataSource,
} from "./vatsim-controller-data-source";

describe("VATSIM controller data source", () => {
  afterEach(() => vi.useRealTimers());

  it("keeps operational facilities and drops observer/delivery positions", () => {
    const controllers = parseVatsimControllers({
      controllers: [
        { callsign: "LTAA_CTR", facility: 6, frequency: "128.100" },
        { callsign: "LTFM_APP", facility: 5, frequency: "120.500" },
        { callsign: "LTFM_GND", facility: 3, frequency: "121.800" },
        { callsign: "LTFM_ATIS", facility: 4, frequency: "128.650" },
        { callsign: "LTFM_DEL", facility: 2, frequency: "121.700" },
        { callsign: "SUP_OBS", facility: 0, frequency: "199.998" },
      ],
    });
    expect(controllers.map((item) => item.callsign)).toEqual([
      "LTAA_CTR",
      "LTFM_APP",
      "LTFM_GND",
      "LTFM_ATIS",
    ]);
    expect(controllers.map((item) => item.facility)).toEqual([
      "CTR",
      "APP",
      "GND",
      "ATIS",
    ]);
  });

  it("uses one 15 second scheduler and releases it on disconnect", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            general: { update_timestamp: "2026-07-18T00:00:00Z" },
            controllers: [],
          }),
          { status: 200 },
        ),
    );
    const listeners = new Map<string, EventListener>();
    const documentRef = {
      hidden: false,
      addEventListener: vi.fn((name: string, listener: EventListener) => {
        listeners.set(name, listener);
      }),
      removeEventListener: vi.fn((name: string) => listeners.delete(name)),
    };
    const source = new VatsimControllerDataSource(
      fetcher as unknown as typeof fetch,
      documentRef,
    );
    await source.connect();
    expect(fetcher).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(controllerPollIntervalMs);
    expect(fetcher).toHaveBeenCalledTimes(2);
    source.disconnect();
    await vi.advanceTimersByTimeAsync(controllerPollIntervalMs * 2);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(documentRef.removeEventListener).toHaveBeenCalledWith(
      "visibilitychange",
      expect.any(Function),
    );
  });
});
