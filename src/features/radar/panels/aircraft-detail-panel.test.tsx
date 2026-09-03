import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { generateRadarFixture } from "@/test/fixtures/radar/generate-aircraft";
import { RadarMotionProvider } from "../motion/radar-motion";
import { AircraftDetailPanel } from "./aircraft-detail-panel";

const aircraft = generateRadarFixture(2);

function DetailHarness({ index = 0 }: { index?: number }) {
  return (
    <RadarMotionProvider reduceMotion={false}>
      <AircraftDetailPanel
        aircraft={aircraft[index]!}
        following={false}
        onCenter={vi.fn()}
        onClose={vi.fn()}
        onFitRoute={vi.fn()}
        onFollow={vi.fn()}
        onToggleRoute={vi.fn()}
        routeVisible
      />
    </RadarMotionProvider>
  );
}

describe("AircraftDetailPanel motion", () => {
  it("animates expanded telemetry in and out without changing the content", async () => {
    const user = userEvent.setup();
    render(<DetailHarness />);

    expect(screen.queryByText("Connection")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand details" }));
    expect(screen.getByText("Connection")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Compact details" }));
    await waitFor(() =>
      expect(screen.queryByText("Connection")).not.toBeInTheDocument(),
    );
  });

  it("crossfades selected aircraft content without keeping expanded state", async () => {
    const user = userEvent.setup();
    const view = render(<DetailHarness />);
    await user.click(screen.getByRole("button", { name: "Expand details" }));

    view.rerender(<DetailHarness index={1} />);

    expect(
      await screen.findByText(aircraft[1]!.callsign, { exact: true }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Connection")).not.toBeInTheDocument();
  });

  it("opens the selected pilot's protected profile route", () => {
    render(<DetailHarness />);

    expect(
      screen.getByRole("link", { name: "Open pilot profile" }),
    ).toHaveAttribute("href", `/pilots/${aircraft[0]!.pilotId}`);
  });
});
