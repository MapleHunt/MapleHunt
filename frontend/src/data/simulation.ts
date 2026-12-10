import { useSyncExternalStore } from "react";
import { EARTH_RADIUS_KM } from "@maplehunt/geo";
import type { LatLon } from "@maplehunt/geo";
import { MockMesh } from "@maplehunt/radio";
import type { MockRadio } from "@maplehunt/radio";
import { setRadioService, restoreRealRadio } from "./radio";
import type { RosterEntry } from "./partyRange";

// Simulated party: the mock-radio fallback for rehearsals and the demo when the
// real radios can't be used. Two pretend members on an in-memory mesh, so the
// 5 km and lost-contact alerts can be shown without walking 5 km apart.
// Always shown as "Simulated" in the app.

export const SIM_SELF = "!5100f000";
const SEND_EVERY_MS = 10_000;

export interface SimMember {
  nodeId: string;
  name: string;
  bearingDeg: number;
}

export const SIM_MEMBERS: readonly SimMember[] = [
  { nodeId: "!5100f0a1", name: "Sim hunter A", bearingDeg: 45 },
  { nodeId: "!5100f0b2", name: "Sim hunter B", bearingDeg: 200 },
];

/** Point `km` away from `from` on a compass bearing. */
export function offsetKm(from: LatLon, km: number, bearingDeg: number): LatLon {
  const d = km / EARTH_RADIUS_KM;
  const b = (bearingDeg * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lon1 = (from.lon * Math.PI) / 180;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lon2 = lon1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: (lat2 * 180) / Math.PI, lon: (lon2 * 180) / Math.PI };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));

/** One run of the scenario; it repeats so a take can be filmed again. */
export function scenarioLengthMs(intervalMs: number): number {
  return 360_000 + 3 * intervalMs;
}

/**
 * Where a pretend member is `elapsedMs` into the scenario, or null while their radio is silent.
 * A walks out past 5 km (about 2 min in), waits, then comes back to 3 km.
 * B goes quiet at 1 min for longer than the lost-contact limit, then comes back.
 */
export function simulatedPosition(member: SimMember, home: LatLon, elapsedMs: number, intervalMs: number): LatLon | null {
  const t = elapsedMs % scenarioLengthMs(intervalMs);
  if (member === SIM_MEMBERS[0]) {
    const km = t < 120_000 ? lerp(1, 5.6, t / 120_000) : t < 240_000 ? 5.6 : lerp(5.6, 3, (t - 240_000) / 60_000);
    return offsetKm(home, km, member.bearingDeg);
  }
  const silentFrom = 60_000;
  const silentUntil = silentFrom + 3 * intervalMs + 60_000;
  if (t >= silentFrom && t < silentUntil) return null;
  return offsetKm(home, 1.8, member.bearingDeg);
}

export interface SimulationState {
  active: boolean;
  startedAt: number | null;
  roster: RosterEntry[];
}

let state: SimulationState = { active: false, startedAt: null, roster: [] };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function set(next: SimulationState) {
  state = next;
  listeners.forEach((l) => l());
}

export async function startSimulation(home: LatLon, intervalMs: number): Promise<void> {
  stopSimulation();
  const mesh = new MockMesh();
  const self = mesh.addRadio(SIM_SELF);
  const others: Array<{ member: SimMember; radio: MockRadio }> = SIM_MEMBERS.map((member) => ({ member, radio: mesh.addRadio(member.nodeId) }));
  setRadioService(self);
  await Promise.all([self.connect(), ...others.map((o) => o.radio.connect())]);

  // B chats: says hello at the start and answers what you type, so the party chat can be tried.
  const chatty = others[1]?.radio;
  if (chatty) {
    setTimeout(() => void chatty.sendText("In my stand on the east side. Quiet so far.").catch(() => undefined), 3_000);
    chatty.onText((m) => {
      if (m.nodeId !== SIM_SELF) return;
      setTimeout(() => void chatty.sendText(`Copy that: "${m.text.slice(0, 120)}"`).catch(() => undefined), 2_000);
    });
  }

  const startedAt = Date.now();
  let lastCycle = -1;
  const send = () => {
    const now = Date.now();
    for (const { member, radio } of others) {
      const at = simulatedPosition(member, home, now - startedAt, intervalMs);
      if (at) void radio.sendPosition({ ...at, fixAt: now });
    }
    // A turns back 4 minutes in and says so, once per run of the scenario.
    const elapsed = now - startedAt;
    const cycle = Math.floor(elapsed / scenarioLengthMs(intervalMs));
    if (elapsed % scenarioLengthMs(intervalMs) >= 240_000 && cycle !== lastCycle) {
      lastCycle = cycle;
      void others[0]?.radio.sendMessage("heading_back");
    }
  };
  send();
  timer = setInterval(send, SEND_EVERY_MS);
  set({ active: true, startedAt, roster: SIM_MEMBERS.map((m) => ({ nodeId: m.nodeId, name: m.name, isYou: false })) });
}

export function stopSimulation(): void {
  if (!state.active) return;
  if (timer) clearInterval(timer);
  timer = null;
  restoreRealRadio();
  set({ active: false, startedAt: null, roster: [] });
}

export function useSimulation(): SimulationState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
