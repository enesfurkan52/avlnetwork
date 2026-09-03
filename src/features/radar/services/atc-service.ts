import type {
  RadarAtcState,
  RadarControllerSnapshot,
  RadarControllerSource,
  RadarSectorIndex,
  RadarSectorManifest,
} from "../types/radar";
import {
  buildActiveSectorFeatures,
  collectMatchedChunkIds,
  matchControllerSectors,
} from "../utils/match-controller-sectors";
import type { IControllerDataSource } from "./controller-data-source";
import {
  buildSectorAttributionHtml,
  SectorDatasetRepository,
} from "./sector-dataset-repository";

export type RadarAtcListener = (state: RadarAtcState) => void;

export class AtcService {
  private readonly listeners = new Set<RadarAtcListener>();
  private unsubscribeSource: (() => void) | null = null;
  private manifest: RadarSectorManifest | null = null;
  private index: RadarSectorIndex | null = null;
  private generation = 0;
  private state: RadarAtcState;

  constructor(
    private readonly source: IControllerDataSource,
    private readonly repository: SectorDatasetRepository,
    controllerSource: RadarControllerSource,
  ) {
    this.state = {
      status: "idle",
      controllers: [],
      sectors: [],
      datasetVersion: null,
      updatedAt: null,
      message: null,
      source: controllerSource,
      navigation: null,
      attributionHtml: "",
    };
  }

  subscribe(listener: RadarAtcListener) {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  async connect() {
    this.update({ ...this.state, status: "loading", message: null });
    const { manifest, index } = await this.repository.load();
    const navigation = await this.repository.loadNavigation();
    this.manifest = manifest;
    this.index = index;
    this.update({
      ...this.state,
      datasetVersion: manifest.datasetVersion,
      navigation,
      attributionHtml: buildSectorAttributionHtml(manifest),
    });
    this.unsubscribeSource = this.source.subscribe((snapshot) => {
      void this.handleSnapshot(snapshot);
    });
    await this.source.connect();
  }

  retry() {
    this.source.retry();
    if (!this.manifest || !this.index) void this.connect();
  }

  disconnect() {
    this.generation += 1;
    this.unsubscribeSource?.();
    this.unsubscribeSource = null;
    this.source.disconnect();
    this.listeners.clear();
    this.repository.clearRuntimeState();
  }

  private async handleSnapshot(snapshot: RadarControllerSnapshot) {
    const generation = ++this.generation;
    const manifest = this.manifest;
    const index = this.index;
    if (!manifest || !index) return;
    try {
      const matches = snapshot.controllers.flatMap((controller) =>
        matchControllerSectors(controller, index),
      );
      const geometry = await this.repository.loadGeometry(
        collectMatchedChunkIds(matches),
        "medium",
      );
      if (generation !== this.generation) return;
      const sectors = buildActiveSectorFeatures(
        matches,
        geometry,
        manifest.datasetVersion,
        snapshot.stale,
      );
      this.update({
        status: snapshot.status,
        controllers: snapshot.controllers,
        sectors,
        datasetVersion: manifest.datasetVersion,
        updatedAt: snapshot.generatedAt,
        message: snapshot.message,
        source: this.state.source,
        navigation: this.state.navigation,
        attributionHtml: this.state.attributionHtml,
      });
    } catch (error) {
      if (generation !== this.generation) return;
      this.update({
        ...this.state,
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "ATC sectors could not be loaded.",
      });
    }
  }

  private update(state: RadarAtcState) {
    this.state = state;
    for (const listener of this.listeners) listener(state);
  }
}
