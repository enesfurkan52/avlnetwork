import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );

  expect(
    overflow,
    "Page should not overflow the viewport horizontally",
  ).toBeLessThanOrEqual(1);
}

export async function expectNoSeriousAccessibilityViolations(
  page: Page,
  options: { exclude?: string[]; include?: string[] } = {},
) {
  const motionOverride = await page.addStyleTag({
    content: `
      [data-reveal="true"] {
        opacity: 1 !important;
        transform: none !important;
        transition: none !important;
      }
    `,
  });
  let builder = new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
  ]);
  for (const selector of options.exclude ?? []) {
    builder = builder.exclude(selector);
  }
  for (const selector of options.include ?? []) {
    builder = builder.include(selector);
  }
  const results = await builder.analyze();
  await motionOverride.evaluate((style) => {
    style.parentNode?.removeChild(style);
  });
  const violations = results.violations.filter(
    ({ impact }) => impact === "critical" || impact === "serious",
  );

  expect(
    violations,
    violations
      .map(
        ({ help, id, nodes }) =>
          `${id}: ${help}\n${nodes.map((node) => `  ${node.target.join(" ")}`).join("\n")}`,
      )
      .join("\n\n"),
  ).toEqual([]);
}
