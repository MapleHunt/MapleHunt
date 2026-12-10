import { useRef } from "react";
import { Glyph } from "../components/Glyph";
import { updateSettings, useSettings } from "../data/settings";
import type { MapStyle } from "../data/settings";

const STYLES: Array<[MapStyle, string]> = [
  ["terrain", "Terrain"],
  ["satellite", "Satellite"],
  ["plain", "Plain"],
];

/**
 * Map style tiles with real previews. Tap to choose. With a mouse, resting on a tile
 * previews that style on the whole map (`onPreview`) until the pointer leaves.
 */
export function StylePicker({ className = "", onPreview }: { className?: string; onPreview?: (style: MapStyle | null) => void }) {
  const { mapStyle } = useSettings();
  const timer = useRef<number | undefined>(undefined);

  const preview = (style: MapStyle | null) => {
    if (!onPreview) return;
    window.clearTimeout(timer.current);
    // A short pause so sweeping across the tiles doesn't reload the map three times.
    timer.current = window.setTimeout(() => onPreview(style), style ? 220 : 0);
  };

  return (
    <div className={`ms-styles ${className}`} role="radiogroup" aria-label="Map style" onMouseLeave={() => preview(null)}>
      {STYLES.map(([key, label]) => {
        const on = mapStyle === key;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={on}
            className={on ? "ms-style ms-style-on" : "ms-style"}
            onMouseEnter={() => preview(key === mapStyle ? null : key)}
            onClick={() => {
              window.clearTimeout(timer.current);
              onPreview?.(null);
              updateSettings({ mapStyle: key });
            }}
          >
            <span className={`ms-style-art ms-style-${key}`} aria-hidden />
            <span className="ms-style-name">{label}</span>
            {on && (
              <span className="ms-style-check" aria-hidden>
                <Glyph name="check" size={13} strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
