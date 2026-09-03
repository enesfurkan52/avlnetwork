import { formatDistanceStrict } from "date-fns";

const integerFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 0,
});

const oneDecimalFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
});

const utcDateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

const utcDateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  hour: "2-digit",
  hour12: false,
  minute: "2-digit",
  month: "short",
  timeZone: "UTC",
  timeZoneName: "short",
  year: "numeric",
});

export function formatInteger(value: number): string {
  return integerFormatter.format(value);
}

export function formatDecimal(value: number): string {
  return oneDecimalFormatter.format(value);
}

export function formatHours(value: number): string {
  return `${oneDecimalFormatter.format(value)} hr`;
}

export function formatNauticalMiles(value: number): string {
  return `${integerFormatter.format(value)} nm`;
}

export function formatUtcDate(value: string): string {
  return utcDateFormatter.format(new Date(value));
}

export function formatUtcDateTime(value: string): string {
  return utcDateTimeFormatter.format(new Date(value));
}

export function formatRelativeTime(value: string, now = new Date()): string {
  return formatDistanceStrict(new Date(value), now, {
    addSuffix: true,
    roundingMethod: "round",
  }).replace("about ", "");
}

export function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }

  return `${hours} hr ${minutes.toString().padStart(2, "0")} min`;
}
