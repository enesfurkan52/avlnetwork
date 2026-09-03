import type { RadarAircraft, RadarSnapshot, RadarUpdate } from "../types/radar";
import type { IRadarDataSource } from "./radar-data-source";

export class RadarService {
  private aircraft = new Map<string, RadarAircraft>();
  private listeners = new Set<(snapshot: RadarSnapshot) => void>();
  private unsubscribe: (() => void) | null = null;
  private snapshot: RadarSnapshot = {
    aircraft: [],
    connectionState: "reconnecting",
    generatedAt: new Date(0).toISOString(),
    latencyMs: 0,
  };

  constructor(private readonly dataSource: IRadarDataSource) {}

  async connect() {
    this.unsubscribe = this.dataSource.subscribeToAircraftUpdates((update) =>
      this.applyUpdate(update),
    );
    this.applySnapshot(await this.dataSource.getInitialSnapshot());
    return this.snapshot;
  }

  subscribe(listener: (snapshot: RadarSnapshot) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot = () => this.snapshot;
  getAircraftById(id: string) {
    return this.aircraft.get(id);
  }
  searchAircraft(query: string) {
    return this.dataSource.searchAircraft(query);
  }

  disconnect() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.dataSource.disconnect();
    this.listeners.clear();
  }

  private applySnapshot(snapshot: RadarSnapshot) {
    this.aircraft = new Map(
      snapshot.aircraft.map((aircraft) => [aircraft.connectionId, aircraft]),
    );
    this.snapshot = snapshot;
    this.emit();
  }

  private applyUpdate(update: RadarUpdate) {
    for (const id of update.removedConnectionIds) this.aircraft.delete(id);
    for (const aircraft of update.aircraft)
      this.aircraft.set(aircraft.connectionId, aircraft);
    const now = Date.parse(update.generatedAt);
    // Drop ghosts that outlive the realtime aircraft TTL when removal events
    // were missed by the browser (lossy path / tab freeze).
    for (const [id, aircraft] of this.aircraft) {
      if (now - Date.parse(aircraft.lastUpdateTimestamp) > 30_000)
        this.aircraft.delete(id);
    }
    this.snapshot = {
      aircraft: [...this.aircraft.values()].map((aircraft) => ({
        ...aircraft,
        stale: now - Date.parse(aircraft.lastUpdateTimestamp) > 12_000,
      })),
      connectionState: update.connectionState,
      generatedAt: update.generatedAt,
      latencyMs: update.latencyMs,
    };
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) listener(this.snapshot);
  }
}
