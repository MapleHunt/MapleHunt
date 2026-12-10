import { layers, namedFlavor } from "@protomaps/basemaps";
import type { Flavor } from "@protomaps/basemaps";
import type { LayerSpecification, SourceSpecification, StyleSpecification } from "maplibre-gl";
import type { MapStyle } from "../data/settings";
import { PROTOMAPS_KEY } from "../lib/supabase";
import { activePackUrl } from "./mapPack";

export const BASE = "protomaps";

/** Online: Protomaps' hosted OpenStreetMap tiles. Offline: the map pack saved on this device (mapPack.ts). */
export function tileJsonUrl(packUrl = activePackUrl()): string {
  if (packUrl) return `pmtiles://${new URL(packUrl, location.href).href}`;
  return `https://api.protomaps.com/tiles/v4.json?key=${PROTOMAPS_KEY}`;
}

const colors = {
  wmu: "#c4561a",
  crown: "#2f7d4a",
  closed: "#b3261e",
  check: "#d49a1f",
  ring: "#173f31",
};

// Our layers sit under the basemap's labels so place names stay readable.
const geojsonOverlayLayers: LayerSpecification[] = [
  {
    id: "land-fill",
    type: "fill",
    source: "land",
    paint: {
      "fill-color": [
        "case",
        ["==", ["get", "huntingStatus"], "closed"],
        colors.closed,
        ["==", ["get", "category"], "crown"],
        colors.crown,
        colors.check,
      ],
      "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0.28, 15, 0.16],
    },
  },
  {
    id: "land-line",
    type: "line",
    source: "land",
    paint: {
      "line-color": ["case", ["==", ["get", "huntingStatus"], "closed"], colors.closed, ["==", ["get", "category"], "crown"], colors.crown, colors.check],
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 15, 1.8],
      "line-opacity": 0.85,
    },
  },
  { id: "wmu-casing", type: "line", source: "wmu", paint: { "line-color": "#fffaf0", "line-width": 5, "line-opacity": 0.7 } },
  { id: "wmu-line", type: "line", source: "wmu", paint: { "line-color": colors.wmu, "line-width": 2.5, "line-dasharray": [3, 1.5] } },
  { id: "ring-line", type: "line", source: "ring", paint: { "line-color": colors.ring, "line-width": 2, "line-dasharray": [2, 2] } },
];

const geojsonLabelLayers: LayerSpecification[] = [
  {
    id: "wmu-label",
    type: "symbol",
    source: "wmu",
    layout: {
      "text-field": ["concat", "WMU ", ["get", "wmuCode"]],
      "text-font": ["Noto Sans Medium"],
      "text-size": 15,
      "text-letter-spacing": 0.08,
    },
    paint: { "text-color": "#8a3a10", "text-halo-color": "#fffaf0", "text-halo-width": 2 },
  },
];

const emptyCollection = { type: "FeatureCollection" as const, features: [] };

type SourcedLayer = Exclude<LayerSpecification, { type: "background" }>;

/**
 * With a map pack, WMU + land polygons come from the pack's own "wmu" / "land" layers
 * (same property names), so they draw everywhere the pack covers, with or without signal.
 * Without one they come from the geojson sources filled by map_overlay.
 */
function fromPack(list: LayerSpecification[]): LayerSpecification[] {
  return list.map((l) => {
    const layer = l as SourcedLayer;
    if (layer.source !== "wmu" && layer.source !== "land") return l;
    return { ...layer, source: BASE, "source-layer": layer.source } as LayerSpecification;
  });
}

/** Outdoor palette: parchment ground, forest greens, soft lake blue, warm roads. Reads well in bright sun. */
function terrainFlavor(): Flavor {
  const light = namedFlavor("light");
  return {
    ...light,
    background: "#e9e4d4",
    earth: "#efeadb",
    park_a: "#d9e4c6",
    park_b: "#b9d29d",
    wood_a: "#d3e0bf",
    wood_b: "#a9c58b",
    scrub_a: "#dfe3c8",
    scrub_b: "#c3d2a2",
    sand: "#ece2c4",
    beach: "#efe3bf",
    glacier: "#f4f4f0",
    water: "#9fcadb",
    industrial: "#e3ddd0",
    hospital: "#ebdcd4",
    school: "#ebe1d0",
    pedestrian: "#ece6d6",
    buildings: "#d9d0bd",
    highway: "#ffd8a6",
    highway_casing_early: "#d79a58",
    highway_casing_late: "#d79a58",
    major: "#fff3dc",
    major_casing_early: "#d6c39d",
    major_casing_late: "#d6c39d",
    minor_a: "#ffffff",
    minor_b: "#fffdf6",
    minor_casing: "#d8cfb8",
    boundaries: "#9a8f74",
    landcover: {
      barren: "#ece2c8",
      farmland: "#ece6c8",
      forest: "#bcd2a0",
      glacier: "#f4f4f0",
      grassland: "#dbe5bd",
      scrub: "#cfdcae",
      urban_area: "#e3ddd0",
    },
  };
}

// Open elevation data (Mapzen terrain tiles on AWS Open Data). Shading only; the map still works without it.
export const DEM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const SAT_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

export const ATTRIBUTION: Record<MapStyle, string> = {
  terrain: "© OpenStreetMap · Protomaps · Terrain: Mapzen",
  satellite: "Imagery © Esri, Maxar, Earthstar · © OpenStreetMap",
  plain: "© OpenStreetMap · Protomaps",
};

const hillshade: LayerSpecification = {
  id: "hillshade",
  type: "hillshade",
  source: "dem",
  paint: {
    "hillshade-exaggeration": 0.45,
    "hillshade-shadow-color": "#4b5a3c",
    "hillshade-highlight-color": "#fffdf3",
    "hillshade-accent-color": "#6d7a55",
    "hillshade-illumination-anchor": "map",
  },
};

// On satellite, keep only the roads and labels from the vector map, so the imagery shows through.
const keepOnImagery = (l: LayerSpecification) => l.type === "symbol" || /^roads_(highway|major|minor|link)(?!.*tunnel)/.test(l.id) || l.id === "boundaries";

export function buildStyle(packUrl = activePackUrl(), style: MapStyle = "terrain"): StyleSpecification {
  const assets = new URL(`${import.meta.env.BASE_URL}basemaps-assets`, location.href).href;
  const flavor = style === "terrain" ? terrainFlavor() : namedFlavor("light");
  let base = layers(BASE, flavor, { lang: "en" }) as LayerSpecification[];
  const extraSources: Record<string, SourceSpecification> = {};

  if (style === "terrain") {
    extraSources.dem = { type: "raster-dem", tiles: [DEM_URL], encoding: "terrarium", tileSize: 256, maxzoom: 15 };
    // Shade the ground, under water and roads.
    const at = base.findIndex((l) => l.id === "water");
    base = [...base.slice(0, at), hillshade, ...base.slice(at)];
  }
  if (style === "satellite") {
    extraSources.imagery = { type: "raster", tiles: [SAT_URL], tileSize: 256, maxzoom: 19 };
    base = [
      { id: "background", type: "background", paint: { "background-color": "#2b3328" } },
      { id: "imagery", type: "raster", source: "imagery", paint: { "raster-saturation": -0.1, "raster-contrast": 0.05 } },
      ...base.filter(keepOnImagery).map((l) => (l.type === "line" ? ({ ...l, paint: { ...l.paint, "line-opacity": 0.55 } } as LayerSpecification) : l)),
    ];
  }

  const firstLabel = base.findIndex((l) => l.type === "symbol");
  const split = firstLabel === -1 ? base.length : firstLabel;
  const overlayLayers = packUrl ? fromPack(geojsonOverlayLayers) : geojsonOverlayLayers;
  const labelLayers = packUrl ? fromPack(geojsonLabelLayers) : geojsonLabelLayers;

  return {
    version: 8,
    glyphs: `${assets}/fonts/{fontstack}/{range}.pbf`,
    sprite: `${assets}/sprites/v4/light`,
    sources: {
      [BASE]: { type: "vector", url: tileJsonUrl(packUrl), attribution: ATTRIBUTION[style] },
      ...extraSources,
      wmu: { type: "geojson", data: emptyCollection },
      land: { type: "geojson", data: emptyCollection },
      ring: { type: "geojson", data: emptyCollection },
    },
    layers: [...base.slice(0, split), ...overlayLayers, ...base.slice(split), ...labelLayers],
  };
}

export const OVERLAY_LAYERS = {
  wmu: ["wmu-casing", "wmu-line", "wmu-label"],
  land: ["land-fill", "land-line"],
};
