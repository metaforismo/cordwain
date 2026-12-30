import type { ReactNode } from "react";
import { View, Text } from "#platform";
import { baseStyle } from "../style";
import type { HostProps } from "./host";
import { useKit, paint } from "./kit";

export interface CheckProps extends HostProps {
  /** The current state. */
  readonly checked: boolean;
  /** Called once for each change. */
  readonly onChange: (checked: boolean) => void;
  /** A quieter line below the label. */
  readonly hint?: ReactNode;
  /** Disable interaction. */
  readonly disabled?: boolean;
  /** Block interaction during a pending change. */
  readonly busy?: boolean;
}

export const line = baseStyle({ flexDirection: "row", alignItems: "center", gap: 10, minH: 44, minW: 44, py: 10, maxW: "100%" });
export const dim = baseStyle({ opacity: 0.5 });
const column = baseStyle({ grow: 1, shrink: 1, minW: 0 });
const body = baseStyle({ text: "body", color: "ink" });
const caption = baseStyle({ text: "caption", color: "ink-tertiary", mt: 1 });

export function Words({ children, hint }: { children?: ReactNode; hint?: ReactNode }) {
  const env = useKit();
  if (children === undefined && hint === undefined) return null;
  return <View style={paint(env, 0, column)}>
    {typeof children === "string" || typeof children === "number" ? <Text style={paint(env, 0, body)}>{children}</Text> : children}
    {typeof hint === "string" || typeof hint === "number" ? <Text style={paint(env, 0, caption)}>{hint}</Text> : hint}
  </View>;
}
