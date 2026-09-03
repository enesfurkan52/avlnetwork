"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef } from "react";

function connectionSaveData() {
  return Boolean(
    (
      navigator as Navigator & {
        connection?: { saveData?: boolean };
      }
    ).connection?.saveData,
  );
}

function shouldUseStaticPoster() {
  const navigatorWithMemory = navigator as Navigator & {
    deviceMemory?: number;
  };
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    connectionSaveData() ||
    (navigatorWithMemory.deviceMemory ?? 8) <= 4 ||
    (navigator.hardwareConcurrency ?? 8) <= 4
  );
}

export function CinematicMedia({ poster }: { poster: StaticImageData }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const video = videoRef.current;
    if (!container || !video) return;

    if (shouldUseStaticPoster()) {
      container.dataset.mediaMode = "poster";
      return;
    }

    container.dataset.mediaMode = "video";
    const mobile = window.matchMedia("(max-width: 47.999rem)");
    let intersecting = false;
    let sourceLoaded = false;

    const loadSource = () => {
      const nextSource = mobile.matches
        ? "/media/landing/a350-cinematic-mobile.mp4"
        : "/media/landing/a350-cinematic-desktop.mp4";
      if (video.getAttribute("src") !== nextSource) {
        video.src = nextSource;
        video.load();
      }
      sourceLoaded = true;
    };

    const updatePlayback = () => {
      if (!intersecting || document.hidden) {
        video.pause();
        return;
      }
      if (!sourceLoaded) loadSource();
      void video.play().catch(() => {
        container.dataset.mediaMode = "poster";
      });
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        intersecting = Boolean(entry?.isIntersecting);
        updatePlayback();
      },
      { rootMargin: "18% 0px", threshold: 0.08 },
    );
    const onVisibilityChange = () => updatePlayback();
    const onSourceChange = () => {
      sourceLoaded = false;
      updatePlayback();
    };
    const onCanPlay = () => {
      video.dataset.ready = "true";
    };

    observer.observe(container);
    document.addEventListener("visibilitychange", onVisibilityChange);
    mobile.addEventListener("change", onSourceChange);
    video.addEventListener("canplay", onCanPlay);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      mobile.removeEventListener("change", onSourceChange);
      video.removeEventListener("canplay", onCanPlay);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, []);

  return (
    <div
      className="cinematic-media"
      data-media-mode="poster"
      ref={containerRef}
    >
      <Image
        alt=""
        aria-hidden="true"
        className="cinematic-media-poster object-cover object-[68%_center]"
        fill
        placeholder="blur"
        sizes="100vw"
        src={poster}
      />
      <video
        aria-hidden="true"
        className="cinematic-media-video"
        loop
        muted
        playsInline
        poster={poster.src}
        preload="none"
        ref={videoRef}
        tabIndex={-1}
      />
    </div>
  );
}
