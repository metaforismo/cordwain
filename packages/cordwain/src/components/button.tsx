import { createContext, use, type ButtonHTMLAttributes, type ReactNode, type Ref } from "react";
import { baseStyle } from "../style";
import { SpinnerIcon } from "./icons";
import { focusRing, give } from "./look";

type Native = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">;

export interface ButtonProps extends Native {
  readonly ref?: Ref<HTMLButtonElement> | undefined;
  readonly children?: ReactNode;
  /** One primary button in a view: the thing to do next. */
  readonly variant?: "primary" | "secondary" | "quiet" | "danger";
  readonly size?: "sm" | "md" | "lg";
  readonly icon?: ReactNode;
  readonly iconEnd?: ReactNode;
  /** Working: keeps its width and the focus, and does nothing when pressed again. */
  readonly busy?: boolean;
  /** A button that stays down. */
  readonly pressed?: boolean;
}

const VARIANTS = {
  primary: baseStyle({
    // Where the system decides the colours, its colour for what matters goes around the button.
    bg: { default: "accent", hover: "accent-hover", forcedColors: "overlay" }, color: { default: "on-accent", forcedColors: "ink" }, border: { default: "edge accent", hover: "edge accent-hover", forcedColors: "2px accent" }, shadow: { default: "crease", press: "none", disabled: "none" },
  }),
  secondary: baseStyle({
    bg: { default: "overlay", hover: "control", press: "control-hover", selected: "selected" }, color: { default: "ink", selected: "accent-ink" },
    border: { default: "edge line-strong", selected: { default: "edge accent-ink", forcedColors: "2px thread" } }, shadow: { default: "lip", press: "none", selected: "groove", disabled: "none" },
  }),
  quiet: baseStyle({
    bg: { default: "transparent", hover: "control", open: "control", press: "control-hover", selected: "selected" }, color: { default: "ink-secondary", hover: "ink", open: "ink", selected: "accent-ink" }, border: { default: "edge transparent", selected: { forcedColors: "2px thread" } },
  }),
  danger: baseStyle({
    bg: { default: "danger-fill", hover: "danger-fill-hover" }, color: { default: "on-accent", forcedColors: "ink" }, border: { default: "edge danger-fill", hover: "edge danger-fill-hover" }, shadow: { default: "lip", press: "none", disabled: "none" },
  }),
};
const SIZES = {
  // Small to look at, still large enough for a finger.
  sm: baseStyle({ minH: "sm", py: 3, px: 10, r: "sm", gap: 6, "::before": { content: '""', position: "absolute", insetX: 0, insetY: { default: 0, touch: -5 } } }),
  md: baseStyle({ minH: "md", py: 5, px: 14, r: "md", gap: 7 }),
  lg: baseStyle({ minH: "lg", py: 8, px: 20, r: "calc($radius-md * 1.2)", gap: 8, fontSize: "calc($text-label-size + 1.5px)" }),
};
/** Where a button is in a row of buttons without gaps. */
export type Joint = "start" | "middle" | "end";
export const Joined = createContext<Joint | null>(null);
const JOINTS = {
  start: baseStyle({ r: { default: "$radius-md 0 0 $radius-md", rtl: "0 $radius-md $radius-md 0" }, z: { focus: 1 }, scale: { press: 1 } }),
  middle: baseStyle({ r: 0, ms: "calc($width-edge * -1)", z: { focus: 1 }, scale: { press: 1 } }),
  end: baseStyle({ r: { default: "0 $radius-md $radius-md 0", rtl: "$radius-md 0 0 $radius-md" }, ms: "calc($width-edge * -1)", z: { focus: 1 }, scale: { press: 1 } }),
};
const base = baseStyle({
  position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center", shrink: 0, minW: "hit", maxW: "100%", m: 0,
  text: "label", font: "inherit", letterSpacing: "normal", textAlign: "center", textDecoration: "none", appearance: "none",
  cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.45 },
  transition: "background-color, border-color, color, box-shadow, translate, scale", duration: { default: "fast", press: "press" }, ease: "out",
});

/** Does something here, and says what in a verb. */
export function Button({ variant = "secondary", size = "md", icon, iconEnd, busy = false, pressed, disabled, children, className, style, onClick, ...rest }: ButtonProps) {
  const joint = use(Joined);
  return (
    <button
      type="button"
      {...rest}
      {...baseStyle(focusRing, base, give, SIZES[size], VARIANTS[variant], joint && JOINTS[joint], busy && { color: "transparent", cursor: "progress" }, { className, style })}
      disabled={disabled}
      aria-pressed={pressed}
      aria-busy={busy || undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
    >
      {/* The label is only see-through, so the width stays and a screen reader keeps the name. */}
      {busy && (
        <span {...baseStyle({ position: "absolute", display: "grid", placeItems: "center", size: "100%", r: "sm", bg: { forcedColors: "overlay" }, color: { default: variant === "primary" || variant === "danger" ? "on-accent" : "ink", forcedColors: "ink" } })}>
          <span {...baseStyle({ display: "grid", animation: { default: "spin 900ms linear infinite", reduced: "pulse 1.6s ease-in-out infinite" } })}><SpinnerIcon /></span>
        </span>
      )}
      {icon}
      {typeof children === "string" ? <span {...baseStyle({ minW: 0, overflowWrap: "anywhere" })}>{children}</span> : children}
      {iconEnd}
    </button>
  );
}
