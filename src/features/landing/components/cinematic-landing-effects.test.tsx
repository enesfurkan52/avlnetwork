import { fireEvent, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CinematicLandingEffects } from "./cinematic-landing-effects";

function installCapabilities({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
} = {}) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      addEventListener: vi.fn(),
      matches: query.includes("prefers-reduced-motion") ? reducedMotion : true,
      media: query,
      removeEventListener: vi.fn(),
    }),
  });
  Object.defineProperty(navigator, "connection", {
    configurable: true,
    value: { saveData: false },
  });
  Object.defineProperty(navigator, "deviceMemory", {
    configurable: true,
    value: 8,
  });
  Object.defineProperty(navigator, "hardwareConcurrency", {
    configurable: true,
    value: 8,
  });
}

function EffectsHarness() {
  return (
    <div data-cinematic-root>
      <CinematicLandingEffects />
      <section data-cinematic-hero />
      <section data-cinematic-story>
        <div data-story-chapter />
        <div data-story-chapter />
      </section>
    </div>
  );
}

describe("CinematicLandingEffects", () => {
  beforeEach(() => {
    installCapabilities();
    let frame = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(++frame);
      return frame;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });

  it("uses compositor-only pointer positioning without a React render loop", async () => {
    const { container } = render(<EffectsHarness />);
    const root = container.firstElementChild!;
    const glow = container.querySelector<HTMLElement>("[data-pointer-glow]")!;

    await waitFor(() =>
      expect(root).toHaveAttribute("data-cinematic-motion", "active"),
    );
    fireEvent.pointerMove(window, { clientX: 500, clientY: 400 });

    expect(glow.style.transform).toBe("translate3d(260px, 160px, 0)");
    expect(glow.style.opacity).toBe("1");
  });

  it("keeps the complete static story when reduced motion is requested", async () => {
    installCapabilities({ reducedMotion: true });
    const { container } = render(<EffectsHarness />);

    await waitFor(() =>
      expect(container.firstElementChild).toHaveAttribute(
        "data-cinematic-motion",
        "static",
      ),
    );
  });
});
