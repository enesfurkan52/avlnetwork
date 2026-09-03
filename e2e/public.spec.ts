import { expect, test, type Page } from "@playwright/test";

import {
  expectNoHorizontalOverflow,
  expectNoSeriousAccessibilityViolations,
} from "./accessibility";

const runtimeErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
});

test.beforeEach(async ({ page }, testInfo) => {
  if (!testInfo.title.includes("public test welcome appears once")) {
    await page.addInitScript(() => {
      if (
        window.location.protocol === "http:" ||
        window.location.protocol === "https:"
      ) {
        window.localStorage.setItem(
          "avl:public-test-welcome:dismissed:v1",
          "1",
        );
      }
    });
  }
});

test.afterEach(async ({ page }) => {
  const errors = runtimeErrors.get(page) ?? [];
  expect(errors, `Unexpected browser errors:\n${errors.join("\n")}`).toEqual(
    [],
  );
});

const publicRoutes = [
  ["/", /A flight network is taking shape/i],
  ["/docs", "How AVL Network works today"],
  ["/security", "Protection close to the data"],
  ["/rules", "Network rules"],
  ["/announcements", "Network announcements"],
  ["/downloads", "AVLpilot"],
  ["/support", "How can we help?"],
  ["/sign-in", "Welcome back"],
  ["/forgot-pilot-id", "What’s my Pilot ID?"],
  ["/register", "Create your pilot account"],
] as const;

test.describe("public routes", () => {
  for (const [path, heading] of publicRoutes) {
    test(`${path} renders without overflow or serious accessibility violations`, async ({
      page,
    }) => {
      const response = await page.goto(path);
      expect(response?.ok(), `${path} should return HTTP success`).toBe(true);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expectNoSeriousAccessibilityViolations(page);
    });
  }
});

test("public header presents the responsive Aviation Lounge brand group", async ({
  page,
}) => {
  await page.goto("/");
  const viewportWidth = page.viewportSize()?.width ?? 0;
  const homeLink = page
    .getByRole("banner")
    .getByRole("link", { name: "AVL Network home" });
  const brandName = homeLink.getByText("AVIATION LOUNGE", { exact: true });
  const expectedTranslation =
    viewportWidth >= 1408
      ? -80
      : viewportWidth >= 1344
        ? -64
        : viewportWidth >= 1024
          ? -40
          : viewportWidth >= 768
            ? -32
            : 0;

  await expect(homeLink).toBeVisible();
  if (viewportWidth < 768) {
    await expect(brandName).toBeHidden();
  } else {
    await expect(brandName).toBeVisible();
    await expect(brandName).toHaveCSS("color", "rgb(102, 217, 207)");
    await expect(brandName).toHaveCSS("font-size", "13px");
    await expect(homeLink).toHaveCSS("column-gap", "20px");
  }
  await expect
    .poll(() =>
      homeLink.evaluate((element) => {
        const container = element.parentElement;
        if (!container) return Number.NaN;
        const containerStyle = getComputedStyle(container);
        const unshiftedLeft =
          container.getBoundingClientRect().left +
          Number.parseFloat(containerStyle.paddingLeft);
        return Math.round(element.getBoundingClientRect().left - unshiftedLeft);
      }),
    )
    .toBe(expectedTranslation);
  await homeLink.focus();
  await expect(homeLink).toBeFocused();
  await expectNoHorizontalOverflow(page);
});

test("public test welcome appears once with release-backed actions", async ({
  page,
}) => {
  const installerUrl =
    "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe";
  await page.route("**/api/v1/downloads/current", async (route) => {
    await route.fulfill({
      body: JSON.stringify({
        policy: {
          minimumVersion: "1.1.0",
          latestVersion: "1.1.0",
          downloadUrl: installerUrl,
          message: null,
          updatedAtUtc: "2026-07-22T00:00:00.000Z",
        },
        release: {
          productName: "AVLpilot",
          version: "1.1.0",
          channel: "stable",
          distribution: "publicTest",
          platform: "windows",
          architecture: "x64",
          fileSizeMb: 148,
          publishedAtUtc: "2026-07-22T00:00:00.000Z",
          downloadUrl: installerUrl,
          isDownloadConfigured: true,
          changelog: [],
          requirements: [],
          installationSteps: [],
        },
      }),
      contentType: "application/json",
      status: 200,
    });
  });

  await page.goto("/");
  const dialog = page.getByRole("dialog", {
    name: "AVLpilot 1.1.0 Public Test is live.",
  });
  await expect(dialog).toBeVisible();
  const dialogBounds = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(dialogBounds).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(dialogBounds!.x).toBeGreaterThanOrEqual(0);
  expect(dialogBounds!.y).toBeGreaterThanOrEqual(0);
  expect(dialogBounds!.x + dialogBounds!.width).toBeLessThanOrEqual(
    viewport!.width,
  );
  expect(dialogBounds!.y + dialogBounds!.height).toBeLessThanOrEqual(
    viewport!.height,
  );
  await expect(
    dialog.getByRole("link", { name: "Download AVLpilot 1.1.0" }),
  ).toHaveAttribute("href", installerUrl);
  await expect(
    dialog.getByRole("link", { name: "Join AVL Network" }),
  ).toHaveAttribute("href", "/register");
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousAccessibilityViolations(page, {
    include: ['[role="dialog"]'],
  });

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(dialog).toBeHidden();
});

test("cinematic hero uses the bundled A350 and a 1.8 second title reveal", async ({
  page,
}) => {
  await page.goto("/");
  const title = page.getByRole("heading", {
    name: "A flight network is taking shape.",
  });
  const aircraft = page.getByRole("img", {
    name: "Unbranded Airbus A350 flying above cloud layers at blue hour",
  });
  await expect(title).toBeVisible();
  await expect(aircraft).toBeVisible();
  await expect
    .poll(() =>
      aircraft.evaluate(
        (image: HTMLImageElement) =>
          image.complete && image.naturalWidth > image.naturalHeight,
      ),
    )
    .toBe(true);
  await expect(title).toHaveCSS("animation-duration", "1.8s");
  await expectNoHorizontalOverflow(page);
});

test("cinematic hero resolves directly to its final state with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const title = page.getByRole("heading", {
    name: "A flight network is taking shape.",
  });
  await expect(title).toHaveCSS("animation-name", "none");
  await expect(title).toHaveCSS("color", "rgb(244, 247, 251)");
});

test("landing statistics exactly reflect the real statistics API", async ({
  page,
  request,
}) => {
  const response = await request.get("/api/v1/statistics/network");
  expect(response.ok()).toBe(true);
  const statistics = (await response.json()) as {
    registeredPilots: number;
    flightsCompleted: number;
    flightHours: number;
    distanceNm: number;
    supportedSimulators: number;
  };
  expect(statistics.supportedSimulators).toBe(2);

  await page.goto("/");
  const values = page.getByRole("region", {
    name: "Current network statistics",
  });
  for (const [label, value] of [
    ["Registered pilots", statistics.registeredPilots],
    ["Completed flights", statistics.flightsCompleted],
    ["Recorded hours", statistics.flightHours],
    ["Nautical miles", statistics.distanceNm],
  ] as const) {
    const item = values.locator("div", { hasText: label });
    await expect(item.locator("dd")).toHaveText(value.toLocaleString("en-US"));
  }
  await expect(
    page.getByText("Microsoft Flight Simulator 2020", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Microsoft Flight Simulator 2024", { exact: true }),
  ).toBeVisible();
});

test("public content endpoints expose published data with shared-cache policy", async ({
  request,
}) => {
  const announcementsPath = "/api/v1/announcements?page=1&pageSize=20";
  const paths = [
    announcementsPath,
    "/api/v1/downloads/current",
    "/api/v1/support/faqs",
  ] as const;
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.ok(), `${path} should return HTTP success`).toBe(true);
    expect(response.headers()["cache-control"]).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
  }

  const announcementsResponse = await request.get(announcementsPath);
  const announcements = (await announcementsResponse.json()) as {
    items: { slug: string }[];
  };
  if (announcements.items[0]) {
    const detailPath = `/api/v1/announcements/${announcements.items[0].slug}`;
    const detailResponse = await request.get(detailPath);
    expect(
      detailResponse.ok(),
      `${detailPath} should return HTTP success`,
    ).toBe(true);
    expect(detailResponse.headers()["cache-control"]).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
  }
});

test("downloads reflect the exact release API state", async ({
  page,
  request,
}) => {
  const response = await request.get("/api/v1/downloads/current");
  expect(response.ok()).toBe(true);
  const payload = (await response.json()) as {
    release: null | {
      downloadUrl: string | null;
      isDownloadConfigured: boolean;
    };
  };

  await page.goto("/downloads");
  const downloadLink = page.getByRole("link", { name: /download avlpilot/i });
  if (payload.release?.isDownloadConfigured && payload.release.downloadUrl) {
    await expect(downloadLink).toHaveAttribute(
      "href",
      payload.release.downloadUrl,
    );
  } else {
    await expect(
      page.getByText("Official installer is not currently published.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(downloadLink).toHaveCount(0);
  }
});

test("published FAQs and announcements are loaded from their APIs", async ({
  page,
  request,
}) => {
  const announcementsResponse = await request.get(
    "/api/v1/announcements?page=1&pageSize=20",
  );
  const announcements = (await announcementsResponse.json()) as {
    items: { title: string }[];
  };
  await page.goto("/announcements");
  if (announcements.items[0]) {
    await expect(
      page.getByRole("link", {
        name: announcements.items[0].title,
        exact: true,
      }),
    ).toBeVisible();
  } else {
    await expect(
      page.getByText("No announcements match these filters", { exact: true }),
    ).toBeVisible();
  }

  const faqsResponse = await request.get("/api/v1/support/faqs");
  const faqs = (await faqsResponse.json()) as { question: string }[];
  await page.goto("/support");
  if (faqs[0]) {
    await expect(
      page.getByRole("button", { name: faqs[0].question }),
    ).toBeVisible();
  }
});

test("contact support creates a persisted ticket reference", async ({
  page,
}, testInfo) => {
  const viewport = page.viewportSize()?.width ?? 0;
  await page.setExtraHTTPHeaders({
    "x-avl-client-ip": `198.51.${testInfo.project.name.length}.${viewport % 250}`,
  });
  await page.goto("/support#contact-support");
  await page.getByLabel("Name", { exact: true }).fill("Browser Test Pilot");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`browser-${testInfo.project.name}@e2e-test.invalid`);
  await page
    .getByLabel("Subject", { exact: true })
    .fill("Production support persistence");
  await page
    .getByLabel("Message", { exact: true })
    .fill("Please record this isolated browser support integration request.");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(
    page.getByRole("heading", { name: "Support request received" }),
  ).toBeVisible();
  await expect(page.getByText(/^AVL-\d{6}-[A-Z0-9]+$/)).toBeVisible();
});

test("public copy contains no demo, mock, preview-release, or unsupported simulator claims", async ({
  page,
}) => {
  for (const path of [
    "/",
    "/docs",
    "/security",
    "/announcements",
    "/downloads",
    "/support",
  ]) {
    await page.goto(path);
    const text = (await page.locator("body").innerText()).toLowerCase();
    expect(text).not.toMatch(/\b(mock|demo)\b/);
    expect(text).not.toContain("preview release");
    expect(text).not.toContain("x-plane");
    expect(text).not.toContain("prepar3d");
  }
});

test("keyboard navigation exposes the skip link and responsive menu", async ({
  page,
}) => {
  await page.goto("/");
  const mainContent = page.locator("#main-content");
  await expect(mainContent).toBeVisible();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await skip.press("Enter");
  await expect(mainContent).toBeFocused();

  if ((page.viewportSize()?.width ?? 1280) < 768) {
    const menu = page.getByRole("button", { name: "Open navigation" });
    await menu.focus();
    await menu.press("Enter");
    await expect(
      page.getByRole("navigation", { name: "Mobile" }),
    ).toBeVisible();
  }
});

test("guest admin access is denied at the server boundary", async ({
  page,
}) => {
  await page.goto("/admin/announcements");
  await expect(page).toHaveURL(
    /\/sign-in\?returnTo=(?:%2F|%2f)admin(?:%2F|%2f)announcements$/,
  );
});

test("Pilot ID reminder is reachable, accessible, and keeps its response generic", async ({
  page,
}) => {
  let requestBody: unknown;
  await page.route("**/api/v1/auth/pilot-id-reminder", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      contentType: "application/json",
      status: 202,
      body: JSON.stringify({
        accepted: true,
        message:
          "If the credentials match an active verified account, the Pilot ID has been sent by email.",
      }),
    });
  });

  await page.goto("/sign-in");
  const reminderLink = page.getByRole("link", {
    name: "What’s my Pilot ID?",
  });
  await reminderLink.focus();
  await expect(reminderLink).toBeFocused();
  await reminderLink.press("Enter");
  await expect(page).toHaveURL(/\/forgot-pilot-id$/);
  await expect(
    page.getByRole("heading", { name: "What’s my Pilot ID?" }),
  ).toBeVisible();

  await page.getByLabel("Email address").fill("pilot@example.com");
  await page.getByLabel("Password", { exact: true }).fill("PrivatePassword1!");
  await page.getByRole("button", { name: "Email my Pilot ID" }).click();

  await expect(
    page.getByRole("heading", { name: "Pilot ID request accepted" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "This response does not confirm whether an account or credential is valid. Delivery is limited to active, verified pilot accounts.",
    ),
  ).toBeVisible();
  expect(requestBody).toEqual({
    email: "pilot@example.com",
    password: "PrivatePassword1!",
  });
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousAccessibilityViolations(page);
});
