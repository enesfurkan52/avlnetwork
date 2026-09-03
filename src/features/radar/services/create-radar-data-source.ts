import { NetworkRadarDataSource } from "./network-radar-data-source";
import type { IRadarDataSource } from "./radar-data-source";

export function createRadarDataSource(): IRadarDataSource {
  return new NetworkRadarDataSource();
}
