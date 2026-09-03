import type { Page } from "@playwright/test";

export const developmentEmail = "pilot@avlnetwork.test";
let signInSequence = 0;

export async function submitDevelopmentSignIn(page: Page): Promise<void> {
  const password = process.env.DEV_SEED_PASSWORD;
  if (!password) {
    throw new Error(
      "DEV_SEED_PASSWORD is required for authenticated Playwright tests.",
    );
  }
  // UI journeys are not rate-limit tests; isolate each login in a reserved test range.
  signInSequence += 1;
  const workerIndex = Number(process.env.TEST_WORKER_INDEX ?? "0") % 250;
  await page.setExtraHTTPHeaders({
    "x-avl-client-ip": `198.18.${workerIndex}.${signInSequence}`,
  });
  await page.getByLabel("Email address").fill(developmentEmail);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
