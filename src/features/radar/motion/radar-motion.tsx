"use client";

import { createContext, useContext, type ReactNode } from "react";
import { MotionConfig, type Transition, type Variants } from "motion/react";

import { useHydratedReducedMotion } from "@/components/motion";

export const radarEase = [0.16, 1, 0.3, 1] as const;

export const radarPanelTransition: Transition = {
  duration: 0.26,
  ease: radarEase,
};

export const radarPanelExitTransition: Transition = {
  duration: 0.18,
  ease: radarEase,
};

export const radarFadeSlideVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    transition: { duration: 0.2, ease: radarEase },
    y: 0,
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.14, ease: radarEase },
    y: 6,
  },
};

export const radarContentContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: { delayChildren: 0.04, staggerChildren: 0.025 },
  },
};

export const radarContentItemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    transition: { duration: 0.22, ease: radarEase },
    y: 0,
  },
};

const radarInstantVariants: Variants = {
  hidden: { opacity: 1, x: 0, y: 0 },
  visible: { opacity: 1, transition: { duration: 0 }, x: 0, y: 0 },
  exit: { opacity: 0, transition: { duration: 0 }, x: 0, y: 0 },
};

export type RadarPanelSide = "left" | "right" | "bottom";

export function radarPanelVariants(
  side: RadarPanelSide,
  reduceMotion = false,
): Variants {
  if (reduceMotion) return radarInstantVariants;

  const hiddenTransform =
    side === "left" ? { x: -24 } : side === "right" ? { x: 24 } : { y: 28 };

  return {
    hidden: { opacity: 0, ...hiddenTransform },
    visible: {
      opacity: 1,
      transition: radarPanelTransition,
      x: 0,
      y: 0,
    },
    exit: {
      opacity: 0,
      ...hiddenTransform,
      transition: radarPanelExitTransition,
    },
  };
}

export function radarFadeSlideMotion(reduceMotion: boolean): Variants {
  return reduceMotion ? radarInstantVariants : radarFadeSlideVariants;
}

export function radarContentContainerMotion(reduceMotion: boolean): Variants {
  return reduceMotion
    ? { hidden: {}, visible: { transition: { duration: 0 } } }
    : radarContentContainerVariants;
}

export function radarContentItemMotion(reduceMotion: boolean): Variants {
  return reduceMotion
    ? {
        hidden: { opacity: 1, y: 0 },
        visible: { opacity: 1, transition: { duration: 0 }, y: 0 },
      }
    : radarContentItemVariants;
}

type RadarMotionContextValue = { reduceMotion: boolean };

const RadarMotionContext = createContext<RadarMotionContextValue>({
  reduceMotion: false,
});

export function RadarMotionProvider({
  children,
  reduceMotion,
}: {
  children: ReactNode;
  reduceMotion: boolean;
}) {
  const systemReducedMotion = useHydratedReducedMotion();
  const shouldReduceMotion = reduceMotion || systemReducedMotion;

  return (
    <RadarMotionContext.Provider value={{ reduceMotion: shouldReduceMotion }}>
      <MotionConfig
        reducedMotion={shouldReduceMotion ? "always" : "never"}
        transition={radarPanelTransition}
      >
        {children}
      </MotionConfig>
    </RadarMotionContext.Provider>
  );
}

export function useRadarMotion() {
  return useContext(RadarMotionContext);
}
