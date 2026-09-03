"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;
const SheetPortal = DialogPrimitive.Portal;

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn(
        "ui-overlay fixed inset-0 z-[var(--z-overlay)] data-[state=closed]:opacity-0",
        className,
      )}
      data-slot="sheet-overlay"
      {...props}
    />
  );
}

const sheetVariants = cva(
  "surface-raised fixed z-[var(--z-overlay)] flex flex-col gap-4 text-popover-foreground outline-none",
  {
    variants: {
      side: {
        top: "ui-sheet-top inset-x-0 top-0 max-h-[85vh] border-b",
        bottom: "ui-sheet-bottom inset-x-0 bottom-0 max-h-[85vh] border-t",
        left: "ui-sheet-left inset-y-0 left-0 h-full w-[min(22rem,88vw)] border-r",
        right:
          "ui-sheet-right inset-y-0 right-0 h-full w-[min(22rem,88vw)] border-l",
      },
    },
    defaultVariants: { side: "right" },
  },
);

function SheetContent({
  children,
  className,
  forceMount,
  side = "right",
  showCloseButton = true,
  showOverlay = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> &
  VariantProps<typeof sheetVariants> & {
    showCloseButton?: boolean;
    showOverlay?: boolean;
  }) {
  return (
    <SheetPortal {...(forceMount ? { forceMount: true } : {})}>
      {showOverlay ? <SheetOverlay /> : null}
      <DialogPrimitive.Content
        className={cn(sheetVariants({ side }), className)}
        data-slot="sheet-content"
        {...(forceMount ? { forceMount: true } : {})}
        {...props}
      >
        {showCloseButton ? (
          <>
            {children}
            <DialogPrimitive.Close
              aria-label="Close panel"
              className="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring absolute top-4 right-4 inline-flex size-9 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none"
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
          </>
        ) : (
          children
        )}
      </DialogPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 px-5 pt-5 pr-14 sm:px-6 sm:pt-6",
        className,
      )}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "mt-auto flex flex-col gap-2 border-t p-5 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn(
        "text-foreground text-lg font-semibold tracking-[-0.015em]",
        className,
      )}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn("text-muted-foreground text-sm leading-6", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
};
