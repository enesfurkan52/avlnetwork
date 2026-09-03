import type { StyleSpecification } from "maplibre-gl";

const OPEN_FREE_MAP_VECTOR_SOURCE = "https://tiles.openfreemap.org/planet";
const OPEN_FREE_MAP_GLYPHS =
  "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

/** A compact AVL dark style backed by OpenFreeMap vector tiles. */
export function createOpenFreeMapDarkStyle(): StyleSpecification {
  return {
    version: 8,
    name: "AVL Network OpenFreeMap Dark",
    glyphs: OPEN_FREE_MAP_GLYPHS,
    sources: {
      openmaptiles: {
        type: "vector",
        url: OPEN_FREE_MAP_VECTOR_SOURCE,
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>',
      },
    },
    layers: [
      {
        id: "avl-basemap-background",
        type: "background",
        paint: { "background-color": "#101b29" },
      },
      {
        id: "avl-basemap-landcover",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        maxzoom: 10,
        paint: {
          "fill-color": [
            "match",
            ["get", "class"],
            "wood",
            "#14271f",
            "grass",
            "#15251f",
            "#13202d",
          ],
          "fill-opacity": 0.72,
        },
      },
      {
        id: "avl-basemap-parks",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        filter: ["match", ["get", "class"], ["park", "cemetery"], true, false],
        paint: { "fill-color": "#14261f", "fill-opacity": 0.7 },
      },
      {
        id: "avl-basemap-water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: { "fill-color": "#071522" },
      },
      {
        id: "avl-basemap-waterways",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        minzoom: 5,
        paint: {
          "line-color": "#1a4055",
          "line-opacity": 0.72,
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 12, 1.4],
        },
      },
      {
        id: "avl-basemap-major-roads",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 4,
        filter: [
          "match",
          ["get", "class"],
          ["motorway", "trunk", "primary"],
          true,
          false,
        ],
        paint: {
          "line-color": "#30465b",
          "line-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            0.35,
            9,
            0.7,
          ],
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.35, 10, 1.5],
        },
      },
      {
        id: "avl-basemap-state-boundaries",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        minzoom: 4,
        filter: ["==", ["get", "admin_level"], 4],
        paint: {
          "line-color": "#43586c",
          "line-dasharray": [3, 3],
          "line-opacity": 0.55,
          "line-width": 0.65,
        },
      },
      {
        id: "avl-basemap-country-boundaries",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["==", ["get", "admin_level"], 2],
        paint: {
          "line-color": "#71869a",
          "line-opacity": 0.86,
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.7, 8, 1.5],
        },
      },
      {
        id: "avl-basemap-country-labels",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        maxzoom: 7,
        filter: ["==", ["get", "class"], "country"],
        layout: {
          "text-field": [
            "coalesce",
            ["get", "name:latin"],
            ["get", "name_en"],
            ["get", "name"],
          ],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 2, 10, 6, 13],
          "text-transform": "uppercase",
          "text-letter-spacing": 0.12,
        },
        paint: {
          "text-color": "#758ba0",
          "text-halo-color": "#101b29",
          "text-halo-width": 1.2,
        },
      },
      {
        id: "avl-basemap-city-labels",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        minzoom: 3,
        maxzoom: 14,
        filter: ["match", ["get", "class"], ["city", "town"], true, false],
        layout: {
          "text-field": [
            "coalesce",
            ["get", "name:latin"],
            ["get", "name_en"],
            ["get", "name"],
          ],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 3, 9, 9, 12],
          "text-letter-spacing": 0.04,
          "text-optional": true,
        },
        paint: {
          "text-color": "#a8bac9",
          "text-halo-color": "#0a1420",
          "text-halo-width": 1.35,
        },
      },
    ],
  };
}
