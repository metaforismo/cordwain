import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { Loop, View } from "#platform";
import { useVisible } from "./visibility";
import { Icon } from "./icons";
import { Text } from "./text";
import { colorOf } from "./kit";

const states = {
  passed: { word:"Passed", path:"M3.5 8.5l3 3 6-7", tone:baseStyle({color:"success"}) },
  failed: { word:"Failed", path:"M4.5 4.5l7 7M11.5 4.5l-7 7", tone:baseStyle({color:"danger"}) },
  warning: { word:"Warning", path:"M8 3l5.4 9.6H2.6zM8 6.8v2.4M8 11v.05", tone:baseStyle({color:"warning"}) },
  skipped: { word:"Skipped", path:"M4 8h8", tone:baseStyle({color:"ink-tertiary"}) },
  running: { word:"Running", path:"M13 8a5 5 0 1 1-5-5", tone:baseStyle({color:"thread"}) },
  unknown: { word:"Not measured", path:"M8 3a5 5 0 1 1 0 10A5 5 0 0 1 8 3z", tone:baseStyle({color:"ink-tertiary"}) },
};
export type Status = keyof typeof states;
export interface StatusDotProps {
  readonly status: Status;
  readonly label?: string;
  readonly showLabel?: boolean;
  readonly style?: StyleInput;
}
const row = baseStyle({flexDirection:"row",alignItems:"center",gap:6});
export function StatusDot({status,label,showLabel,style}:StatusDotProps) {
  const env = useKit();
  const { visible, onLayout } = useVisible(env.width, env.height);
  const { word, path, tone } = states[status];
  const mark = <Icon size={14} path={path} color={colorOf(env,tone)}/>;
  return <View accessible role="status" accessibilityLabel={label ?? word} accessibilityState={{busy:status==="running"}}
    onLayout={onLayout} style={[paint(env,0,row),style]}>
    {status==="running" && visible && !env.reducedMotion ? <Loop kind="spin">{mark}</Loop> : mark}
    {showLabel && <Text>{label ?? word}</Text>}
  </View>;
}
