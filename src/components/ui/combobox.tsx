"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { Button } from "./button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface ComboboxOption {
  disabled?: boolean;
  keywords?: string[];
  label: string;
  value: string;
}

export interface ComboboxProps {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
  className?: string;
  disabled?: boolean;
  emptyMessage?: string;
  id?: string;
  name?: string;
  onValueChange: (value: string) => void;
  options: readonly ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  value?: string;
}

function Combobox({
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
  className,
  disabled = false,
  emptyMessage = "No matching options.",
  id,
  name,
  onValueChange,
  options,
  placeholder = "Select an option",
  searchPlaceholder = "Search…",
  value,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const selectedOption = options.find((option) => option.value === value);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-describedby={ariaDescribedBy}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-invalid={ariaInvalid}
          aria-label={ariaLabel}
          className={cn(
            "control-surface hover:border-primary/35 w-full justify-between px-3.5 font-normal hover:bg-[var(--surface-quiet)]",
            !selectedOption && "text-muted-foreground",
            className,
          )}
          disabled={disabled}
          id={id}
          role="combobox"
          variant="outline"
        >
          <span className="truncate">
            {selectedOption?.label ?? placeholder}
          </span>
          <ChevronsUpDown className="text-muted-foreground size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] p-0"
      >
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  onSelect={() => {
                    onValueChange(option.value);
                    setOpen(false);
                  }}
                  value={`${option.label} ${option.value}`}
                  {...(option.disabled === undefined
                    ? {}
                    : { disabled: option.disabled })}
                  {...(option.keywords === undefined
                    ? {}
                    : { keywords: option.keywords })}
                >
                  <Check
                    aria-hidden="true"
                    className={cn(
                      "size-4",
                      value === option.value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="truncate">{option.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
      {name ? <input name={name} type="hidden" value={value ?? ""} /> : null}
    </Popover>
  );
}

export { Combobox };
