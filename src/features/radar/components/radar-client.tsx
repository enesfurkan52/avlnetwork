"use client";

import dynamic from "next/dynamic";

import { RadarLoadingState } from "./radar-loading-state";

const RadarWorkspace = dynamic(
  () => import("./radar-workspace").then((module) => module.RadarWorkspace),
  { ssr: false, loading: () => <RadarLoadingState /> },
);

export function RadarClient() {
  return <RadarWorkspace />;
}
