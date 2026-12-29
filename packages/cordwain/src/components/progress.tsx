import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { SpinnerIcon } from "./icons";
import { useField } from "./field-context";
import { hidden, pricked, sewn } from "./look";

const part = (value: number, min: number, max: number) => (max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0);
const percent = (of: number) => of.toLocaleString(undefined, { style: "percent" });

export interface ProgressProps extends Classes {
  /** What is going on: "Cutting the uppers". */
  readonly label: string;
  /** How much is done. Left out while nobody knows. */
  readonly value?: number | undefined;
  readonly max?: number;
  /** In words, beside the name: "3 of 8 pairs". Default: percent. */
  readonly detail?: ReactNode;
  /** Shows only the seam. The name is still read. */
  readonly bare?: boolean;
}

/** How far something has got. Thread for what is done, holes for the rest. */
export function Progress({ label, value, max = 1, detail, bare = false, className, style }: ProgressProps) {
  const done = value === undefined ? undefined : part(value, 0, max);
  const words = typeof detail === "string" ? detail : done === undefined ? undefined : percent(Math.floor(done * 100) / 100);
  return (
    <div {...baseStyle({ display: "grid", gap: 8, w: "100%", minW: 0 }, { className, style })}>
      {!bare && (
        <div aria-hidden="true" {...baseStyle({ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, text: "body" })}>
          <span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}><bdi>{label}</bdi></span>
          <span {...baseStyle({ shrink: 0, maxW: "60%", text: "caption", color: "ink-secondary", fontVariantNumeric: "tabular-nums", textAlign: "end" })}><bdi>{detail ?? words}</bdi></span>
        </div>
      )}
      <div
        role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done === undefined ? undefined : Math.floor(done * 100)} aria-valuetext={words}
        {...baseStyle(pricked, { position: "relative", h: "$width-seam", overflow: "hidden", outline: { default: "none", forcedColors: "1px line-control" }, outlineOffset: 2 })}
      >
        {/* The stitches never move. Only how many of them are seen changes, and every one covers its hole. */}
        <span
          {...baseStyle(sewn, { position: "absolute", inset: 0, clipPath: { default: "inset(0 calc((1 - var(--done)) * 100%) 0 0)", rtl: "inset(0 0 0 calc((1 - var(--done)) * 100%))" }, transition: "clip-path", duration: "slow", ease: "out" }, done === undefined && { animation: { default: "run 1.8s cubic-bezier(.45,.1,.55,.9) infinite", reduced: "pulse 1.6s ease-in-out infinite" } }, { style: { "--done": done ?? 1 } as object })}
        />
      </div>
    </div>
  );
}

export interface MeterProps extends Classes {
  /** What is measured: "Leather left". */
  readonly label?: string;
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
  /** Below this it is little. */
  readonly low?: number;
  /** From here on it is much. */
  readonly high?: number;
  /** Which end is good. Without it the bar has no opinion. */
  readonly best?: "low" | "high";
  /** In words, beside the name: "12 of 40 hides". Default: percent. */
  readonly detail?: string;
}

/** A measure between two ends: how full, how strong. For work that goes on, use `Progress`. */
export function Meter({ label, value, min = 0, max = 1, low, high, best, detail, className, style }: MeterProps) {
  const field = useField({ "aria-label": label });
  const at = part(value, min, max);
  const where = low !== undefined && value < low ? 0 : high !== undefined && value >= high ? 2 : 1;
  const level = best === undefined ? "plain" : (["bad", "fair", "good"] as const)[best === "high" ? where : 2 - where]!;
  const fill = { plain: baseStyle({ bg: "ink-secondary" }), good: baseStyle({ bg: "success" }), fair: baseStyle({ bg: "warning" }), bad: baseStyle({ bg: "danger" }) };
  const words = detail ?? percent(at);
  return (
    <div {...baseStyle({ display: "grid", gap: 7, w: "100%", minW: 0 }, { className, style })}>
      {label && (
        <div aria-hidden="true" {...baseStyle({ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, text: "body" })}>
          <span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}><bdi>{label}</bdi></span>
          <span {...baseStyle({ shrink: 0, maxW: "60%", text: "caption", color: "ink-secondary", fontVariantNumeric: "tabular-nums", textAlign: "end" })}><bdi>{words}</bdi></span>
        </div>
      )}
      <div
        role="meter" id={field.id} aria-label={label} aria-labelledby={field["aria-labelledby"]} aria-describedby={field["aria-describedby"]} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.min(max, Math.max(min, value))} aria-valuetext={words}
        {...baseStyle({ position: "relative", h: 8, r: "full", bg: "well", shadow: "groove", overflow: "hidden", border: { default: 0, forcedColors: "1px line-control" } })}
      >
        <span {...baseStyle(fill[level], { position: "absolute", insetY: 0, start: 0, w: `${at * 100}%`, minW: at > 0 ? 4 : 0, r: { default: "0 2px 2px 0", rtl: "2px 0 0 2px" }, transition: "width, background-color", duration: "slow", ease: "out", borderE: { default: 0, forcedColors: at > 0 ? "8px thread" : 0 } })} />
        {/* A notch where little ends and where much begins. */}
        {[low, high].map((limit, i) => limit !== undefined && limit > min && limit < max && <span key={i} {...baseStyle({ position: "absolute", insetY: 0, start: `${part(limit, min, max) * 100}%`, w: 2, bg: "base" })} />)}
      </div>
    </div>
  );
}

export interface SpinnerProps extends Classes {
  /** What is awaited. Read once, not shown. */
  readonly label?: string;
  readonly size?: number;
  /** Stays away for a moment, so that what is quick does not flicker. */
  readonly late?: boolean;
}

/** Something is on its way, and it is not known how long. */
export function Spinner({ label = "Loading", size = 20, late = false, className, style }: SpinnerProps) {
  return (
    <span role="status" {...baseStyle({ display: "inline-grid", verticalAlign: "middle", color: "ink-secondary" }, late && { animation: "appear 200ms 400ms backwards" }, { className, style })}>
      <span aria-hidden="true" {...baseStyle({ display: "grid", animation: { default: "spin 900ms linear infinite", reduced: "pulse 1.6s ease-in-out infinite" } })}><SpinnerIcon size={size} /></span>
      <span {...hidden}>{label}</span>
    </span>
  );
}

export interface SkeletonProps extends Classes {
  /** So many lines of text. The last one is shorter, as it mostly is. */
  readonly lines?: number;
  /** In pixels, or a part of the width there is. */
  readonly w?: number | `${number}%`;
  /** In pixels. */
  readonly h?: number;
  /** For a portrait. */
  readonly round?: boolean;
}

/** The place of something that is not there yet, in its size, so that nothing jumps when it comes. Say `aria-busy` on what is around it. */
export function Skeleton({ lines, w, h, round = false, className, style }: SkeletonProps) {
  const block = baseStyle({ display: "block", bg: "control", r: "xs", animation: { default: "pulse 1.8s ease-in-out infinite", reduced: "none" }, border: { default: 0, forcedColors: "1px line-control" } });
  if (lines === undefined) return <span aria-hidden="true" {...baseStyle(block, { w: w ?? "100%", h: h ?? 16, maxW: "100%", shrink: 0, r: round ? "full" : "sm" }, { className, style })} />;
  return (
    <span aria-hidden="true" {...baseStyle({ display: "block", w: w ?? "100%" }, { className, style })}>
      {Array.from({ length: lines }, (_, i) => (
        // As high as a line, drawn as high as its letters.
        <span key={i} {...baseStyle({ display: "grid", alignItems: "center", h: "$text-body-line" })}>
          <span {...baseStyle(block, { h: 10, w: lines > 1 && i === lines - 1 ? "62%" : `${[100, 94, 98][i % 3]!}%` })} />
        </span>
      ))}
    </span>
  );
}

const TONES = {
  neutral: baseStyle({ bg: "control", color: "ink-secondary", border: "edge line" }),
  accent: baseStyle({ bg: "color-mix(in srgb, $accent-ink 10%, $overlay)", color: "accent-ink", border: "1px solid color-mix(in srgb, $accent-ink 26%, transparent)" }),
  success: baseStyle({ bg: "color-mix(in srgb, $success 10%, $overlay)", color: "success", border: "1px solid color-mix(in srgb, $success 26%, transparent)" }),
  warning: baseStyle({ bg: "color-mix(in srgb, $warning 10%, $overlay)", color: "warning", border: "1px solid color-mix(in srgb, $warning 26%, transparent)" }),
  danger: baseStyle({ bg: "color-mix(in srgb, $danger 9%, $overlay)", color: "danger", border: "1px solid color-mix(in srgb, $danger 26%, transparent)" }),
};
export interface BadgeProps extends Classes {
  /** What kind of word it is. */
  readonly tone?: keyof typeof TONES;
  readonly icon?: ReactNode;
  readonly children?: ReactNode;
  /** A number instead of words. Over 99 it says so and no more. */
  readonly count?: number;
  /** What the number counts, for who cannot see where it stands: "unread". */
  readonly countOf?: string;
}

/** One word about the thing beside it. It cannot be pressed. */
export function Badge({ tone = "neutral", icon, children, count, countOf, className, style }: BadgeProps) {
  if (count !== undefined) {
    if (count <= 0) return null;
    return (
      <span {...baseStyle(TONES[tone], { display: "inline-grid", placeItems: "center", minW: 20, h: 20, px: 5, r: "full", text: "caption", fontWeight: 600, fontVariantNumeric: "tabular-nums", verticalAlign: "middle" }, { className, style })}>
        <span aria-hidden={countOf ? true : undefined}>{count > 99 ? "99+" : count}</span>
        {countOf && <span {...hidden}>{`${count} ${countOf}`}</span>}
      </span>
    );
  }
  return (
    <span {...baseStyle(TONES[tone], { display: "inline-flex", alignItems: "center", gap: 4, maxW: "100%", minH: 22, px: 7, py: 1, r: "xs", text: "caption", fontWeight: 560, verticalAlign: "middle" }, { className, style })}>
      {icon}
      <span {...baseStyle({ minW: 0, truncate: true })}>{children}</span>
    </span>
  );
}
