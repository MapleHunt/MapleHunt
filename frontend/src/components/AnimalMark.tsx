import type { CSSProperties } from "react";
import { animalArt, smallGameArt } from "../data/animals";

/**
 * An animal silhouette drawn in the current text colour (it's a mask, so it takes any colour).
 * With no picture for the animal (a typed "Other"), shows a small group of animals instead.
 */
export function AnimalMark({ species, other, className = "" }: { species: string; other?: string | null; className?: string }) {
  const art = animalArt(species, other);
  if (!art) {
    return (
      <span className={`animal-mark-group ${className}`} aria-hidden>
        {["hare", "fox", "goose"].map((k) => (
          <span key={k} className="animal-mark" style={{ "--art": `url(${smallGameArt(k)})` } as CSSProperties} />
        ))}
      </span>
    );
  }
  return <span className={`animal-mark ${className}`} style={{ "--art": `url(${art})` } as CSSProperties} aria-hidden />;
}
