import type { ReactNode } from "react";
import { baseStyle } from "../style";
import { View } from "#platform";
import type { StyleInput } from "./host";
import { paint, useKit } from "./kit";
import { line } from "./look";
import { Text } from "./text";

const rule = baseStyle({ grow: 1, h: 1, minW: 12, bg: "line-strong" });
const flat = baseStyle({ h: 1, alignSelf: "stretch", bg: "line-strong" });
const up = baseStyle({ alignSelf: "stretch", w: 1, minH: 16, my: 4, mx: 4, shrink: 0, bg: "line-strong" });
const worded = baseStyle({ gap: 12 });

export interface SeparatorProps {
  /** Between things that are side by side. */
  readonly upright?: boolean;
  /** A word in the line, such as "or". */
  readonly children?: ReactNode;
  readonly style?: StyleInput;
  readonly testID?: string;
}

/** A line between two groups. Space alone is often enough. */
export function Separator({ upright = false, children, style, testID }: SeparatorProps): ReactNode {
  const env = useKit();
  if (upright || children === undefined) {
    return <View testID={testID} accessible role="separator" style={[paint(env, 0, upright ? up : flat), style]} />;
  }
  return (
    <View testID={testID} style={[paint(env, 0, line, worded), style]}>
      <View style={paint(env, 0, rule)} />
      <Text text="caption" tone="tertiary">{children}</Text>
      <View style={paint(env, 0, rule)} />
    </View>
  );
}
