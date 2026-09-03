import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PublicSessionProvider,
  type PublicSessionStatus,
} from "@/components/layout/public-session-context";
import type { CurrentDownloadDto } from "@/contracts";
import { services } from "@/services";

import {
  PublicTestAnnouncement,
  publicTestAnnouncementStorageKey,
} from "./public-test-announcement";

const installerUrl =
  "https://downloads-test.aviation-lounge.com/avlpilot/AVLpilot-Setup-1.1.0.exe";

const publicTestRelease: CurrentDownloadDto = {
  policy: {
    minimumVersion: "1.1.0",
    latestVersion: "1.1.0",
    downloadUrl: installerUrl,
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
    downloadUrl: installerUrl,
    isDownloadConfigured: true,
    changelog: [],
    requirements: [],
    installationSteps: [],
    artifacts: [],
  },
};

function TestProviders({
  children,
  status = "guest",
}: {
  children: ReactNode;
  status?: PublicSessionStatus;
}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={client}>
      <PublicSessionProvider
        value={{
          identity: null,
          isSigningOut: false,
          onSignOut: async () => undefined,
          status,
        }}
      >
        {children}
      </PublicSessionProvider>
    </QueryClientProvider>
  );
}

function renderAnnouncement(status: PublicSessionStatus = "guest") {
  return render(
    <TestProviders status={status}>
      <PublicTestAnnouncement />
    </TestProviders>,
  );
}

describe("PublicTestAnnouncement", () => {
  afterEach(() => vi.restoreAllMocks());

  it("loads the published public test and uses its version and installer URL", async () => {
    vi.spyOn(services.downloads, "getCurrentRelease").mockResolvedValue(
      publicTestRelease,
    );

    renderAnnouncement();

    expect(
      await screen.findByRole("dialog", {
        name: "AVLpilot 1.1.0 Public Test is live.",
      }),
    ).toBeVisible();
    expect(screen.getByText(/installer is currently unsigned/i)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Download AVLpilot 1.1.0" }),
    ).toHaveAttribute("href", installerUrl);
    expect(
      screen.getByRole("link", { name: "Join AVL Network" }),
    ).toHaveAttribute("href", "/register");
  });

  it("does not request or show the release after the campaign was dismissed", async () => {
    window.localStorage.setItem(publicTestAnnouncementStorageKey, "1");
    const releaseRequest = vi.spyOn(services.downloads, "getCurrentRelease");

    renderAnnouncement();

    await waitFor(() => expect(releaseRequest).not.toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each(["loading", "authenticated"] as const)(
    "does not interrupt a %s session with the guest welcome",
    async (status) => {
      const releaseRequest = vi.spyOn(services.downloads, "getCurrentRelease");

      renderAnnouncement(status);

      await waitFor(() => expect(releaseRequest).not.toHaveBeenCalled());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it.each([
    ["no published release", { ...publicTestRelease, release: null }],
    [
      "a production release",
      {
        ...publicTestRelease,
        release: { ...publicTestRelease.release!, distribution: "production" },
      },
    ],
  ] as const)("stays closed for %s", async (_label, response) => {
    vi.spyOn(services.downloads, "getCurrentRelease").mockResolvedValue(
      response,
    );

    renderAnnouncement();

    await waitFor(() =>
      expect(services.downloads.getCurrentRelease).toHaveBeenCalledOnce(),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("stays closed when the release API fails", async () => {
    vi.spyOn(services.downloads, "getCurrentRelease").mockRejectedValue(
      new Error("release unavailable"),
    );

    renderAnnouncement();

    await waitFor(() =>
      expect(services.downloads.getCurrentRelease).toHaveBeenCalledOnce(),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("persists dismissal after Escape", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.downloads, "getCurrentRelease").mockResolvedValue(
      publicTestRelease,
    );
    renderAnnouncement();
    await screen.findByRole("dialog");

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(publicTestAnnouncementStorageKey)).toBe(
      "1",
    );
  });

  it.each(["Download AVLpilot 1.1.0", "Join AVL Network"])(
    "persists dismissal when %s is selected",
    async (linkName) => {
      vi.spyOn(services.downloads, "getCurrentRelease").mockResolvedValue(
        publicTestRelease,
      );
      renderAnnouncement();
      const link = await screen.findByRole("link", { name: linkName });
      link.addEventListener("click", (event) => event.preventDefault(), {
        once: true,
      });

      fireEvent.click(link);

      expect(
        window.localStorage.getItem(publicTestAnnouncementStorageKey),
      ).toBe("1");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );
});
