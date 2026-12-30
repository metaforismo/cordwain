import { isValidElement, type ReactNode } from "react";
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

export function IconButton({ label, shortcut, children, variant = "quiet", size = "md", style, ...rest }: IconButtonProps) {
  const env = useKit();
  const square = paint(env, 0, squares[size]);
  const icon = isValidElement<{ size?: number }>(children) && typeof children.props.size === "number" ? children.props.size : 16;
  const width = Math.max(Number(square.width), icon * Math.min(2, env.fontScale) + 22);
  const minHeight = Math.max(width, (size === "sm" ? 36 : Number(square.width)) * Math.max(1, env.fontScale));
  return <Button accessibilityHint={shortcut} {...rest} aria-label={label} variant={variant} size={size} children={children} style={[square, { width, minHeight }, style]} />;
}
