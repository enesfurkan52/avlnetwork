import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CinematicMedia } from "./cinematic-media";

const poster = {
  blurDataURL: "data:image/webp;base64,AA==",
  blurHeight: 1,
  blurWidth: 1,
  height: 720,
  src: "/test-poster.webp",
  width: 1280,
};

let intersectionCallback: IntersectionObserverCallback | undefined;

class ControlledIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = "0px";
  readonly thresholds = [0];

  constructor(callback: IntersectionObserverCallback) {
    intersectionCallback = callback;
  }

  disconnect() {}
  observe() {}
  takeRecords() {
    return [];
  }
  unobserve() {}
}

function installBrowserCapabilities({
  lowPower = false,
  mobile = false,
  reducedMotion = false,
  saveData = false,
}: {
  lowPower?: boolean;
  mobile?: boolean;
  reducedMotion?: boolean;
  saveData?: boolean;
} = {}) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      addEventListener: vi.fn(),
      matches:
        (query.includes("prefers-reduced-motion") && reducedMotion) ||
        (query.includes("max-width") && mobile),
      media: query,
      removeEventListener: vi.fn(),
    }),
  });
  Object.defineProperty(navigator, "connection", {
    configurable: true,
    value: { saveData },
  });
  Object.defineProperty(navigator, "deviceMemory", {
    configurable: true,
    value: lowPower ? 4 : 8,
  });
  Object.defineProperty(navigator, "hardwareConcurrency", {
    configurable: true,
    value: lowPower ? 4 : 8,
  });
}

describe("CinematicMedia", () => {
  beforeEach(() => {
    intersectionCallback = undefined;
    installBrowserCapabilities();
    vi.stubGlobal("IntersectionObserver", ControlledIntersectionObserver);
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the poster and never attaches video on data-saving connections", () => {
    installBrowserCapabilities({ saveData: true });
    const { container } = render(<CinematicMedia poster={poster} />);

    const media = container.firstElementChild;
    const video = container.querySelector("video");
    expect(media).toHaveAttribute("data-media-mode", "poster");
    expect(video).not.toHaveAttribute("src");
    expect(intersectionCallback).toBeUndefined();
  });

  it("uses the same static fallback when reduced motion is requested", () => {
    installBrowserCapabilities({ reducedMotion: true });
    const { container } = render(<CinematicMedia poster={poster} />);

    expect(container.firstElementChild).toHaveAttribute(
      "data-media-mode",
      "poster",
    );
    expect(container.querySelector("video")).not.toHaveAttribute("src");
  });

  it("avoids video decoding on low-power devices", () => {
    installBrowserCapabilities({ lowPower: true });
    const { container } = render(<CinematicMedia poster={poster} />);

    expect(container.firstElementChild).toHaveAttribute(
      "data-media-mode",
      "poster",
    );
    expect(container.querySelector("video")).not.toHaveAttribute("src");
  });

  it("loads and plays the desktop source only after becoming visible", async () => {
    const { container } = render(<CinematicMedia poster={poster} />);
    const media = container.firstElementChild;
    const video = container.querySelector("video")!;

    expect(media).toHaveAttribute("data-media-mode", "video");
    expect(video).not.toHaveAttribute("src");
    expect(intersectionCallback).toBeTypeOf("function");

    intersectionCallback!(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    await waitFor(() => {
      expect(video).toHaveAttribute(
        "src",
        "/media/landing/a350-cinematic-desktop.mp4",
      );
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
    });
  });

  it("selects the compact mobile source without requesting the desktop file", async () => {
    installBrowserCapabilities({ mobile: true });
    const { container } = render(<CinematicMedia poster={poster} />);
    const video = container.querySelector("video")!;

    intersectionCallback!(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    await waitFor(() =>
      expect(video).toHaveAttribute(
        "src",
        "/media/landing/a350-cinematic-mobile.mp4",
      ),
    );
  });
});
