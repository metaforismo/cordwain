import { baseStyle } from "../style";
import { paint, useKit } from "./kit";
import type { StyleInput } from "./host";
import { useMemo, useState } from "react";
import { View, Image, Text } from "#platform";

export interface AvatarProps {
  readonly name: string;
  readonly src?: string;
  readonly size?: 20 | 24 | 32 | 40;
  readonly kind?: "person" | "agent";
  readonly present?: boolean;
  readonly style?: StyleInput;
}
export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const first = [...words[0]!][0] ?? "?";
  return (first + (words.length > 1 ? [...words.at(-1)!][0] : "")).toLocaleUpperCase();
}
const frame = baseStyle({alignSelf:"flex-start",alignItems:"center",justifyContent:"center",bg:"overlay"});
const letters = baseStyle({color:"accent-ink",fontWeight:600});
const wash = baseStyle({position:"absolute",inset:0,bg:"accent-ink",opacity:0.15});
const dot = baseStyle({position:"absolute",bottom:-1,end:-1,size:9,r:"full",bg:"success",outline:"2px overlay"});

export function Avatar({ name, src, size=24, kind="person", present, style }: AvatarProps) {
  const env = useKit();
  const [broken, fail] = useState<string>();
  const side = size * Math.max(1, env.fontScale);
  const radius = useMemo(() => ({borderRadius:side / (kind==="person" ? 2 : 4)}), [kind,side]);
  const dimensions = useMemo(() => ({minWidth:side,minHeight:side}), [side]);
  const font = useMemo(() => ({fontSize:size===20 ? 11 : size*0.4}), [size]);
  return <View accessible role="img" accessibilityLabel={present ? name+", here now" : name}
    style={[paint(env,0,frame),dimensions,radius,style]}>
    <View style={[paint(env,0,wash),radius]}/>
    {src && src !== broken ? <Image source={{uri:src}} resizeMode="cover" style={[dimensions,radius]} onError={()=>fail(src)}/> :
      <Text style={[paint(env,0,letters),font]}>{initials(size===20 ? name.trim().split(/\s/)[0]! : name)}</Text>}
    {present && <View style={paint(env,0,dot)}/>}
  </View>;
}
