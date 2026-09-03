import { describe, expect, it } from "vitest";

import { parseOfficialInstallerUrl } from "./download-release";

describe("official AVLpilot installer URL", () => {
  it("classifies approved public test and production installers", () => {
    expect(
      parseOfficialInstallerUrl(
        "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
        "1.1.0",
      ),
    ).toMatchObject({ distribution: "publicTest", version: "1.1.0" });
    expect(
      parseOfficialInstallerUrl(
        "https://downloads.aviation-lounge.com/avlpilot/AVLpilot-Setup-2.0.0.exe",
        "2.0.0",
      ),
    ).toMatchObject({ distribution: "production", version: "2.0.0" });
    expect(
      parseOfficialInstallerUrl(
        "https://downloads-test.aviation-lounge.com/avlpilot/velopack/AVLpilot-Velopack-Setup-1.2.5.exe",
        "1.2.5",
      ),
    ).toMatchObject({
      distribution: "publicTest",
      version: "1.2.5",
      updater: "velopack",
    });
    expect(
      parseOfficialInstallerUrl(
        "https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.0.exe",
        "1.0.0",
      ),
    ).toMatchObject({
      distribution: "publicTest",
      version: "1.0.0",
      updater: "velopack",
    });
  });

  it.each([
    "http://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
    "https://example.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
    "https://constructor/avlpilot/AVLpilot-Setup-1.1.0.exe",
    "https://downloads-test.aviation-lounge.com/other/AVLpilot-Setup-1.1.0.exe",
    "https://downloads-test.aviation-lounge.com/avlpilot/latest.yml",
    "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe?download=1",
    "https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-latest.exe",
  ])("rejects an unapproved installer URL: %s", (value) => {
    expect(parseOfficialInstallerUrl(value)).toBeNull();
  });

  it("rejects a filename whose version differs from the release", () => {
    expect(
      parseOfficialInstallerUrl(
        "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.1.exe",
        "1.1.0",
      ),
    ).toBeNull();
  });
});
