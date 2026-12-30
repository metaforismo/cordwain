import { useRef, useState } from "react";
import { View, Text, useDrag } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { dim } from "./choice";
import { adjustable, knob, output, Rail, rail, scale } from "./rail";
import type { SliderProps } from "./slider";

export type Pair = readonly [number, number];
export interface RangeSliderProps extends Omit<SliderProps, "value" | "onChange" | "onCommit" | "vertical" | "marks" | "onTick"> {
  /** Lower and upper selections. */
  readonly value: Pair;
  /** Receives each new pair. */
  readonly onChange: (value: Pair) => void;
  /** Receives the final pair on release. */
  readonly onCommit?: (value: Pair) => void;
  /** Minimum distance between selections. */
  readonly gap?: number;
  /** Spoken names of the two ends. */
  readonly ends?: readonly [string, string];
}

const group = baseStyle({ w: "100%", gap: 2 });
const target = baseStyle({ position: "absolute", size: 44, alignItems: "center", justifyContent: "center" });
const labels = baseStyle({ flexDirection: "row", justifyContent: "space-between", gap: 8 });
const defaults = ["From", "To"] as const;
const indices = [0, 1] as const;
type End = typeof indices[number];

export function RangeSlider({ label, ends = defaults, value, min = 0, max = 100, gap = 0, step = 1, format,
  disabled = false, busy = false, onChange, onCommit, style }: RangeSliderProps) {
  const env = useKit();
  const [length, resize] = useState(0);
  const grid = scale(min, max, step);
  const distance = Math.ceil(Math.max(0, gap) / grid.unit - 1e-10) * grid.unit;
  const enabled = !disabled && !busy && length > 28;
  const held = useRef<{ x: number; index: End | null; initial: Pair; last: Pair }>({ x: 0, index: null, initial: value, last: value });
  const position = (v: number) => 14 + grid.fraction(v) * Math.max(0, length - 28);
  function place(pair: Pair, i: End, raw: number): Pair {
    const next = grid.snap(raw);
    return i === 0 ? [Math.min(next, grid.round(pair[1] - distance)), pair[1]]
      : [pair[0], Math.max(next, grid.round(pair[0] + distance))];
  }
  function move(dx: number) {
    if (!enabled) return;
    const h = held.current;
    if (h.index === null) {
      if (!dx) return;
      h.index = (env.rtl ? -dx : dx) > 0 ? 1 : 0;
    }
    const next = place(h.initial, h.index, grid.at(h.x + dx, length, env.rtl));
    if (next[h.index] === h.last[h.index]) return;
    h.last = next;
    onChange(next);
  }
  const drag = useDrag({
    axis: "x", immediate: true, enabled,
    onStart({ x }) {
      const at = grid.at(x, length, env.rtl);
      const delta = Math.abs(at - value[0]) - Math.abs(at - value[1]);
      held.current = { x, initial: value, last: value, index: Math.abs(delta) < 1e-10 ? null : delta < 0 ? 0 : 1 };
      move(0);
    },
    onMove({ dx }) { move(dx); },
    onEnd({ dx, cancelled }) {
      const h = held.current;
      if (cancelled) {
        if (h.last !== h.initial) onChange(h.initial);
        return;
      }
      move(dx);
      if (enabled && h.index !== null && h.last[h.index] !== h.initial[h.index]) onCommit?.(h.last);
    },
  });
  const text = (i: End) => format?.(value[i]) ?? String(value[i]);
  return <View role="group" aria-label={label} accessible={false} style={[paint(env, 0, group, disabled && dim), style]}>
    <View {...drag} style={paint(env, 0, rail)} onLayout={e => resize(e.nativeEvent.layout.width)}>
      <Rail length={length} from={position(value[0])} to={position(value[1])} />
      {indices.map(i => <View key={i} style={[paint(env, 0, target), { start: position(value[i]) - 22 }]}
        {...adjustable(label ? label + ", " + ends[i].toLowerCase() : ends[i],
          i ? grid.round(value[0] + distance) : min, i ? max : grid.round(value[1] - distance), value[i], text(i), disabled, busy, direction => {
            const next = place(value, i, value[i] + direction * grid.unit);
            if (next[i] !== value[i]) { onChange(next); onCommit?.(next); }
          })}>
        <View pointerEvents="none" style={paint(env, 0, knob)} />
      </View>)}
    </View>
    {format && <View aria-hidden style={paint(env, 0, labels)}>
      {indices.map(i => <Text key={i} style={paint(env, 0, output)}>{text(i)}</Text>)}
    </View>}
  </View>;
}
