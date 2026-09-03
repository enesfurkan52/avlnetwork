import { expect, test } from "@playwright/test";

test("browser transport reaches the isolated staging root", async ({
  page,
}) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
