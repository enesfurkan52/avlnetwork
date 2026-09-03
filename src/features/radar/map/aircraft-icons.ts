import type { AircraftIconKey } from "../aircraft/visual-profile";

type Point = readonly [number, number];

function polygon(context: CanvasRenderingContext2D, points: readonly Point[]) {
  context.beginPath();
  context.moveTo(points[0]![0], points[0]![1]);
  for (const [x, y] of points.slice(1)) context.lineTo(x, y);
  context.closePath();
  context.fill();
  context.stroke();
}

function enginePods(
  context: CanvasRenderingContext2D,
  count: number,
  y: number,
  maximumX: number,
) {
  if (count < 1) return;
  const perWing = Math.floor(count / 2);
  for (let index = 0; index < perWing; index += 1) {
    const x = maximumX - index * 8;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.ellipse(side * x, y + index * 2, 2.4, 4.8, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
  }
  if (count % 2) {
    context.beginPath();
    context.ellipse(0, 19, 3, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  }
}

function fixedWing(
  context: CanvasRenderingContext2D,
  silhouette: string,
  engineCount: number,
) {
  const presets = {
    ga: { nose: -25, wingY: 1, span: 18, tailY: 20, tailSpan: 8 },
    turboprop: { nose: -28, wingY: 0, span: 25, tailY: 22, tailSpan: 10 },
    "regional-jet": { nose: -28, wingY: 2, span: 23, tailY: 22, tailSpan: 10 },
    airliner: { nose: -30, wingY: 1, span: 27, tailY: 23, tailSpan: 11 },
    "business-jet": { nose: -27, wingY: 4, span: 20, tailY: 21, tailSpan: 10 },
    "cargo-heavy": { nose: -29, wingY: -1, span: 28, tailY: 23, tailSpan: 12 },
    fighter: { nose: -28, wingY: 4, span: 20, tailY: 19, tailSpan: 8 },
    "military-transport": {
      nose: -27,
      wingY: -2,
      span: 28,
      tailY: 22,
      tailSpan: 11,
    },
    generic: { nose: -28, wingY: 2, span: 23, tailY: 22, tailSpan: 10 },
  } as const;
  const preset = presets[silhouette as keyof typeof presets] ?? presets.generic;
  const swept =
    silhouette === "airliner" ||
    silhouette === "regional-jet" ||
    silhouette === "business-jet" ||
    silhouette === "fighter";
  const wingRear = swept ? preset.wingY + 11 : preset.wingY + 6;
  polygon(context, [
    [0, preset.nose],
    [5, -8],
    [preset.span, preset.wingY],
    [preset.span - 1, preset.wingY + 5],
    [5, wingRear],
    [4, preset.tailY - 4],
    [preset.tailSpan, preset.tailY + 3],
    [preset.tailSpan, preset.tailY + 6],
    [0, preset.tailY + 3],
    [-preset.tailSpan, preset.tailY + 6],
    [-preset.tailSpan, preset.tailY + 3],
    [-4, preset.tailY - 4],
    [-5, wingRear],
    [-preset.span + 1, preset.wingY + 5],
    [-preset.span, preset.wingY],
    [-5, -8],
  ]);
  enginePods(
    context,
    engineCount,
    preset.wingY + 5,
    Math.max(9, preset.span - 8),
  );
}

export function aircraftImage(
  iconKey: AircraftIconKey,
  color: string,
): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Radar aircraft icon canvas is unavailable.");
  context.translate(32, 32);
  context.fillStyle = color;
  context.strokeStyle = "#07101b";
  context.lineJoin = "round";
  context.lineCap = "round";
  context.lineWidth = 2.5;

  if (iconKey === "helicopter") {
    context.beginPath();
    context.ellipse(0, 3, 7, 13, 0, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(-26, -8);
    context.lineTo(26, -8);
    context.moveTo(0, 16);
    context.lineTo(0, 27);
    context.moveTo(-8, 25);
    context.lineTo(8, 25);
    context.stroke();
  } else if (iconKey === "glider") {
    polygon(context, [
      [0, -28],
      [3, -4],
      [29, 4],
      [29, 7],
      [3, 6],
      [2, 23],
      [10, 27],
      [10, 29],
      [0, 27],
      [-10, 29],
      [-10, 27],
      [-2, 23],
      [-3, 6],
      [-29, 7],
      [-29, 4],
      [-3, -4],
    ]);
  } else {
    const match = /^(.*)-(?:[jtp])(\d)$/.exec(iconKey);
    fixedWing(context, match?.[1] ?? "generic", Number(match?.[2] ?? 0));
  }
  return context.getImageData(0, 0, 64, 64);
}
