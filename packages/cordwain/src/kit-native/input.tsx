import { memo } from "react";
import { FormContext } from "./form-context";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { TextInput } from "#platform";
import { baseStyle } from "../style";
import { colorOf, paint, useKit } from "./kit";
import type { HostHandle, InputHostProps } from "./host";
import { FieldContext, GroupContext, PanelFields, KeyboardContext, inputs, useLabel } from "./input-context";
import { keyboard, type InputType } from "./keyboard";

export interface InputProps extends Omit<InputHostProps, "children" | "value" | "onChangeText" | "keyboardType" | "returnKeyType" | "textContentType"> {
  /** Current text. */
  readonly value: string;
  /** Receives the complete edited text. */
  readonly onChange: (value: string) => void;
  /** Purpose of the field. */
  readonly type?: InputType;
  /** Prevent editing and focus. */
  readonly disabled?: boolean;
  /** Block edits while waiting. */
  readonly busy?: boolean;
  /** Whether a value is required. */
  readonly required?: boolean;
  /** Mark a validation error. */
  readonly "aria-invalid"?: boolean;
}

export const well = baseStyle({ minH: 44, minW: 0, px: 11, r: "md", bg: "overlay", border: "edge line-control", shadow: "groove" });
export const ring = baseStyle({ outline: "ring focus", border: "edge focus" });
export const danger = baseStyle({ border: "edge danger" });
export const muted = baseStyle({ opacity: 0.45 });
const fixed = baseStyle({ minH: 44, minW: 0, px: 11, r: "md", bg: "transparent", border: "edge line-strong" });
const bare = baseStyle({ minH: 44, minW: 0, grow: 1, shrink: 1, px: 0 });
const words = baseStyle({ fontSize: 17, lineHeight: 22, color: "ink", textAlign: "start" });
const placeholder = baseStyle({ color: "ink-tertiary" });

export const Input = /* @__PURE__ */ memo(function Input({ value, onChange, disabled, busy, readOnly, type = "text", autoComplete, inputMode, enterKeyHint,
  onFocus, onBlur, style, ref, required, "aria-invalid": invalid, ...rest }: InputProps) {
  const env = useKit();
  const field = useContext(FieldContext);
  const group = useContext(GroupContext);
  const reveal = useContext(KeyboardContext);
  const register = useContext(PanelFields);
  useLayoutEffect(() => {
    if (!register) return;
    register(1);
    return () => register(-1);
  }, [register]);
  const book = useContext(FormContext);
  const automatic = book && field?.name && !rest.multiline && !enterKeyHint && !rest.onSubmitEditing;
  const enter = automatic ? field.next ? "next" : "done" : enterKeyHint;
  const label = useLabel(rest.id);
  const own = useRef<HostHandle | null>(null);
  const [focused, focus] = useState(false);
  const off = !!(disabled || group?.disabled);
  const editable = !(off || busy || readOnly || rest.editable === false);
  const look = paint(env, 0, group ? bare : readOnly ? fixed : well, words, !group && focused && ring,
    !group && (invalid ?? field?.invalid) && danger, !group && off && muted);
  return <TextInput {...rest} {...keyboard(type, inputMode, autoComplete, enter)}
    submitBehavior={rest.submitBehavior ?? (rest.multiline ? "newline" : automatic ? "submit" : undefined)}
    onSubmitEditing={automatic ? () => { if (editable) (field.next ?? book.submit)(); } : rest.onSubmitEditing}
    ref={node => {
      if (rest.id) {
        if (node && !off) inputs.set(rest.id, node);
        else if (inputs.get(rest.id) === own.current) inputs.delete(rest.id);
      }
      own.current = node;
      if (field) field.input.current = off ? null : node;
      if (group) group.input.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    }}
    id={rest.id ?? field?.id} value={value} editable={editable} readOnly={readOnly}
    secureTextEntry={type === "password" || rest.secureTextEntry}
    accessibilityLabel={rest["aria-label"] ?? rest.accessibilityLabel ?? field?.label ?? label}
    accessibilityHint={[field?.hint ?? rest.accessibilityHint, (required ?? field?.required) && "Required"].filter(Boolean).join(". ") || undefined}
    accessibilityState={{ ...rest.accessibilityState, disabled: off, busy }}
    placeholderTextColor={rest.placeholderTextColor ?? colorOf(env, placeholder)}
    onChangeText={next => { if (editable) onChange(next); }}
    onFocus={() => { if (!off) { focus(true); group?.focus(true); reveal?.(field?.frame.current ?? own.current); onFocus?.(); } }}
    onBlur={() => { focus(false); group?.focus(false); reveal?.(null); onBlur?.(); }}
    style={style ? [look, style] : look} />;
});
