import { describe, expect, it } from "vitest";

import { desktopLoginRequestSchema, desktopRefreshSchema } from "./auth";
import { clientPolicyId, validateRefreshClientVersions } from "./client-policy";
import { networkConnectSchema } from "./network";

const instanceId = "c3101c77-a32a-4924-941f-f08769142272";

describe("AVLxPilot backward-compatible contracts", () => {
  it("defaults legacy desktop authentication to AVLPILOT", () => {
    const login = desktopLoginRequestSchema.parse({
      pilotId: "AVL1042",
      email: "pilot@example.com",
      password: "secret",
      clientVersion: "1.4.4",
      instanceId,
    });
    const refresh = desktopRefreshSchema.parse({
      refreshToken: "a".repeat(32),
      clientVersion: "1.4.4",
      instanceId,
    });
    expect(login.clientProduct).toBe("AVLPILOT");
    expect(refresh.clientProduct).toBe("AVLPILOT");
  });

  it("accepts the shared readiness proof for MSFS and X-Plane", () => {
    const common = {
      flightPlanId: "2b2345d0-42ab-4d22-a98e-0c883450c15d",
      callsign: "AVL1042",
      aircraftIcao: "A320",
      clientVersion: "1.0.37",
      instanceId,
      simConnectConnected: true,
    };
    expect(
      networkConnectSchema.safeParse({ ...common, simulator: "MSFS2024" })
        .success,
    ).toBe(true);
    expect(
      networkConnectSchema.safeParse({ ...common, simulator: "XP12" }).success,
    ).toBe(true);
  });

  it("routes products to isolated policies", () => {
    expect(clientPolicyId("AVLPILOT")).toBe("avlpilot-stable");
    expect(clientPolicyId("AVLXPILOT")).toBe("avlxpilot-test");
  });

  it("validates refresh versions without consuming legacy tokens", () => {
    expect(() =>
      validateRefreshClientVersions("1.0.37", "1.0.37"),
    ).not.toThrow();
    expect(() =>
      validateRefreshClientVersions(undefined, undefined),
    ).not.toThrow();
    expect(() => validateRefreshClientVersions("latest", "latest")).toThrow();
    expect(() => validateRefreshClientVersions("1.0.37", "1.0.36")).toThrow();
  });
});
