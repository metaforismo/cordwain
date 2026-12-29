import type { ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { useHoverCard, type HoverCardOptions } from "../logic/hover-card";
import { panel } from "./look";

export interface HoverCardProps extends HoverCardOptions, Classes {
  /** Draws the link with what it is given. */
  readonly trigger: (props: object) => ReactNode;
  readonly children: ReactNode;
}

/** A closer look at what a link leads to. Never the only way to something: a finger cannot hover. */
export function HoverCard({ trigger, children, className, style, ...options }: HoverCardProps) {
  const card = useHoverCard(options);
  return (
    <>
      {trigger(card.anchorProps)}
      {card.mounted && <div {...card.panelProps} {...baseStyle(panel, { w: 300, p: 16, r: "lg", userSelect: "text", cursor: "auto" }, { className, style })}>{children}</div>}
    </>
  );
}
