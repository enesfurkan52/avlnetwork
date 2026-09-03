import { describe, expect, it } from "vitest";

import {
  resolvePilotClientDownloadUrl,
  toSafeExternalUrl,
} from "./download-url";

describe("AVLpilot download URL", () => {
  it("accepts secure and standard web URLs", () => {
    expect(toSafeExternalUrl("https://downloads.avl.network/client.exe")).toBe(
      "https://downloads.avl.network/client.exe",
    );
    expect(toSafeExternalUrl("http://localhost:8080/client.exe")).toBe(
      "http://localhost:8080/client.exe",
    );
  });

  it("rejects unsafe, malformed, and missing URLs", () => {
    expect(toSafeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(toSafeExternalUrl("file:///client.exe")).toBeNull();
    expect(toSafeExternalUrl("not a URL")).toBeNull();
    expect(toSafeExternalUrl(null)).toBeNull();
  });

  it("uses the validated environment URL as a fallback", () => {
    expect(
      resolvePilotClientDownloadUrl(
        { downloadUrl: null },
        "https://cdn.avl.network/avl-pilot.exe",
      ),
    ).toBe("https://cdn.avl.network/avl-pilot.exe");
  });
});
