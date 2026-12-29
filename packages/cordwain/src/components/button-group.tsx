import { Children, isValidElement, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { Joined } from "./button";

export interface ButtonGroupProps extends Classes {
  /** What the buttons are for together. */
  readonly label: string;
  /** `Button` and `IconButton`, and menus that draw one. */
  readonly children: ReactNode;
}

/** Buttons that belong so closely together that they share their edges: an action and the menu with its variations. */
export function ButtonGroup({ label, children, className, style }: ButtonGroupProps) {
  const parts = Children.toArray(children).filter(isValidElement);
  return (
    <div role="group" aria-label={label} {...baseStyle({ display: "inline-flex", maxW: "100%", isolation: "isolate" }, { className, style })}>
      {parts.map((child, i) => <Joined key={child.key} value={parts.length === 1 ? null : i === 0 ? "start" : i === parts.length - 1 ? "end" : "middle"}>{child}</Joined>)}
    </div>
  );
}
