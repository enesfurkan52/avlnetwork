import { ImageResponse } from "next/og";

export const alt = "AVL Network — A flight network is taking shape.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        alignItems: "flex-start",
        background:
          "linear-gradient(135deg,#050b14 0%,#10283b 62%,#173f59 100%)",
        color: "#f4f7fb",
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "center",
        padding: "76px 84px",
        width: "100%",
      }}
    >
      <div
        style={{
          color: "#67bce9",
          display: "flex",
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: 5,
        }}
      >
        AVIATION LOUNGE · AVL NETWORK
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 74,
          fontWeight: 700,
          letterSpacing: -3,
          lineHeight: 1.04,
          marginTop: 30,
          maxWidth: 920,
        }}
      >
        A flight network is taking shape.
      </div>
      <div
        style={{
          color: "#c8d4e0",
          display: "flex",
          fontSize: 28,
          lineHeight: 1.45,
          marginTop: 34,
          maxWidth: 940,
        }}
      >
        Plan with precision. Connect through AVLpilot. Fly alongside a growing
        community built for serious simulation.
      </div>
    </div>,
    size,
  );
}
