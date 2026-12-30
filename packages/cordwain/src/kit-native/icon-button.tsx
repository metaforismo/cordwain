import type { ReactNode } from "react";
import { baseStyle } from "../style";
import { Button, type ButtonProps } from "./button";
import { paint, useKit } from "./kit";

export interface IconButtonProps extends Omit<ButtonProps, "children" | "icon" | "iconEnd"> {
  /** The spoken name of the action. */
  readonly label: string;
  /** A keyboard shortcut to announce. */
  readonly shortcut?: string;
  /** The sign on the button. */
  readonly children: ReactNode;
}

const squares = {
  sm: baseStyle({ w: 44, px: 0 }),
  md: baseStyle({ w: 44, px: 0 }),
  lg: baseStyle({ w: 50, px: 0 }),
};

export function IconButton({ label, shortcut, variant = "quiet", size = "md", style, ...rest }: IconButtonProps) {
  const square = paint(useKit(), 0, squares[size]);
  return <Button accessibilityHint={shortcut} {...rest} aria-label={label} variant={variant} size={size} style={style ? [square, style] : square} />;
}
