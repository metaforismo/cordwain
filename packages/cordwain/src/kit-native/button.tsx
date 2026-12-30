import { FormContext } from "./form-context";
import { createContext, useContext, type ReactNode } from "react";
import { baseStyle } from "../style";
import { Text, ActivityIndicator } from "#platform";
import { Pressable, type PressableProps } from "./pressable";
import { described } from "./describe";
import { Ink } from "./icons";
import { DISABLED, FOCUS, HOVER, PRESS, SELECTED, paint, slop, useKit } from "./kit";

export interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
  /** Words or views inside the button. */
  readonly type?: "button" | "reset" | "submit";
  readonly children?: ReactNode;
  /** How much the action stands out. */
  readonly variant?: "primary" | "secondary" | "quiet" | "danger";
  /** The size of the face. */
  readonly size?: "sm" | "md" | "lg";
  /** Before the words. */
  readonly icon?: ReactNode;
  /** After the words. */
  readonly iconEnd?: ReactNode;
  /** Keep the name and width while work is pending. */
  readonly busy?: boolean;
  /** Whether this action stays selected. */
  readonly pressed?: boolean;
  /** Native overrides for the face. */
  readonly style?: import("./host").StyleInput;
}

const face = baseStyle({ flexDirection: "row", alignItems: "center", justifyContent: "center", minW: 44, maxW: "100%", opacity: { disabled: 0.45 } });
const sizes = {
  sm: baseStyle({ minH: 36, py: 3, px: 10, r: "sm", gap: 6 }),
  md: baseStyle({ minH: 44, py: 5, px: 14, r: "md", gap: 7 }),
  lg: baseStyle({ minH: 50, py: 8, px: 20, r: 13.2, gap: 8 }),
};
const variants = {
  primary: baseStyle({ bg: { default: "accent", hover: "accent-hover" }, border: "edge accent" }),
  secondary: baseStyle({ bg: { default: "overlay", hover: "control", press: "control-hover", selected: "selected" }, border: { default: "edge line-strong", selected: "edge accent-ink" } }),
  quiet: baseStyle({ bg: { default: "transparent", hover: "control", press: "control-hover", selected: "selected" }, border: "edge transparent" }),
  danger: baseStyle({ bg: { default: "danger-fill", hover: "danger-fill-hover" }, border: "edge danger-fill" }),
};
const crease = baseStyle({ shadow: "crease" });
const lip = baseStyle({ shadow: "lip" });
const groove = baseStyle({ shadow: "groove" });
const label = baseStyle({ text: "label", shrink: 1, textAlign: "center" });
const large = baseStyle({ fontSize: 16.5 });
const filled = baseStyle({ color: "on-accent" });
const inks = {
  primary: filled, danger: filled,
  secondary: baseStyle({ color: { default: "ink", selected: "accent-ink" } }),
  quiet: baseStyle({ color: { default: "ink-secondary", hover: "ink", selected: "accent-ink" } }),
};
const focus = baseStyle({ outline: "ring focus", outlineOffset: 2 });
const hidden = baseStyle({ opacity: 0 });
const spinner = baseStyle({ position: "absolute" });
const smallHit = slop(36);
export const rtl = { direction: "rtl" };
export const Joined = createContext<"start" | "middle" | "end" | null>(null);
const left = baseStyle({ r: "11px 0 0 11px" });
const right = baseStyle({ r: "0 11px 11px 0" });
const middle = baseStyle({ r: 0 });
const overlap = baseStyle({ ms: -1 });
const joinedDown = { transform: [{ translateY: 1 }] };
const down = { transform: [{ translateY: 1 }, { scale: 0.985 }] };

export function Button({ type, variant = "secondary", size = "md", busy = false, pressed, disabled = false, children, icon, iconEnd, style, accessibilityState, hitSlop, onClick, onPress, ...rest }: ButtonProps) {
  const env = useKit();
  const book = useContext(FormContext);
  const joint = useContext(Joined);
  const edge = !joint ? null : joint === "middle" ? middle : joint === "start" ? left : right;
  const state = (pressed ? SELECTED : 0) | (disabled ? DISABLED : 0);
  const relief = variant === "primary" ? crease : variant === "quiet" ? null : variant === "secondary" && pressed ? groove : lip;
  const words = paint(env, state, label, size === "lg" && large, inks[variant]);
  const ink = typeof words.color === "string" ? words.color : undefined;
  return (
    <Pressable {...rest} disabled={disabled} onClick={busy ? undefined : type === "submit" && book ? event => { onClick?.(event); book.submit(); } : onClick} onPress={busy ? undefined : onPress}
      hitSlop={hitSlop ?? (size === "sm" ? smallHit : undefined)}
      accessibilityHint={rest.accessibilityHint ?? described(rest["aria-describedby"])}
      accessibilityState={{ ...accessibilityState, disabled, busy, selected: pressed ?? accessibilityState?.selected }}
      aria-busy={busy || undefined} aria-selected={pressed}
      style={({ pressed: active, hovered, focused }) => [
        paint(env, state | (active ? PRESS : 0) | (hovered ? HOVER : 0), face, sizes[size], variants[variant], !disabled && !active && relief, focused && focus, edge, joint && joint !== "start" && overlap),
        !joint && env.rtl && rtl, active && !env.reducedMotion && (joint ? joinedDown : down), style,
      ]}>
      {busy && <ActivityIndicator style={paint(env, 0, spinner)} />}
      <Ink.Provider value={busy ? "transparent" : ink}>
        {icon}
        {typeof children === "string" || typeof children === "number" ? <Text style={busy ? [words, paint(env, 0, hidden)] : words}>{children}</Text> : children}
        {iconEnd}
      </Ink.Provider>
    </Pressable>
  );
}
