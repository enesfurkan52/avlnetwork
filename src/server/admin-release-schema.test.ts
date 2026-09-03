import { describe, expect, it } from "vitest";

import { adminReleaseSchema } from "./admin";

const release = {
  version: "1.1.0",
  minimumSupportedVersion: "1.1.0",
  fileSizeMb: null,
  downloadUrl:
    "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
  changelog: ["Added mandatory automatic updates."],
  requirements: [],
  installationSteps: [],
};

describe("admin AVLpilot release validation", () => {
  it("accepts an approved public test installer matching the release", () => {
    expect(adminReleaseSchema.safeParse(release).success).toBe(true);
  });

  it.each([
    "http://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
    "https://example.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
    "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.1.exe",
  ])("rejects an unsafe or mismatched installer: %s", (downloadUrl) => {
    expect(
      adminReleaseSchema.safeParse({ ...release, downloadUrl }).success,
    ).toBe(false);
  });

  it("requires every published client release to be mandatory", () => {
    expect(
      adminReleaseSchema.safeParse({
        ...release,
        minimumSupportedVersion: "1.0.0",
      }).success,
    ).toBe(false);
  });
});
