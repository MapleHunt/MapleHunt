import { useId } from "react";

// The MapleHunt mark: a blaze-orange maple leaf inside the dotted party range ring.
// Same drawing as the app icon (public/icons), so the app and its icon match.

const LEAF =
  "M50 6 L56.5 19 L63.5 15.5 L61 37 L75 22.5 L78.5 30.5 L91 28 L86 42 L94 47 L70.5 61 L73 69.5 L52.5 66 L53.2 90 L46.8 90 L47.5 66 L27 69.5 L29.5 61 L6 47 L14 42 L9 28 L21.5 30.5 L25 22.5 L39 37 L36.5 15.5 L43.5 19 Z";

/** App-icon tile (rounded square). `size` in px. */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const small = size < 36;
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2b6e54" />
          <stop offset="0.55" stopColor="#174536" />
          <stop offset="1" stopColor="#0b231b" />
        </linearGradient>
        <linearGradient id={`lf${id}`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#ffa057" />
          <stop offset="1" stopColor="#e4500e" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="118" fill={`url(#bg${id})`} />
      {!small && (
        <>
          <circle cx="256" cy="256" r="176" fill="none" stroke="#fff6ea" strokeOpacity="0.9" strokeWidth="11" strokeDasharray="2 22" strokeLinecap="round" />
          <path d="M256 66v28M256 418v28M66 256h28M418 256h28" stroke="#fff6ea" strokeWidth="11" strokeLinecap="round" strokeOpacity="0.9" />
        </>
      )}
      <g transform={`translate(256 258) scale(${small ? 3.6 : 2.85}) translate(-50 -48)`}>
        <path fill={`url(#lf${id})`} d={LEAF} stroke="#fff6ea" strokeWidth={small ? 2.6 : 2.2} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** Just the leaf, in the current text colour (for small inline marks). */
export function LeafGlyph({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 96" className={className} aria-hidden focusable="false">
      <path fill="currentColor" d={LEAF} />
    </svg>
  );
}

/** Mark + "MapleHunt" word. `tone` = text colour scheme for the background it sits on. */
export function Wordmark({ size = 32, tone = "dark" }: { size?: number; tone?: "dark" | "light" }) {
  return (
    <span className={`wordmark wordmark-${tone}`} style={{ fontSize: Math.round(size * 0.62) }}>
      <LogoMark size={size} />
      <span>
        Maple<span className="wordmark-accent">Hunt</span>
      </span>
    </span>
  );
}
