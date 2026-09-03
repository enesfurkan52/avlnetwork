import type { IncomingMessage } from "node:http";

import { normalizeTransportClientIp } from "../server/client-ip";

interface AttemptBucket {
  tokens: number;
  updatedAt: number;
}

export interface AdmissionDecision {
  allowed: boolean;
  reason?: "global-capacity" | "ip-capacity" | "connection-rate";
}

export function realtimeClientIp(request: IncomingMessage): string {
  const trusted = request.headers["x-avl-client-ip"];
  const value = Array.isArray(trusted) ? trusted[0] : trusted;
  return (
    normalizeTransportClientIp(value) ??
    normalizeTransportClientIp(request.socket.remoteAddress) ??
    "unknown"
  );
}

export class RealtimeConnectionGuard {
  private readonly activeByIp = new Map<string, number>();
  private readonly attemptsByIp = new Map<string, AttemptBucket>();
  private activeConnections = 0;

  constructor(
    private readonly maximumConnections = 2_000,
    private readonly maximumConnectionsPerIp = 20,
    private readonly connectionAttemptsPerMinute = 60,
  ) {}

  admit(ip: string, now = Date.now()): AdmissionDecision {
    if (this.activeConnections >= this.maximumConnections)
      return { allowed: false, reason: "global-capacity" };
    if ((this.activeByIp.get(ip) ?? 0) >= this.maximumConnectionsPerIp)
      return { allowed: false, reason: "ip-capacity" };

    const refillPerMillisecond = this.connectionAttemptsPerMinute / 60_000;
    const previous = this.attemptsByIp.get(ip);
    const bucket = previous
      ? {
          tokens: Math.min(
            this.connectionAttemptsPerMinute,
            previous.tokens + (now - previous.updatedAt) * refillPerMillisecond,
          ),
          updatedAt: now,
        }
      : { tokens: this.connectionAttemptsPerMinute, updatedAt: now };
    if (bucket.tokens < 1) {
      this.attemptsByIp.set(ip, bucket);
      return { allowed: false, reason: "connection-rate" };
    }
    bucket.tokens -= 1;
    this.attemptsByIp.set(ip, bucket);
    this.activeConnections += 1;
    this.activeByIp.set(ip, (this.activeByIp.get(ip) ?? 0) + 1);
    this.compact(now);
    return { allowed: true };
  }

  release(ip: string): void {
    const active = this.activeByIp.get(ip) ?? 0;
    if (active <= 1) this.activeByIp.delete(ip);
    else this.activeByIp.set(ip, active - 1);
    this.activeConnections = Math.max(0, this.activeConnections - 1);
  }

  private compact(now: number): void {
    if (this.attemptsByIp.size < 2_048) return;
    for (const [ip, bucket] of this.attemptsByIp) {
      if (now - bucket.updatedAt > 120_000 && !this.activeByIp.has(ip))
        this.attemptsByIp.delete(ip);
    }
  }
}
