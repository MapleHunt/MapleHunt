import type { Enums } from "@maplehunt/shared";
import { speciesLabel } from "./useRecords";

// Silhouettes and names for the animals a hunter can log.
// Art: public-domain silhouettes from PhyloPic, credited in public/animals/CREDITS.txt.

export type Species = Enums<"species_t">;

/** Big game, offered first when logging a harvest. */
export const BIG_GAME: Species[] = ["deer", "moose", "bear", "elk", "wild_turkey", "wolf_coyote"];

/** Common small game, one tap away. Each is saved as species "other" with this name. */
export const SMALL_GAME = [
  { key: "hare", name: "Snowshoe hare", label: "Hare" },
  { key: "goose", name: "Canada goose", label: "Goose" },
  { key: "fox", name: "Red fox", label: "Fox" },
  { key: "beaver", name: "Beaver", label: "Beaver" },
] as const;

const ART: Record<string, string> = {
  deer: "/animals/deer.svg",
  moose: "/animals/moose.svg",
  bear: "/animals/bear.svg",
  elk: "/animals/elk.svg",
  wild_turkey: "/animals/turkey.svg",
  wolf_coyote: "/animals/wolf.svg",
  hare: "/animals/hare.svg",
  goose: "/animals/goose.svg",
  fox: "/animals/fox.svg",
  beaver: "/animals/beaver.svg",
};

const SHORT: Partial<Record<Species, string>> = { wild_turkey: "Turkey", wolf_coyote: "Wolf / coyote", other: "Other" };

export const animalShortName = (s: string): string => SHORT[s as Species] ?? speciesLabel(s);

/** The small-game entry a typed name matches, if any ("snowshoe hare" → hare). */
export function smallGameFor(name: string | null | undefined) {
  const n = name?.trim().toLowerCase();
  return n ? SMALL_GAME.find((g) => g.name.toLowerCase() === n) : undefined;
}

/** Silhouette for a species (and, for "other", the typed name). Null when there's no picture for it. */
export function animalArt(species: string, other?: string | null): string | null {
  if (species === "other") {
    const g = smallGameFor(other);
    return g ? (ART[g.key] ?? null) : null;
  }
  return ART[species] ?? null;
}

export const smallGameArt = (key: string): string => ART[key] ?? "";

/** What to call a harvest: the typed name for "Other", otherwise the species. */
export function harvestAnimal(row: { species: string; species_other?: string | null }): string {
  if (row.species === "other") return row.species_other?.trim() || "Other animal";
  return speciesLabel(row.species);
}
