import { useContext, type ReactNode } from "react";
import { View } from "#platform";
import { baseStyle } from "../style";
import { RevealRow } from "./dialog";
import { IconButton } from "./icon-button";
import { CheckIcon, CrossIcon, SearchIcon } from "./icons";
import { Input, type InputProps } from "./input";
import { colorOf, paint, useKit } from "./kit";
import { grows } from "./look";
import { Pressable } from "./pressable";
import { Text } from "./text";

const row = baseStyle({ flexDirection: "row", alignItems: "center", gap: 12, px: 16, py: 4 });
const pressedRow = baseStyle({ bg: "control" });
const accent = baseStyle({ color: "accent-ink" });
const rule = baseStyle({ position: "absolute", bottom: 0, end: 0, bg: "line" });
const heading = baseStyle({ bg: "overlay", px: 16, pt: 16, pb: 6, fw: 500, fontSize: 13 });

export function Group({ children }: { children: string }) {
  return <Text text="caption" tone="secondary" style={paint(useKit(), 0, heading)}>{children}</Text>;
}

export function Choice({ label, hint, icon, selected, disabled, divider, choose }: {
  label: string; hint?: string | undefined; icon?: ReactNode; disabled?: boolean | undefined;
  selected: boolean; divider: boolean; choose: () => void;
}) {
  const env = useKit();
  const reveal = useContext(RevealRow);
  return <Pressable role="option" accessibilityLabel={label} accessibilityHint={hint} disabled={disabled}
    accessibilityState={{ selected, disabled: !!disabled }} onClick={choose}
    onLayout={selected ? e => reveal?.(e.nativeEvent.layout.y) : undefined}
    style={({ pressed }) => [paint(env, 0, row, pressed && pressedRow), { minHeight: hint ? 48 : 44 }]}>
    {icon != null && <View style={{ width: 24, alignItems: "center" }}>{icon}</View>}
    <View style={paint(env, 0, grows)}>
      <Text tone={disabled ? "tertiary" : "ink"} style={{ fontWeight: selected ? "500" : "400" }}>{label}</Text>
      {hint && <Text text="caption" tone="secondary">{hint}</Text>}
    </View>
    {selected && <CheckIcon color={colorOf(env, accent)} />}
    {divider && <View style={[paint(env, 0, rule), { height: 0.5, start: icon == null ? 16 : 52 }]} />}
  </Pressable>;
}

export function Search(props: InputProps) {
  const env = useKit();
  return <View style={paint(env, 0, row)}>
    <SearchIcon />
    <View style={paint(env, 0, grows)}><Input {...props} /></View>
    {!!props.value && <IconButton label="Clear search" onClick={() => props.onChange("")}><CrossIcon /></IconButton>}
  </View>;
}

export function Empty({ query, children }: { query: string; children?: ReactNode }) {
  return <>
    <Text align="center" tone="secondary">{query ? "Nothing found for “" + query + "”" : "Nothing found."}</Text>
    {typeof children === "string" ? <Text align="center">{children}</Text> : children}
  </>;
}
