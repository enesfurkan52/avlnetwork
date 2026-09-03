import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import {
  defaultRadarFilters,
  defaultRadarSettings,
  defaultRadarWeatherLoadState,
  defaultRadarWeatherSettings,
} from "../config/radar-config";
import { RadarToolbar, type RadarLeftPanel } from "./radar-toolbar";

function ToolbarHarness() {
  const [activeLeftPanel, setActiveLeftPanel] = useState<RadarLeftPanel | null>(
    null,
  );

  return (
    <TooltipProvider>
      <RadarToolbar
        activeLeftPanel={activeLeftPanel}
        filters={defaultRadarFilters}
        onCopyPosition={vi.fn()}
        onFilters={vi.fn()}
        onFit={vi.fn()}
        onLeftPanelChange={setActiveLeftPanel}
        onResetBearing={vi.fn()}
        onResetView={vi.fn()}
        onSettings={vi.fn()}
        onShare={vi.fn()}
        onWeather={vi.fn()}
        onWeatherRetry={vi.fn()}
        settings={defaultRadarSettings}
        weatherConfigured
        weatherLoadState={defaultRadarWeatherLoadState}
        weatherSettings={defaultRadarWeatherSettings}
      />
      {activeLeftPanel === "list" ? (
        <section aria-label="Online aircraft list" />
      ) : null}
    </TooltipProvider>
  );
}

describe("RadarToolbar", () => {
  it("does not expose the disabled ATC sector control", () => {
    render(<ToolbarHarness />);
    expect(
      screen.queryByRole("button", { name: /ATC sectors/i }),
    ).not.toBeInTheDocument();
  });

  it("keeps the aircraft list and filters mutually exclusive", async () => {
    const user = userEvent.setup();
    render(<ToolbarHarness />);

    await user.click(
      screen.getByRole("button", { name: "Open online aircraft list" }),
    );
    expect(
      screen.getByRole("region", { name: "Online aircraft list" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Open radar filters/ }),
    );
    expect(
      screen.queryByRole("region", { name: "Online aircraft list" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Radar filters" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Open online aircraft list" }),
    );
    expect(
      screen.getByRole("region", { name: "Online aircraft list" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Radar filters" }),
      ).not.toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole("button", { name: "Close online aircraft list" }),
    );
    expect(
      screen.queryByRole("region", { name: "Online aircraft list" }),
    ).not.toBeInTheDocument();
  });

  it("keeps settings independent from the active left panel", async () => {
    const user = userEvent.setup();
    render(<ToolbarHarness />);

    await user.click(
      screen.getByRole("button", { name: "Open radar settings" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Open online aircraft list" }),
    );

    expect(
      screen.getByRole("dialog", { name: "Radar settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Online aircraft list" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Open radar filters/ }),
    );

    expect(
      screen.getByRole("dialog", { name: "Radar settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Radar filters" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Online aircraft list" }),
    ).not.toBeInTheDocument();
  });

  it("keeps weather mutually exclusive with left panels and independent from settings", async () => {
    const user = userEvent.setup();
    render(<ToolbarHarness />);

    await user.click(
      screen.getByRole("button", { name: "Open online aircraft list" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Open weather layers" }),
    );

    expect(
      screen.queryByRole("region", { name: "Online aircraft list" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Weather" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Weather Request" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Precipitation")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Open radar settings" }),
    );
    expect(screen.getByRole("dialog", { name: "Weather" })).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Radar settings" }),
    ).toBeInTheDocument();
  });
});
