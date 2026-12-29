import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { baseStyle } from "../style";
import { mergeProps } from "../logic/dom";
import { SpinnerIcon } from "./icons";
import { focusRing } from "./look";
import { Tooltip } from "./tooltip";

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
    bg: { default: "accent", hover: "accent-hover", press: "accent-hover" }, color: "on-accent", border: { default: "accent", hover: "accent-hover" },
  }),
  secondary: baseStyle({
    bg: { default: "control", hover: "control-hover", press: "well", selected: "selected" }, color: { default: "ink", selected: "accent" }, border: { default: "line-control", selected: "accent" },
  }),
  quiet: baseStyle({
    bg: { default: "transparent", hover: "control", open: "control", press: "control-hover", selected: "selected" }, color: { default: "ink-secondary", hover: "ink", open: "ink", selected: "accent" }, border: "transparent",
  }),
  danger: baseStyle({
    bg: { default: "danger", hover: "danger-hover", press: "danger-hover" }, color: "on-danger", border: { default: "danger", hover: "danger-hover" },
  }),
};
const SIZES = {
  sm: baseStyle({ h: "sm", px: 8, fontSize: 12, gap: 5 }),
  md: baseStyle({ h: "md", px: 12, gap: 6 }),
  lg: baseStyle({ h: "lg", px: 16, fontSize: 14, gap: 8 }),
};
const base = baseStyle({
  position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center", shrink: 0, minW: "hit", m: 0,
  r: "sm", text: "body", fontWeight: 550, font: "inherit", letterSpacing: "normal", whiteSpace: "nowrap", userSelect: "none", appearance: "none",
  cursor: { default: "pointer", disabled: "not-allowed" }, opacity: { disabled: 0.5 },
  transition: "background-color, border-color, color", duration: "press", ease: "out", touchAction: "manipulation",
});

export function Button({ variant = "secondary", size = "md", icon, iconEnd, busy = false, pressed, disabled, children, className, style, onClick, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      {...baseStyle(focusRing, base, SIZES[size], VARIANTS[variant], busy && { color: "transparent", cursor: "progress" }, { className, style })}
      disabled={disabled}
      aria-pressed={pressed}
      aria-busy={busy || undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
    >
      {/* The label is only see-through, so the width stays and a screen reader keeps the name. */}
      {busy && (
        <span {...baseStyle({ position: "absolute", color: variant === "primary" ? "on-accent" : variant === "danger" ? "on-danger" : "ink", animation: { default: "spin 900ms linear infinite", reduced: "pulse 1.6s ease-in-out infinite" } })}>
          <SpinnerIcon />
        </span>
      )}
      {icon}
      {children}
      {iconEnd}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonProps, "children" | "icon" | "iconEnd"> {
  /** What it does. The name for screen readers, and the tooltip. */
  readonly label: string;
  /** Shown in the tooltip and told to screen readers: "Mod K". */
  readonly shortcut?: string;
  readonly children: ReactNode;
  /** Off where the label is already on screen. */
  readonly tooltip?: boolean;
}

const SQUARE = { sm: baseStyle({ w: "sm", px: 0 }), md: baseStyle({ w: "md", px: 0 }), lg: baseStyle({ w: "lg", px: 0 }) };

export function IconButton({ label, shortcut, children, tooltip = true, variant = "quiet", size = "md", className, style, ...rest }: IconButtonProps) {
  const button = (props: object) => (
    <Button aria-label={label} variant={variant} size={size} {...mergeProps(props, rest)} {...baseStyle(SQUARE[size], { className, style })}>
      {children}
    </Button>
  );
  if (!tooltip) return button({});
  return <Tooltip text={label} shortcut={shortcut} isLabel>{button}</Tooltip>;
}
