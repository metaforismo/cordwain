import { useContext, useRef, useState, type ReactNode } from "react";
import { Text, Pressable } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { FieldContext, GroupContext } from "./input-context";
import { well, danger, muted, ring } from "./input";
import type { HostHandle, StyleInput } from "./host";

export interface InputGroupProps {
  /** Before the field. */
  readonly start?: ReactNode;
  /** After the field. */
  readonly end?: ReactNode;
  /** The input to focus. */
  readonly children: ReactNode;
  /** Disable editing. */
  readonly disabled?: boolean;
  /** Show the error border. */
  readonly invalid?: boolean;
  /** Overrides for the frame. */
  readonly style?: StyleInput;
}
const row = baseStyle({ flexDirection: "row", alignItems: "center", gap: 8 });
const snug = baseStyle({ pe: 4 });
const side = baseStyle({ text: "input", color: "ink-tertiary" });

export function InputGroup({ start, end, children, disabled = false, invalid, style }: InputGroupProps) {
  const env = useKit();
  const field = useContext(FieldContext);
  const input = useRef<HostHandle | null>(null);
  const [focused, focus] = useState(false);
  const draw = (child: ReactNode) => typeof child === "string" || typeof child === "number" ? <Text style={paint(env, 0, side)}>{child}</Text> : child;
  const frame = paint(env, 0, well, row, end !== undefined && typeof end !== "string" && snug, focused && ring,
    (invalid ?? field?.invalid) && danger, disabled && muted);
  return <Pressable role="presentation" accessible={false} disabled={disabled} onPress={() => input.current?.focus?.()} style={style ? [frame, style] : frame}>
    {draw(start)}
    <GroupContext.Provider value={{ input, disabled, focus }}>{children}</GroupContext.Provider>
    {draw(end)}
  </Pressable>;
}
