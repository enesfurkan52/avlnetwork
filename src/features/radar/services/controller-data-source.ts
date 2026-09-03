import type { RadarControllerSnapshot } from "../types/radar";

export type RadarControllerListener = (
  snapshot: RadarControllerSnapshot,
) => void;

export interface IControllerDataSource {
  connect(): Promise<void>;
  subscribe(listener: RadarControllerListener): () => void;
  retry(): void;
  disconnect(): void;
}
