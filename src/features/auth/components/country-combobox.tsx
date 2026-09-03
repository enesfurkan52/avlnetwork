"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { countries } from "@/domain/catalogs";
import { cn } from "@/lib/utils";

interface CountryComboboxProps {
  id: string;
  value: string;
  onBlur: () => void;
  onChange: (value: string) => void;
  describedBy?: string | undefined;
  invalid?: boolean | undefined;
}

export function CountryCombobox({
  describedBy,
  id,
  invalid = false,
  onBlur,
  onChange,
  value,
}: CountryComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = countries.find((country) => country.code === value);
  const normalizedSearch = search.trim().toLocaleLowerCase("en-US");
  const matches = useMemo(
    () =>
      countries.filter(
        (country) =>
          !normalizedSearch ||
          country.name.toLocaleLowerCase("en-US").includes(normalizedSearch) ||
          country.code.toLocaleLowerCase("en-US").includes(normalizedSearch),
      ),
    [normalizedSearch],
  );
  const listboxId = id + "-listbox";

  function chooseCountry(code: string) {
    onChange(code);
    onBlur();
    setSearch("");
    setOpen(false);
  }

  return (
    <PopoverPrimitive.Root
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          onBlur();
          setSearch("");
        }
      }}
      open={open}
    >
      <PopoverPrimitive.Trigger asChild>
        <Button
          aria-controls={listboxId}
          aria-describedby={describedBy}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-invalid={invalid}
          className={cn(
            "border-input bg-background/55 w-full justify-between px-3.5 font-normal",
            !selected && "text-muted-foreground",
            invalid && "border-destructive ring-destructive/20 ring-2",
          )}
          id={id}
          role="combobox"
          variant="outline"
        >
          <span className="truncate">
            {selected
              ? selected.name + " (" + selected.code + ")"
              : "Select country"}
          </span>
          <ChevronsUpDown aria-hidden="true" className="size-4 opacity-60" />
        </Button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          className="border-border bg-popover text-popover-foreground shadow-panel z-50 w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-lg border p-0"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
          sideOffset={6}
        >
          <div className="border-border relative border-b p-2">
            <Search
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-5 size-4 -translate-y-1/2"
            />
            <Input
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-label="Search countries"
              className="pl-9"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search country or code"
              ref={inputRef}
              role="combobox"
              value={search}
            />
          </div>
          <div
            className="max-h-64 overflow-y-auto p-1.5"
            id={listboxId}
            role="listbox"
          >
            {matches.length > 0 ? (
              matches.map((country) => {
                const isSelected = country.code === value;
                return (
                  <button
                    aria-selected={isSelected}
                    className="hover:bg-accent focus-visible:bg-accent focus-visible:ring-ring flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm outline-none focus-visible:ring-2"
                    key={country.code}
                    onClick={() => chooseCountry(country.code)}
                    role="option"
                    type="button"
                  >
                    <Check
                      aria-hidden="true"
                      className={cn(
                        "text-primary size-4",
                        !isSelected && "opacity-0",
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {country.name}
                    </span>
                    <span className="text-muted-foreground font-mono text-xs">
                      {country.code}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="text-muted-foreground px-3 py-8 text-center text-sm">
                No country matches “{search}”.
              </p>
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
