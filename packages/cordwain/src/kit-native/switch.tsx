import { useRef, useState } from "react";
import { View, useDrag } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { rtl } from "./button";
import { Pressable } from "./pressable";
import { line, dim, Words, type CheckProps } from "./choice";
export type { CheckProps } from "./choice";

const row = baseStyle({ gap: 14, py: 0, minW: 51 });
const track = baseStyle({ w: 51, h: 31, r: "full", shrink: 0 });
const on = baseStyle({ bg: "accent" });
const off = baseStyle({ bg: "control", shadow: "groove" });
const thumb = baseStyle({ position: "absolute", top: 2, size: 27, r: "full", bg: "knob", shadow: "thumb" });
const wide = baseStyle({ w: 31 });

export function Switch({ checked, onChange, children, hint, busy, disabled = false, style, ...rest }: CheckProps) {
  const env = useKit();
  const [offset, setOffset] = useState<number | null>(null);
  const axis = useRef<"x" | "y" | null>(null);
  const enabled = !disabled && !busy;
  const position = (dx: number) => (checked ? 20 : 0) + (env.rtl ? -dx : dx);
  const drag = useDrag({
    enabled, immediate: true, axis: "x",
    canYield: () => axis.current !== "x",
    onStart() { axis.current = null; setOffset(0); },
    onMove({ dx, dy }) {
      if (!axis.current && Math.abs(dx) >= 10) axis.current = "x";
      if (!axis.current && Math.abs(dy) > 10) axis.current = "y";
      setOffset(axis.current === "y" ? null : dx);
    },
    onEnd({ dx, dy, cancelled }) {
      setOffset(null);
      if (!enabled || cancelled || axis.current === "y" || (!axis.current && Math.abs(dy) > 10)) return;
      const next = !axis.current && Math.abs(dx) < 3 ? !checked : position(dx) > 10;
      if (next !== checked) onChange(next);
    },
  });
  const start = 2 + Math.max(0, Math.min(offset === null ? 20 : 16, position(offset ?? 0)));
  return <View {...drag}>
    <Pressable {...rest} role="switch" disabled={disabled} aria-checked={checked} accessibilityState={{ disabled, checked, busy }}
      onClick={enabled ? () => onChange(!checked) : undefined} style={[paint(env, 0, line, row, disabled && dim), env.rtl && rtl, style]}>
      <Words hint={hint}>{children}</Words>
      <View style={paint(env, 0, track, checked ? on : off)}>
        <View style={[paint(env, 0, thumb, offset !== null && wide), { start }]} />
      </View>
    </Pressable>
  </View>;
}
