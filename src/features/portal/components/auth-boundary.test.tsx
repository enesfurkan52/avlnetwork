import { AppProviders } from "@/components/providers";
import type { UserProfileDto } from "@/contracts";
import { services } from "@/services";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthBoundary } from "./auth-boundary";

const navigation = vi.hoisted(() => ({
  back: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => navigation,
}));

describe("AuthBoundary", () => {
  const user: UserProfileDto = {
    id: "user-test",
    pilotId: "AVL1042",
    avatarUrl: null,
    realName: "Alex Morgan",
    displayName: "Alex Morgan",
    email: "alex.morgan@example.com",
    countryCode: "TR",
    preferredSimulator: "msfs2024",
    accountStatus: "active",
    publicCallsign: "AVL1042",
    bio: null,
    simBriefIdentifier: null,
    joinedAtUtc: "2026-07-19T00:00:00.000Z",
    lastSeenAtUtc: "2026-07-19T00:00:00.000Z",
    role: "pilot",
  };

  beforeEach(() => {
    navigation.replace.mockClear();
  });

  afterEach(() => vi.restoreAllMocks());

  it("redirects an unauthenticated pilot with a safe return path", async () => {
    vi.spyOn(services.auth, "getSession").mockResolvedValue(null);
    render(
      <AppProviders>
        <AuthBoundary>
          <p>Protected dashboard</p>
        </AuthBoundary>
      </AppProviders>,
    );

    await waitFor(() => {
      expect(navigation.replace).toHaveBeenCalledWith(
        "/sign-in?returnTo=%2Fdashboard",
      );
    });
    expect(screen.queryByText("Protected dashboard")).not.toBeInTheDocument();
  });

  it("restores a remembered session and exposes the real pilot identity", async () => {
    vi.spyOn(services.auth, "getSession").mockResolvedValue({
      sessionId: "session-test",
      userId: user.id,
      pilotId: user.pilotId,
      displayName: user.displayName,
      email: user.email,
      rememberMe: true,
      issuedAtUtc: "2026-07-19T00:00:00.000Z",
      expiresAtUtc: "2026-08-19T00:00:00.000Z",
    });
    vi.spyOn(services.users, "getCurrentUser").mockResolvedValue(user);
    vi.spyOn(services.notifications, "getFeed").mockResolvedValue({
      items: [],
      unreadCount: 0,
    });

    render(
      <AppProviders>
        <AuthBoundary>
          <p>Protected dashboard</p>
        </AuthBoundary>
      </AppProviders>,
    );

    expect(await screen.findByText("Protected dashboard")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Open account menu for Alex Morgan",
      }),
    ).toBeInTheDocument();
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});
