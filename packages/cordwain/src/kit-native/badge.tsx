import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { View, Text } from "#platform";
import type { ReactNode } from "react";

const tones = {
  neutral: baseStyle({color:"ink-secondary", bg:"control"}),
  accent: baseStyle({color:"accent-ink", bg:"accent-ink"}),
  success: baseStyle({color:"success", bg:"success"}),
  warning: baseStyle({color:"warning", bg:"warning"}),
  danger: baseStyle({color:"danger", bg:"danger"}),
};
const ink = baseStyle({bg:"transparent",text:"caption",fontWeight:600,shrink:1});
const shade = baseStyle({position:"absolute",inset:0,opacity:0.1});
const face = baseStyle({alignSelf:"flex-start",flexDirection:"row",alignItems:"center",justifyContent:"center",gap:4,maxW:"100%",minH:22,px:7,py:1,r:"xs",bg:"overlay",border:"edge line",overflow:"hidden"});
const pill = baseStyle({minW:20,minH:20,px:5,r:"full"});
const neutral = baseStyle({bg:"control"});
export interface BadgeProps {
  readonly tone?: keyof typeof tones;
  readonly icon?: ReactNode;
  readonly children?: ReactNode;
  readonly count?: number;
  readonly countOf?: string;
  readonly style?: StyleInput;
}
export function Badge({tone="neutral",icon,children,count,countOf,style}:BadgeProps) {
  const env = useKit();
  if (count !== undefined && count <= 0) return null;
  const name = count !== undefined ? String(count) + (countOf ? " " + countOf : "") : typeof children === "string" ? children : undefined;
  return <View accessible accessibilityLabel={name} style={[paint(env,0,face,tone==="neutral" && neutral,count!==undefined && pill),style]}>
    {tone !== "neutral" && <View style={paint(env,0,tones[tone],shade)}/>}
    {count === undefined && icon}
    <Text style={paint(env,0,tones[tone],ink)}>{count === undefined ? children : count > 99 ? "99+" : count}</Text>
  </View>;
}
