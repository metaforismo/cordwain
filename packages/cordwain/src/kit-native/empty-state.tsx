import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { View } from "#platform";
import { Text } from "./text";
import { Heading } from "./heading";
import { Ink } from "./icons";
import { colorOf } from "./kit";
import type { ReactNode } from "react";

export interface EmptyStateProps {
  readonly title: string;
  readonly children?: ReactNode;
  readonly icon?: ReactNode;
  readonly action?: ReactNode;
  readonly style?: StyleInput;
}
const stack = baseStyle({alignItems:"center",justifyContent:"center",gap:6,p:24});
const symbol = baseStyle({mb:4});
const faint = baseStyle({color:"ink-tertiary"});
const copy = baseStyle({maxW:320});
const tail = baseStyle({mt:8});
export function EmptyState({title,children,icon,action,style}:EmptyStateProps) {
  const env = useKit();
  return <View style={[paint(env,0,stack),style]}>
    {icon && <View style={paint(env,0,symbol)}><Ink.Provider value={colorOf(env,faint)}>{icon}</Ink.Provider></View>}
    <Heading align="center" text="strong">{title}</Heading>
    {children != null && <View style={paint(env,0,copy)}>{typeof children==="string" || typeof children==="number" ?
      <Text align="center" tone="secondary">{children}</Text> : children}</View>}
    {action && <View style={paint(env,0,tail)}>{action}</View>}
  </View>;
}
