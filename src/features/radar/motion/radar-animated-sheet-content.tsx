"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type * as React from "react";

import { SheetClose, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import {
  radarPanelVariants,
  useRadarMotion,
  type RadarPanelSide,
} from "./radar-motion";

type RadarAnimatedSheetContentProps = Omit<
  React.ComponentProps<typeof SheetContent>,
  "asChild" | "forceMount" | "showCloseButton" | "showOverlay"
> & {
  constrainToRadarViewport?: boolean;
  open: boolean;
  showCloseButton?: boolean;
  side?: RadarPanelSide;
};

export function RadarAnimatedSheetContent({
  children,
  className,
  constrainToRadarViewport = false,
  open,
  showCloseButton = true,
  side = "right",
  style,
  ...props
}: RadarAnimatedSheetContentProps) {
  const { reduceMotion } = useRadarMotion();
  const constrainedStyle = constrainToRadarViewport
    ? {
        ...style,
        bottom: "1.75rem",
        height: "auto",
        maxHeight: "calc(100dvh - 5.25rem)",
        top: "3.5rem",
      }
    : style;

  return (
    <AnimatePresence initial={false}>
      {open ? (
        <SheetContent
          asChild
          forceMount
          key={side}
          showCloseButton={false}
          showOverlay={false}
          side={side}
          {...props}
          {...(constrainedStyle ? { style: constrainedStyle } : {})}
        >
          <motion.div
            animate="visible"
            className={cn("!animate-none", className)}
            data-motion-panel={side}
            exit="exit"
            initial="hidden"
            variants={radarPanelVariants(side, reduceMotion)}
          >
            {children}
            {showCloseButton ? (
              <SheetClose
                aria-label="Close panel"
                className="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring absolute top-4 right-4 inline-flex size-9 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none"
              >
                <X className="size-4" />
              </SheetClose>
            ) : null}
          </motion.div>
        </SheetContent>
      ) : null}
    </AnimatePresence>
  );
}
