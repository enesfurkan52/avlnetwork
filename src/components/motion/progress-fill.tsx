"use client";

import { motion } from "motion/react";

import { cn } from "@/lib/utils";

import { useHydratedReducedMotion } from "./use-hydrated-reduced-motion";

export interface ProgressFillProps {
  className?: string | undefined;
  value: number;
}

export function ProgressFill({ className, value }: ProgressFillProps) {
  const reduceMotion = useHydratedReducedMotion();
  const normalizedValue = Math.min(100, Math.max(0, value));

  return (
    <motion.div
      className={cn(className)}
      data-motion-progress="true"
      initial={reduceMotion ? false : { scaleX: 0 }}
      style={{
        transformOrigin: "left center",
        width: `${normalizedValue}%`,
      }}
      transition={{ duration: 0.46, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ amount: 0.5, once: true }}
      whileInView={{ scaleX: 1 }}
    />
  );
}
