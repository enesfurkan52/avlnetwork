import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "./sheet";

function SheetHarness({ radarMode = false }: { radarMode?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mapClicks, setMapClicks] = useState(0);

  return (
    <>
      <button onClick={() => setMapClicks((count) => count + 1)} type="button">
        Map interaction
      </button>
      <output aria-label="Map click count">{mapClicks}</output>
      <Sheet modal={!radarMode} onOpenChange={setOpen} open={open}>
        <SheetTrigger>Open panel</SheetTrigger>
        <SheetContent
          showOverlay={!radarMode}
          {...(radarMode
            ? { onInteractOutside: (event) => event.preventDefault() }
            : {})}
        >
          <SheetTitle>Test panel</SheetTitle>
          <SheetDescription>Panel behavior test.</SheetDescription>
        </SheetContent>
      </Sheet>
    </>
  );
}

describe("SheetContent overlay behavior", () => {
  it("keeps the shared modal overlay by default", async () => {
    const user = userEvent.setup();
    render(<SheetHarness />);

    await user.click(screen.getByRole("button", { name: "Open panel" }));

    expect(
      document.querySelector('[data-slot="sheet-overlay"]'),
    ).toBeInTheDocument();
  });

  it("keeps the map interactive without dismissing an overlay-free sheet", async () => {
    const user = userEvent.setup();
    render(<SheetHarness radarMode />);

    await user.click(screen.getByRole("button", { name: "Open panel" }));
    expect(
      document.querySelector('[data-slot="sheet-overlay"]'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Map interaction" }));

    expect(screen.getByLabelText("Map click count")).toHaveTextContent("1");
    expect(
      screen.getByRole("dialog", { name: "Test panel" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "Test panel" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the explicit close button working without an overlay", async () => {
    const user = userEvent.setup();
    render(<SheetHarness radarMode />);

    await user.click(screen.getByRole("button", { name: "Open panel" }));
    await user.click(screen.getByRole("button", { name: "Close panel" }));

    expect(
      screen.queryByRole("dialog", { name: "Test panel" }),
    ).not.toBeInTheDocument();
  });

  it("supports an opt-in force-mounted asChild surface for Motion", () => {
    render(
      <Sheet open>
        <SheetContent
          asChild
          forceMount
          showCloseButton={false}
          showOverlay={false}
        >
          <div data-testid="motion-sheet-surface">
            <SheetTitle>Motion panel</SheetTitle>
            <SheetDescription>Animated panel content.</SheetDescription>
          </div>
        </SheetContent>
      </Sheet>,
    );

    expect(screen.getByTestId("motion-sheet-surface")).toHaveAttribute(
      "data-state",
      "open",
    );
  });
});
