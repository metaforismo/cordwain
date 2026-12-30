import type { ReactNode } from "react";
import { View, Text } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { rtl } from "./button";
import { Pressable } from "./pressable";
import { line, dim, Words } from "./choice";
import type { StyleInput } from "./host";

export interface RadioOption<V extends string> {
  /** Stable identifier. */
  readonly value: V;
  /** Visible name. */
  readonly label: ReactNode;
  /** Text below the name. */
  readonly hint?: ReactNode;
  /** Extra detail at the trailing edge. */
  readonly aside?: ReactNode;
  /** Block selection of this option. */
  readonly disabled?: boolean;
}
export interface RadioGroupProps<V extends string> {
  /** Spoken group name. */
  readonly label?: string;
  /** Items in reading order. */
  readonly options: readonly RadioOption<V>[];
  /** Current selection. */
  readonly value: V | null;
  /** Receives a new selection. */
  readonly onChange: (value: V) => void;
  /** Disable the group. */
  readonly disabled?: boolean;
  /** Wait for a pending choice. */
  readonly busy?: boolean;
  /** Arrangement of the choices. */
  readonly layout?: "list" | "line" | "cards";
  /** Native overrides for the group. */
  readonly style?: StyleInput;
}

const layouts = {
  list: baseStyle({ alignItems: "flex-start" }),
  line: baseStyle({ flexDirection: "row", flexWrap: "wrap", gapX: 20 }),
  cards: baseStyle({ gap: 8 }),
};
const card = baseStyle({ w: "100%", gap: 12, ps: 14, pe: 16, py: 11, r: "lg", border: "edge line-strong", bg: "overlay", shadow: "lip" });
const chosen = baseStyle({ border: "edge accent-ink" });
const seam = baseStyle({ position: "absolute", inset: 3, r: 10, border: "1.5px dashed thread" });
const circle = baseStyle({ size: 24, r: "full", alignItems: "center", justifyContent: "center" });
const on = baseStyle({ bg: "accent", shadow: "lip" });
const off = baseStyle({ bg: "overlay", border: "edge line-control", shadow: "groove" });
const dot = baseStyle({ size: 9, r: "full", bg: "on-accent" });
const detail = baseStyle({ text: "body", color: "ink-secondary", shrink: 1 });

export function RadioGroup<V extends string>({ label, options, value, onChange, disabled, busy, layout = "list", style }: RadioGroupProps<V>) {
  const env = useKit();
  const cards = layout === "cards";
  return <View role="radiogroup" accessible={false} aria-label={label} style={[paint(env, 0, layouts[layout]), style]}>
    {options.map(item => {
      const checked = item.value === value;
      const blocked = !!(disabled || item.disabled);
      return <Pressable key={item.value} role="radio" accessible aria-checked={checked} disabled={blocked}
        accessibilityState={{ checked, disabled: blocked, busy }} onClick={checked || busy ? undefined : () => onChange(item.value)}
        style={[paint(env, 0, line, cards && card, cards && checked && chosen, blocked && dim), env.rtl && rtl]}>
        {cards && checked && <View pointerEvents="none" style={paint(env, 0, seam)} />}
        <View style={paint(env, 0, circle, checked ? on : off)}>{checked && <View style={paint(env, 0, dot)} />}</View>
        <Words hint={item.hint}>{item.label}</Words>
        {typeof item.aside === "string" || typeof item.aside === "number" ? <Text style={paint(env, 0, detail)}>{item.aside}</Text> : item.aside}
      </Pressable>;
    })}
  </View>;
}
