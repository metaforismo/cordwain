import { useState, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { hidden } from "./look";

export type Status = "passed" | "failed" | "warning" | "skipped" | "running" | "unknown";
const STATUS = {
  passed: { word: "Passed", path: "M3.5 8.5l3 3 6-7" },
  failed: { word: "Failed", path: "M4.5 4.5l7 7M11.5 4.5l-7 7" },
  warning: { word: "Warning", path: "M8 3l5.4 9.6H2.6zM8 6.8v2.4M8 11v.05" },
  skipped: { word: "Skipped", path: "M4 8h8" },
  running: { word: "Running", path: "M13 8a5 5 0 1 1-5-5" },
  unknown: { word: "Not measured", path: "M8 3a5 5 0 1 1 0 10A5 5 0 0 1 8 3z" },
} as const;

/** A state as a colour, a shape and a word, so that nobody has to tell colours apart. */
export function StatusDot({ status, label, showLabel = false, className, style }: { /** Which state. */ readonly status: Status; /** Better words than "Passed". */ readonly label?: string; /** Shows the word beside the sign. */ readonly showLabel?: boolean } & Classes) {
  const { word, path } = STATUS[status];
  const tone = { passed: "success", failed: "danger", warning: "warning", skipped: "ink-tertiary", running: "thread", unknown: "ink-tertiary" } as const;
  return (
    <span {...baseStyle({ display: "inline-flex", alignItems: "center", gap: 6, text: "body", verticalAlign: "top" }, { className, style })}>
      <svg
        width={14} height={14} viewBox="0 0 16 16" fill="none" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        strokeDasharray={status === "unknown" ? "2 2.6" : undefined}
        {...baseStyle({ shrink: 0, stroke: tone[status], animation: { default: status === "running" ? "spin 1.1s linear infinite" : "none", reduced: "none" } })}
      >
        <path d={path} />
      </svg>
      <span {...(showLabel ? {} : hidden)}>{label ?? word}</span>
    </span>
  );
}

/** Up to two letters: the first and the last word. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = [...(words[0] ?? "")][0] ?? "?";
  const last = words.length > 1 ? ([...words.at(-1)!][0] ?? "") : "";
  return (first + last).toLocaleUpperCase();
}

export interface AvatarProps extends Classes {
  readonly name: string;
  /** The address of the picture. */
  readonly src?: string | undefined;
  readonly size?: 20 | 24 | 32 | 40;
  /** People are round, agents are square. */
  readonly kind?: "person" | "agent";
  /** A dot for being here now. */
  readonly present?: boolean;
}

/** Who it is. The picture, or the initials until there is one and when there is none. */
export function Avatar({ name, src, size = 24, kind = "person", present = false, className, style }: AvatarProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const round = kind === "person";
  return (
    <span role="img" aria-label={present ? `${name}, here now` : name} {...baseStyle({ position: "relative", display: "inline-grid", placeItems: "center", size, shrink: 0, r: round ? "full" : size / 4, bg: "color-mix(in srgb, $accent-ink 15%, $overlay)", color: "accent-ink", fontSize: size > 20 ? size * 0.4 : 11, lineHeight: size, fontWeight: 600, userSelect: "none" }, { className, style })}>
      {src && broken !== src ? (
        <img src={src} alt="" draggable={false} onError={() => setBroken(src)} {...baseStyle({ size: "100%", objectFit: "cover", r: round ? "full" : size / 4, display: "block" })} />
      ) : size > 20 ? initials(name) : initials(name.trim().split(/\s/)[0] ?? "")}
      {present && <span {...baseStyle({ position: "absolute", bottom: -1, end: -1, size: Math.max(8, Math.round(size / 4)), r: "full", bg: "success", outline: "2px overlay" })} />}
    </span>
  );
}

/** Says why there is nothing, and what to do about it. */
export function EmptyState({ title, children, icon, action, className, style }: { readonly title: string; readonly children?: ReactNode; readonly icon?: ReactNode; /** A button for what to do next. */ readonly action?: ReactNode } & Classes) {
  return (
    <div {...baseStyle({ display: "grid", justifyItems: "center", alignContent: "center", gap: 6, p: 24, textAlign: "center", color: "ink-secondary" }, { className, style })}>
      {icon && <span {...baseStyle({ mb: 4, color: "ink-tertiary" })}>{icon}</span>}
      <p {...baseStyle({ m: 0, text: "strong", color: "ink" })}>{title}</p>
      {children && <div {...baseStyle({ maxW: 320, text: "body", textWrap: "balance" })}>{children}</div>}
      {action && <div {...baseStyle({ mt: 8 })}>{action}</div>}
    </div>
  );
}
