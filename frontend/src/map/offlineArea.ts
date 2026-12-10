import { useLiveQuery } from "dexie-react-hooks";
import { kvGet, kvSet } from "../data/db";
import { MAP_PACK_URL } from "../lib/supabase";
import { downloadPack } from "./mapPack";
import { DEM_URL, tileJsonUrl } from "./mapStyle";

// "Save area offline", two ways:
// - Online tiles (no VITE_MAP_PACK_URL): downloads every map tile around a point
//   (zoom 8–15). The service worker keeps them (cache "map-tiles").
// - Map pack (VITE_MAP_PACK_URL): downloads the whole pack once, see mapPack.ts.
// Works in the installed/production app.

export interface SavedArea {
  id: string;
  name: string;
  center: [number, number];
  radiusKm: number;
  tiles: number;
  savedAt: string;
}

function lonToX(lon: number, z: number) {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}
function latToY(lat: number, z: number) {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}

export function tilesAround(lon: number, lat: number, radiusKm: number, minZoom = 8, maxZoom = 15): Array<[number, number, number]> {
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  const out: Array<[number, number, number]> = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const x0 = lonToX(lon - dLon, z);
    const x1 = lonToX(lon + dLon, z);
    const y0 = latToY(lat + dLat, z);
    const y1 = latToY(lat - dLat, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([z, x, y]);
  }
  return out;
}

export async function saveAreaOffline(
  center: { lon: number; lat: number },
  name: string,
  onProgress: (done: number, total: number) => void,
  radiusKm = 8,
): Promise<SavedArea | null> {
  if (!navigator.onLine) throw new Error("Saving an area needs signal.");
  if (MAP_PACK_URL) {
    await downloadPack(onProgress);
    return null;
  }
  const tj = (await (await fetch(tileJsonUrl())).json()) as { tiles: string[]; maxzoom?: number };
  const template = tj.tiles[0];
  if (!template) throw new Error("Map service did not return a tile address.");

  const tiles = tilesAround(center.lon, center.lat, radiusKm, 8, Math.min(15, tj.maxzoom ?? 15));
  // Hill shading too, so the terrain map still has its hills offline (coarser zooms are enough).
  const shading = tilesAround(center.lon, center.lat, radiusKm, 8, 13).map((t) => [DEM_URL, t] as const);
  const all = [...tiles.map((t) => [template, t] as const), ...shading];
  let done = 0;
  const queue = [...all];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const [url, [z, x, y]] = item;
      await fetch(url.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)), { mode: "cors" }).catch(() => undefined);
      onProgress(++done, all.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  const area: SavedArea = {
    id: crypto.randomUUID(),
    name,
    center: [center.lon, center.lat],
    radiusKm,
    tiles: tiles.length,
    savedAt: new Date().toISOString(),
  };
  const saved = (await kvGet<SavedArea[]>("savedAreas")) ?? [];
  await kvSet("savedAreas", [area, ...saved].slice(0, 20));
  return area;
}

export function useSavedAreas(): SavedArea[] {
  return useLiveQuery(async () => (await kvGet<SavedArea[]>("savedAreas")) ?? [], [], []);
}

/** Frees the space used by saved and viewed map tiles. A downloaded map pack is kept. */
export async function clearSavedMaps(): Promise<void> {
  if ("caches" in window) await Promise.all(["map-tiles", "terrain-tiles"].map((name) => caches.delete(name)));
  await kvSet("savedAreas", []);
}
