import type {
  RadarAtcFacility,
  RadarController,
  RadarControllerSnapshot,
} from "../types/radar";
import type {
  IControllerDataSource,
  RadarControllerListener,
} from "./controller-data-source";

export const vatsimControllerFeedUrl =
  "https://data.vatsim.net/v3/vatsim-data.json";
export const controllerPollIntervalMs = 15_000;
export const controllerStaleRetentionMs = 60_000;
const retryDelays = [15_000, 30_000, 60_000] as const;

interface VatsimControllerRecord {
  callsign?: unknown;
  frequency?: unknown;
  facility?: unknown;
  visual_range?: unknown;
  last_updated?: unknown;
  logon_time?: unknown;
}

interface VatsimFeed {
  general?: { update_timestamp?: unknown };
  controllers?: unknown;
}

function callsignSuffix(callsign: string) {
  return callsign.split("_").at(-1) ?? "";
}

export function parseControllerFacility(
  callsign: string,
  facility: number,
): RadarAtcFacility | null {
  const suffix = callsignSuffix(callsign);
  if (["OBS", "DEL"].includes(suffix)) return null;
  if (suffix === "ATIS") return "ATIS";
  if (suffix === "GND") return "GND";
  if (suffix === "DEP") return "DEP";
  if (suffix === "APP") return "APP";
  if (suffix === "TWR") return "TWR";
  if (suffix === "CTR") return "CTR";
  if (suffix === "FSS") return "FIR";
  if (facility === 6) return "CTR";
  if (facility === 5) return "APP";
  if (facility === 4) return "TWR";
  if (facility === 3) return "GND";
  if (facility === 1) return "FIR";
  return null;
}

export function parseVatsimControllers(
  value: unknown,
): readonly RadarController[] {
  if (!value || typeof value !== "object") return [];
  const feed = value as VatsimFeed;
  if (!Array.isArray(feed.controllers)) return [];
  const controllers: RadarController[] = [];
  for (const raw of feed.controllers as VatsimControllerRecord[]) {
    const callsign =
      typeof raw.callsign === "string" ? raw.callsign.trim().toUpperCase() : "";
    const facilityNumber = Number(raw.facility);
    const facility = parseControllerFacility(callsign, facilityNumber);
    if (!callsign || !facility) continue;
    controllers.push({
      callsign,
      frequency: typeof raw.frequency === "string" ? raw.frequency : "",
      facility,
      visualRange: Math.max(0, Number(raw.visual_range) || 0),
      lastUpdated:
        typeof raw.last_updated === "string"
          ? raw.last_updated
          : new Date().toISOString(),
      logonTime:
        typeof raw.logon_time === "string"
          ? raw.logon_time
          : new Date().toISOString(),
    });
  }
  return controllers;
}

export class VatsimControllerDataSource implements IControllerDataSource {
  private readonly listeners = new Set<RadarControllerListener>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private abortController: AbortController | null = null;
  private connected = false;
  private retryIndex = 0;
  private lastGood: RadarControllerSnapshot | null = null;

  constructor(
    private readonly fetcher: typeof fetch = (input, init) =>
      fetch(input, init),
    private readonly documentRef: Pick<
      Document,
      "hidden" | "addEventListener" | "removeEventListener"
    > = document,
    private readonly now: () => number = Date.now,
  ) {}

  subscribe(listener: RadarControllerListener) {
    this.listeners.add(listener);
    if (this.lastGood) listener(this.lastGood);
    return () => this.listeners.delete(listener);
  }

  async connect() {
    if (this.connected) return;
    this.connected = true;
    this.documentRef.addEventListener(
      "visibilitychange",
      this.handleVisibility,
    );
    await this.poll();
  }

  retry() {
    if (!this.connected) return;
    this.retryIndex = 0;
    this.clearTimer();
    void this.poll();
  }

  disconnect() {
    this.connected = false;
    this.clearTimer();
    this.abortController?.abort();
    this.abortController = null;
    this.documentRef.removeEventListener(
      "visibilitychange",
      this.handleVisibility,
    );
    this.listeners.clear();
  }

  private readonly handleVisibility = () => {
    if (!this.connected) return;
    if (this.documentRef.hidden) {
      this.clearTimer();
      this.abortController?.abort();
      return;
    }
    this.retry();
  };

  private emit(snapshot: RadarControllerSnapshot) {
    for (const listener of this.listeners) listener(snapshot);
  }

  private clearTimer() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(delay: number) {
    this.clearTimer();
    if (!this.connected || this.documentRef.hidden) return;
    this.timer = setTimeout(() => void this.poll(), delay);
  }

  private async poll() {
    if (!this.connected || this.documentRef.hidden) return;
    this.abortController?.abort();
    const abortController = new AbortController();
    this.abortController = abortController;
    try {
      const response = await this.fetcher(vatsimControllerFeedUrl, {
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: abortController.signal,
      });
      if (!response.ok)
        throw new Error(`VATSIM feed returned ${response.status}.`);
      const feed = (await response.json()) as VatsimFeed;
      const generatedAt =
        typeof feed.general?.update_timestamp === "string"
          ? feed.general.update_timestamp
          : new Date(this.now()).toISOString();
      const snapshot: RadarControllerSnapshot = {
        controllers: parseVatsimControllers(feed),
        status: "connected",
        generatedAt,
        stale: false,
        message: null,
      };
      this.lastGood = snapshot;
      this.retryIndex = 0;
      this.emit(snapshot);
      this.schedule(controllerPollIntervalMs);
    } catch (error) {
      if (!this.connected || abortController.signal.aborted) return;
      const lastGoodAge = this.lastGood
        ? this.now() - Date.parse(this.lastGood.generatedAt)
        : Number.POSITIVE_INFINITY;
      if (this.lastGood && lastGoodAge <= controllerStaleRetentionMs) {
        this.emit({
          ...this.lastGood,
          status: "stale",
          stale: true,
          message: "VATSIM controller data is temporarily stale.",
        });
      } else {
        this.emit({
          controllers: [],
          status: "error",
          generatedAt: new Date(this.now()).toISOString(),
          stale: false,
          message:
            error instanceof Error
              ? error.message
              : "VATSIM controller data could not be loaded.",
        });
      }
      const delay =
        retryDelays[Math.min(this.retryIndex, retryDelays.length - 1)] ??
        controllerPollIntervalMs;
      this.retryIndex += 1;
      this.schedule(delay);
    }
  }
}
