import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { Glyph } from "../components/Glyph";
import type { GlyphName } from "../components/Glyph";
import "./mobile.css";

const tabs: { to: string; label: string; glyph: GlyphName }[] = [
  { to: "/map", label: "Map", glyph: "map" },
  { to: "/party", label: "Party", glyph: "party" },
  { to: "/log", label: "Log", glyph: "log" },
  { to: "/assistant", label: "Assistant", glyph: "assistant" },
  { to: "/more", label: "More", glyph: "more" },
];

export function MobileShell({ children }: { children: ReactNode }) {
  return (
    <div className="m-app">
      <div className="m-safe-top" />
      <main className="m-main">{children}</main>
      <nav className="m-nav" aria-label="Main">
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} className={({ isActive }) => (isActive ? "m-tab m-tab-active" : "m-tab")}>
            {({ isActive }) => (
              <>
                <span className="m-tab-indicator">
                  <Glyph name={tab.glyph} size={24} filled={isActive} strokeWidth={isActive ? 2.1 : 1.8} />
                </span>
                {tab.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

interface HeaderAction {
  glyph: GlyphName;
  label: string;
  to?: string;
  onClick?: () => void;
}

/** Large-title screen header (iOS / One UI style): small kicker, big title, one round action. */
export function MobileHeader({ kicker, title, action }: { kicker: string; title: string; action?: HeaderAction }) {
  return (
    <header className="m-header">
      <div className="m-header-text">
        <p className="m-header-kicker">{kicker}</p>
        <h1 className="m-header-title">{title}</h1>
      </div>
      {action &&
        (action.to ? (
          <Link to={action.to} className="m-header-action" aria-label={action.label}>
            <Glyph name={action.glyph} size={21} strokeWidth={2.1} />
          </Link>
        ) : (
          <button type="button" className="m-header-action" aria-label={action.label} onClick={action.onClick}>
            <Glyph name={action.glyph} size={21} strokeWidth={2.1} />
          </button>
        ))}
    </header>
  );
}
