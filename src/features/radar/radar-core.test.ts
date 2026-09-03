import { afterEach, describe, expect, it } from "vitest";

import {
  defaultRadarFilters,
  defaultRadarSettings,
  defaultRadarWeatherSettings,
  radarConfig,
} from "./config/radar-config";
import { generateRadarFixture } from "@/test/fixtures/radar/generate-aircraft";
import { radarRepository } from "./stores/radar-repository";
import { filterAircraft } from "./utils/filter-aircraft";
import {
  interpolatePosition,
  PositionInterpolator,
} from "./utils/interpolation";
import { buildRadarUrl, parseRadarUrl } from "./utils/radar-url";
import { searchAircraft } from "./utils/search-aircraft";

describe("radar deterministic fixtures", () => {
  it.each([40, 100, 500])("creates %i complete, unique aircraft", (count) => {
    const aircraft = generateRadarFixture(count);
    expect(aircraft).toHaveLength(count);
    expect(new Set(aircraft.map((item) => item.connectionId)).size).toBe(count);
    expect(
      aircraft.every(
        (item) =>
          item.routeWaypoints.length >= 3 &&
          item.recentPositionHistory.length > 0,
      ),
    ).toBe(true);
  });
});

describe("radar movement", () => {
  const base = generateRadarFixture(1)[0]!.position;

  it("interpolates heading through north by the shortest arc", () => {
    const previous = {
      ...base,
      heading: 350,
      timestamp: "2026-01-01T00:00:00.000Z",
    };
    const next = {
      ...base,
      heading: 10,
      timestamp: "2026-01-01T00:00:02.000Z",
    };
    expect(
      interpolatePosition(
        previous,
        next,
        Date.parse("2026-01-01T00:00:01.000Z"),
      ).heading,
    ).toBe(0);
  });

  it("keeps longitude interpolation stable across the date line", () => {
    const previous = {
      ...base,
      longitude: 179,
      timestamp: "2026-01-01T00:00:00.000Z",
    };
    const next = {
      ...base,
      longitude: -179,
      timestamp: "2026-01-01T00:00:02.000Z",
    };
    expect(
      Math.abs(
        interpolatePosition(
          previous,
          next,
          Date.parse("2026-01-01T00:00:01.000Z"),
        ).longitude,
      ),
    ).toBe(180);
  });

  it("bounds position buffers and extrapolation", () => {
    const interpolator = new PositionInterpolator();
    for (let index = 0; index < 10; index += 1)
      interpolator.push("a", {
        ...base,
        timestamp: new Date(index * 2_000).toISOString(),
      });
    expect(interpolator.bufferedPositionCount).toBe(3);
    const sampled = interpolator.sample(
      "a",
      Date.parse(base.timestamp) + 99_000,
    );
    expect(sampled).toBeDefined();
    interpolator.clear();
    expect(interpolator.bufferedPositionCount).toBe(0);
  });
});

describe("radar discovery and filters", () => {
  const aircraft = generateRadarFixture(40);

  it("searches all supported identity and route fields", () => {
    const first = aircraft[0]!;
    for (const query of [
      first.callsign,
      first.pilotDisplayName,
      first.pilotId,
      first.aircraftIcao,
      first.airlineIcao,
      first.registration,
      first.departureIcao,
      first.destinationIcao,
    ])
      expect(searchAircraft(aircraft, query)).toContainEqual(first);
  });

  it("applies operational filter families together", () => {
    const target = aircraft.find(
      (item) => !item.position.onGround && item.connectionQuality === "good",
    )!;
    const filters = {
      ...defaultRadarFilters,
      groundMode: "airborne" as const,
      aircraftTypes: [target.aircraftIcao],
      categories: [target.aircraftCategory],
      airlineIcao: target.airlineIcao,
      departureIcao: target.departureIcao,
      destinationIcao: target.destinationIcao,
      simulators: [target.simulator],
      minimumAltitude: target.position.pressureAltitude - 1,
      maximumAltitude: target.position.pressureAltitude + 1,
      minimumSpeed: target.position.groundSpeed - 1,
      maximumSpeed: target.position.groundSpeed + 1,
      connectionQualities: [target.connectionQuality],
    };
    expect(filterAircraft(aircraft, filters)).toEqual([target]);
  });

  it("supports vertical, emergency, stale, and disabled modes", () => {
    expect(
      filterAircraft(aircraft, {
        ...defaultRadarFilters,
        verticalProfile: "climbing",
      }).every((item) => item.position.verticalSpeed >= 300),
    ).toBe(true);
    expect(
      filterAircraft(aircraft, {
        ...defaultRadarFilters,
        emergencyOnly: true,
      }).map((item) => item.squawk),
    ).toContain("7700");
    expect(
      filterAircraft(aircraft, { ...defaultRadarFilters, staleOnly: true }),
    ).toHaveLength(0);
    expect(
      filterAircraft(aircraft, { ...defaultRadarFilters, enabled: false }),
    ).toHaveLength(40);
  });
});

describe("radar persistence and URLs", () => {
  afterEach(() => window.localStorage.clear());

  it("round-trips selected aircraft and map state", () => {
    const url = buildRadarUrl(
      { latitude: 41.01, longitude: 28.97, zoom: 8, bearing: 14, pitch: 32 },
      "AVL123",
      true,
    );
    expect(parseRadarUrl(url.split("?")[1] ?? "")).toMatchObject({
      aircraft: "AVL123",
      follow: true,
      map: {
        latitude: 41.01,
        longitude: 28.97,
        zoom: 8,
        bearing: 14,
        pitch: 32,
      },
    });
  });

  it("uses the Europe and Turkiye defaults when map parameters are absent", () => {
    expect(parseRadarUrl("").map).toEqual(radarConfig.defaultMapState);
    expect(parseRadarUrl("lat=&lon=%20&zoom=&bearing=&pitch=").map).toEqual(
      radarConfig.defaultMapState,
    );
  });

  it("clamps invalid shared map values", () => {
    expect(
      parseRadarUrl("lat=999&lon=-999&zoom=80&pitch=90").map,
    ).toMatchObject({ latitude: 85, longitude: -180, zoom: 18, pitch: 70 });
  });

  it("restores defaults after corrupt local storage", () => {
    window.localStorage.setItem("avl:radar:settings:v1", "not-json");
    expect(radarRepository.getSettings()).toEqual(defaultRadarSettings);
    radarRepository.addRecentSearch("avl123");
    radarRepository.addRecentSearch("AVL123");
    expect(radarRepository.getRecentSearches()).toEqual(["AVL123"]);
  });

  it("forces ATC sectors off even when an old preference enabled them", () => {
    window.localStorage.setItem(
      "avl:radar:settings:v3",
      JSON.stringify({ ...defaultRadarSettings, showAtcSectors: true }),
    );
    expect(radarRepository.getSettings().showAtcSectors).toBe(false);
  });

  it("validates and clamps persisted weather settings", () => {
    window.localStorage.setItem(
      "avl:radar:weather:v1",
      JSON.stringify({ layer: "precipitationRadar", opacity: 5 }),
    );
    expect(radarRepository.getWeatherSettings()).toEqual({
      ...defaultRadarWeatherSettings,
      opacity: 0.9,
    });

    window.localStorage.setItem("avl:radar:weather:v1", "not-json");
    expect(radarRepository.getWeatherSettings()).toEqual(
      defaultRadarWeatherSettings,
    );

    window.localStorage.setItem(
      "avl:radar:weather:v2",
      JSON.stringify({ layer: "temperature", opacity: 0.55 }),
    );
    expect(radarRepository.getWeatherSettings()).toEqual({
      version: 2,
      layer: "temperature",
      opacity: 0.55,
    });
  });
});
