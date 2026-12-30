import type { ReactNode } from "react";
import { View } from "#platform";
import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";

export interface ToolbarProps {
  /** The shared purpose of the tools. */
  readonly label: string;
  /** Controls in reading order. */
  readonly children: ReactNode;
  /** Native overrides for the row. */
  readonly style?: StyleInput;
}

const row = baseStyle({ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, p: 4, r: 15, bg: "raised", border: "edge line", minW: 0 });

export function Toolbar({ label, children, style }: ToolbarProps) {
  const look = paint(useKit(), 0, row);
  return <View role="toolbar" aria-label={label} style={style ? [look, style] : look}>{children}</View>;
}
