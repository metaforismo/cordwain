import { memo } from "react";
import { useState, type ReactNode } from "react";
import { View, Text } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { Input } from "./input";
import { InputGroup } from "./input-group";
import { IconButton } from "./icon-button";
import { MinusIcon, PlusIcon } from "./icons";
import type { StyleInput } from "./host";
import type { NumberOptions } from "../logic/number";

export interface NumberFieldProps extends Omit<NumberOptions, "pixelsPerStep"> {
  readonly label?: string;
  readonly id?: string;
  readonly busy?: boolean;
  readonly mark?: ReactNode;
  readonly style?: StyleInput;
}

const side = baseStyle({ flexDirection: "row", alignItems: "center" });
const words = baseStyle({ text: "caption", color: "ink-tertiary" });

export const NumberField = /* @__PURE__ */ memo(function NumberField({ label, id, value, onChange, onCommit, min = -Infinity, max = Infinity, step = 1,
  disabled, busy, empty, unit, mark, style }: NumberFieldProps) {
  const env = useKit();
  const [draft, edit] = useState<string | null>(null);
  const places = Math.max(0, -Number(step.toExponential().split("e")[1]) + (step.toExponential().split("e")[0]!.split(".")[1]?.length ?? 0));
  const read = () => draft?.trim() ? Number(draft.replace(",", ".")) : NaN;
  function commit(n: number) {
    edit(null);
    if (busy || disabled || !Number.isFinite(n)) return;
    const next = Math.max(min, Math.min(max, Number(n.toFixed(Math.min(100, places)))));
    if (next === value) return;
    onChange(next);
    onCommit?.(next);
  }
  const button = (direction: number) => <IconButton size="sm" label={direction > 0 ? "Increase" : "Decrease"}
    disabled={disabled || busy} onClick={() => {
      const typed = read();
      commit((Number.isFinite(typed) ? typed : value ?? 0) + direction * step);
    }}>{direction > 0 ? <PlusIcon /> : <MinusIcon />}</IconButton>;
  const caption = paint(env, 0, words);
  return <InputGroup disabled={disabled} style={style}
    start={<View style={paint(env, 0, side)}>{button(-1)}{typeof mark === "string" || typeof mark === "number" ? <Text style={caption}>{mark}</Text> : mark}</View>}
    end={<View style={paint(env, 0, side)}>{unit && value !== null && <Text style={caption}>{unit}</Text>}{button(1)}</View>}>
    <Input id={id} accessibilityLabel={label} busy={busy} placeholder={empty}
      inputMode={Number.isInteger(step) ? "numeric" : "decimal"} value={draft ?? String(value ?? "")}
      onChange={edit} onBlur={() => commit(read())} />
  </InputGroup>;
});
