// @vitest-environment node

import { describe, expect, it } from "vitest";

import { RiskSignalFamily } from "@/generated/prisma/client";

import { evaluateAccountRiskDecision } from "./account-risk";

describe("account risk policy", () => {
  it("never holds an application on one or two signal families alone", () => {
    expect(evaluateAccountRiskDecision(120, [RiskSignalFamily.DEVICE])).toEqual(
      { monitor: true, reviewRequired: false },
    );
    expect(
      evaluateAccountRiskDecision(120, [
        RiskSignalFamily.IDENTITY,
        RiskSignalFamily.DEVICE,
      ]),
    ).toEqual({ monitor: true, reviewRequired: false });
    expect(
      evaluateAccountRiskDecision(120, [
        RiskSignalFamily.NETWORK,
        RiskSignalFamily.VELOCITY,
      ]),
    ).toEqual({ monitor: true, reviewRequired: false });
  });

  it("requires score 100 and three independent families to hold", () => {
    expect(
      evaluateAccountRiskDecision(99, [
        RiskSignalFamily.IDENTITY,
        RiskSignalFamily.DEVICE,
        RiskSignalFamily.NETWORK,
      ]),
    ).toEqual({ monitor: true, reviewRequired: false });
    expect(
      evaluateAccountRiskDecision(100, [
        RiskSignalFamily.IDENTITY,
        RiskSignalFamily.DEVICE,
        RiskSignalFamily.NETWORK,
      ]),
    ).toEqual({ monitor: true, reviewRequired: true });
  });

  it("does not monitor low-risk applications", () => {
    expect(evaluateAccountRiskDecision(39, [RiskSignalFamily.NETWORK])).toEqual(
      { monitor: false, reviewRequired: false },
    );
  });
});
