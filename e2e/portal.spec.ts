import { expect, test, type Page } from "@playwright/test";

import {
  expectNoHorizontalOverflow,
  expectNoSeriousAccessibilityViolations,
} from "./accessibility";
import { submitDevelopmentSignIn } from "./auth";

test.describe.configure({ mode: "serial" });

const runtimeErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);

  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`console: ${message.text()}`);
    }
  });
});

test.afterEach(async ({ page }) => {
  const errors = runtimeErrors.get(page) ?? [];
  expect(errors, `Unexpected browser errors:\n${errors.join("\n")}`).toEqual(
    [],
  );
});

async function signInWithDemo(page: Page, returnTo = "/dashboard") {
  await page.goto(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
  await submitDevelopmentSignIn(page);
  await expect(page).toHaveURL(
    new RegExp(`${returnTo.replaceAll("/", "\\/")}$`),
  );
  await expect(
    page.getByRole("button", {
      name: "Open account menu for Alex Morgan",
    }),
  ).toBeVisible();
}

async function navigatePortal(page: Page, label: string) {
  const viewportWidth = page.viewportSize()?.width ?? 1280;
  if (viewportWidth < 1024) {
    await page.getByRole("button", { name: "Open portal navigation" }).click();
  }

  const navigation = page
    .getByRole("navigation", { name: "Portal navigation" })
    .filter({ visible: true });
  await expect(navigation).toBeVisible();
  await navigation.getByRole("link", { name: label, exact: true }).click();
}

const portalRouteHeadings = [
  ["/dashboard", /Welcome back/],
  ["/flight-plan", "New flight plan"],
  ["/flight-history", "Flight history"],
  ["/statistics", "Flight statistics"],
  ["/profile", "Your network identity"],
  ["/settings", "Account settings"],
] as const;

test("portal routes meet responsive and accessibility baselines", async ({
  page,
}) => {
  await signInWithDemo(page);

  for (const [path, heading] of portalRouteHeadings) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAccessibilityViolations(page);
  }
});

test("expanded sidebar uses the new logo and collapsed sidebar keeps its mark", async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 1280) < 1024,
    "The collapsible sidebar is available on desktop.",
  );

  await signInWithDemo(page);

  const homeLink = page.getByRole("link", { name: "AVL Network home" });
  const logo = homeLink.getByRole("img", { name: "AVL Network" });
  await expect(logo).toBeVisible();
  await expect
    .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);

  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(logo).toHaveCount(0);
  await expect(homeLink.locator("svg")).toBeVisible();
});

test("sidebar Home opens the personalized public homepage", async ({
  page,
}) => {
  await signInWithDemo(page);
  await navigatePortal(page, "Home");

  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("button", {
      name: "Open account menu for Alex Morgan",
    }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "Sign in", exact: true }),
  ).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test("portal surfaces use grouped entrance and scroll reveals", async ({
  page,
}) => {
  await signInWithDemo(page);

  const reveals = page.locator('[data-reveal="true"]');
  await expect.poll(() => reveals.count()).toBeGreaterThan(5);

  const quickActions = page.getByRole("heading", { name: "Quick actions" });
  const quickActionsReveal = quickActions.locator(
    "xpath=ancestor::*[@data-reveal='true'][1]",
  );
  await quickActionsReveal.scrollIntoViewIfNeeded();
  await expect(quickActionsReveal).toHaveCSS("opacity", "1");

  await page.goto("/statistics");
  const progressFill = page.locator('[data-motion-progress="true"]').first();
  if (await progressFill.count()) {
    await progressFill.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        progressFill.evaluate((element) =>
          Number.parseFloat(getComputedStyle(element).width),
        ),
      )
      .toBeGreaterThan(0);
  } else {
    await expect(
      page.getByRole("heading", {
        name: /Activity visualizations|No flight activity yet/,
      }),
    ).toBeVisible();
  }
  await expectNoHorizontalOverflow(page);
});

test("flight plan keeps the entire portal surface free of scroll reveals", async ({
  page,
}) => {
  await signInWithDemo(page);
  await page.goto("/flight-plan");

  await expect(
    page.getByRole("heading", { name: "New flight plan" }),
  ).toBeVisible();
  await expect(page.locator('[data-reveal="true"]')).toHaveCount(0);

  const disabledReveals = page.locator('[data-reveal-disabled="true"]');
  await expect.poll(() => disabledReveals.count()).toBeGreaterThan(5);

  const pageHeader = page
    .getByRole("heading", { name: "New flight plan" })
    .locator("xpath=ancestor::*[@data-reveal-disabled='true'][1]");
  await expect(pageHeader).toHaveCSS("opacity", "1");
  await expect(pageHeader).toHaveCSS("transform", "none");

  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight }),
  );
  await page.evaluate(() => window.scrollTo({ top: 0 }));
  await expect(pageHeader).toHaveCSS("opacity", "1");
  await expect(pageHeader).toHaveCSS("transform", "none");
  await expectNoHorizontalOverflow(page);
});

test("protected redirect, seeded sign-in, and dashboard session restoration", async ({
  page,
}) => {
  await page.goto("/dashboard");

  await expect(page).toHaveURL(/\/sign-in\?returnTo=(?:%2F|%2f)dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();

  await submitDevelopmentSignIn(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Welcome back, Alex." }),
  ).toBeVisible();
  await expect(
    page
      .getByText("AVL1042", { exact: true })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await expect(
    page
      .getByText("Total flights", { exact: true })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Alex." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a signed-in pilot is denied by the admin server boundary", async ({
  page,
}) => {
  await signInWithDemo(page);
  await page.goto("/admin/announcements");
  await expect(page).toHaveURL(/\/dashboard\?admin=forbidden$/);
  await expect(
    page.getByRole("heading", { name: /Welcome back/ }),
  ).toBeVisible();
});

test("draft recovery, filing, detail view, and history filters form one journey", async ({
  page,
}) => {
  await signInWithDemo(page, "/flight-plan");
  await expect(
    page.getByRole("heading", { name: "New flight plan" }),
  ).toBeVisible();

  await page.getByLabel(/^Callsign/).fill("QA2026");
  await page.getByLabel(/^Aircraft ICAO/).fill("A21N");
  await page.getByLabel(/^Airline ICAO/).fill("THY");
  await page.getByLabel(/^Registration/).fill("TC-QAA");
  await page.getByLabel(/^Departure airport/).fill("LTFM");
  await page.getByLabel(/^Destination airport/).fill("EGLL");
  await page.getByLabel(/^Primary alternate/).fill("EGKK");
  await page.getByLabel(/^Route/).fill("TUDBU UL333 ROLIN UM860 LOGAN");
  await page.getByLabel(/^Cruise altitude/).fill("36000");
  await page.getByLabel(/^Cruise speed/).fill("455");
  await page
    .getByLabel("Remarks", { exact: true })
    .fill("PBN/A1B1C1D1 DOF/260715 SIM/MSFS2024 QA/E2E");
  await page.getByLabel("Network rules accepted").check();

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(
    page.getByText("Flight-plan draft saved", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel(/^Callsign/)).toHaveValue("QA2026");

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Saved draft restored" }),
  ).toBeVisible();
  await expect(page.getByLabel(/^Route/)).toHaveValue(
    "TUDBU UL333 ROLIN UM860 LOGAN",
  );

  await page
    .getByRole("button", {
      name: /^(?:File flight plan|Replace active flight plan)$/,
    })
    .click();
  await expect(page).toHaveURL(/\/flight-history\/[^/]+$/);
  await expect(
    page.getByRole("heading", {
      name: /QA2026.*LTFM to EGLL/,
    }),
  ).toBeVisible();
  await expect(page.getByText("Filed", { exact: true }).first()).toBeVisible();
  await expect(
    page.getByText("TUDBU UL333 ROLIN UM860 LOGAN", { exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Back to flight history" }).click();
  await expect(
    page.getByRole("heading", { name: "Flight history" }),
  ).toBeVisible();
  await page.getByLabel("Search flights").fill("QA2026");
  await page.getByLabel("Status").click();
  await page.getByRole("option", { name: "Filed", exact: true }).click();
  await page.getByRole("button", { name: "Apply filters" }).click();

  await expect(page).toHaveURL(/search=QA2026/);
  await expect(page).toHaveURL(/status=filed/);
  await expect(
    page.getByText("QA2026", { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("1 result", { exact: true })).toBeVisible();
});

test("SimBrief refresh loads a complete editable flight plan", async ({
  page,
}) => {
  await signInWithDemo(page, "/flight-plan");

  await page.route("**/api/v1/integrations/simbrief/latest", async (route) => {
    if (route.request().method() === "DELETE") {
      await route.fulfill({ status: 204 });
      return;
    }
    const request = route.request().postDataJSON() as { identifier?: string };
    if (request.identifier === "missing_plan") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          identifier: "missing_plan",
          identifierType: "alias",
          importedAtUtc: "2026-07-19T14:31:00.000Z",
          ofpGeneratedAtUtc: null,
          values: { destination: "EDDF" },
          importedFields: ["destination"],
          unavailableFields: ["callsign", "route"],
          warnings: ["Some optional SimBrief fields were unavailable."],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        identifier: request.identifier,
        identifierType: "alias",
        importedAtUtc: "2026-07-19T14:30:00.000Z",
        ofpGeneratedAtUtc: "2026-07-19T14:25:00.000Z",
        values: {
          callsign: "AVL1042",
          flightNumber: "1042",
          airlineIcao: "AVL",
          aircraftIcao: "A21N",
          registration: "TC-AVL",
          departure: "LTFM",
          destination: "EDDF",
          alternate: "EDDK",
          cruiseAltitudeFt: 36000,
          cruiseSpeedKts: 455,
          route: "TUDBU UL333 ROLIN UM860 PETAK T180 RIDAR",
          eobtUtc: "1430",
          estimatedEnrouteTime: "0315",
          fuelEndurance: "0500",
          personsOnBoard: 162,
          equipmentCode: "SDE2E3FGHIRWY",
          surveillanceCapability: "LB1",
          wakeCategory: "M",
          flightRules: "I",
          typeOfFlight: "S",
          numberOfAircraft: 1,
          advancedIcao: { PBN: "A1B1C1D1O1S2", REG: "TCAVL" },
        },
        importedFields: [
          "callsign",
          "flightNumber",
          "airlineIcao",
          "aircraftIcao",
          "registration",
          "departure",
          "destination",
          "alternate",
          "cruiseAltitudeFt",
          "cruiseSpeedKts",
          "route",
          "eobtUtc",
          "estimatedEnrouteTime",
          "fuelEndurance",
          "personsOnBoard",
          "equipmentCode",
          "surveillanceCapability",
          "wakeCategory",
          "flightRules",
          "typeOfFlight",
          "numberOfAircraft",
          "advancedIcao",
        ],
        unavailableFields: ["secondaryAlternate", "approach"],
        warnings: [],
      }),
    });
  });

  const fileOrReplaceButton = page.getByRole("button", {
    name: /^(?:File flight plan|Replace active flight plan)$/,
  });
  await expect(fileOrReplaceButton).toBeVisible();
  await page.getByLabel("SimBrief identifier").fill("pilot_alias");
  await page
    .getByRole("button", { name: "Refresh SimBrief flight plan" })
    .click();

  await expect(page.getByLabel(/^Callsign/)).toHaveValue("AVL1042");
  await expect(page.getByLabel(/^Aircraft ICAO/)).toHaveValue("A21N");
  await expect(page.getByLabel(/^Departure airport/)).toHaveValue("LTFM");
  await expect(page.getByLabel(/^Destination airport/)).toHaveValue("EDDF");
  await expect(page.getByLabel(/^Route/)).toHaveValue(
    "TUDBU UL333 ROLIN UM860 PETAK T180 RIDAR",
  );

  await page.getByLabel(/^Callsign/).fill("AVL2042");
  await expect(page.getByLabel(/^Callsign/)).toHaveValue("AVL2042");
  await page.getByLabel("Network rules accepted").check();
  await expect(fileOrReplaceButton).toBeEnabled();

  await page.getByLabel("SimBrief identifier").fill("missing_plan");
  await page
    .getByRole("button", { name: "Refresh SimBrief flight plan" })
    .click();
  await expect(
    page.getByText(/1 field groups imported; 2 unavailable/),
  ).toBeVisible();
  await expect(page.getByLabel(/^Callsign/)).toHaveValue("AVL2042");

  await page
    .getByRole("button", { name: "Forget saved SimBrief identifier" })
    .click();
  await expect(page.getByLabel("SimBrief identifier")).toHaveValue("");
});

test("statistics, profile, and account settings navigate and persist", async ({
  page,
}) => {
  await signInWithDemo(page);

  await navigatePortal(page, "Statistics");
  await expect(page).toHaveURL(/\/statistics$/);
  await expect(
    page.getByRole("heading", { name: "Flight statistics" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: /Activity visualizations|No flight activity yet/,
    }),
  ).toBeVisible();

  await navigatePortal(page, "Pilot profile");
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByRole("heading", { name: "Your network identity" }),
  ).toBeVisible();

  await navigatePortal(page, "Settings");
  await expect(page).toHaveURL(/\/settings$/);
  await expect(
    page.getByRole("heading", { name: "Account settings" }),
  ).toBeVisible();

  const displayName = page.getByLabel("Public display name");
  await displayName.fill("Alex QA");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(
    page.getByRole("heading", { name: "Profile settings saved" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open account menu for Alex QA" }),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Notifications" }).click();
  const communityDigest = page.getByRole("switch", {
    name: "Community digest",
  });
  await expect(communityDigest).not.toBeChecked();
  await communityDigest.click();
  await page.getByRole("button", { name: "Save notifications" }).click();
  await expect(
    page.getByRole("heading", { name: "Notification preferences saved" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Public display name")).toHaveValue("Alex QA");
  await page.getByRole("tab", { name: "Notifications" }).click();
  await expect(
    page.getByRole("switch", { name: "Community digest" }),
  ).toBeChecked();

  await navigatePortal(page, "Pilot profile");
  await expect(
    page
      .getByText("Alex QA", { exact: true })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();

  await navigatePortal(page, "Settings");
  await page.getByLabel("Public display name").fill("Alex Morgan");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByRole("tab", { name: "Notifications" }).click();
  const restoreDigest = page.getByRole("switch", { name: "Community digest" });
  if (await restoreDigest.isChecked()) await restoreDigest.click();
  await page.getByRole("button", { name: "Save notifications" }).click();
});

test("mobile portal drawer provides working authenticated navigation", async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 1280) >= 1024,
    "Mobile portal navigation is covered by the mobile project.",
  );

  await signInWithDemo(page);
  await page.getByRole("button", { name: "Open portal navigation" }).click();

  const mobileNavigation = page
    .getByRole("navigation", { name: "Portal navigation" })
    .filter({ visible: true });
  await expect(mobileNavigation).toBeVisible();
  await mobileNavigation
    .getByRole("link", { name: "Flight history", exact: true })
    .click();

  await expect(page).toHaveURL(/\/flight-history$/);
  await expect(
    page.getByRole("heading", { name: "Flight history" }),
  ).toBeVisible();
});
