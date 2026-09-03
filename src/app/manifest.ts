import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AVL Network",
    short_name: "AVL",
    description: "A professional online network for flight simulation pilots.",
    start_url: "/",
    display: "standalone",
    background_color: "#070b11",
    theme_color: "#070b11",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
