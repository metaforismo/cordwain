import { FormContext } from "./form-context";
import { useLayoutEffect, useState, useContext, useId, useRef, type ReactNode } from "react";
import { Text, View } from "#platform";
import { baseStyle } from "../style";
import { WarnIcon } from "./icons";
import { colorOf, paint, useKit } from "./kit";
import { Area, type AreaProps } from "./area";
import { Input, type InputProps } from "./input";
import { Label } from "./label";
import { FieldContext, KeyboardContext } from "./input-context";
import type { HostHandle, StyleInput } from "./host";

export interface FieldBase {
  readonly name?: string;
  readonly label: string;
  readonly hideLabel?: boolean | undefined;
  readonly hint?: string | undefined;
  readonly error?: string | null | undefined;
  readonly optional?: boolean | undefined;
  readonly aside?: ReactNode;
  readonly style?: StyleInput;
}
export type FieldProps = FieldBase & { required?: boolean | undefined } & (
  { children: ReactNode; multiline?: undefined } |
  ({ children?: undefined; multiline?: false } & InputProps) |
  ({ children?: undefined; multiline: true } & AreaProps)
);

const stack = baseStyle({ gap: 5, minW: 0 });
const row = baseStyle({ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 8 });
const caption = baseStyle({ text: "caption", color: "ink-tertiary" });
const warning = baseStyle({ flexDirection: "row", gap: 5 });
const danger = baseStyle({ color: "danger", shrink: 1 });
const tail = baseStyle({ ms: "auto" });

export function useField() { return useContext(FieldContext); }

export function Field({ name, label, hideLabel, hint, error, optional, aside, style, ...rest }: FieldProps) {
  const env = useKit();
  const reveal = useContext(KeyboardContext);
  const auto = useId();
  const id = "id" in rest && rest.id || auto;
  const frame = useRef<HostHandle | null>(null);
  const input = useRef<HostHandle | null>(null);
  const book = useContext(FormContext);
  const [next, setNext] = useState<(() => void) | undefined>();
  useLayoutEffect(() => {
    if (!book || !name || !frame.current) return;
    const focus = () => input.current?.focus?.();
    const remove = book.add({ name, node: frame.current, get focus() { return input.current ? focus : null; },
      next: action => setNext(() => action) });
    book.order();
    return remove;
  }, [book, name]);
  const note = error || hint;
  const state = { name, next, input, frame, id, label, hint: note, required: !!rest.required, invalid: !!error };
  const control = "value" in rest ? rest.multiline ? <Area {...rest} /> : <Input {...rest} /> : rest.children;
  return <View ref={frame} collapsable={false} accessible={!!(name && error && !input.current && !("value" in rest))}
    accessibilityLabel={name ? label : undefined}
    onLayout={() => { reveal?.(frame.current, true); book?.order(); }} style={[paint(env, 0, stack), style]}>
    {!hideLabel && <View style={paint(env, 0, row)}>
      <Label onPress={() => input.current?.focus?.()}>{label}</Label>
      {optional && <Text style={paint(env, 0, caption)}>Optional</Text>}
      {aside != null && <Text style={paint(env, 0, caption, tail)}>{aside}</Text>}
    </View>}
    <FieldContext.Provider value={state}>{control}</FieldContext.Provider>
    {error ? <View style={paint(env, 0, warning)}>
      <WarnIcon color={colorOf(env, danger)} />
      <Text role="alert" aria-live="polite" style={paint(env, 0, caption, danger)}>{error}</Text>
    </View> : hint ? <Text style={paint(env, 0, caption)}>{hint}</Text> : null}
  </View>;
}
