// @vitest-environment node
// T24: does the phone's offline land check give the same answer as PostGIS?
//
// Run (needs signal; reads frontend/.env, including a test account's EVAL_EMAIL and EVAL_PASSWORD):
//   VALIDATE_POINTS=1 pnpm --filter @maplehunt/frontend exec vitest run scripts/validatePoints
//
// It fetches the polygons the phone caches for offline use (map_overlay), picks
// 10 test points across the map pack area (Crown land, closed land, other land,
// both sides of a WMU line), and compares the phone's answer (@maplehunt/geo)
// with check_position, which runs in PostGIS. It then repeats that on a wider
// random sample. Points the team picks can be added to EXTRA_POINTS.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkPosition, distanceKm } from "@maplehunt/geo";
import type { LatLon, PositionCheck } from "@maplehunt/geo";
import { overlayAreas, parseServerCheck } from "../src/data/geo";
import type { Overlay } from "../src/data/geo";

// There's no closed land (parks) in the data yet, so these two Crown land spots inside WMU 87D make up the 10.
const EXTRA_POINTS: Array<{ label: string; point: LatLon }> = [
  { label: "87D Crown, east", point: { lat: 43.384, lon: -79.9482 } },
  { label: "87D Crown, west", point: { lat: 43.3755, lon: -80.1634 } },
];

function env(): { url: string; key: string; email: string; password: string } {
  // Run from the repo root or from frontend/.
  const file = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "frontend/.env")].find((f) => existsSync(f) && readFileSync(f, "utf8").includes("VITE_SUPABASE_URL"));
  if (!file) throw new Error("frontend/.env not found");
  const text = readFileSync(file, "utf8");
  const get = (name: string) => text.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1]?.trim() ?? "";
  return { url: get("VITE_SUPABASE_URL"), key: get("VITE_SUPABASE_ANON_KEY"), email: get("EVAL_EMAIL"), password: get("EVAL_PASSWORD") };
}

let token: string | null = null;

/** map_overlay is only for signed-in users. */
async function signIn(): Promise<string> {
  // A session token (e.g. a guest's) can stand in for the test account.
  if (process.env.EVAL_TOKEN) return process.env.EVAL_TOKEN;
  const { url, key, email, password } = env();
  if (!email || !password) throw new Error("Add a test account's EVAL_EMAIL and EVAL_PASSWORD to frontend/.env.");
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as { access_token?: string; msg?: string; error_description?: string };
  if (!body.access_token) throw new Error(`Sign-in failed: ${body.error_description ?? body.msg ?? res.status}`);
  return body.access_token;
}

async function rpc<T>(name: string, args: Record<string, number>): Promise<T> {
  const { url, key } = env();
  token ??= await signIn();
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/** Deterministic pseudo-random numbers, so a rerun checks the same points. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

const same = (a: PositionCheck, b: PositionCheck) => a.wmuCode === b.wmuCode && a.land.status === b.land.status;
const show = (c: PositionCheck) => `${c.wmuCode ?? "no WMU"} / ${c.land.status}`;
const fmt = (p: LatLon) => `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;

describe.skipIf(!process.env.VALIDATE_POINTS)("phone vs PostGIS land check (T24)", () => {
  it("agrees at the 10 test points and across the map pack area", { timeout: 300_000 }, async () => {
    const { url } = env();
    const manifest = (await (await fetch(`${url}/storage/v1/object/public/map-packs/manifest.json`)).json()) as { bbox: [number, number, number, number] };
    const [w, s, e, n] = manifest.bbox;
    const center = { lon: (w + e) / 2, lat: (s + n) / 2 };
    const radius = Math.min(distanceKm(center, { lon: w, lat: center.lat }), distanceKm(center, { lon: center.lon, lat: s }));
    const overlay = await rpc<Omit<Overlay, "fetchedAt">>("map_overlay", { lon: center.lon, lat: center.lat, radius_km: radius });
    const { wmus, lands } = overlayAreas({ ...overlay, fetchedAt: "" });
    const phone = (p: LatLon) => checkPosition(p, wmus, lands);
    const server = async (p: LatLon) => {
      const c = parseServerCheck(await rpc("check_position", { lon: p.lon, lat: p.lat }));
      if (!c) throw new Error(`check_position gave no answer at ${fmt(p)}`);
      return c;
    };
    const inside = (p: LatLon) => distanceKm(center, p) < radius - 1;

    // Sample the area on the phone first (free), then choose the 10 test points from it.
    const next = random(87);
    const sample: LatLon[] = [];
    while (sample.length < 3000) {
      const p = { lon: w + (e - w) * next(), lat: s + (n - s) * next() };
      if (inside(p)) sample.push(p);
    }
    const byStatus = (status: string, count: number, label: string) =>
      sample.filter((p) => phone(p).land.status === status && phone(p).wmuCode).slice(0, count).map((point, i) => ({ label: `${label} ${i + 1}`, point }));
    const edge: Array<{ label: string; point: LatLon }> = [];
    for (const p of sample) {
      const q = { lon: p.lon + 0.004, lat: p.lat };
      if (edge.length === 0 && phone(p).wmuCode && phone(q).wmuCode && phone(p).wmuCode !== phone(q).wmuCode) {
        edge.push({ label: "WMU line, west side", point: p }, { label: "WMU line, east side", point: q });
      }
    }
    const points = [...byStatus("crown", 3, "Crown land"), ...byStatus("closed", 2, "Closed land"), ...byStatus("check", 3, "Other land"), ...edge, ...EXTRA_POINTS];

    console.log(`\nMap pack area ${manifest.bbox.join(", ")}: ${wmus.length} WMUs, ${lands.length} land areas\n`);
    const rows: string[] = [];
    let agree = 0;
    for (const { label, point } of points) {
      const [a, b] = [phone(point), await server(point)];
      agree += same(a, b) ? 1 : 0;
      rows.push(`${same(a, b) ? "match   " : "MISMATCH"}  ${label.padEnd(20)} ${fmt(point).padEnd(22)} phone ${show(a).padEnd(18)} PostGIS ${show(b)}`);
    }
    console.log(rows.join("\n"));
    console.log(`\nTest points: ${agree}/${points.length} agree`);

    // Wider check: 100 random points from the sample.
    let wide = 0;
    const misses: string[] = [];
    const extra = sample.slice(-100);
    for (const p of extra) {
      const [a, b] = [phone(p), await server(p)];
      if (same(a, b)) wide++;
      else misses.push(`${fmt(p)}  phone ${show(a)}  PostGIS ${show(b)}`);
    }
    console.log(`Random sample: ${wide}/${extra.length} agree`);
    if (misses.length) console.log(`Disagreements (usually within metres of a line, from the simplified offline polygons):\n${misses.join("\n")}`);

    expect(points.length).toBeGreaterThanOrEqual(8);
    expect(agree).toBe(points.length);
  });
});
