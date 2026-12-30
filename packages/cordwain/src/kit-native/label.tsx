import { useLayoutEffect, type ReactNode } from "react";
import { Text } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import { inputs, registerLabel } from "./input-context";
import type { TextHostProps } from "./host";

export interface LabelProps extends TextHostProps {
  /** The input ID to focus. */
  readonly htmlFor?: string;
  /** Visible name. */
  readonly children: ReactNode;
}

const label = baseStyle({ text: "label", color: "ink", shrink: 1 });

export function Label({ htmlFor, children, style, onPress, ...rest }: LabelProps) {
  const look = paint(useKit(), 0, label);
  const words = typeof children === "string" ? children : rest.accessibilityLabel;
  useLayoutEffect(() => htmlFor && words ? registerLabel(htmlFor, words) : undefined, [htmlFor, words]);
  return <Text {...rest} style={style ? [look, style] : look} onPress={event => {
    if (htmlFor) inputs.get(htmlFor)?.focus?.();
    onPress?.(event);
  }}>{children}</Text>;
}
