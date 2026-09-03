import { Circle } from "lucide-react";

import type { RadarConnectionState } from "../types/radar";

export function RadarStatusBar({
  connection,
  latency,
  online,
  selected,
  updatedAt,
  visible,
  zoom,
}: {
  connection: RadarConnectionState;
  latency: number;
  online: number;
  selected?: string | undefined;
  updatedAt: string;
  visible: number;
  zoom: number;
}) {
  const color =
    connection === "connected"
      ? "text-success"
      : connection === "reconnecting"
        ? "text-warning"
        : "text-destructive";
  return (
    <footer
      aria-label="Radar network status"
      className="performance-surface absolute right-0 bottom-0 left-0 z-30 flex h-7 items-center gap-3 overflow-hidden border-t px-3 text-[0.65rem] md:gap-5"
    >
      <span className="text-primary font-semibold tracking-wider uppercase">
        AVL Network
      </span>
      <span className={`flex items-center gap-1 capitalize ${color}`}>
        <Circle className="size-2 fill-current" />
        {connection}
      </span>
      <span>
        {visible}/{online} aircraft
      </span>
      <span className="hidden sm:inline">Latency {latency} ms</span>
      <span className="hidden md:inline">
        Updated {updatedAt ? new Date(updatedAt).toLocaleTimeString() : "—"}
      </span>
      <span>Zoom {zoom.toFixed(1)}</span>
      {selected ? (
        <span className="mono-value text-foreground ml-auto truncate">
          {selected}
        </span>
      ) : null}
    </footer>
  );
}
