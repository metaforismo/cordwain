import type { ReactNode } from "react";
import { baseStyle } from "../style";
import { mergeProps } from "../logic/dom";
import { Button, type ButtonProps } from "./button";
import { Tooltip } from "./tooltip";

export interface IconButtonProps extends Omit<ButtonProps, "children" | "icon" | "iconEnd"> {
  /** What it does. The name for screen readers, and the tooltip. */
  readonly label: string;
  /** Shown in the tooltip and told to screen readers: "Mod K". */
  readonly shortcut?: string;
  readonly children: ReactNode;
  /** Off where the label is already on screen. */
  readonly tooltip?: boolean;
}

const SQUARE = { sm: baseStyle({ w: "sm", px: 0 }), md: baseStyle({ w: "md", px: 0 }), lg: baseStyle({ w: "lg", px: 0 }) };

/** A button that is only a sign. Its name is always there for whoever cannot see it. */
export function IconButton({ label, shortcut, children, tooltip = true, variant = "quiet", size = "md", className, style, ...rest }: IconButtonProps) {
  const button = (props: object) => (
    <Button aria-label={label} variant={variant} size={size} {...mergeProps(props, rest)} {...baseStyle(SQUARE[size], { className, style })}>
      {children}
    </Button>
  );
  if (!tooltip) return button({});
  return <Tooltip text={label} shortcut={shortcut} isLabel>{button}</Tooltip>;
}
