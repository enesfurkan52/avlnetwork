import { describe, expect, it } from "vitest";

import { decideAircraftDelivery } from "./delivery-cursor";

describe("realtime aircraft delivery cursor", () => {
  it("does not let urgent state traffic consume the position cadence", () => {
    const first = decideAircraftDelivery(
      undefined,
      "position",
      10,
      "near",
      1_000,
      100,
    );
    const state = decideAircraftDelivery(
      first.cursor,
      "state",
      10,
      "near",
      1_050,
      100,
    );
    const next = decideAircraftDelivery(
      state.cursor,
      "position",
      11,
      "near",
      1_100,
      100,
    );

    expect(first.deliver).toBe(true);
    expect(state.deliver).toBe(true);
    expect(next.deliver).toBe(true);
  });

  it("never redelivers an unchanged cached position during reconciliation", () => {
    const first = decideAircraftDelivery(
      undefined,
      "position",
      42,
      "near",
      1_000,
      100,
    );
    const duplicate = decideAircraftDelivery(
      first.cursor,
      "position",
      42,
      "near",
      1_500,
      100,
    );

    expect(duplicate.deliver).toBe(false);
    expect(duplicate.cursor.lastPositionSequence).toBe(42);
  });

  it("forwards every fresh near sequence despite 90-110 ms arrival jitter", () => {
    const first = decideAircraftDelivery(
      undefined,
      "position",
      20,
      "near",
      1_000,
      100,
    );
    const second = decideAircraftDelivery(
      first.cursor,
      "position",
      21,
      "near",
      1_090,
      100,
    );
    const third = decideAircraftDelivery(
      second.cursor,
      "position",
      22,
      "near",
      1_200,
      100,
    );

    expect(second.deliver).toBe(true);
    expect(third.deliver).toBe(true);
    expect(third.cursor.lastPositionSequence).toBe(22);
  });

  it("keeps medium cadence on absolute deadlines without phase drift", () => {
    const first = decideAircraftDelivery(
      undefined,
      "position",
      30,
      "medium",
      1_000,
      200,
    );
    const early = decideAircraftDelivery(
      first.cursor,
      "position",
      31,
      "medium",
      1_190,
      200,
    );
    const due = decideAircraftDelivery(
      early.cursor,
      "position",
      32,
      "medium",
      1_210,
      200,
    );

    expect(early.deliver).toBe(false);
    expect(due.deliver).toBe(true);
    expect(due.cursor.nextPositionDueAtMilliseconds).toBe(1_400);
  });
});
