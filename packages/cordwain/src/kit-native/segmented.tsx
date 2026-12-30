import { useRef, useState } from "react";
import { View, Text, useDrag } from "#platform";
import { baseStyle } from "../style";
import { rtl } from "./button";
import { Ink } from "./icons";
import { CHECKED, DISABLED, FOCUS, paint, slop, useKit } from "./kit";
import { Pressable } from "./pressable";
import type { ChoiceRow, ToggleItem } from "./toggle-group";

export type Choice<V extends string> = ToggleItem<V>;
export interface SegmentedProps<V extends string> extends ChoiceRow<V> {
  /** The selected option. */
  readonly value: V;
  /** Receives a new choice after a press or slide. */
  readonly onChange: (value: V) => void;
}

const track = baseStyle({ flexDirection: "row", p: 3, maxW: "100%", bg: "well", shadow: "groove", border: "edge transparent" });
const radius = { sm: baseStyle({ r: "sm" }), md: baseStyle({ r: "md" }) };
const sizes = { sm: baseStyle({ minH: 28, px: 9, r: 6 }), md: baseStyle({ minH: 36, px: 13, r: 8 }) };
const hits = { sm: slop(28), md: slop(36) };
const face = baseStyle({ minW: 44, grow: 1, shrink: 1, alignItems: "center", justifyContent: "center", py: 1,
  bg: { default: "transparent", checked: "overlay" }, shadow: { checked: "thumb" }, opacity: { disabled: 0.45 }, outline: { focus: "ring focus" } });
const words = baseStyle({ text: "label", textAlign: "center", color: { default: "ink-secondary", checked: "ink" } });
const down = { transform: [{ scale: 0.97 }] };

export function Segmented<V extends string>({ label, options, value, onChange, size = "md", disabled, busy, style }: SegmentedProps<V>) {
  const env = useKit();
  const bounds = useRef(new Map<V, { x: number; width: number }>());
  const start = useRef(0);
  const [preview, show] = useState<V | null>(null);
  function pick(item: Choice<V> | undefined) {
    if (item && !disabled && !busy && !item.disabled && item.value !== value) onChange(item.value);
  }
  function nearest(x: number) {
    let best: Choice<V> | undefined;
    let distance = Infinity;
    for (const item of options) {
      const rect = bounds.current.get(item.value);
      if (!rect || item.disabled) continue;
      const gap = Math.max(0, rect.x - x, x - rect.x - rect.width);
      if (gap < distance) {
        best = item;
        distance = gap;
      }
    }
    return best;
  }
  const drag = useDrag({
    axis: "x", enabled: !disabled && !busy,
    onStart({ x }) { start.current = x; },
    onMove({ dx }) { show(nearest(start.current + dx)?.value ?? null); },
    onEnd({ dx, cancelled }) {
      show(null);
      if (!cancelled) pick(nearest(start.current + dx));
    },
  });
  return <View {...drag} role="radiogroup" aria-label={label} aria-disabled={disabled} style={[paint(env, 0, track, radius[size]), env.rtl && rtl, style]}>
    {options.map(item => {
      const off = !!(disabled || item.disabled);
      const checked = value === item.value;
      const state = (off ? DISABLED : 0) | ((preview ?? value) === item.value ? CHECKED : 0);
      const text = paint(env, state, words);
      return <Pressable key={item.value} role="radio" aria-label={item.label} aria-checked={checked} disabled={off}
        accessibilityState={{ checked, disabled: off, busy }} hitSlop={hits[size]}
        onLayout={e => bounds.current.set(item.value, e.nativeEvent.layout)} onClick={() => pick(item)}
        style={({ pressed, focused }) => [paint(env, state | (focused ? FOCUS : 0), face, sizes[size]), env.rtl && rtl, pressed && !env.reducedMotion && down]}>
        {item.icon ? <Ink.Provider value={typeof text.color === "string" ? text.color : undefined}>{item.icon}</Ink.Provider> : <Text style={text}>{item.label}</Text>}
      </Pressable>;
    })}
  </View>;
}
