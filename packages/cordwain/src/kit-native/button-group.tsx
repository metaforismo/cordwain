import { Children, isValidElement, type ReactNode } from "react";
import { View } from "#platform";
import { baseStyle } from "../style";
import { Joined } from "./button";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";

export interface ButtonGroupProps {
  /** The shared purpose of the actions. */
  readonly label: string;
  /** Buttons that share edges. */
  readonly children: ReactNode;
  /** Native overrides for the row. */
  readonly style?: StyleInput;
}
const row = baseStyle({ flexDirection: "row", maxW: "100%" });

export function ButtonGroup({ label, children, style }: ButtonGroupProps) {
  const members = Children.toArray(children).filter(isValidElement);
  const look = paint(useKit(), 0, row);
  return <View role="group" aria-label={label} style={style ? [look, style] : look}>
    {members.map((child, i) => <Joined.Provider key={child.key} value={members.length === 1 ? null : i === 0 ? "start" : i === members.length - 1 ? "end" : "middle"}>{child}</Joined.Provider>)}
  </View>;
}
