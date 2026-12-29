import type { ReactNode } from "react";
import { Text } from "#platform";
import { paint, useKit } from "./kit";
import { unseen } from "./look";

/** Text only for screen readers. */
export function VisuallyHidden({ children }: { readonly children: ReactNode }): ReactNode {
  return <Text style={paint(useKit(), 0, unseen)}>{children}</Text>;
}
