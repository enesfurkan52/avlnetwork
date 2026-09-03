import { expect, test, type Locator } from "@playwright/test";
import { readFileSync } from "node:fs";

import { expectNoHorizontalOverflow } from "./accessibility";
import { submitDevelopmentSignIn } from "./auth";
import {
  installNetworkRadarFixture,
  installUnavailableNetworkRadarFixture,
} from "./network-radar-fixture";

test.describe.configure({ timeout: 90_000 });

async function signInForRadar(page: import("@playwright/test").Page) {
  await installNetworkRadarFixture(page);
  await page.goto(`/sign-in?returnTo=${encodeURIComponent("/radar")}`);
  await submitDevelopmentSignIn(page);
  await expect(page).toHaveURL(/\/radar(?:\?|$)/);
}

async function expectRadarAircraft(page: import("@playwright/test").Page) {
  await expect(page.getByText(/40 aircraft/)).toBeVisible({ timeout: 15_000 });
}

async function expectPanelBesideToolbar(toolbar: Locator, panel: Locator) {
  const [toolbarBox, panelBox] = await Promise.all([
    toolbar.boundingBox(),
    panel.boundingBox(),
  ]);

  expect(toolbarBox).not.toBeNull();
  expect(panelBox).not.toBeNull();
  expect(toolbarBox!.x + toolbarBox!.width).toBeLessThanOrEqual(panelBox!.x);
}

async function expectPanelInsideRadarViewport(
  header: Locator,
  statusBar: Locator,
  panel: Locator,
) {
  const [headerBox, statusBarBox, panelBox] = await Promise.all([
    header.boundingBox(),
    statusBar.boundingBox(),
    panel.boundingBox(),
  ]);

  expect(headerBox).not.toBeNull();
  expect(statusBarBox).not.toBeNull();
  expect(panelBox).not.toBeNull();
  expect(panelBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
  expect(panelBox!.y + panelBox!.height).toBeLessThanOrEqual(statusBarBox!.y);
}

test("radar denies guests and preserves its return path", async ({ page }) => {
  await page.goto("/radar?aircraft=AVL110&follow=true");
  await expect(page).toHaveURL(
    /\/sign-in\?returnTo=(?:%2F|%2f)radar(?:%3F|%3f)aircraft(?:%3D|%3d)AVL110/,
  );
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});

test("radar leaves the blocking connection screen when realtime is unavailable", async ({
  page,
}) => {
  await installUnavailableNetworkRadarFixture(page);
  await page.goto(`/sign-in?returnTo=${encodeURIComponent("/radar")}`);
  await submitDevelopmentSignIn(page);
  await expect(page).toHaveURL(/\/radar(?:\?|$)/);

  await expect(page.getByTestId("radar-realtime-status")).toContainText(
    "AVL realtime service unavailable",
  );
  await expect(
    page.getByText("Connecting to AVL Network…", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("application", {
      name: "Interactive live flight radar map",
    }),
  ).toBeVisible();
});

test("filter and settings panels stay inside the radar viewport", async ({
  page,
}, testInfo) => {
  await page.setViewportSize(
    (testInfo.project.use.viewport?.width ?? 1440) <= 375
      ? { height: 480, width: 360 }
      : { height: 640, width: 1280 },
  );
  await signInForRadar(page);
  await expectRadarAircraft(page);

  const header = page.locator("header");
  const statusBar = page.getByRole("contentinfo", {
    name: "Radar network status",
  });

  for (const panel of [
    {
      name: "Radar filters",
      trigger: /Open radar filters/,
    },
    {
      name: "Radar settings",
      trigger: "Open radar settings",
    },
  ]) {
    await page.getByRole("button", { name: panel.trigger }).click();
    const dialog = page.getByRole("dialog", { name: panel.name });

    await expect(dialog).toBeVisible();
    await expectPanelInsideRadarViewport(header, statusBar, dialog);
    await expect(dialog).toHaveCSS("overflow-y", "auto");
    expect(
      await dialog.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    ).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeAttached();
  }

  await expectNoHorizontalOverflow(page);
});

test("aircraft list and filters are mutually exclusive while settings remain independent", async ({
  page,
}) => {
  await signInForRadar(page);
  await expectRadarAircraft(page);

  const aircraftList = page.getByRole("region", {
    name: "Online aircraft list",
  });
  const filters = page.getByRole("dialog", { name: "Radar filters" });

  await page.getByRole("button", { name: "Open online aircraft list" }).click();
  await expect(aircraftList).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(aircraftList).not.toBeVisible();

  await page.getByRole("button", { name: "Open online aircraft list" }).click();
  await expect(aircraftList).toBeVisible();

  await page.getByRole("button", { name: /Open radar filters/ }).click();
  await expect(filters).toBeVisible();
  await expect(aircraftList).not.toBeVisible();

  await page.getByRole("button", { name: "Open online aircraft list" }).click();
  await expect(aircraftList).toBeVisible();
  await expect(filters).not.toBeAttached();

  await page
    .getByRole("button", { name: "Open radar settings" })
    .click({ force: true });
  await expect(
    page.getByRole("dialog", { name: "Radar settings" }),
  ).toBeVisible();
  await expect(aircraftList).toBeVisible();
});

test("weather selections update live OpenWeather Maps 1.0 tiles", async ({
  page,
}) => {
  test.slow();
  const requests: Array<{ path: string }> = [];
  const directProviderRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith(".openweathermap.org")) {
      directProviderRequests.push(request.url());
    }
  });
  const tilePng = readFileSync("public/images/avl-network-logo.png");
  await page.route("**/api/v1/radar/weather/**", async (route) => {
    const url = new URL(route.request().url());
    requests.push({
      path: url.pathname,
    });
    await route.fulfill({
      body: tilePng,
      contentType: "image/png",
      status: 200,
    });
  });

  await signInForRadar(page);
  await expectRadarAircraft(page);
  await page.getByRole("button", { name: "Open online aircraft list" }).click();
  const aircraftList = page.getByRole("region", {
    name: "Online aircraft list",
  });
  await expect(aircraftList).toBeVisible();
  await page.getByRole("button", { name: "Open weather layers" }).click();
  const weather = page.getByRole("dialog", { name: "Weather" });
  await expect(weather).toBeVisible();
  await expect(aircraftList).not.toBeVisible();
  await expect(
    weather.getByRole("button", { name: "Weather Request" }),
  ).toHaveCount(0);

  const clouds = weather.getByLabel("Clouds", { exact: true });
  if (await clouds.isDisabled()) {
    await expect(
      weather.getByText("Weather layers are temporarily unavailable."),
    ).toBeVisible();
    await expect(page.locator("[data-weather-layer]")).toHaveAttribute(
      "data-weather-layer",
      "none",
    );
    expect(requests).toHaveLength(0);
    return;
  }

  const layers = [
    ["Clouds", "/api/v1/radar/weather/clouds/"],
    ["Precipitation", "/api/v1/radar/weather/precipitation/"],
    ["Pressure", "/api/v1/radar/weather/pressure/"],
    ["Temperature", "/api/v1/radar/weather/temperature/"],
    ["Wind speed", "/api/v1/radar/weather/wind/"],
  ] as const;

  for (const [label, path] of layers) {
    requests.length = 0;
    await weather.getByLabel(label, { exact: true }).check();
    await expect
      .poll(() => requests.some((request) => request.path.includes(path)))
      .toBe(true);
    await expect(weather.getByText("Weather layer is live")).toBeVisible();
  }

  expect(directProviderRequests).toHaveLength(0);

  const map = page.getByRole("application", {
    name: "Interactive live flight radar map",
  });
  await weather.getByLabel("Weather layer opacity").fill("0.75");
  await expect(map).toHaveAttribute("data-weather-opacity", "0.75");
  await weather.getByLabel("None", { exact: true }).check();
  await expect(map).toHaveAttribute("data-weather-layer", "none");

  await page.getByRole("button", { name: /Open radar filters/ }).click();
  await expect(weather).not.toBeAttached();
  await expect(
    page.getByRole("dialog", { name: "Radar filters" }),
  ).toBeVisible();
});

test("authenticated navigation opens the interactive radar workflow", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signInForRadar(page);
  await expect(page.getByText("AVL Network", { exact: true })).toBeVisible();
  await expectRadarAircraft(page);
  const map = page.getByRole("application", {
    name: "Interactive live flight radar map",
  });
  await expect(map.locator(".maplibregl-canvas")).toBeVisible();
  await expect(map).toHaveAttribute("data-basemap-ready", /^(?:true|false)$/);
  await expect(page.getByText("OpenStreetMap contributors")).toBeVisible();
  await expect(page.getByText("Zoom 4.2")).toBeVisible();

  await page.getByRole("button", { name: "Open online aircraft list" }).click();
  const aircraftList = page.getByRole("region", {
    name: "Online aircraft list",
  });
  await expect(aircraftList).toBeVisible();
  await aircraftList
    .getByRole("button", { name: /^AVL110/ })
    .dispatchEvent("click");
  await expect(
    page.locator("h2:visible", { hasText: /^AVL110$/ }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Follow aircraft" }).click();
  await expect(
    page.getByRole("button", { name: "Stop following" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Fit route" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Hide trail" })).toHaveCount(0);

  await expectNoHorizontalOverflow(page);
});

test("desktop radar search keeps its subtle right offset", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.use.viewport?.width !== 1440);
  await page.setViewportSize({ width: 1920, height: 900 });
  await signInForRadar(page);

  const [headerBox, searchBox] = await Promise.all([
    page.locator("header").boundingBox(),
    page.getByRole("combobox", { name: "Search live aircraft" }).boundingBox(),
  ]);
  expect(headerBox).not.toBeNull();
  expect(searchBox).not.toBeNull();
  const radarLogo = page.getByTestId("radar-header-logo");
  await expect(radarLogo).toBeVisible();
  await expect(radarLogo).toHaveAttribute("src", /radar-header-logo\.png/);
  await expect(radarLogo).toHaveCSS("height", "40px");
  const radarHeader = page.getByTestId("radar-header");
  await expect(radarHeader).toHaveClass(/bg-background\/\[0\.88\]/);
  await expect(
    page.getByText("AVIATION LOUNGE RADAR", { exact: true }).locator("svg"),
  ).toHaveCount(0);
  await expect(page.locator('link[rel="icon"][href*="icon.png"]')).toHaveCount(
    1,
  );
  const manifestResponse = await page.request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBe(true);
  const manifest = (await manifestResponse.json()) as {
    icons?: { src: string; sizes: string; type: string }[];
  };
  expect(manifest.icons).toContainEqual({
    src: "/icon.png",
    sizes: "512x512",
    type: "image/png",
  });
  expect(
    Math.abs(
      searchBox!.x +
        searchBox!.width / 2 -
        (headerBox!.x + headerBox!.width / 2) -
        12,
    ),
  ).toBeLessThanOrEqual(1);
});

test("aircraft hover card uses the dark AVL radar surface", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.use.viewport?.width !== 1440);
  await signInForRadar(page);
  const search = page.getByRole("combobox", { name: "Search live aircraft" });
  await search.fill("AVL110");
  await expect(page.getByRole("option", { name: /AVL110/ })).toBeVisible();
  await search.press("Enter");

  const map = page.getByRole("application", {
    name: "Interactive live flight radar map",
  });
  const mapBox = await map.boundingBox();
  expect(mapBox).not.toBeNull();
  await expect(map).toHaveAttribute("data-basemap-ready", "true", {
    timeout: 15_000,
  });
  await page.waitForTimeout(1_500);
  const popup = page.locator(".radar-aircraft-popup");
  const popupContent = popup.locator(".maplibregl-popup-content");
  await page.mouse.move(mapBox!.x + 8, mapBox!.y + 8);
  await page.mouse.move(
    mapBox!.x + mapBox!.width / 2,
    mapBox!.y + mapBox!.height / 2,
  );
  await expect(popup).toBeVisible();
  await expect(popupContent).toContainText("AVL110");
  await expect(popupContent).toHaveCSS("border-radius", "16px");
  await expect(popupContent).not.toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(popupContent.locator("strong")).toHaveCSS(
    "color",
    "rgb(244, 247, 251)",
  );
});

test("signed-in public navigation exposes the marked radar control", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await submitDevelopmentSignIn(page);
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Open AVL Network Radar" }),
  ).toBeVisible();
});

test("mobile radar panels preserve the left tool rail", async ({
  page,
}, testInfo) => {
  test.skip((testInfo.project.use.viewport?.width ?? 1440) > 375);
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 360, height: 800 });
  await signInForRadar(page);
  await expectRadarAircraft(page);

  const toolbar = page.getByRole("toolbar", { name: "Radar tools" });
  await page.getByRole("button", { name: "Open online aircraft list" }).click();
  const aircraftListPanel = page.getByRole("dialog", {
    name: "Online aircraft",
  });
  await expect(aircraftListPanel).toHaveAttribute("data-motion-panel", "left");
  const aircraftList = page.getByRole("region", {
    name: "Online aircraft list",
  });
  await expect(aircraftList).toBeVisible();
  await expectPanelBesideToolbar(toolbar, aircraftList);
  await expect(
    aircraftList.getByRole("button", { name: /Follow AVL/ }).first(),
  ).toBeVisible();
  await aircraftList
    .getByRole("button", { name: "Close aircraft list" })
    .click();

  await page.getByRole("button", { name: /Open radar filters/ }).click();
  const filters = page.getByRole("dialog", { name: "Radar filters" });
  await expect(filters).toHaveAttribute("data-motion-panel", "left");
  await expectPanelBesideToolbar(toolbar, filters);
  await expectPanelInsideRadarViewport(
    page.locator("header"),
    page.getByRole("contentinfo", { name: "Radar network status" }),
    filters,
  );
  await expect(filters).toHaveCSS("overflow-y", "auto");
  await page.keyboard.press("Escape");
  await expect(filters).not.toBeAttached();

  await page
    .getByRole("button", { name: "Open radar settings" })
    .dispatchEvent("click");
  const settings = page.getByRole("dialog", { name: "Radar settings" });
  await expectPanelInsideRadarViewport(
    page.locator("header"),
    page.getByRole("contentinfo", { name: "Radar network status" }),
    settings,
  );
  await expect(settings).toHaveCSS("overflow-y", "auto");
  await page.keyboard.press("Escape");
  await expect(settings).not.toBeAttached();

  const search = page.getByRole("combobox", { name: "Search live aircraft" });
  await search.fill("AVL110");
  await search.press("Enter");
  const details = page.getByRole("dialog", { name: "Aircraft details" });
  await expect(details).toBeVisible();
  await expect(details).toHaveAttribute("data-motion-panel", "bottom");
  await expectPanelBesideToolbar(toolbar, details);
  await expectNoHorizontalOverflow(page);
});
