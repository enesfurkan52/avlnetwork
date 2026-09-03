// @vitest-environment node

import { describe, expect, it } from "vitest";

import {
  contentResourceSchema,
  rollbackContentRevisionSchema,
} from "./admin-revisions";

describe("admin content revision validation", () => {
  it.each(["announcement", "faq", "documentation"] as const)(
    "accepts the %s revision resource",
    (resource) => {
      expect(contentResourceSchema.parse(resource)).toBe(resource);
    },
  );

  it("rejects release history through the localized content rollback API", () => {
    expect(contentResourceSchema.safeParse("release").success).toBe(false);
  });

  it("requires positive target and optimistic concurrency revisions", () => {
    expect(
      rollbackContentRevisionSchema.parse({
        revision: 2,
        expectedRevision: 7,
      }),
    ).toEqual({ revision: 2, expectedRevision: 7 });
    expect(
      rollbackContentRevisionSchema.safeParse({
        revision: 0,
        expectedRevision: 7,
      }).success,
    ).toBe(false);
    expect(
      rollbackContentRevisionSchema.safeParse({
        revision: 2,
        expectedRevision: -1,
      }).success,
    ).toBe(false);
  });
});
