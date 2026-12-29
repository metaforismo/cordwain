import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useToolbar } from "../logic/toolbar";

export interface ToolbarProps extends Classes {
  readonly label: string;
  /** Buttons, toggles, menus and fields, with a `Separator upright` between groups. */
  readonly children: ReactNode;
}

/** Tools for one thing, in a row. One stop for Tab, and the arrow keys inside. */
export function Toolbar({ label, children, className, style }: ToolbarProps) {
  return (
    <div {...useToolbar()} aria-label={label} {...baseStyle({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, p: 4, r: "calc($radius-md + 4px)", bg: "raised", border: "edge line", minW: 0 }, { className, style })}>
      {children}
    </div>
  );
}
