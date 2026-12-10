import { useSyncExternalStore } from "react";
import type { Enums } from "@maplehunt/shared";

// Personal preferences, kept on this phone only.

export type MapStyle = "terrain" | "satellite" | "plain";

export interface Settings {
  mapStyle: MapStyle;
  /** Stop the screen from sleeping while a hunt is running. */
  keepAwake: boolean;
  /** Buzz the phone when a party or land alert appears. */
  vibrate: boolean;
  /** Species picked first when logging a harvest or starting a hunt. */
  defaultSpecies: Enums<"species_t">;
}

const KEY = "maplehunt.settings";
const DEFAULTS: Settings = { mapStyle: "terrain", keepAwake: true, vibrate: true, defaultSpecies: "deer" };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode or full storage: keep the change for this session.
  }
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
