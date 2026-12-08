import { useEffect, useMemo, useRef, useState } from "react";
import type maplibregl from "maplibre-gl";
import { distanceKm } from "@maplehunt/geo";
import type { LatLon } from "@maplehunt/geo";
import { fetchOverlay } from "../data/geo";
import type { Overlay } from "../data/geo";

// Without the offline map pack, WMU lines and Crown land come from map_overlay
// around your GPS position only. This loads them for wherever you pan as well,
// keeping the last few areas so panning back doesn't flicker. The GPS overlay
// (used for the land check) is left alone.

const KEEP = 4;
const MIN_ZOOM = 8;

/** True when `center` is well inside an area already loaded. */
export function coveredBy(center: LatLon, overlays: readonly (Overlay | null)[], marginKm = 5): boolean {
  return overlays.some((o) => o !== null && distanceKm(center, { lon: o.center[0], lat: o.center[1] }) <= o.radius_km - marginKm);
}

/** One overlay with every WMU and land area from the list; map_overlay returns whole shapes, so ids are enough to drop repeats. */
export function mergeOverlays(list: readonly (Overlay | null)[]): Overlay | null {
  const present = list.filter((o): o is Overlay => o !== null);
  const first = present[0];
  if (!first || present.length === 1) return first ?? null;
  const wmuSeen = new Set<string>();
  const landSeen = new Set<number>();
  return {
    ...first,
    wmu: { type: "FeatureCollection", features: present.flatMap((o) => o.wmu.features).filter((f) => !wmuSeen.has(f.properties.wmuCode) && !!wmuSeen.add(f.properties.wmuCode)) },
    land: { type: "FeatureCollection", features: present.flatMap((o) => o.land.features).filter((f) => !landSeen.has(f.properties.id) && !!landSeen.add(f.properties.id)) },
  };
}

/** What the map should draw: the GPS overlay plus land around wherever the map was panned. */
export function useViewOverlay(map: maplibregl.Map | null, base: Overlay | null, enabled: boolean): Overlay | null {
  const [views, setViews] = useState<Overlay[]>([]);
  const known = useRef<(Overlay | null)[]>([]);
  known.current = [base, ...views];
  const loading = useRef(false);

  useEffect(() => {
    if (!map || !enabled) return;
    let again = false;
    const load = () => {
      if (loading.current) {
        again = true;
        return;
      }
      if (!navigator.onLine || map.getZoom() < MIN_ZOOM) return;
      const c = map.getCenter();
      const center = { lon: c.lng, lat: c.lat };
      if (coveredBy(center, known.current)) return;
      loading.current = true;
      void fetchOverlay(center)
        .then((o) => o && setViews((v) => [o, ...v].slice(0, KEEP)))
        .catch(() => undefined)
        .finally(() => {
          loading.current = false;
          // The map moved while this was loading: check where it ended up.
          if (again) {
            again = false;
            load();
          }
        });
    };
    load();
    map.on("moveend", load);
    return () => {
      map.off("moveend", load);
    };
  }, [map, enabled]);

  return useMemo(() => (enabled ? mergeOverlays([base, ...views]) : base), [enabled, base, views]);
}
