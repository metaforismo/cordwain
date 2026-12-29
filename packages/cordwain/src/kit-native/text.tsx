import { createContext, useContext, useEffect, type ReactNode } from "react";
import { baseStyle } from "../style";
import { Text as HostText } from "#platform";
import type { Compiled } from "./box";
import { describe } from "./describe";
import type { StyleInput, TextHostProps } from "./host";
import { paint, useKit } from "./kit";

const PRESETS = {
  caption: baseStyle({ text: "caption" }),
  label: baseStyle({ text: "label" }),
  body: baseStyle({ text: "body" }),
  strong: baseStyle({ text: "strong" }),
  reading: baseStyle({ text: "reading" }),
  title: baseStyle({ text: "title", font: "display" }),
  headline: baseStyle({ text: "headline", font: "display" }),
  figure: baseStyle({ text: "figure", font: "display", fontVariantNumeric: "tabular-nums" }),
  input: baseStyle({ text: "input" }),
};
const TONES = {
  ink: baseStyle({ color: "ink" }),
  secondary: baseStyle({ color: "ink-secondary" }),
  tertiary: baseStyle({ color: "ink-tertiary" }),
  accent: baseStyle({ color: "accent-ink" }),
  danger: baseStyle({ color: "danger" }),
  success: baseStyle({ color: "success" }),
  warning: baseStyle({ color: "warning" }),
};
const ALIGN = { start: baseStyle({ textAlign: "start" }), center: baseStyle({ textAlign: "center" }), end: baseStyle({ textAlign: "end" }) };

export type TextPreset = keyof typeof PRESETS;
export type Tone = keyof typeof TONES;

/** True inside a text, where what is not said is taken over from the text around. */
export const InText = createContext(false);

export interface TextProps extends Omit<TextHostProps, "numberOfLines" | "children">, Compiled {
  /** One of the text styles of the theme. Default `body`, and inside another text the one around it. */
  readonly text?: TextPreset;
  /** Which ink. Default `ink`, and inside another text the one around it. */
  readonly tone?: Tone;
  /** At most so many lines, then an ellipsis. */
  readonly lines?: number;
  readonly align?: keyof typeof ALIGN;
  readonly children?: ReactNode;
}

/** Words, in a text style of the theme. They follow the reader's text size. */
export function Text({ text, tone, lines, align, style, id, children, __cw, __slots, __motion, ...rest }: TextProps): ReactNode {
  const env = useKit();
  const inside = useContext(InText);
  const look: StyleInput = paint(env, 0, text ? PRESETS[text] : !inside && PRESETS.body, tone ? TONES[tone] : !inside && TONES.ink, align ? ALIGN[align] : !inside && ALIGN.start);
  const words = typeof children === "string" ? children : undefined;
  useEffect(() => describe(id, words), [id, words]);
  return (
    <HostText {...rest} id={id} numberOfLines={lines !== undefined && lines > 0 ? Math.floor(lines) : undefined} ellipsizeMode={lines ? "tail" : undefined} style={[look, style]}>
      <InText.Provider value>{children}</InText.Provider>
    </HostText>
  );
}
