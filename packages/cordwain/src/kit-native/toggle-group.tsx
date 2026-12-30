import type { ReactNode } from "react";
import { View } from "#platform";
import { baseStyle } from "../style";
import { Button, rtl } from "./button";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";

export interface ToggleItem<V extends string> {
  /** Stable choice identifier. */
  readonly value: V;
  /** Visible or spoken name. */
  readonly label: string;
  /** A sign in place of the visible name. */
  readonly icon?: ReactNode;
  /** Prevent changes to this choice. */
  readonly disabled?: boolean;
}

export interface ChoiceRow<V extends string> {
  /** Spoken group name. */
  readonly label: string;
  /** Choices in reading order. */
  readonly options: readonly ToggleItem<V>[];
  /** Visual size of the row. */
  readonly size?: "sm" | "md";
  /** Disable every choice. */
  readonly disabled?: boolean;
  /** Block changes while the selection is pending. */
  readonly busy?: boolean;
  /** Native overrides for the row. */
  readonly style?: StyleInput;
}

export type ToggleGroupProps<V extends string> = ChoiceRow<V> & (
  | {
    /** Select several options. */
    readonly many: true;
    /** Current selections. */
    readonly value: readonly V[];
    /** Receives the next selections. */
    readonly onChange: (value: readonly V[]) => void;
  }
  | {
    /** Select at most one option. */
    readonly many?: false;
    /** Current selection or none. */
    readonly value: V | null;
    /** Receives the next selection or null. */
    readonly onChange: (value: V | null) => void;
  }
);

const dim = baseStyle({ opacity: 0.45 });
const full = baseStyle({ opacity: 1 });
const hit = { top: 1, bottom: 1 };
const row = baseStyle({ minH: 44, flexDirection: "row", maxW: "100%", border: "edge line-strong", bg: "overlay", shadow: "lip", overflow: "hidden" });
const sizes = { sm: baseStyle({ r: "sm" }), md: baseStyle({ r: "md" }) };
const cell = baseStyle({ minH: 42, r: 0, border: 0, px: 12, py: 0, shrink: 1 });
const divider = baseStyle({ borderS: "edge line" });
const inset = baseStyle({ shadow: "groove" });
const sign = baseStyle({ px: 6 });

export function ToggleGroup<V extends string>(props: ToggleGroupProps<V>) {
  const { options, label, size = "md", disabled, busy, style } = props;
  const env = useKit();
  const selected = (v: V) => props.many ? props.value.includes(v) : props.value === v;
  function flip(v: V) {
    if (!props.many) return props.onChange(selected(v) ? null : v);
    if (selected(v)) return props.onChange(props.value.filter(item => item !== v));
    props.onChange(options.filter(item => item.value === v || selected(item.value)).map(item => item.value));
  }
  return <View role="group" aria-label={label} style={[paint(env, 0, row, sizes[size], disabled && dim), env.rtl && rtl, style]}>
    {options.map((item, index) => <Button hitSlop={hit} key={item.value} aria-label={item.label} variant="quiet" size={size}
      disabled={disabled || item.disabled} busy={busy} pressed={selected(item.value)} onClick={() => flip(item.value)}
      style={paint(env, 0, cell, index > 0 && divider, selected(item.value) && inset, !!item.icon && sign, disabled && full)}>
      {item.icon ?? item.label}
    </Button>)}
  </View>;
}
