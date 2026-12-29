import type { ReactNode } from "react";
import { baseStyle } from "../style";
import type { Placement } from "../logic/position";
import { useTooltip } from "../logic/tooltip";
import { ariaKeys, Kbd } from "./kbd";
import { panel } from "./look";

export interface TooltipProps {
  /** One line. */
  readonly text: ReactNode;
  readonly shortcut?: string | undefined;
  readonly placement?: Placement;
  /** The text is the control's own name, so it is not read a second time. */
  readonly isLabel?: boolean;
  /** Draws the control with what it is given. */
  readonly children: (props: object) => ReactNode;
}

/** A few words about a control, for whoever stops at it with the mouse or the keyboard. */
export function Tooltip({ text, shortcut, placement, isLabel = false, children }: TooltipProps) {
  const tip = useTooltip({ ...(placement && { placement }) });
  return (
    <>
      {children({ ...tip.anchorProps, "aria-describedby": tip.open && !isLabel ? tip.id : undefined, "aria-keyshortcuts": shortcut && ariaKeys(shortcut) })}
      {tip.mounted && (
        <div {...tip.panelProps} aria-hidden={isLabel || undefined} {...baseStyle(panel, { display: { default: "none", open: "flex" }, alignItems: "center", gap: 8, px: 9, py: 5, r: "sm", bg: "ink", color: "base", border: "1px transparent", text: "caption", maxW: 280, pointerEvents: "none" })}>
          {text}
          {shortcut && <Kbd keys={shortcut} plain {...baseStyle({ color: "inherit", opacity: 0.72 })} />}
        </div>
      )}
    </>
  );
}
