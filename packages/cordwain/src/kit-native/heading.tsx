import type { ReactNode } from "react";
import { Text, type TextPreset, type TextProps } from "./text";

const PRESET: readonly TextPreset[] = ["headline", "title", "strong", "label", "label", "label"];

export interface HeadingProps extends TextProps {
  /** Which heading it is on the screen. Default 2. */
  readonly level?: 1 | 2 | 3 | 4 | 5 | 6;
}

/** A title of a part of the screen. A screen reader can go from one to the next. */
export function Heading({ level = 2, text, ...rest }: HeadingProps): ReactNode {
  return <Text role="heading" accessibilityRole="header" text={text ?? PRESET[level - 1] ?? "label"} {...rest} />;
}
