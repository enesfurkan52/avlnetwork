import { describe, expect, it } from "vitest";

import { legalDocuments } from "./legal-content";

describe("legal documents", () => {
  it.each(["en", "tr"] as const)(
    "publishes complete privacy and terms documents for %s",
    (locale) => {
      const { privacy, terms } = legalDocuments[locale];

      expect(privacy.slug).toBe("privacy");
      expect(terms.slug).toBe("terms");
      expect(privacy.revision).toBe("1.0");
      expect(terms.revision).toBe("1.0");
      expect(privacy.sections.length).toBeGreaterThanOrEqual(14);
      expect(terms.sections.length).toBeGreaterThanOrEqual(15);

      for (const document of [privacy, terms]) {
        const ids = document.sections.map((section) => section.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(document.title.trim()).not.toBe("");
        expect(document.description.length).toBeGreaterThan(80);
        expect(document.effectiveDate).toContain("2026");
        expect(
          document.sections.every(
            (section) =>
              Boolean(section.paragraphs?.length) ||
              Boolean(section.bullets?.length) ||
              Boolean(section.details?.length),
          ),
        ).toBe(true);
      }
    },
  );

  it("keeps both language versions structurally aligned", () => {
    for (const slug of ["privacy", "terms"] as const) {
      expect(
        legalDocuments.tr[slug].sections.map((section) => section.id),
      ).toEqual(legalDocuments.en[slug].sections.map((section) => section.id));
    }
  });
});
