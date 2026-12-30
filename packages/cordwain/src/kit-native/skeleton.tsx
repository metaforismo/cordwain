import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { Loop, View } from "#platform";
import { useVisible } from "./visibility";
import { useMemo } from "react";

export interface SkeletonProps {
  readonly lines?: number;
  readonly w?: number | `${number}%`;
  readonly h?: number;
  readonly round?: boolean;
  readonly style?: StyleInput;
}
const block = baseStyle({ bg: "control", r: "sm", maxW: "100%", shrink: 0 });
const circle = baseStyle({ r: "full" });
const row = baseStyle({ minH: 24, justifyContent: "center" });
const line = baseStyle({ bg: "control", h: 10, r: "xs" });
const widths = [baseStyle({w:"100%"}), baseStyle({w:"94%"}), baseStyle({w:"98%"})];
const short = baseStyle({w:"62%"});

export function Skeleton({ lines, w = "100%", h = 16, round, style }: SkeletonProps) {
  const env = useKit();
  const { visible, onLayout } = useVisible(env.width, env.height);
  const width = useMemo(() => ({width:w}), [w]);
  const height = useMemo(() => ({height:h}), [h]);
  const content = lines === undefined ? <View style={[paint(env, 0, block, round && circle), height]}/> :
    Array.from({length:lines}, (_, i) => <View key={i} style={paint(env, 0, row)}>
      <View style={paint(env, 0, line, lines > 1 && i === lines-1 ? short : widths[i%3]!)} />
    </View>);
  return <View role="status" accessible accessibilityLabel="Loading" accessibilityState={{busy:true}}
    onLayout={onLayout} style={[width, style]}>
    {visible && !env.reducedMotion ? <Loop kind="pulse">{content}</Loop> : content}
  </View>;
}
