import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  defaultRadarFilters,
  defaultRadarSettings,
} from "../config/radar-config";
import { RadarFilters } from "./radar-filters";
import { RadarSettings } from "./radar-settings";

function ControlledRadarFilters() {
  const [open, setOpen] = useState(false);

  return (
    <RadarFilters
      filters={defaultRadarFilters}
      onChange={vi.fn()}
      onOpenChange={setOpen}
      open={open}
    />
  );
}

describe("radar tool panels", () => {
  it("keeps an animated sheet mounted through exit, then removes it", async () => {
    const user = userEvent.setup();
    render(
      <RadarSettings onChange={vi.fn()} settings={defaultRadarSettings} />,
    );

    await user.click(
      screen.getByRole("button", { name: "Open radar settings" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Radar settings" }),
    ).toHaveAttribute("data-motion-panel", "right");

    await user.click(screen.getByRole("button", { name: "Close panel" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Radar settings" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("reserves the radar tool rail beside the filters", async () => {
    const user = userEvent.setup();
    render(<ControlledRadarFilters />);

    await user.click(
      screen.getByRole("button", { name: /Open radar filters/ }),
    );

    const filters = screen.getByRole("dialog", { name: "Radar filters" });
    expect(filters).toHaveStyle({
      bottom: "1.75rem",
      height: "auto",
      left: "4.25rem",
      maxHeight: "calc(100dvh - 5.25rem)",
      top: "3.5rem",
    });
    expect(filters).toHaveClass("w-[min(28rem,calc(100vw-4.25rem))]");
  });

  it("keeps radar settings between the header and status bar", async () => {
    const user = userEvent.setup();
    render(
      <RadarSettings onChange={vi.fn()} settings={defaultRadarSettings} />,
    );

    await user.click(
      screen.getByRole("button", { name: "Open radar settings" }),
    );

    expect(screen.getByRole("dialog", { name: "Radar settings" })).toHaveStyle({
      bottom: "1.75rem",
      height: "auto",
      maxHeight: "calc(100dvh - 5.25rem)",
      top: "3.5rem",
    });
  });

  it.each([
    {
      name: "filters",
      trigger: /Open radar filters/,
      panel: "Radar filters",
      content: <ControlledRadarFilters />,
    },
    {
      name: "settings",
      trigger: "Open radar settings",
      panel: "Radar settings",
      content: (
        <RadarSettings onChange={vi.fn()} settings={defaultRadarSettings} />
      ),
    },
  ])("opens $name without obscuring the radar", async (testCase) => {
    const user = userEvent.setup();
    const mapInteraction = vi.fn();
    render(
      <>
        <button onClick={mapInteraction} type="button">
          Radar map
        </button>
        {testCase.content}
      </>,
    );

    await user.click(screen.getByRole("button", { name: testCase.trigger }));

    expect(
      document.querySelector('[data-slot="sheet-overlay"]'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: testCase.panel }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Radar map" }));

    expect(mapInteraction).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("dialog", { name: testCase.panel }),
    ).toBeInTheDocument();
  });
});
