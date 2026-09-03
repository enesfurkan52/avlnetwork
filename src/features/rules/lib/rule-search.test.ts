import { describe, expect, it } from "vitest";

import { rulesDocument } from "../data/rules-content";
import { filterRuleSections, getHighlightSegments } from "./rule-search";

describe("rule search", () => {
  it("returns every chapter for an empty query", () => {
    expect(filterRuleSections(rulesDocument, "  ")).toHaveLength(
      rulesDocument.length,
    );
  });

  it("finds terms inside subsection guidance and keeps the matching chapter", () => {
    const results = filterRuleSections(rulesDocument, "active runway");

    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe("online-operations");
    expect(results[0]?.subsections.map((subsection) => subsection.id)).toEqual([
      "before-connection",
    ]);
  });

  it("matches case-insensitively and highlights every literal occurrence", () => {
    const segments = getHighlightSegments(
      "Callsign and CALLSIGN discipline",
      "callsign",
    );

    expect(
      segments
        .filter((segment) => segment.match)
        .map((segment) => segment.text),
    ).toEqual(["Callsign", "CALLSIGN"]);
  });

  it("treats regular-expression characters as literal search text", () => {
    expect(getHighlightSegments("Use [UTC] in a report", "[UTC]")).toEqual([
      { match: false, text: "Use " },
      { match: true, text: "[UTC]" },
      { match: false, text: " in a report" },
    ]);
  });
});
