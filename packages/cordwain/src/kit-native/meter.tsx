import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { useMemo } from "react";
import { View } from "#platform";
import { MeasureLabel, fraction, percent } from "./measure-label";
import { useField } from "./field";

export interface MeterProps {
  readonly label?: string;
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
  readonly low?: number;
  readonly high?: number;
  readonly best?: "low" | "high";
  readonly detail?: string;
  readonly style?: StyleInput;
}
const stack = baseStyle({ gap: 7, w: "100%", minW: 0 });
const track = baseStyle({ h: 8, r: "full", bg: "well", shadow: "groove", overflow: "hidden" });
const plain = baseStyle({ bg: "ink-secondary" });
const bad = baseStyle({ bg: "danger" });
const fair = baseStyle({ bg: "warning" });
const good = baseStyle({ bg: "success" });
const fill = baseStyle({ h: 8, r: 2 });
const notch = baseStyle({ position: "absolute", w: 2, h: 8, bg: "base" });
function useMark(limit: number | undefined, min: number, max: number) {
  return useMemo(() => limit !== undefined && limit > min && limit < max
    ? { start: fraction(limit, min, max) * 100 + "%" } : null, [limit, min, max]);
}
export function Meter({ label, value, min = 0, max = 1, low, high, best, detail, style }: MeterProps) {
  const env = useKit();
  const field = useField();
  const at = fraction(value, min, max);
  const text = detail ?? percent(at);
  const side = low !== undefined && value < low ? "low" : high !== undefined && value >= high ? "high" : null;
  const tone = !best ? plain : !side ? fair : side === best ? good : bad;
  const size = useMemo(() => ({width: at * 100 + "%", minWidth: at ? 4 : 0}), [at]);
  const a = useMark(low, min, max), b = useMark(high, min, max);
  return <View accessible role="meter" accessibilityLabel={label ?? field?.label} accessibilityHint={field?.hint}
    accessibilityValue={{min,max,now:Math.min(max,Math.max(min,value)),text}} style={[paint(env, 0, stack), style]}>
    {label && <MeasureLabel label={label} detail={text}/>}
    <View style={paint(env, 0, track)}>
      <View style={[paint(env, 0, fill, tone), size]}/>
      {a && <View style={[paint(env, 0, notch), a]}/>}
      {b && <View style={[paint(env, 0, notch), b]}/>}
    </View>
  </View>;
}
