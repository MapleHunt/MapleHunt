import { describe, expect, it } from "vitest";
import type { Overlay } from "../src/data/geo";
import { coveredBy, mergeOverlays } from "../src/map/viewOverlay";

const square = (lon: number, lat: number) => ({
  type: "Polygon" as const,
  coordinates: [[[lon, lat], [lon + 0.01, lat], [lon + 0.01, lat + 0.01], [lon, lat + 0.01], [lon, lat]]],
});

function overlay(lon: number, lat: number, wmus: string[], landIds: number[]): Overlay {
  return {
    center: [lon, lat],
    radius_km: 20,
    wmu: { type: "FeatureCollection", features: wmus.map((wmuCode) => ({ type: "Feature", properties: { wmuCode, name: null }, geometry: square(lon, lat) })) },
    land: {
      type: "FeatureCollection",
      features: landIds.map((id) => ({ type: "Feature", properties: { id, category: "crown", name: null, huntingStatus: "check" }, geometry: square(lon, lat) })),
    },
    fetchedAt: "2026-12-08T00:00:00.000Z",
  };
}

const home = overlay(-79.95, 43.38, ["87D"], [2592]);
const guelph = overlay(-80.31, 43.43, ["87A", "87C", "87D"], [1689, 1695, 2592]);

describe("coveredBy", () => {
  it("is covered well inside a loaded area, not near its edge or beyond", () => {
    expect(coveredBy({ lon: -79.95, lat: 43.4 }, [home])).toBe(true);
    expect(coveredBy({ lon: -80.31, lat: 43.43 }, [home])).toBe(false);
    expect(coveredBy({ lon: -80.31, lat: 43.43 }, [null, home, guelph])).toBe(true);
    expect(coveredBy({ lon: 0, lat: 0 }, [])).toBe(false);
  });
});

describe("mergeOverlays", () => {
  it("draws every area once", () => {
    const merged = mergeOverlays([home, guelph])!;
    expect(merged.wmu.features.map((f) => f.properties.wmuCode)).toEqual(["87D", "87A", "87C"]);
    expect(merged.land.features.map((f) => f.properties.id)).toEqual([2592, 1689, 1695]);
  });

  it("passes a single overlay through and handles none", () => {
    expect(mergeOverlays([null, home])).toBe(home);
    expect(mergeOverlays([null])).toBeNull();
  });
});
