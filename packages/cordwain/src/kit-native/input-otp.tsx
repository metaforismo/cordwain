import { useState } from "react";
import { View, Text } from "#platform";
import { baseStyle } from "../style";
import { Input, well, muted, ring, danger, type InputProps } from "./input";
import { useField } from "./field";
import { paint, useKit } from "./kit";

export interface InputOTPProps extends Pick<InputProps, "value" | "onChange" | "disabled" | "busy" | "style" | "id" | "aria-label"> {
  readonly label?: string;
  readonly onComplete?: (value: string) => void;
  readonly length?: number;
  readonly every?: number;
  readonly letters?: boolean;
}

const row = baseStyle({ flexDirection: "row", gap: 6, maxW: "100%" });
const box = baseStyle({ w: 44, shrink: 1, px: 0, minH: 52, alignItems: "center", justifyContent: "center" });
const gap = baseStyle({ ms: 10 });
const digit = baseStyle({ text: "title", color: "ink" });
const dot = baseStyle({ size: 4, r: "full", bg: "line-control" });
const caret = baseStyle({ w: 2, h: 20, bg: "ink" });
const cover = baseStyle({ position: "absolute", inset: 0, opacity: 0.02, bg: "transparent" });

export function InputOTP({ label, value, onChange, onComplete, length = 6, every = 3, letters, style, ...rest }: InputOTPProps) {
  const env = useKit();
  const field = useField();
  const [focused, focus] = useState(false);
  return <View style={[paint(env, 0, row, !!rest.disabled && muted), { direction: "ltr" }, style]}>
    {Array.from({ length }, (_, i) => {
      const active = focused && i === Math.min(value.length, length - 1);
      return <View key={i} aria-hidden style={paint(env, 0, well, box, !!every && i > 0 && i % every === 0 && gap,
        active && ring, !!field?.invalid && danger)}>
        {value[i] ? <Text style={paint(env, 0, digit)}>{value[i]}</Text> : <View style={paint(env, 0, active ? caret : dot)} />}
      </View>;
    })}
    <Input accessibilityLabel={label} {...rest} value={value} inputMode={letters ? "text" : "numeric"}
      autoComplete="one-time-code" autoCapitalize={letters ? "characters" : "none"} spellCheck={false}
      caretHidden selection={{ start: value.length, end: value.length }} style={paint(env, 0, cover)}
      onFocus={() => focus(true)} onBlur={() => focus(false)}
      onChange={text => {
        const next = text.toUpperCase().replace(letters ? /[^A-Z\d]/g : /\D/g, "").slice(0, length);
        if (next === value) return;
        onChange(next);
        if (next.length === length) onComplete?.(next);
      }} />
  </View>;
}
