import {
  SupportCategory,
  type SupportCategory as SupportCategoryValue,
} from "@/contracts";

export const supportCategoryOptions: readonly {
  label: string;
  value: SupportCategoryValue;
}[] = [
  { label: "Account", value: SupportCategory.Account },
  { label: "AVLpilot", value: SupportCategory.PilotClient },
  { label: "Flight Operations", value: SupportCategory.FlightOperations },
  { label: "Rules", value: SupportCategory.Rules },
  { label: "Technical", value: SupportCategory.Technical },
];

export const issueAreaOptions = [
  { label: "Website", value: "website" },
  { label: "AVLpilot", value: "pilotClient" },
  { label: "Account", value: "account" },
  { label: "Flight Plan", value: "flightPlan" },
] as const;

export const issueSeverityOptions = [
  { label: "Low — minor inconvenience", value: "low" },
  { label: "Normal — operation is affected", value: "normal" },
  { label: "High — operation cannot continue", value: "high" },
] as const;

export function supportCategoryLabel(category: SupportCategoryValue): string {
  return (
    supportCategoryOptions.find((option) => option.value === category)?.label ??
    "Support"
  );
}

export function supportErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The request could not be completed. Please try again.";
}
