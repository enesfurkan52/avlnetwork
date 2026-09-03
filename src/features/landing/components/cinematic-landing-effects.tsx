"use client";

import { useEffect } from "react";

const clamp = (value: number, minimum = 0, maximum = 1) =>
  Math.min(maximum, Math.max(minimum, value));

function connectionSaveData() {
  return Boolean(
    (
      navigator as Navigator & {
        connection?: { saveData?: boolean };
      }
    ).connection?.saveData,
  );
}

function isLowPowerDevice() {
  const navigatorWithMemory = navigator as Navigator & {
    deviceMemory?: number;
  };
  return (
    (navigatorWithMemory.deviceMemory ?? 8) <= 4 ||
    (navigator.hardwareConcurrency ?? 8) <= 4
  );
}

export function CinematicLandingEffects() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-cinematic-root]");
    if (!root) return;

    const glow = root.querySelector<HTMLElement>("[data-pointer-glow]");
    const hero = root.querySelector<HTMLElement>("[data-cinematic-hero]");
    const story = root.querySelector<HTMLElement>("[data-cinematic-story]");
    const chapters = story
      ? Array.from(story.querySelectorAll<HTMLElement>("[data-story-chapter]"))
      : [];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const staticExperience =
      reducedMotion.matches || connectionSaveData() || isLowPowerDevice();

    root.dataset.cinematicMotion = staticExperience ? "static" : "active";

    let pointerFrame = 0;
    let scrollFrame = 0;
    let pointerX = -1000;
    let pointerY = -1000;

    const hideGlow = () => {
      if (glow) glow.style.opacity = "0";
    };

    const renderPointer = () => {
      pointerFrame = 0;
      if (
        !glow ||
        document.hidden ||
        !finePointer.matches ||
        reducedMotion.matches
      ) {
        hideGlow();
        return;
      }
      glow.style.transform = `translate3d(${pointerX - 240}px, ${pointerY - 240}px, 0)`;
      glow.style.opacity = "1";
    };

    const onPointerMove = (event: PointerEvent) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!pointerFrame) pointerFrame = requestAnimationFrame(renderPointer);
    };

    const renderScroll = () => {
      scrollFrame = 0;
      if (document.hidden || staticExperience || reducedMotion.matches) {
        return;
      }

      if (hero) {
        const heroBounds = hero.getBoundingClientRect();
        const heroProgress = clamp(-heroBounds.top / heroBounds.height);
        root.style.setProperty("--hero-progress", heroProgress.toFixed(4));
      }

      if (story) {
        const bounds = story.getBoundingClientRect();
        const travel = Math.max(1, bounds.height - window.innerHeight);
        const storyProgress = clamp(-bounds.top / travel);
        root.style.setProperty("--story-progress", storyProgress.toFixed(4));

        chapters.forEach((chapter, index) => {
          const center =
            chapters.length <= 1 ? 0 : index / (chapters.length - 1);
          const distance = storyProgress - center;
          const opacity = clamp(1 - Math.abs(distance) / 0.24);
          const translate = clamp(distance * -120, -72, 72);
          const scale = 1 - Math.min(0.055, Math.abs(distance) * 0.08);
          chapter.style.setProperty("--chapter-opacity", opacity.toFixed(4));
          chapter.style.setProperty(
            "--chapter-translate",
            `${translate.toFixed(2)}px`,
          );
          chapter.style.setProperty("--chapter-scale", scale.toFixed(4));
          chapter.toggleAttribute("data-chapter-current", opacity > 0.82);
        });
      }
    };

    const scheduleScroll = () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(renderScroll);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        hideGlow();
        if (pointerFrame) cancelAnimationFrame(pointerFrame);
        if (scrollFrame) cancelAnimationFrame(scrollFrame);
        pointerFrame = 0;
        scrollFrame = 0;
      } else {
        scheduleScroll();
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", scheduleScroll, { passive: true });
    window.addEventListener("resize", scheduleScroll, { passive: true });
    window.addEventListener("blur", hideGlow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    finePointer.addEventListener("change", hideGlow);
    reducedMotion.addEventListener("change", hideGlow);
    scheduleScroll();

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", scheduleScroll);
      window.removeEventListener("resize", scheduleScroll);
      window.removeEventListener("blur", hideGlow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      finePointer.removeEventListener("change", hideGlow);
      reducedMotion.removeEventListener("change", hideGlow);
      if (pointerFrame) cancelAnimationFrame(pointerFrame);
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      delete root.dataset.cinematicMotion;
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="landing-pointer-glow"
      data-pointer-glow
    />
  );
}
