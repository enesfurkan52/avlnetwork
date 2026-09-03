// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./env", () => ({
  getServerEnvironment: () => ({
    openWeatherApiKey: "server-only-weather-key",
  }),
}));

import { buildWeatherUpstreamUrl, fetchWeatherTile } from "./weather";

describe("weather proxy security", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds only the fixed HTTPS OpenWeather Maps origin", () => {
    const url = buildWeatherUpstreamUrl("clouds", "4", "8", "7");

    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("tile.openweathermap.org");
    expect(url.port).toBe("");
    expect(url.pathname).toBe("/map/clouds_new/4/8/7.png");
    expect(url.searchParams.get("appid")).toBe("server-only-weather-key");
  });

  it.each([
    ["clouds", "clouds_new"],
    ["precipitation", "precipitation_new"],
    ["pressure", "pressure_new"],
    ["temperature", "temp_new"],
    ["wind", "wind_new"],
  ])("maps %s to the official Maps 1.0 layer", (layer, upstreamLayer) => {
    expect(buildWeatherUpstreamUrl(layer, "1", "0", "0").pathname).toBe(
      `/map/${upstreamLayer}/1/0/0.png`,
    );
  });

  it.each([
    ["unknown", "4", "8", "7"],
    ["clouds", "8", "8", "7"],
    ["clouds", "4", "16", "7"],
    ["clouds", "4", "8", "-1"],
  ])("rejects an invalid layer or tile", (layer, z, x, y) => {
    expect(() => buildWeatherUpstreamUrl(layer, z, x, y)).toThrow();
  });

  it("rejects provider redirects instead of following another host", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://example.com/leak" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchWeatherTile(buildWeatherUpstreamUrl("precipitation", "2", "1", "1")),
    ).rejects.toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({ redirect: "manual" }),
    );
  });

  it("accepts a bounded image response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { "content-type": "image/png" },
        }),
      ),
    );

    const tile = await fetchWeatherTile(
      buildWeatherUpstreamUrl("wind", "1", "0", "0"),
    );

    expect(tile.contentType).toBe("image/png");
    expect(tile.body.byteLength).toBe(3);
  });
});
