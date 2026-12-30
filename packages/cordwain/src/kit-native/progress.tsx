import { useState, type ReactNode } from "react";
import { Loop, View } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { useVisible } from "./visibility";
import { MeasureLabel, fraction, percent } from "./measure-label";
import type { StyleInput } from "./host";

export interface ProgressProps {
  readonly label: string;
  readonly value?: number;
  readonly max?: number;
  readonly detail?: ReactNode;
  readonly bare?: boolean;
  readonly style?: StyleInput;
}
const stack = baseStyle({ gap: 8, w: "100%", minW: 0 });
const track = baseStyle({ flexDirection: "row", alignItems: "center", justifyContent: "space-between", h: 3, overflow: "hidden" });
const stitch = baseStyle({ w: 6, h: 3, bg: "thread" });
const hole = baseStyle({ size: 2, r: "full", bg: "line-control" });
const cell = baseStyle({ w: 6, alignItems: "center" });

export function Progress({ label, value, max = 1, detail, bare, style }: ProgressProps) {
  const env = useKit();
  const { visible, onLayout } = useVisible(env.width, env.height);
  const [count, resize] = useState(30);
  const now = value === undefined ? undefined : Math.floor(fraction(value, 0, max) * 100);
  const text = typeof detail === "string" ? detail : now === undefined ? undefined : percent(now / 100);
  const line = <View style={paint(env, 0, track)} onLayout={e => resize(Math.max(1, Math.floor(e.nativeEvent.layout.width / 9)))}>
    {Array.from({ length: count }, (_, i) => <View key={i} style={paint(env, 0, cell)}>
      <View style={paint(env, 0, now === undefined || i < Math.round(count * now / 100) ? stitch : hole)} />
    </View>)}
  </View>;
  return <View role="progressbar" accessible accessibilityLabel={label} onLayout={onLayout} style={[paint(env, 0, stack), style]}
    accessibilityState={{busy:now === undefined}} accessibilityValue={now === undefined ? undefined : { min:0, max:100, now, text:text! }}>
    {!bare && <MeasureLabel label={label} detail={detail ?? text} />}
    {now === undefined && visible && !env.reducedMotion ? <Loop kind="pulse">{line}</Loop> : line}
  </View>;
}
