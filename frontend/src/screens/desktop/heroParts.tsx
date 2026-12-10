import { useEffect, useRef, useState } from "react";

// Pieces shared by the desktop pages that open with the dark contour banner.

/** Drifting topo lines behind a `.dx-hero`. */
export function HeroLines() {
  return (
    <svg className="dx-hero-lines" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g fill="none" stroke="#fff" strokeOpacity="0.08" strokeWidth="1.4">
        <path d="M-20 60 C 120 20, 220 110, 380 70 S 640 10, 820 60" />
        <path d="M-20 100 C 130 60, 240 150, 400 110 S 660 50, 820 100" />
        <path d="M-20 200 C 140 160, 260 240, 420 200 S 680 150, 820 190" />
        <ellipse cx="640" cy="150" rx="60" ry="34" />
        <ellipse cx="640" cy="150" rx="104" ry="60" />
        <ellipse cx="640" cy="150" rx="150" ry="88" />
      </g>
    </svg>
  );
}

/** Counts up from 0 to `value` the first time it's shown (and eases to new values after). */
export function useCountUp(value: number, ms = 900): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(begin + (value - begin) * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

/** A number inside the banner that counts up. */
export function HeroFigure({ value, label }: { value: number; label: string }) {
  const shown = useCountUp(value);
  return (
    <div className="hx-figure">
      <p className="hx-figure-value">{Math.round(shown)}</p>
      <p className="hx-figure-label">{label}</p>
    </div>
  );
}
