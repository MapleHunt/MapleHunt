import type { ButtonHTMLAttributes, ReactNode } from "react";
import { asset } from "../assets";
import type { AvatarTone } from "../data/constants";
import { Glyph } from "./Glyph";
import type { GlyphName } from "./Glyph";
import "./ui.css";

export { Glyph };
export type { GlyphName };

/** A Figma-exported icon. Size defaults to the file's own width/height. */
export function Icon({ name, size, className }: { name: string; size?: number; className?: string }) {
  return <img src={asset(name)} width={size} height={size} alt="" className={className} aria-hidden />;
}

export type BadgeTone = "ok" | "danger" | "warn";

const badgeIcon: Record<BadgeTone, string> = {
  ok: "m3-check-green.svg",
  danger: "m3-triangle-alert-red.svg",
  warn: "m3-radio-tower-amber.svg",
};

const badgeGlyph: Record<BadgeTone, GlyphName> = { ok: "check", danger: "alert", warn: "radio" };

export function StatusBadge({ tone, icon, glyph, children }: { tone: BadgeTone; icon?: string; glyph?: GlyphName; children: ReactNode }) {
  return (
    <span className={`badge badge-${tone}`}>
      {icon ? <Icon name={icon} size={12} /> : <Glyph name={glyph ?? badgeGlyph[tone]} size={13} strokeWidth={2.4} />}
      {children}
    </span>
  );
}

export function TagHolderBadge() {
  return (
    <StatusBadge tone="ok" glyph="tag">
      Tag holder
    </StatusBadge>
  );
}

// Keep the Figma badge icons importable for the desktop screens that still use them.
export { badgeIcon };

export function Avatar({ initials, tone, size = 34, fontSize }: { initials: string; tone: AvatarTone; size?: number; fontSize?: number }) {
  return (
    <span className={`avatar avatar-${tone}`} style={{ width: size, height: size, fontSize }}>
      {initials}
    </span>
  );
}

type ButtonVariant = "primary" | "dark" | "outline" | "soft" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** A Figma-exported icon file (desktop screens). */
  icon?: string;
  /** A line icon from Glyph (phone screens). */
  glyph?: GlyphName;
  iconSize?: number;
  /** "lg" = 52 px mobile action, "md" = 46 px, "desk" = 42 px desktop button */
  size?: "lg" | "md" | "desk";
  block?: boolean;
}

export function Button({ variant = "primary", icon, glyph, iconSize, size = "lg", block, className = "", children, ...rest }: ButtonProps) {
  const px = iconSize ?? (size === "desk" ? 17 : 20);
  return (
    <button type="button" className={`btn btn-${variant} btn-${size}${block ? " btn-block" : ""} ${className}`} {...rest}>
      {glyph ? <Glyph name={glyph} size={px} strokeWidth={2.1} /> : icon && <Icon name={icon} size={px} />}
      {children}
    </button>
  );
}

interface SegmentedProps<T extends string> {
  label?: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  /** "form" = harvest form style, "interval" = radio interval selector */
  variant?: "form" | "interval";
  className?: string;
}

export function Segmented<T extends string>({ label, options, value, onChange, variant = "form", className = "" }: SegmentedProps<T>) {
  return (
    <div className={`segmented segmented-${variant} ${className}`} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === value}
          className={option === value ? "segment segment-active" : "segment"}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** Label + bordered control showing a value and a trailing icon (date, time, WMU, tag…). */
export function Field({
  label,
  children,
  icon,
  glyph,
  glyphTone,
  className = "",
}: {
  label: string;
  children: ReactNode;
  icon?: string;
  glyph?: GlyphName;
  glyphTone?: "ok";
  className?: string;
}) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}</span>
      <span className="field-control">
        {children}
        {glyph ? <Glyph name={glyph} size={18} className={glyphTone === "ok" ? "field-glyph field-glyph-ok" : "field-glyph"} /> : icon && <Icon name={icon} size={17} />}
      </span>
    </label>
  );
}

export function Divider() {
  return <hr className="divider" />;
}

/** The "Live tracking is on the mobile app" note used across the desktop screens. */
export function MobileNote({ icon, children, compact }: { icon: string; children: ReactNode; compact?: boolean }) {
  return (
    <div className={compact ? "mobile-note mobile-note-compact" : "mobile-note"}>
      <Icon name={icon} size={compact ? 18 : 20} />
      <p>{children}</p>
    </div>
  );
}
