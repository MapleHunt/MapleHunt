import type { ReactNode } from "react";

// MapleHunt's line icons: 24 px grid, 1.9 px rounded strokes, drawn in the text colour
// (currentColor) so they follow the theme. `filled` tints the main shape, used for the
// selected tab the way iOS and One UI fill the active tab icon.

const paths = {
  map: (f: boolean) => (
    <>
      <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z" fill={f ? "currentColor" : "none"} fillOpacity={f ? 0.2 : undefined} />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  party: (f: boolean) => (
    <>
      <circle cx="9" cy="8" r="3.3" fill={f ? "currentColor" : "none"} fillOpacity={f ? 0.2 : undefined} />
      <path d="M3 19.5c.6-3.3 3-5.4 6-5.4s5.4 2.1 6 5.4" fill={f ? "currentColor" : "none"} fillOpacity={f ? 0.2 : undefined} />
      <path d="M15.5 5a3.2 3.2 0 0 1 0 6.1M17.6 14.5c1.8.8 3 2.5 3.4 5" />
    </>
  ),
  log: (f: boolean) => (
    <>
      <rect x="4.5" y="4" width="15" height="17" rx="3" fill={f ? "currentColor" : "none"} fillOpacity={f ? 0.2 : undefined} />
      <path d="M9 2.8v2.6M15 2.8v2.6M8.5 10.5h7M8.5 14.5h7M8.5 18h4" />
    </>
  ),
  assistant: (f: boolean) => (
    <>
      <path d="M20.5 11.5a8.3 8.3 0 0 1-12 7.4L4 20l1.2-4.1a8.3 8.3 0 1 1 15.3-4.4Z" fill={f ? "currentColor" : "none"} fillOpacity={f ? 0.2 : undefined} />
      <path d="m12.4 7.6.8 2.2a1.6 1.6 0 0 0 1 1l2.2.8-2.2.8a1.6 1.6 0 0 0-1 1l-.8 2.2-.8-2.2a1.6 1.6 0 0 0-1-1l-2.2-.8 2.2-.8a1.6 1.6 0 0 0 1-1l.8-2.2Z" />
    </>
  ),
  more: (f: boolean) => (
    <g fill={f ? "currentColor" : "none"} fillOpacity={f ? 0.2 : undefined}>
      <rect x="4" y="4" width="6.6" height="6.6" rx="2" />
      <rect x="13.4" y="4" width="6.6" height="6.6" rx="2" />
      <rect x="4" y="13.4" width="6.6" height="6.6" rx="2" />
      <rect x="13.4" y="13.4" width="6.6" height="6.6" rx="2" />
    </g>
  ),
  settings: (f: boolean) => (
    <>
      <path
        d="M10.3 3.6a1.8 1.8 0 0 1 3.4 0l.3.9a1.8 1.8 0 0 0 2.5 1l.8-.4a1.8 1.8 0 0 1 2.4 2.4l-.4.8a1.8 1.8 0 0 0 1 2.5l.9.3a1.8 1.8 0 0 1 0 3.4l-.9.3a1.8 1.8 0 0 0-1 2.5l.4.8a1.8 1.8 0 0 1-2.4 2.4l-.8-.4a1.8 1.8 0 0 0-2.5 1l-.3.9a1.8 1.8 0 0 1-3.4 0l-.3-.9a1.8 1.8 0 0 0-2.5-1l-.8.4a1.8 1.8 0 0 1-2.4-2.4l.4-.8a1.8 1.8 0 0 0-1-2.5l-.9-.3a1.8 1.8 0 0 1 0-3.4l.9-.3a1.8 1.8 0 0 0 1-2.5l-.4-.8A1.8 1.8 0 0 1 6.4 5.1l.8.4a1.8 1.8 0 0 0 2.5-1l.6-.9Z"
        fill={f ? "currentColor" : "none"}
        fillOpacity={f ? 0.18 : 0}
      />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  plus: () => <path d="M12 5v14M5 12h14" />,
  locate: () => (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      <path d="M12 2.5v2.8M12 18.7v2.8M2.5 12h2.8M18.7 12h2.8" />
    </>
  ),
  layers: () => (
    <>
      <path d="m12 3.5 8.5 4.6L12 12.7 3.5 8.1 12 3.5Z" />
      <path d="m3.5 12.1 8.5 4.6 8.5-4.6M3.5 16 12 20.6l8.5-4.6" />
    </>
  ),
  navigate: () => <path d="M4 11.4 20 4l-7.4 16-2.1-6.5L4 11.4Z" fill="currentColor" fillOpacity={0.15} />,
  stop: () => <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor" />,
  qr: () => (
    <>
      <rect x="4" y="4" width="6.2" height="6.2" rx="1.4" />
      <rect x="13.8" y="4" width="6.2" height="6.2" rx="1.4" />
      <rect x="4" y="13.8" width="6.2" height="6.2" rx="1.4" />
      <path d="M13.8 13.8h2.7v2.7h-2.7zM17.3 17.3H20V20h-2.7zM13.8 20h.5M20 13.8v.5" />
    </>
  ),
  bluetooth: () => <path d="m7 7.5 10 9-5 4.5v-18l5 4.5-10 9" />,
  check: () => <path d="m5 12.5 4.5 4.5L19 7.5" />,
  checkCircle: () => (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.3 12.3 2.6 2.6 4.9-5" />
    </>
  ),
  alert: () => (
    <>
      <path d="M10.3 4.3 2.9 17.4a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.5v4M12 16.9h.01" />
    </>
  ),
  x: () => <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  chevronRight: () => <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />,
  chevronDown: () => <path d="m6 9.5 6 6 6-6" />,
  camera: () => (
    <>
      <path d="M4 8.6A2.6 2.6 0 0 1 6.6 6h1.5l1.5-2.1h4.8L15.9 6h1.5A2.6 2.6 0 0 1 20 8.6v8.8a2.6 2.6 0 0 1-2.6 2.6H6.6A2.6 2.6 0 0 1 4 17.4V8.6Z" />
      <circle cx="12" cy="12.8" r="3.4" />
    </>
  ),
  calendar: () => (
    <>
      <rect x="4" y="5" width="16" height="15.5" rx="3" />
      <path d="M4 10h16M8.5 3v4M15.5 3v4" />
    </>
  ),
  clock: () => (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  pin: () => (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  lock: () => (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.8" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  mail: () => (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
      <path d="m4.5 7.5 7.5 5.6 7.5-5.6" />
    </>
  ),
  eye: () => (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: () => (
    <>
      <path d="M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.3 7.3C3.9 9 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.5-1.2" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17" />
    </>
  ),
  user: () => (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.8-4 3.8-6.3 7.5-6.3s6.7 2.3 7.5 6.3" />
    </>
  ),
  cloudOff: () => (
    <>
      <path d="M3.5 3.5l17 17" />
      <path d="M8.6 6.4A6 6 0 0 1 17.6 10h.4a3.5 3.5 0 0 1 2.3 6.1M16.9 19H7a4.5 4.5 0 0 1-1.3-8.8" />
    </>
  ),
  cloudCheck: () => (
    <>
      <path d="M7 19a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4-1.2A4.5 4.5 0 0 1 17.5 19H7Z" />
      <path d="m9.6 13.6 1.9 1.9 3.4-3.4" />
    </>
  ),
  sync: () => (
    <>
      <path d="M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6" />
      <path d="M18.3 3.5v4.2h-4.2M5.7 20.5v-4.2h4.2" />
    </>
  ),
  book: () => (
    <>
      <path d="M12 6.5C10.3 5 7.7 4.5 4 4.8v13.5c3.7-.3 6.3.2 8 1.7 1.7-1.5 4.3-2 8-1.7V4.8c-3.7-.3-6.3.2-8 1.7Z" />
      <path d="M12 6.5V20" />
    </>
  ),
  arrowUp: () => <path d="M12 19V5.5M6 11l6-6 6 6" />,
  arrowUpLeft: () => <path d="M17 17 7.5 7.5M7 15V7h8" />,
  copy: () => (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6" />
      <path d="M15.5 8.5V6.6A2.6 2.6 0 0 0 12.9 4H6.6A2.6 2.6 0 0 0 4 6.6v6.3a2.6 2.6 0 0 0 2.6 2.6h1.9" />
    </>
  ),
  flag: () => <path d="M5.5 21V4.2M5.5 4.5h11.5l-2.2 4.2 2.2 4.3H5.5" />,
  undo: () => (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </>
  ),
  truck: () => (
    <>
      <path d="M3 6.5h11v10H3zM14 10h3.8l3.2 3.6v2.9h-7" />
      <circle cx="7" cy="17.8" r="1.9" fill="var(--glyph-bg, #fff)" />
      <circle cx="17.3" cy="17.8" r="1.9" fill="var(--glyph-bg, #fff)" />
    </>
  ),
  tag: () => (
    <>
      <path d="M3.5 12.5V4.6a1.1 1.1 0 0 1 1.1-1.1h7.9a1.1 1.1 0 0 1 .8.3l7.4 7.4a1.6 1.6 0 0 1 0 2.2l-7 7a1.6 1.6 0 0 1-2.2 0l-7.4-7.4a1.1 1.1 0 0 1-.6-.5Z" />
      <circle cx="8.4" cy="8.4" r="1.5" />
    </>
  ),
  logout: () => (
    <>
      <path d="M14 4h4.4A1.6 1.6 0 0 1 20 5.6v12.8a1.6 1.6 0 0 1-1.6 1.6H14" />
      <path d="M10 8l-4 4 4 4M6 12h10" />
    </>
  ),
  download: () => <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  trash: () => (
    <>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.4A1.6 1.6 0 0 0 8.6 21h6.8a1.6 1.6 0 0 0 1.6-1.6L18 7M9 7V4.6A1.6 1.6 0 0 1 10.6 3h2.8A1.6 1.6 0 0 1 15 4.6V7" />
    </>
  ),
  pencil: () => (
    <>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  timer: () => (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.6 1.6M9.5 2.5h5" />
    </>
  ),
  radio: () => (
    <>
      <circle cx="12" cy="11" r="1.9" fill="currentColor" />
      <path d="M12 13v8M8.2 7.2a5.4 5.4 0 0 0 0 7.6M15.8 7.2a5.4 5.4 0 0 1 0 7.6M5.3 4.3a9.5 9.5 0 0 0 0 13.4M18.7 4.3a9.5 9.5 0 0 1 0 13.4" />
    </>
  ),
  shield: () => (
    <>
      <path d="M12 3 5 6v5.5c0 4.4 3 8.2 7 9.5 4-1.3 7-5.1 7-9.5V6l-7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  sparkle: () => (
    <path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9L12 3.5Z" />
  ),
  info: () => (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 7.9h.01" />
    </>
  ),
  refresh: () => (
    <>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4.5v4.3h-4.3" />
    </>
  ),
  play: () => <path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" fillOpacity={0.15} />,
  wave: () => <path d="M3 12h3l2.5-6 4 12 3-9 2 3H21" />,
  globe: () => (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5Z" />
    </>
  ),
  send: () => <path d="M4.5 12 20 4.5l-4 15.5-4.2-6.3L4.5 12ZM11.8 13.7 20 4.5" />,
  battery: () => (
    <>
      <rect x="3" y="7.5" width="16" height="9" rx="2.4" />
      <path d="M21 10.5v3M6 10.5v3M9 10.5v3" />
    </>
  ),
} satisfies Record<string, (filled: boolean) => ReactNode>;

export type GlyphName = keyof typeof paths;

export function Glyph({
  name,
  size = 22,
  filled = false,
  strokeWidth = 1.9,
  className,
  title,
}: {
  name: GlyphName;
  size?: number;
  filled?: boolean;
  strokeWidth?: number;
  className?: string;
  /** Accessible name; leave out for decorative icons next to text. */
  title?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `glyph ${className}` : "glyph"}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {paths[name](filled)}
    </svg>
  );
}
