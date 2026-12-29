import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";

export interface SeparatorProps extends Classes {
  /** Between things that are side by side. */
  readonly upright?: boolean;
  /** A word in the line, such as "or". */
  readonly children?: ReactNode;
}

const rule = baseStyle({ grow: 1, h: "$width-hairline", minW: 12, bg: "line-strong" });

/** A line between two groups. Space alone is often enough. */
export function Separator({ upright = false, children, className, style }: SeparatorProps) {
  if (upright) return <div role="separator" aria-orientation="vertical" {...baseStyle({ alignSelf: "stretch", w: "$width-hairline", minH: 16, my: 4, mx: 4, shrink: 0, bg: "line-strong" }, { className, style })} />;
  if (children === undefined) return <div role="separator" {...baseStyle(rule, { grow: 0, w: "100%", shrink: 0 }, { className, style })} />;
  return (
    <div {...baseStyle({ display: "flex", alignItems: "center", gap: 12, text: "caption", color: "ink-tertiary" }, { className, style })}>
      <span {...rule} />
      {children}
      <span {...rule} />
    </div>
  );
}
