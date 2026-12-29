import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useSplitter, type SplitterOptions } from "../logic/splitter";

export interface SplitterProps extends SplitterOptions, Classes {
  /** What the line changes: "Width of the files". */
  readonly label: string;
  readonly children: readonly [first: ReactNode, second: ReactNode];
}

/** Two panes and the line between them. Drag it, move it with the arrow keys, or double-click to put it back. */
export function Splitter({ label, children, className, style, ...options }: SplitterProps) {
  const { rootProps, lineProps } = useSplitter(options);
  const row = (options.direction ?? "row") === "row";
  const first = (options.fixed ?? "start") === "start";
  const fixed = baseStyle({ display: "flex", flexDirection: "column", shrink: 0, grow: 0, basis: "var(--split)", minW: 0, minH: 0, overflow: "hidden" });
  const rest = baseStyle({ display: "flex", flexDirection: "column", flex: 1, minW: 0, minH: 0, overflow: "hidden" });
  return (
    <div {...rootProps} {...baseStyle({ display: "flex", flexDirection: row ? "row" : "column", minW: 0, minH: 0, w: "100%", h: "100%" }, { className, style: { "--split": `${options.size}px`, ...style } as object })}>
      <div {...(first ? fixed : rest)}>{children[0]}</div>
      <div
        {...lineProps}
        aria-label={label}
        {...baseStyle(
          {
            position: "relative", shrink: 0, z: 1, bg: { default: "line-strong", hover: "thread", focus: "thread", press: "thread" }, outline: "none", touchAction: "none", userSelect: "none", transition: "background-color", duration: "fast",
            // The line is thin, the place to take hold of it is not.
            "::before": { content: '""', position: "absolute" },
            "::after": { content: '""', position: "absolute", bg: { default: "transparent", hover: "thread", focus: "thread", press: "thread" }, transition: "background-color", duration: "fast" },
          },
          row
            ? { w: "$width-hairline", cursor: "col-resize", "::before": { insetY: 0, insetX: { default: -4, touch: -14 } }, "::after": { insetY: 0, insetX: -1 } }
            : { h: "$width-hairline", cursor: "row-resize", "::before": { insetX: 0, insetY: { default: -4, touch: -14 } }, "::after": { insetX: 0, insetY: -1 } },
        )}
      />
      <div {...(first ? rest : fixed)}>{children[1]}</div>
    </div>
  );
}
