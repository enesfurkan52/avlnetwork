import { AppProviders } from "@/components/providers";
import { services } from "@/services";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DownloadsPage } from "./downloads-page";

describe("DownloadsPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("labels and warns about an unsigned public test release", async () => {
    window.history.replaceState(null, "", "/?platform=windows");
    vi.spyOn(services.downloads, "getCurrentRelease").mockResolvedValue({
      policy: {
        minimumVersion: "1.1.0",
        latestVersion: "1.1.0",
        downloadUrl:
          "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
        message: null,
        updatedAtUtc: "2026-07-22T00:00:00.000Z",
      },
      release: {
        productName: "AVLpilot",
        version: "1.1.0",
        channel: "stable",
        distribution: "publicTest",
        platform: "windows",
        architecture: "x64",
        fileSizeMb: 148,
        publishedAtUtc: "2026-07-22T00:00:00.000Z",
        downloadUrl:
          "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
        isDownloadConfigured: true,
        changelog: [],
        requirements: [],
        installationSteps: [],
        artifacts: [],
      },
    });

    render(
      <AppProviders>
        <DownloadsPage />
      </AppProviders>,
    );

    expect(await screen.findByText("Public Test 1.1.0")).toBeInTheDocument();
    expect(screen.getByText("Public test build")).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Download AVLpilot/i }),
    ).toHaveAttribute(
      "href",
      "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe",
    );
    expect(
      screen.getByRole("link", { name: /Download AVLxPilot/i }),
    ).toHaveAttribute(
      "href",
      "https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.38.exe",
    );
    expect(screen.getByText("X-Plane 11 / 12")).toBeInTheDocument();
  });

  it("switches to the signed Linux release and persists the choice", async () => {
    const appImageUrl =
      "https://downloads.aviation-lounge.com/avlpilot/linux/artifacts/1.5.1/AVLpilot-1.5.1-linux-x64.AppImage";
    vi.spyOn(services.downloads, "getCurrentRelease").mockResolvedValue({
      policy: {
        minimumVersion: "1.5.1",
        latestVersion: "1.5.1",
        downloadUrl:
          "https://downloads.aviation-lounge.com/avlpilot/velopack/AVLpilot-Velopack-Setup-1.5.1.exe",
        message: null,
        updatedAtUtc: "2026-08-19T00:00:00.000Z",
      },
      release: {
        productName: "AVLpilot",
        version: "1.5.1",
        channel: "stable",
        distribution: "production",
        platform: "windows",
        architecture: "x64",
        fileSizeMb: 148,
        publishedAtUtc: "2026-08-19T00:00:00.000Z",
        downloadUrl:
          "https://downloads.aviation-lounge.com/avlpilot/velopack/AVLpilot-Velopack-Setup-1.5.1.exe",
        isDownloadConfigured: true,
        changelog: [],
        requirements: [],
        installationSteps: [],
        artifacts: [
          {
            platform: "linux",
            architecture: "x64",
            packageType: "appImage",
            url: appImageUrl,
            fileName: "AVLpilot-1.5.1-linux-x64.AppImage",
            sizeBytes: 100,
            sha256: "a".repeat(64),
            signatureUrl: `${appImageUrl}.asc`,
            repositoryUrl:
              "https://downloads.aviation-lounge.com/avlpilot/linux/appimage/",
          },
        ],
      },
    });

    render(
      <AppProviders>
        <DownloadsPage />
      </AppProviders>,
    );
    await userEvent.click(await screen.findByRole("tab", { name: "Linux" }));

    expect(
      screen.getByRole("link", { name: "Download AppImage" }),
    ).toHaveAttribute("href", appImageUrl);
    expect(screen.getByText("yay -S avlpilot-bin")).toBeVisible();
    expect(window.localStorage.getItem("avl-download-platform")).toBe("linux");
    expect(new URL(window.location.href).searchParams.get("platform")).toBe(
      "linux",
    );
  });
});
