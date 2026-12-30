import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { View } from "#platform";
import type { ReactNode } from "react";
import { Text } from "./text";
import { Heading } from "./heading";
import { Anchor } from "./link";
import type { HostProps } from "./host";

export interface CardProps extends Omit<HostProps,"style"> {
  readonly title?: ReactNode;
  readonly level?: 2 | 3 | 4 | 5;
  readonly description?: ReactNode;
  readonly aside?: ReactNode;
  readonly media?: ReactNode;
  readonly footer?: ReactNode;
  readonly href?: string;
  readonly selected?: boolean;
  readonly sunk?: boolean;
  readonly style?: StyleInput;
}
const face = baseStyle({flexDirection:"column",alignItems:"stretch",minW:0,r:"lg",bg:"raised",border:"edge line"});
const inset = baseStyle({bg:"well"});
const linked = baseStyle({minW:44,minH:44,border:"edge line-strong",shadow:"lip"});
const seam = baseStyle({position:"absolute",inset:4,r:10,border:"1.5px dashed thread"});
const picture = baseStyle({overflow:"hidden",r:"14px 14px 0 0",borderB:"line"});
const header = baseStyle({flexDirection:"row",alignItems:"flex-start",gap:12,px:20,pt:18});
const bottom = baseStyle({pb:18});
const titles = baseStyle({grow:1,shrink:1,minW:0,gap:3});
const body = baseStyle({grow:1,minW:0,px:20,py:16});
const foot = baseStyle({flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:8,px:20,py:14,borderT:"line"});
const space = baseStyle({mt:16});
const words = (node: ReactNode) => typeof node === "string" || typeof node === "number" ? <Text>{node}</Text> : node;
export function Card({title,level=3,description,aside,media,footer,children,href,selected,sunk,style,...rest}:CardProps) {
  const env = useKit();
  const content = <>
    {media != null && <View style={paint(env,0,picture)}>{words(media)}</View>}
    {(title != null || description != null || aside != null) && <View style={paint(env,0,header,!children && !footer && bottom)}>
      <View style={paint(env,0,titles)}>
        {title != null && <Heading level={level} text="title">{title}</Heading>}
        {description != null && <Text tone="secondary">{description}</Text>}
      </View>
      {words(aside)}
    </View>}
    {children != null && <View style={paint(env,0,body)}>{words(children)}</View>}
    {footer != null && <View style={paint(env,0,foot,!children && space)}>{words(footer)}</View>}
    {selected && <View pointerEvents="none" style={paint(env,0,seam)}/>}
  </>;
  const state = {...rest.accessibilityState,selected};
  if (href !== undefined) return <Anchor accessibilityLabel={typeof title==="string" ? title : undefined} {...rest}
    accessibilityState={state} href={href} style={[paint(env,0,face,linked),style]}>{content}</Anchor>;
  return <View {...rest} accessibilityState={state} style={[paint(env,0,face,sunk && inset),style]}>{content}</View>;
}
