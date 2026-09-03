import { beforeEach, describe, expect, it, vi } from "vitest";

const { endNetworkSession } = vi.hoisted(() => ({
  endNetworkSession: vi.fn(),
}));

vi.mock("./network-state", () => ({ endNetworkSession }));

import { cleanupRejectedNetworkSession } from "./rejected-session";

describe("rejected realtime reservation cleanup", () => {
  beforeEach(() => endNetworkSession.mockReset());

  it("ends the reserved session with the rejection reason", async () => {
    await cleanupRejectedNetworkSession(
      "642868da-0957-4e74-a22e-20a49e409c02",
      "client-version-rejected",
    );

    expect(endNetworkSession).toHaveBeenCalledOnce();
    expect(endNetworkSession).toHaveBeenCalledWith(
      "642868da-0957-4e74-a22e-20a49e409c02",
      "client-version-rejected",
    );
  });
});
