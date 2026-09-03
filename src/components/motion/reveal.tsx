"use client";

import { Children, createContext, type ReactNode, useContext } from "react";
import { motion } from "motion/react";

import { cn } from "@/lib/utils";

import { useHydratedReducedMotion } from "./use-hydrated-reduced-motion";

const revealEase = [0.16, 1, 0.3, 1] as const;
const RevealDisabledContext = createContext(false);

export interface RevealScopeProps {
  children: ReactNode;
  disabled?: boolean | undefined;
}

export function RevealScope({ children, disabled = false }: RevealScopeProps) {
  const parentDisabled = useContext(RevealDisabledContext);

  return (
    <RevealDisabledContext.Provider value={parentDisabled || disabled}>
      {children}
    </RevealDisabledContext.Provider>
  );
}

export interface RevealProps {
  amount?: number | undefined;
  children: ReactNode;
  className?: string | undefined;
  delay?: number | undefined;
  distance?: number | undefined;
  duration?: number | undefined;
}

export function Reveal({
  amount = 0.16,
  children,
  className,
  delay = 0,
  distance = 20,
  duration = 0.58,
}: RevealProps) {
  const reduceMotion = useHydratedReducedMotion();
  const disabled = useContext(RevealDisabledContext);

  if (disabled) {
    return (
      <div className={cn(className)} data-reveal-disabled="true">
        {children}
      </div>
    );
  }

  return (
    <motion.div
      className={cn(className)}
      data-reveal="true"
      initial={reduceMotion ? false : { opacity: 0, y: distance }}
      transition={{ delay, duration, ease: revealEase }}
      viewport={{ amount, once: false }}
      whileInView={{ opacity: 1, y: 0 }}
    >
      {children}
    </motion.div>
  );
}

export interface RevealGroupProps {
  amount?: number | undefined;
  children: ReactNode;
  className?: string | undefined;
  delay?: number | undefined;
  distance?: number | undefined;
  duration?: number | undefined;
  stagger?: number | undefined;
}

export function RevealGroup({
  amount,
  children,
  className,
  delay = 0,
  distance,
  duration,
  stagger = 0.07,
}: RevealGroupProps) {
  return (
    <div className={cn(className)} data-reveal-group="true">
      {Children.toArray(children).map((child, index) => (
        <Reveal
          amount={amount}
          delay={delay + index * stagger}
          distance={distance}
          duration={duration}
          key={index}
        >
          {child}
        </Reveal>
      ))}
    </div>
  );
}
