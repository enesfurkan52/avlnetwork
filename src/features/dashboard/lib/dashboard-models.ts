import type { FlightDto } from "@/contracts";

export function getPilotFirstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || "Pilot";
}

export function getFlightRouteLabel(flight: FlightDto): string {
  return `${flight.departure} → ${flight.destination}`;
}

export function getFlightDurationLabel(flight: FlightDto): string {
  if (flight.durationMinutes === null) {
    return flight.status === "filed" ? "Awaiting flight" : "Not recorded";
  }

  const hours = Math.floor(flight.durationMinutes / 60);
  const minutes = flight.durationMinutes % 60;
  return hours === 0
    ? `${minutes} min`
    : `${hours} hr ${minutes.toString().padStart(2, "0")} min`;
}
