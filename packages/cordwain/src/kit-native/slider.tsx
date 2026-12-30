import { useRef, useState } from "react";
import { View, Text, useDrag } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { dim } from "./choice";
import { adjustable, knob, output, Rail, rail, scale } from "./rail";
import type { StyleInput } from "./host";

export interface SliderProps {
  /** Spoken name. */
  readonly label?: string;
  /** Current position. */
  readonly value: number;
  /** Receives each new step. */
  readonly onChange: (value: number) => void;
  /** Receives the final change. */
  readonly onCommit?: (value: number) => void;
  /** First step. */
  readonly min?: number;
  /** Upper limit. */
  readonly max?: number;
  /** Interval between choices. */
  readonly step?: number;
  /** Prevent changes. */
  readonly disabled?: boolean;
  /** Block changes while pending. */
  readonly busy?: boolean;
  /** Visible and spoken value. */
  readonly format?: (v: number) => string;
  /** Positions to mark. */
  readonly marks?: readonly number[];
  /** Increase from bottom to top. */
  readonly vertical?: boolean;
  /** Called on a step for optional haptic feedback. */
  readonly onTick?: () => void;
  /** Native overrides for the container. */
  readonly style?: StyleInput;
}

const row = baseStyle({ flexDirection: "row", alignItems: "center", gap: 12, w: "100%" });
const column = baseStyle({ alignItems: "center", gap: 12, minH: 160 });
const upright = baseStyle({ minH: 60, minW: 44, grow: 1, alignItems: "center" });
const absolute = baseStyle({ position: "absolute" });

export function Slider({ label, value, onChange, onCommit, onTick, min = 0, max = 100, step = 1, disabled = false, busy = false, format, marks, style, vertical }: SliderProps) {
  const env = useKit();
  const [length, resize] = useState(0);
  const grid = scale(min, max, step);
  const held = useRef({ origin: 0, initial: value, last: value });
  const enabled = !disabled && !busy && length > 28;
  function move(delta: number) {
    if (!enabled) return;
    const h = held.current;
    const next = grid.snap(grid.at(h.origin + delta, length, vertical || env.rtl));
    if (h.last === next) return;
    h.last = next;
    onChange(next);
    onTick?.();
  }
  const drag = useDrag({
    enabled, immediate: true, axis: vertical ? "y" : "x",
    onStart({ x, y }) {
      held.current = { origin: vertical ? y : x, initial: value, last: value };
      move(0);
    },
    onMove({ dx, dy }) { move(vertical ? dy : dx); },
    onEnd({ dx, dy, cancelled }) {
      const h = held.current;
      if (cancelled) {
        if (h.last !== h.initial) onChange(h.initial);
        return;
      }
      move(vertical ? dy : dx);
      if (enabled && h.last !== h.initial) onCommit?.(h.last);
    },
  });
  const text = format?.(value) ?? String(value);
  const position = (v: number) => grid.fraction(v) * Math.max(0, length - 28);
  const offset = position(value);
  return <View style={[paint(env, 0, vertical ? column : row, disabled && dim), style]}>
    <View {...drag} {...adjustable(label, min, max, value, text, disabled, busy, direction => {
      const next = grid.snap(value + direction * grid.unit);
      if (next !== value) { onChange(next); onTick?.(); onCommit?.(next); }
    })} onLayout={({ nativeEvent: { layout } }) => resize(vertical ? layout.height : layout.width)}
      style={paint(env, 0, vertical ? upright : rail)}>
      <Rail length={length} vertical={vertical} from={0} to={offset + 14} marks={marks?.map(v => position(v) + 14)} />
      <View pointerEvents="none" style={[paint(env, 0, absolute, knob), vertical ? { bottom: offset } : { start: offset }]} />
    </View>
    {format && <Text aria-hidden style={paint(env, 0, output)}>{text}</Text>}
  </View>;
}
