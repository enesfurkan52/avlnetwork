"use client";

import {
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster({ toastOptions, ...props }: ToasterProps) {
  return (
    <Sonner
      closeButton
      icons={{
        error: <CircleAlert className="size-4" />,
        info: <Info className="size-4" />,
        loading: <LoaderCircle className="size-4 animate-spin" />,
        success: <CircleCheck className="size-4" />,
        warning: <TriangleAlert className="size-4" />,
      }}
      position="bottom-right"
      richColors
      theme="dark"
      toastOptions={{
        duration: 4500,
        ...toastOptions,
        classNames: {
          toast: "avl-toast !text-popover-foreground !opacity-100",
          description: "!text-slate-300 !opacity-100",
          actionButton: "!bg-primary !text-primary-foreground",
          cancelButton: "!bg-secondary !text-secondary-foreground",
          closeButton:
            "!border-border !bg-secondary !text-secondary-foreground",
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
