import { describe, expect, it } from "vitest";
import { distanceKm } from "@maplehunt/geo";
import { PartyWatch } from "../src/data/partyRange";
import { SIM_MEMBERS, SIM_SELF, offsetKm, scenarioLengthMs, simulatedPosition } from "../src/data/simulation";

const HOME = { lat: 44.62, lon: -79.42 };
const INTERVAL = 60_000;
const [walker, quiet] = SIM_MEMBERS as [(typeof SIM_MEMBERS)[0], (typeof SIM_MEMBERS)[1]];

describe("offsetKm", () => {
  it("lands the asked distance away on any bearing", () => {
    for (const bearing of [0, 45, 200, 315]) {
      expect(distanceKm(HOME, offsetKm(HOME, 5.6, bearing))).toBeCloseTo(5.6, 2);
    }
  });
});

describe("simulated party scenario", () => {
  it("walks A past 5 km and back", () => {
    const at = (s: number) => distanceKm(HOME, simulatedPosition(walker, HOME, s * 1000, INTERVAL)!);
    expect(at(0)).toBeCloseTo(1, 2);
    expect(at(100)).toBeLessThan(5);
    expect(at(150)).toBeGreaterThan(5);
    expect(at(330)).toBeCloseTo(3, 2);
  });

  it("keeps B silent for longer than the lost-contact limit", () => {
    expect(simulatedPosition(quiet, HOME, 50_000, INTERVAL)).not.toBeNull();
    expect(simulatedPosition(quiet, HOME, 60_000, INTERVAL)).toBeNull();
    expect(simulatedPosition(quiet, HOME, 60_000 + 3 * INTERVAL + 30_000, INTERVAL)).toBeNull();
    expect(simulatedPosition(quiet, HOME, 60_000 + 3 * INTERVAL + 60_000, INTERVAL)).not.toBeNull();
  });

  it("repeats, so a take can be filmed again", () => {
    const length = scenarioLengthMs(INTERVAL);
    expect(simulatedPosition(walker, HOME, length + 10_000, INTERVAL)).toEqual(simulatedPosition(walker, HOME, 10_000, INTERVAL));
  });

  it("raises the 5 km alert and lost contact on the party monitor", () => {
    const roster = [{ nodeId: SIM_SELF, name: "You", isYou: true }, ...SIM_MEMBERS.map((m) => ({ nodeId: m.nodeId, name: m.name, isYou: false }))];
    const watch = new PartyWatch(SIM_SELF, SIM_SELF, roster, INTERVAL);
    const start = 1_000_000;
    const types: string[] = [];
    for (let t = 0; t <= scenarioLengthMs(INTERVAL); t += 10_000) {
      const now = start + t;
      types.push(...watch.heard(SIM_SELF, HOME, now).map((a) => a.event.type));
      for (const m of SIM_MEMBERS) {
        const p = simulatedPosition(m, HOME, t, INTERVAL);
        if (p) types.push(...watch.heard(m.nodeId, p, now).map((a) => a.event.type));
      }
      types.push(...watch.tick(now).map((a) => a.event.type));
    }
    expect(types).toEqual(expect.arrayContaining(["too_far", "back_in_range", "lost_contact", "contact_restored"]));
  });
});
