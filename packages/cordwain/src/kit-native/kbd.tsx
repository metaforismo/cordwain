import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { View, Text } from "#platform";
import { Fragment } from "react";

export interface KbdProps {
  readonly keys: string;
  readonly plain?: boolean;
  readonly style?: StyleInput;
}
type Signs = Record<string, [string,string]>;
const signs: Signs = {
  Enter:["↵","Enter"], Escape:["Esc","Escape"], Backspace:["⌫","Delete"], Tab:["Tab","Tab"],
  ArrowUp:["↑","Up arrow"], ArrowDown:["↓","Down arrow"], ArrowLeft:["←","Left arrow"], ArrowRight:["→","Right arrow"],
};
const apple: Signs = { ...signs,Mod:["⌘","Command"],Ctrl:["⌃","Control"],Alt:["⌥","Option"],Shift:["⇧","Shift"] };
const other: Signs = { ...signs,Mod:["Ctrl","Control"],Ctrl:["Ctrl","Control"] };
const row = baseStyle({flexDirection:"row",alignItems:"center",gap:4,flexWrap:"wrap"});
const caption = baseStyle({text:"caption",color:"ink-tertiary"});
const cap = baseStyle({px:5,minW:20,textAlign:"center",py:1,r:"xs",border:"edge line-strong",bg:"overlay",shadow:"lip",color:"ink-secondary"});
export function Kbd({keys,plain,style}:KbdProps) {
  const env = useKit();
  if (env.touch) return null;
  const ios = env.platform === "ios";
  const names = ios ? apple : other;
  const steps = keys.split(/,\s*(?:then\s+)?/).map(s=>s.trim().split(/\s+/));
  const label = steps.map(keys=>keys.map(k=>names[k]?.[1] ?? k).join(" ")).join(", then ");
  return <View accessible accessibilityLabel={label} style={[paint(env,0,row),style]}>
    {steps.map((stroke,i)=><Fragment key={i}>
      {i>0 && <Text style={paint(env,0,caption)}>then</Text>}
      <Text style={paint(env,0,caption,!plain && cap)}>{stroke.map(k=>names[k]?.[0] ?? k).join(ios ? "" : "+")}</Text>
    </Fragment>)}
  </View>;
}
