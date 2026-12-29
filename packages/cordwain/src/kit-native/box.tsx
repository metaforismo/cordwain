import type { ReactNode } from "react";
import { View } from "#platform";
import type { HostProps } from "./host";

/** What the compiler adds beside `style` and the host has no use for. */
export interface Compiled {
  readonly __cw?: unknown;
  readonly __slots?: unknown;
  readonly __motion?: unknown;
}
export type BoxProps = HostProps & Compiled;

/** A view. It takes what a view takes, and the styles you give it. */
export function Box({ __cw, __slots, __motion, ...rest }: BoxProps): ReactNode {
  return <View {...rest} />;
}
