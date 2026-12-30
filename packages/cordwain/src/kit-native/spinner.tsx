import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { Loop, View } from "#platform";
import { useVisible } from "./visibility";
import { useEffect, useState } from "react";
import { SpinnerIcon } from "./icons";
import { colorOf } from "./kit";

export interface SpinnerProps {
  readonly label?: string;
  readonly size?: number;
  readonly late?: boolean;
  readonly style?: StyleInput;
}
const ink = baseStyle({color: "ink-secondary"});
const compact = baseStyle({alignSelf: "flex-start"});
export function Spinner({ label = "Loading", size = 20, late, style }: SpinnerProps) {
  const env = useKit();
  const { visible, onLayout } = useVisible(env.width, env.height);
  const [ready, show] = useState(!late);
  useEffect(() => {
    if (!late) return;
    const timer = setTimeout(() => show(true), 400);
    return () => clearTimeout(timer);
  }, [late]);
  const icon = <SpinnerIcon size={size} color={colorOf(env, ink)} />;
  return <View role="status" accessible accessibilityLabel={label} accessibilityState={{busy:true}}
    onLayout={onLayout} style={[paint(env, 0, compact), style]}>
    {(!late || ready) && (visible && !env.reducedMotion ? <Loop kind="spin">{icon}</Loop> : icon)}
  </View>;
}
