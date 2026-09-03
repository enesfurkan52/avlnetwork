import type { RadarAircraft, RadarSnapshot, RadarUpdate } from "../types/radar";

export interface IRadarDataSource {
  getInitialSnapshot(): Promise<RadarSnapshot>;
  subscribeToAircraftUpdates(
    listener: (update: RadarUpdate) => void,
  ): () => void;
  getAircraftById(connectionId: string): RadarAircraft | undefined;
  searchAircraft(query: string): readonly RadarAircraft[];
  disconnect(): void;
}
