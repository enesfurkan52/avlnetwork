import { describe, expect, it } from "vitest";

import { HttpProblem } from "../http";
import { isIcao, normalizeIcao } from "./icao";

describe("airport ICAO normalization", () => {
  it("normalizes valid four-character identifiers", () => {
    expect(normalizeIcao(" ltfm ")).toBe("LTFM");
    expect(isIcao("ksea")).toBe(true);
  });

  it("rejects non-ICAO route keys", () => {
    expect(() => normalizeIcao("SEA")).toThrow(HttpProblem);
    expect(isIcao("local-id")).toBe(false);
  });
});
