import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  RadarMotionProvider,
  radarContentContainerMotion,
  radarContentContainerVariants,
  radarPanelVariants,
  useRadarMotion,
} from "./radar-motion";

function MotionPreferenceProbe() {
  const { reduceMotion } = useRadarMotion();
  return (
    <output aria-label="Reduced radar motion">{String(reduceMotion)}</output>
  );
}

describe("radar motion configuration", () => {
  it("uses the requested operational panel directions", () => {
    expect(radarPanelVariants("left").hidden).toMatchObject({ x: -24 });
    expect(radarPanelVariants("right").hidden).toMatchObject({ x: 24 });
    expect(radarPanelVariants("bottom").hidden).toMatchObject({ y: 28 });
  });

  it("keeps content staggering bounded", () => {
    expect(radarContentContainerVariants.visible).toMatchObject({
      transition: { delayChildren: 0.04, staggerChildren: 0.025 },
    });
  });

  it("removes transforms and stagger when radar motion is reduced", () => {
    expect(radarPanelVariants("left", true).hidden).toMatchObject({
      opacity: 1,
      x: 0,
      y: 0,
    });
    expect(radarContentContainerMotion(true).visible).toMatchObject({
      transition: { duration: 0 },
    });
  });

  it("exposes the explicit reduced-motion preference", () => {
    render(
      <RadarMotionProvider reduceMotion>
        <MotionPreferenceProbe />
      </RadarMotionProvider>,
    );

    expect(screen.getByLabelText("Reduced radar motion")).toHaveTextContent(
      "true",
    );
  });
});
