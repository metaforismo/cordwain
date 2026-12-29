import type { ScaleName } from "./config";

/**
 * How a property reads its value.
 * color: a colour token or a colour. length: a number is pixels. number: a number stays bare. raw: CSS as written.
 */
export type Kind = "color" | "length" | "number" | "raw" | "content";

export interface Longhand {
  /** Names the property inside class names. Two styles fight over an element only when their keys match. */
  readonly key: string;
  readonly css: readonly string[];
  readonly kind: Kind;
  readonly scale?: ScaleName;
}

export type Special = "text" | "flex" | "border" | "animation" | "truncate" | "container" | "columns";

export interface Property {
  readonly longhands: readonly Longhand[];
  /** Inside one object the more specific property wins, whatever the order: p < px < ps. */
  readonly level: number;
  readonly special?: Special;
}

const table = new Map<string, Property>();
const longhands = new Map<string, Longhand>();

function longhand(key: string, css: string | readonly string[], kind: Kind, scale?: ScaleName): Longhand {
  const made: Longhand = { key, css: typeof css === "string" ? [css] : css, kind, ...(scale && { scale }) };
  longhands.set(key, made);
  table.set(key, { longhands: [made], level: 9 });
  return made;
}

function shorthand(name: string, level: number, keys: readonly string[], special?: Special): void {
  table.set(name, { longhands: keys.map((k) => longhands.get(k)!), level, ...(special && { special }) });
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

for (const [short, long] of [["p", "padding"], ["m", "margin"]] as const) {
  longhand(`${short}s`, `${long}-inline-start`, "length", "space");
  longhand(`${short}e`, `${long}-inline-end`, "length", "space");
  longhand(`${short}t`, `${long}-top`, "length", "space");
  longhand(`${short}b`, `${long}-bottom`, "length", "space");
  shorthand(`${short}x`, 1, [`${short}s`, `${short}e`]);
  shorthand(`${short}y`, 1, [`${short}t`, `${short}b`]);
  shorthand(short, 0, [`${short}t`, `${short}b`, `${short}s`, `${short}e`]);
}

longhand("start", "inset-inline-start", "length", "space");
longhand("end", "inset-inline-end", "length", "space");
for (const side of ["top", "bottom", "left", "right"]) longhand(side, side, "length", "space");
shorthand("insetX", 1, ["start", "end"]);
shorthand("insetY", 1, ["top", "bottom"]);
shorthand("inset", 0, ["top", "bottom", "start", "end"]);

longhand("w", "width", "length", "control");
longhand("h", "height", "length", "control");
longhand("minW", "min-width", "length", "control");
longhand("maxW", "max-width", "length", "control");
longhand("minH", "min-height", "length", "control");
longhand("maxH", "max-height", "length", "control");
shorthand("size", 0, ["w", "h"]);

longhand("gapX", "column-gap", "length", "space");
longhand("gapY", "row-gap", "length", "space");
shorthand("gap", 0, ["gapY", "gapX"]);

longhand("bg", "background-color", "color");
for (const name of ["color", "fill", "stroke", "caretColor", "accentColor"]) {
  longhand(name, kebab(name), "color");
}

longhand("borderT", "border-top", "raw");
longhand("borderB", "border-bottom", "raw");
longhand("borderS", "border-inline-start", "raw");
longhand("borderE", "border-inline-end", "raw");
for (const side of ["borderT", "borderB", "borderS", "borderE"]) shorthand(side, 2, [side], "border");
shorthand("borderX", 1, ["borderS", "borderE"], "border");
shorthand("borderY", 1, ["borderT", "borderB"], "border");
shorthand("border", 0, ["borderT", "borderB", "borderS", "borderE"], "border");
longhand("outline", "outline", "raw");
shorthand("outline", 0, ["outline"], "border");
longhand("outlineOffset", "outline-offset", "length");
longhand("r", "border-radius", "length", "radius");

longhand("overflowX", "overflow-x", "raw");
longhand("overflowY", "overflow-y", "raw");
shorthand("overflow", 0, ["overflowX", "overflowY"]);

longhand("grow", "flex-grow", "number");
longhand("shrink", "flex-shrink", "number");
longhand("basis", "flex-basis", "length");
shorthand("flex", 0, ["grow", "shrink", "basis"], "flex");

longhand("font", "font-family", "raw", "font");
longhand("fontSize", "font-size", "length");
longhand("lineHeight", "line-height", "length");
longhand("fontWeight", "font-weight", "number");
shorthand("fw", 9, ["fontWeight"]);
shorthand("text", 0, ["fontSize", "lineHeight", "fontWeight"], "text");
longhand("letterSpacing", "letter-spacing", "length");

longhand("textOverflow", "text-overflow", "raw");
longhand("whiteSpace", "white-space", "raw");
shorthand("truncate", -1, ["overflowX", "overflowY", "textOverflow", "whiteSpace"], "truncate");

longhand("containerType", "container-type", "raw");
shorthand("container", 0, ["containerType"], "container");

longhand("columns", "grid-template-columns", "raw");
shorthand("columns", 0, ["columns"], "columns");
// CSS has `place-items` for both at once.
longhand("alignItems", "align-items", "raw");
longhand("justifyItems", "justify-items", "raw");
shorthand("placeItems", 0, ["alignItems", "justifyItems"]);
longhand("rows", "grid-template-rows", "raw");
shorthand("rows", 0, ["rows"], "columns");

longhand("shadow", "box-shadow", "raw", "shadow");
longhand("z", "z-index", "number", "z");
longhand("transition", "transition-property", "raw");
longhand("duration", "transition-duration", "raw", "dur");
longhand("ease", "transition-timing-function", "raw", "ease");
longhand("delay", "transition-delay", "raw", "dur");
longhand("animation", "animation", "raw");
shorthand("animation", 0, ["animation"], "animation");
longhand("content", "content", "content");
longhand("userSelect", ["-webkit-user-select", "user-select"], "raw");
longhand("translate", "translate", "length");
// Only the style half: `text-wrap` itself also writes a part of `white-space`.
longhand("textWrap", "text-wrap-style", "raw");
longhand("textIndent", "text-indent", "length");
longhand("strokeWidth", "stroke-width", "number");
for (const name of ["opacity", "order", "scale", "aspectRatio", "tabSize", "orphans", "widows", "strokeDashoffset"]) {
  longhand(name, kebab(name), "number");
}
for (const name of ["scrollMarginBlock", "scrollMarginInline", "scrollPaddingBlock", "scrollPaddingInline", "borderSpacing"]) {
  longhand(name, kebab(name), "length", "space");
}

/** CSS properties that keep their own name and take CSS as written. */
export const RAW = [
  "display", "position", "visibility", "isolation", "boxSizing", "float", "clear",
  "flexDirection", "flexWrap", "alignSelf", "alignContent", "justifyContent", "justifySelf",
  "gridTemplateAreas", "gridAutoFlow", "gridAutoRows", "gridAutoColumns", "gridColumn", "gridRow",
  "cursor", "pointerEvents", "touchAction", "resize", "appearance",
  "overscrollBehavior", "scrollBehavior", "scrollSnapType", "scrollSnapAlign", "scrollbarWidth", "scrollbarColor", "scrollbarGutter", "overflowAnchor",
  "textAlign", "textTransform", "textDecoration", "textUnderlineOffset", "wordBreak", "overflowWrap", "hyphens",
  "fontStyle", "fontStretch", "fontVariantNumeric", "fontFeatureSettings", "writingMode", "unicodeBidi", "verticalAlign",
  "listStyle", "objectFit", "objectPosition", "backgroundImage", "backgroundSize", "backgroundPosition", "backgroundRepeat", "backgroundClip",
  "filter", "backdropFilter", "mixBlendMode", "clipPath", "maskImage", "textShadow",
  "transitionBehavior", "transform", "transformOrigin", "transformStyle", "transformBox", "perspective", "rotate", "backfaceVisibility", "willChange",
  "contain", "contentVisibility", "containIntrinsicSize", "containerName",
  "borderCollapse", "tableLayout", "colorScheme", "strokeLinecap", "strokeLinejoin", "strokeDasharray", "vectorEffect",
] as const;
for (const name of RAW) longhand(name, kebab(name), "raw");
shorthand("placeContent", 0, ["alignContent", "justifyContent"]);

/** What people type first, and the name it has here. */
export const HINTS: Readonly<Record<string, string>> = {
  padding: "p", paddingLeft: "ps", paddingRight: "pe", paddingTop: "pt", paddingBottom: "pb", pl: "ps", pr: "pe",
  paddingInline: "px", paddingBlock: "py", margin: "m", marginLeft: "ms", marginRight: "me", marginTop: "mt", marginBottom: "mb",
  marginInline: "mx", marginBlock: "my", ml: "ms", mr: "me", width: "w", height: "h", minWidth: "minW", maxWidth: "maxW",
  minHeight: "minH", maxHeight: "maxH", background: "bg", backgroundColor: "bg", borderRadius: "r", radius: "r", boxShadow: "shadow",
  zIndex: "z", flexGrow: "grow", flexShrink: "shrink", flexBasis: "basis", fontFamily: "font", rowGap: "gapY", columnGap: "gapX",
  gridTemplateColumns: "columns", gridTemplateRows: "rows", borderTop: "borderT", borderBottom: "borderB", borderLeft: "borderS",
  borderRight: "borderE", borderColor: "border", insetInlineStart: "start", insetInlineEnd: "end", transitionProperty: "transition",
  transitionDuration: "duration", transitionTimingFunction: "ease", transitionDelay: "delay",
};

export const property = (name: string): Property | undefined => table.get(name);
export const propertyNames = (): Iterable<string> => table.keys();
