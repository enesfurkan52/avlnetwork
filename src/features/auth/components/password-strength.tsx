import { Check, Minus } from "lucide-react";

import { cn } from "@/lib/utils";

import { getPasswordStrength } from "../schemas";

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({
  password,
}: PasswordStrengthMeterProps) {
  const strength = getPasswordStrength(password);
  const requirements = [
    ["12+ characters", strength.checks.length],
    ["Upper and lowercase", strength.checks.mixedCase],
    ["At least one number", strength.checks.number],
    ["At least one symbol", strength.checks.symbol],
  ] as const;

  return (
    <div className="mt-3" aria-live="polite">
      <div className="flex items-center justify-between gap-4 text-xs">
        <span className="text-muted-foreground">Password strength</span>
        <span className="text-foreground font-semibold">{strength.label}</span>
      </div>
      <div
        aria-label={"Password strength: " + strength.label}
        aria-valuemax={5}
        aria-valuemin={0}
        aria-valuenow={strength.score}
        className="mt-2 grid grid-cols-5 gap-1.5"
        role="progressbar"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <span
            className={cn(
              "bg-muted h-1.5 rounded-full",
              index < strength.score &&
                (strength.score <= 2
                  ? "bg-destructive"
                  : strength.score === 3
                    ? "bg-warning"
                    : "bg-success"),
            )}
            key={index}
          />
        ))}
      </div>
      <ul className="mt-3 grid gap-x-3 gap-y-1.5 text-[0.6875rem] sm:grid-cols-2">
        {requirements.map(([label, met]) => (
          <li
            className={cn(
              "flex items-center gap-1.5",
              met ? "text-success" : "text-muted-foreground",
            )}
            key={label}
          >
            {met ? (
              <Check aria-hidden="true" className="size-3.5" />
            ) : (
              <Minus aria-hidden="true" className="size-3.5" />
            )}
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
