import { describe, expect, it } from "vitest";

import {
  evaluateClientVersion,
  parseClientVersionPolicy,
  sameClientVersion,
} from "./client-version";

const policy = {
  minimumVersion: "1.1.0",
  latestVersion: "1.1.0",
  downloadUrl:
    "https://downloads.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
};

describe("AVLpilot client version policy", () => {
  it.each(["1.1.0", "1.1.1", "2.0.0", "1.1.0+build.7"])(
    "accepts supported SemVer %s",
    (version) => {
      expect(evaluateClientVersion(version, policy, true)).toMatchObject({
        accepted: true,
      });
    },
  );

  it.each(["1.0.9", "1.1.0-beta.1"])(
    "rejects outdated SemVer %s",
    (version) => {
      expect(evaluateClientVersion(version, policy, true)).toMatchObject({
        accepted: false,
        reason: "outdated",
      });
    },
  );

  it("rejects a missing production version but permits the local compatibility fallback", () => {
    expect(evaluateClientVersion(null, policy, true)).toEqual({
      accepted: false,
      reason: "missing",
      version: null,
    });
    expect(evaluateClientVersion(null, policy, false)).toEqual({
      accepted: true,
      version: null,
    });
  });

  it("rejects malformed versions and compares canonical SemVer values", () => {
    expect(evaluateClientVersion("latest", policy, true)).toMatchObject({
      accepted: false,
      reason: "invalid",
    });
    expect(sameClientVersion("1.1.0+desktop", "1.1.0+session")).toBe(true);
    expect(sameClientVersion("1.1.0", "1.1.1")).toBe(false);
  });

  it("rejects invalid centralized policy values", () => {
    expect(parseClientVersionPolicy(policy)).toEqual(policy);
    expect(
      parseClientVersionPolicy({ ...policy, minimumVersion: "1.2.0" }),
    ).toBeNull();
    expect(
      parseClientVersionPolicy({ ...policy, latestVersion: "not-semver" }),
    ).toBeNull();
    expect(
      parseClientVersionPolicy({
        ...policy,
        downloadUrl: "http://unsafe.test",
      }),
    ).toBeNull();
    expect(
      parseClientVersionPolicy({
        ...policy,
        downloadUrl:
          "https://downloads.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.2.0.exe",
      }),
    ).toBeNull();
  });
});
