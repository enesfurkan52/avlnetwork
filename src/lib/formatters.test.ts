import { describe, expect, it } from "vitest";

import {
  formatHours,
  formatInteger,
  formatMinutes,
  formatNauticalMiles,
  formatUtcDateTime,
} from "./formatters";

describe("aviation formatters", () => {
  it("formats network metrics with their operational units", () => {
    expect(formatInteger(12842)).toBe("12,842");
    expect(formatHours(18.25)).toBe("18.3 hr");
    expect(formatNauticalMiles(4821)).toBe("4,821 nm");
    expect(formatMinutes(143)).toBe("2 hr 23 min");
  });

  it("always labels timestamps in UTC", () => {
    const result = formatUtcDateTime("2026-07-15T14:30:00.000Z");

    expect(result).toContain("15 Jul 2026");
    expect(result).toContain("14:30");
    expect(result).toContain("UTC");
  });
});
