"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";

import { Label } from "@/components/ui/label";

export interface SettingsToggleProps {
  checked: boolean;
  description: string;
  disabled?: boolean;
  id: string;
  label: string;
  onCheckedChange: (checked: boolean) => void;
}

export function SettingsToggle({
  checked,
  description,
  disabled = false,
  id,
  label,
  onCheckedChange,
}: SettingsToggleProps) {
  const descriptionId = `${id}-description`;

  return (
    <div className="border-border bg-background/35 flex min-h-20 items-center justify-between gap-5 rounded-lg border p-4">
      <div className="min-w-0">
        <Label className="cursor-pointer" htmlFor={id}>
          {label}
        </Label>
        <p
          className="text-muted-foreground mt-1 text-xs leading-5"
          id={descriptionId}
        >
          {description}
        </p>
      </div>
      <SwitchPrimitive.Root
        aria-describedby={descriptionId}
        checked={checked}
        className="border-input bg-muted focus-visible:ring-ring focus-visible:ring-offset-background data-[state=checked]:border-primary data-[state=checked]:bg-primary relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={disabled}
        id={id}
        onCheckedChange={onCheckedChange}
      >
        <SwitchPrimitive.Thumb className="bg-foreground data-[state=checked]:bg-primary-foreground pointer-events-none block size-5 translate-x-0.5 rounded-full shadow-sm transition-transform data-[state=checked]:translate-x-6" />
      </SwitchPrimitive.Root>
    </div>
  );
}
