import type { CSSProperties } from "react";
import type { defaultConfig, ScaleName } from "./config";
import type { Classes } from "./helpers";
import type { PSEUDO_ELEMENTS } from "./atoms";
import type { RAW } from "./properties";
import type { Nothing } from "./resolve";

/**
 * Names your own tokens:
 * `declare module "cordwain" { interface Register { config: typeof config } }`
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Register {}

type Active = Register extends { config: infer C } ? C : typeof defaultConfig;
type Names<S extends string> = S extends keyof Active ? Extract<keyof Active[S], string> : never;
export type Token<S extends ScaleName | "text" | "keyframes" | "screens"> = Names<S>;

type Global = "inherit" | "initial" | "unset" | "revert";
type Fn = `${"var" | "calc" | "min" | "max" | "clamp" | "env" | "fit-content"}(${string}`;
type Unit = "px" | "%" | "em" | "rem" | "ch" | "lh" | "vw" | "vh" | "dvw" | "dvh" | "svh" | "lvh" | "cqw" | "cqi" | "cqh" | "fr";

export type Color =
  | Token<"color">
  | `${Token<"color">}/${number}`
  | "transparent" | "currentColor" | Global
  | `#${string}` | Reference
  | `${"rgb" | "rgba" | "hsl" | "oklch" | "oklab" | "color-mix" | "color" | "light-dark" | "var"}(${string}`;
/** Any token by its full name: `$accent`, `$space-sm`. */
type Reference = `$${string}`;
type Lengths = Reference | number | `${number}${Unit}` | Fn | Global | 0;
type Length<S extends ScaleName = never> = Lengths | "auto" | Token<S> | `-${Token<S>}`;
type Size = Length<"control"> | "none" | "min-content" | "max-content" | "fit-content" | "stretch";
type Border = 0 | "none" | Color | `${string} ${string}`;
type Scaled<S extends ScaleName, Other extends string = never> = Token<S> | Other | Global | (string & { readonly raw?: never });

/** The names that can go inside a value. A wider screen beats a narrower one, and the list below goes from weak to strong. */
export type ConditionName =
  | "rtl" | "light" | "dark"
  | Token<"screens"> | `@${Token<"screens">}` | `>=${number}` | `<${number}` | `@>=${number}` | `@<${number}`
  | "portrait" | "landscape" | "contrast" | "forcedColors" | `supports(${string})`
  | "touch" | "groupHover" | `groupHover/${string}` | `groupFocus/${string}` | "peerHover" | `peerHover/${string}` | "peerFocus" | "peerChecked" | `peerChecked/${string}`
  | "hover" | "within" | "focus" | "open" | "selected" | "checked" | "press" | "invalid" | "disabled"
  | "enter" | "reduced" | "print"
  | "web" | "native" | "ios" | "android";

/** One value, or one for each condition. Without `default`, the conditions are added to what the property already had. */
export type Conditional<V> = V | Nothing | ({ readonly [K in ConditionName]?: Conditional<V> } & { readonly default?: V | Nothing });

type Spacing = "p" | "px" | "py" | "ps" | "pe" | "pt" | "pb" | "m" | "mx" | "my" | "ms" | "me" | "mt" | "mb" | "gap" | "gapX" | "gapY"
  | "inset" | "insetX" | "insetY" | "start" | "end" | "top" | "bottom" | "left" | "right"
  | "scrollMarginBlock" | "scrollMarginInline" | "scrollPaddingBlock" | "scrollPaddingInline" | "borderSpacing";
type Sizing = "w" | "h" | "size" | "minW" | "maxW" | "minH" | "maxH";
type Colors = "bg" | "color" | "fill" | "stroke" | "caretColor" | "accentColor";
type Borders = "border" | "borderX" | "borderY" | "borderT" | "borderB" | "borderS" | "borderE" | "outline";
type Numbers = "opacity" | "order" | "grow" | "shrink" | "scale" | "aspectRatio" | "tabSize" | "strokeWidth" | "strokeDashoffset" | "orphans" | "widows";

interface Values
  extends Record<Spacing, Length<"space">>,
    Record<Sizing, Size>,
    Record<Colors, Color>,
    Record<Borders, Border>,
    Record<Numbers, number | `${number}` | `${number} / ${number}` | `${number} ${number}` | Fn | Global | "auto"> {
  r: Length<"radius"> | `${string} ${string}`;
  basis: Size | "content";
  flex: number | "auto" | "none";
  fontSize: Length;
  /** A number is pixels, as everywhere. A text without a unit is a factor. */
  lineHeight: Length | "normal" | `${number}`;
  letterSpacing: Length | "normal";
  textIndent: Length;
  outlineOffset: Length;
  translate: Length | `${string} ${string}`;
  fontWeight: number | "bold" | "normal" | Global | `var(${string}`;
  fw: number | "bold" | "normal" | Global | `var(${string}`;
  text: Token<"text">;
  font: Scaled<"font">;
  shadow: Scaled<"shadow", "none">;
  z: number | Token<"z"> | "auto";
  overflow: "visible" | "hidden" | "clip" | "auto" | "scroll";
  overflowX: "visible" | "hidden" | "clip" | "auto" | "scroll";
  overflowY: "visible" | "hidden" | "clip" | "auto" | "scroll";
  alignItems: NonNullable<CSSProperties["alignItems"]>;
  justifyItems: NonNullable<CSSProperties["justifyItems"]>;
  placeItems: "center" | "start" | "end" | "stretch";
  placeContent: "center" | "start" | "end" | "stretch" | "space-between" | "space-around" | "space-evenly";
  truncate: true;
  container: true;
  containerType: "size" | "inline-size" | "normal";
  textOverflow: "clip" | "ellipsis";
  textWrap: "auto" | "balance" | "pretty" | "stable";
  whiteSpace: NonNullable<CSSProperties["whiteSpace"]>;
  columns: number | string;
  rows: number | string;
  transition: string;
  duration: Scaled<"dur">;
  delay: Scaled<"dur">;
  ease: Scaled<"ease">;
  animation: Token<"keyframes"> | `${Token<"keyframes">} ${string}` | "none" | (string & { readonly raw?: never });
  content: string | number;
  userSelect: NonNullable<CSSProperties["userSelect"]>;
}

interface Strict {
  display: "none" | "contents" | "block" | "inline" | "inline-block" | "flex" | "inline-flex" | "grid" | "inline-grid" | "flow-root" | "list-item"
    | "table" | "table-row" | "table-cell" | "revert" | "inherit";
  position: "static" | "relative" | "absolute" | "fixed" | "sticky";
  flexDirection: "row" | "column" | "row-reverse" | "column-reverse";
  flexWrap: "nowrap" | "wrap" | "wrap-reverse";
}

type Raw = Strict & { [K in Exclude<(typeof RAW)[number], keyof Strict>]: K extends keyof CSSProperties ? NonNullable<CSSProperties[K]> : string };

type Flat = { readonly [K in keyof (Values & Raw)]?: Conditional<(Values & Raw)[K]> } & {
  readonly [variable: `--${string}`]: Conditional<string | number>;
};

export type StyleObject = Flat & { readonly [K in (typeof PSEUDO_ELEMENTS)[number]]?: Flat };

/** What `style` takes: objects written in place, other compiled styles, or nothing. Later ones win. */
export type StyleInput = StyleObject | Classes | Nothing;
