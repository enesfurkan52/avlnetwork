import type { Metadata } from "next";

import {
  createFlightHistoryHref,
  FlightHistoryExplorer,
  parseFlightHistoryState,
  type FlightHistorySearchParams,
} from "@/features/flights";

export const metadata: Metadata = {
  title: "Flight history",
  description:
    "Search, filter, and review your complete AVL Network flight record.",
};

interface FlightHistoryPageProps {
  searchParams: Promise<FlightHistorySearchParams>;
}

export default async function FlightHistoryPage({
  searchParams,
}: FlightHistoryPageProps) {
  const state = parseFlightHistoryState(await searchParams);

  return (
    <FlightHistoryExplorer
      initialState={state}
      key={createFlightHistoryHref(state)}
    />
  );
}
