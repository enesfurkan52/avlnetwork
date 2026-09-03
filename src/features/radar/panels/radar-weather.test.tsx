import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  defaultRadarWeatherLoadState,
  defaultRadarWeatherSettings,
} from "../config/radar-config";
import type {
  RadarWeatherLoadState,
  RadarWeatherSettings,
} from "../types/radar";
import { RadarWeather } from "./radar-weather";

function WeatherHarness({
  configured,
  loadState = defaultRadarWeatherLoadState,
  onRetry = vi.fn(),
}: {
  configured: boolean;
  loadState?: RadarWeatherLoadState;
  onRetry?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<RadarWeatherSettings>(
    defaultRadarWeatherSettings,
  );

  return (
    <RadarWeather
      configured={configured}
      loadState={loadState}
      onChange={setSettings}
      onOpenChange={setOpen}
      onRetry={onRetry}
      open={open}
      settings={settings}
    />
  );
}

describe("RadarWeather", () => {
  it("fails closed without exposing provider credentials", async () => {
    const user = userEvent.setup();
    render(<WeatherHarness configured={false} />);

    await user.click(
      screen.getByRole("button", { name: "Open weather layers" }),
    );

    expect(
      screen.getByText("Weather layers are temporarily unavailable."),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/OPENWEATHER_API_KEY/i);
    expect(screen.getByLabelText("None")).toBeEnabled();
    expect(screen.getByLabelText("Clouds")).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Weather Request" }),
    ).not.toBeInTheDocument();
  });

  it("shows a safe provider error and exposes retry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <WeatherHarness
        configured
        loadState={{
          status: "error",
          message: "OpenWeather access is unavailable.",
          updatedAt: null,
        }}
        onRetry={onRetry}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Open weather layers" }),
    );
    expect(
      screen.getByText("OpenWeather access is unavailable."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
