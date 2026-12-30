import { View } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit, colorOf } from "./kit";
import { rtl } from "./button";
import { Pressable } from "./pressable";
import { CheckIcon, MinusIcon } from "./icons";
import { line, dim, Words, type CheckProps } from "./choice";

export interface CheckboxProps extends Omit<CheckProps, "checked"> {
  /** The current state, including partial selection. */
  readonly checked: boolean | "mixed";
  /** Show a partial selection regardless of checked. */
  readonly mixed?: boolean;
  /** Highlight a validation error. */
  readonly "aria-invalid"?: boolean;
}
const box = baseStyle({ size: 24, r: 6.72, alignItems: "center", justifyContent: "center", shrink: 0 });
const empty = baseStyle({ bg: "overlay", border: "edge line-control", shadow: "groove" });
const full = baseStyle({ bg: "accent", border: "edge accent", shadow: "lip", color: "on-accent" });
const invalid = baseStyle({ border: "edge danger" });

export function Checkbox({ checked, mixed, children, hint, busy, disabled = false, onChange, style, "aria-invalid": error, ...rest }: CheckboxProps) {
  const env = useKit();
  const state = mixed ? "mixed" : checked;
  const Mark = state === "mixed" ? MinusIcon : CheckIcon;
  const size = 20 / Math.max(1, Math.min(2, env.fontScale));
  return <Pressable {...rest} role="checkbox" disabled={disabled} aria-checked={state}
    accessibilityState={{ checked: state, disabled, busy }} onClick={busy ? undefined : () => onChange(state !== true)}
    style={[paint(env, 0, line, disabled && dim), env.rtl && rtl, style]}>
    <View style={paint(env, 0, box, state ? full : empty, !state && error && invalid)}>
      {state && <Mark size={size} color={colorOf(env, full)} />}
    </View>
    <Words hint={hint}>{children}</Words>
  </Pressable>;
}
