import { describe, expect, it } from "vitest";

import {
  contentHash,
  normalizeGeometry,
  normalizeRing,
  validateSources,
} from "./generate.mjs";

describe("sector data generator", () => {
  it("rejects sources without an approved commercial redistribution license", () => {
    expect(() =>
      validateSources([
        {
          id: "restricted",
          license: "CC-BY-NC-SA-4.0",
          commercialRedistribution: false,
        },
      ]),
    ).toThrow(/commercial redistribution/);
    expect(() =>
      validateSources(
        [
          {
            id: "vatglasses",
            license: "COMMERCIAL-PERMISSION",
            commercialRedistribution: true,
            requiresPermissionReference: true,
          },
        ],
        {},
      ),
    ).toThrow(/VATGLASSES_COMMERCIAL_PERMISSION_REFERENCE/);
    expect(
      validateSources(
        [
          {
            id: "vatglasses",
            license: "COMMERCIAL-PERMISSION",
            commercialRedistribution: true,
            requiresPermissionReference: true,
          },
        ],
        { VATGLASSES_COMMERCIAL_PERMISSION_REFERENCE: "ci-secret-reference" },
      ),
    ).toHaveLength(1);
  });

  it("closes rings, normalizes longitude and rejects invalid polygons", () => {
    expect(
      normalizeRing(
        [
          [179, 10],
          [-179, 20],
          [-178, 10],
        ],
        0,
      ),
    ).toEqual([
      [179, 10],
      [181, 20],
      [182, 10],
      [179, 10],
    ]);
    expect(() =>
      normalizeGeometry({ type: "Point", coordinates: [0, 0] }, 0),
    ).toThrow();
  });

  it("produces deterministic content hashes", () => {
    expect(contentHash({ b: 2, a: 1 })).toBe(contentHash({ a: 1, b: 2 }));
  });
});
