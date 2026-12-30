import { View } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { ActionEvent } from "./host";

function decimals(value: number) {
  const [base, exponent] = String(value).split("e");
  return Math.max(0, (base!.split(".")[1]?.length ?? 0) - Number(exponent ?? 0));
}

export function scale(min: number, max: number, step: number) {
  const unit = step > 0 && Number.isFinite(step) ? step : 1;
  const digits = Math.min(100, Math.max(decimals(min), decimals(unit)));
  const last = Math.max(0, Math.floor((max - min) / unit + 1e-10));
  const round = (v: number) => Number(v.toFixed(digits));
  const snap = (v: number) => round(min + Math.min(last, Math.max(0, Math.round((v - min) / unit))) * unit);
  const fraction = (v: number) => max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0;
  const at = (p: number, length: number, reverse: boolean) => {
    const f = (p - 14) / Math.max(1, length - 28);
    return min + (reverse ? 1 - f : f) * (max - min);
  };
  return { snap, fraction, at, unit, round };
}

const actions = [{ name: "increment" }, { name: "decrement" }];
export function adjustable(label: string | undefined, min: number, max: number, now: number, text: string,
  disabled: boolean, busy: boolean, change: (direction: number) => void) {
  return {
    accessible: true, role: "slider", accessibilityRole: "adjustable", "aria-label": label,
    "aria-valuemin": min, "aria-valuemax": max, "aria-valuenow": now, "aria-valuetext": text,
    accessibilityState: { disabled, busy }, accessibilityValue: { min, max, now, text }, accessibilityActions: actions,
    onAccessibilityAction({ nativeEvent: { actionName } }: ActionEvent) {
      if (disabled || busy) return;
      if (actionName === "increment") change(1);
      if (actionName === "decrement") change(-1);
    },
  };
}

export const rail = baseStyle({ minW: 60, minH: 44, grow: 1, justifyContent: "center" });
export const output = baseStyle({ text: "label", color: "ink-secondary", shrink: 1 });
export const knob = baseStyle({ size: 28, r: "full", bg: "knob", border: "edge line-control", shadow: "thumb" });
const track = baseStyle({ position: "absolute", insetX: 0, h: 8, r: "full", bg: "well", shadow: "groove" });
const upright = baseStyle({ position: "absolute", insetY: 0, w: 8, r: "full", bg: "well", shadow: "groove" });
const thread = baseStyle({ position: "absolute", bg: "thread", w: 6, h: 2 });
const hole = baseStyle({ position: "absolute", bg: "line-control", size: 2, r: "full" });
const tick = baseStyle({ position: "absolute", w: 2, h: 4, bg: "line-control" });
const turn = { transform: [{ rotate: "90deg" }] };
const lean = { transform: [{ skewX: "-15deg" }] };

export function Rail({ length, from, to, marks, vertical }: {
  length: number; from: number; to: number; marks?: readonly number[]; vertical?: boolean;
}) {
  const env = useKit();
  const count = Math.min(512, Math.max(0, Math.floor((length - 12) / 9)));
  return <View pointerEvents="none" style={paint(env, 0, vertical ? upright : track)}>
    {Array.from({ length: count }, (_, i) => {
      const offset = 6 + i * 9;
      const sewn = offset >= from && offset <= to;
      return <View key={i} style={[paint(env, 0, sewn ? thread : hole), sewn && (vertical ? turn : lean),
        vertical ? { bottom: offset, start: sewn ? 1 : 3 } : { start: offset, top: 3 }]} />;
    })}
    {marks?.map((at, i) => <View key={i} style={[paint(env, 0, tick), vertical ? { bottom: at - 1, start: 15 } : { start: at - 1, top: 15 }]} />)}
  </View>;
}
