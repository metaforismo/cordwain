import type { ReactNode } from "react";
import { Text, View } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";

const row = baseStyle({ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 });
const labelStyle = baseStyle({ text: "body", color: "ink", shrink: 1 });
const caption = baseStyle({ text: "caption", color: "ink-secondary", maxW: "60%", textAlign: "end" });
export function MeasureLabel({ label, detail }: { label: string; detail: ReactNode }) {
  const env = useKit();
  return <View aria-hidden style={paint(env, 0, row)}>
    <Text style={paint(env, 0, labelStyle)}>{label}</Text>
    <Text style={paint(env, 0, caption)}>{detail}</Text>
  </View>;
}
export const fraction = (value: number, min: number, max: number) => max > min ? Math.max(0, Math.min(1, (value-min)/(max-min))) : 0;
export const percent = (value: number) => value.toLocaleString(undefined, { style: "percent" });
