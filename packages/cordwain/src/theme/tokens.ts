import { defaultConfig, type Config, type ScaleName, type TextStyle, type TokenValue } from "../style/config";
import { parseColor, toHex, Unreadable } from "./color";

/**
 * The design token format of the W3C community group, version 2025.10: colours, sizes, times, curves, fonts, shadows
 * and text styles. The dark value of a colour is in `$extensions.cordwain.dark`, since the format has one value for each.
 */
type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };
type Tree = { readonly [key: string]: Json };
const isTree = (v: unknown): v is Tree => typeof v === "object" && v !== null && !Array.isArray(v);

export interface Exported {
  readonly tokens: Tree;
  /** What the format has no words for, each with the reason. */
  readonly left: readonly string[];
}
export interface Imported {
  /** Whole scales: what the file does not have comes from the default config. */
  readonly config: Partial<Config>;
  readonly count: number;
  readonly left: readonly string[];
}

const round = (n: number, digits = 4) => Number(n.toFixed(digits));
const TYPES: Partial<Record<ScaleName, string>> = { color: "color", space: "dimension", radius: "dimension", control: "dimension", width: "dimension", font: "fontFamily", shadow: "shadow", dur: "duration", ease: "cubicBezier", z: "number" };

// ---- out

function colorOut(text: string): Json | null {
  const alpha = /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*(\d*\.?\d+)\s*\)$/.exec(text);
  const read = alpha ? null : parseColor(text);
  if (!alpha && !read) return null;
  const hex = read ? toHex(read) : `#${[1, 2, 3].map((i) => Math.min(255, Number(alpha![i])).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  return { colorSpace: "srgb", components: [1, 3, 5].map((i) => round(parseInt(hex.slice(i, i + 2), 16) / 255)), alpha: alpha ? Number(alpha[4]) : 1, hex };
}
const sizeOut = (text: string): Json | null => {
  const found = /^(-?\d*\.?\d+)(px|rem)$/.exec(text === "0" ? "0px" : text);
  return found && { value: Number(found[1]), unit: found[2]! };
};
/** Parts between commas that are not inside brackets or quotes. */
const parts = (text: string) => text.match(/(?:"[^"]*"|\([^)]*\)|[^,("])+/g)?.map((p) => p.trim()).filter(Boolean) ?? [];

function shadowOut(text: string): Json | null {
  if (text === "none") return [];
  const all = parts(text).map((part): Json | null => {
    const colorText = /(rgb\([^)]*\)|#[\da-f]{3,6})/i.exec(part)?.[0] ?? "";
    const color = colorOut(colorText);
    const sizes = part.replace(colorText, "").replace("inset", "").trim().split(/\s+/).map(sizeOut);
    if (!color || sizes.length < 2 || sizes.length > 4 || sizes.includes(null)) return null;
    const zero = { value: 0, unit: "px" };
    return { color, offsetX: sizes[0]!, offsetY: sizes[1]!, blur: sizes[2] ?? zero, spread: sizes[3] ?? zero, ...(part.includes("inset") && { inset: true }) };
  });
  return all.includes(null) ? null : (all as Json[]);
}

function valueOut(scale: ScaleName, text: string): Json | null {
  switch (scale) {
    case "color": return colorOut(text);
    case "shadow": return shadowOut(text);
    case "font": return parts(text).map((f) => f.replace(/^["']|["']$/g, ""));
    case "z": return /^-?\d+$/.test(text) ? Number(text) : null;
    case "dur": {
      const found = /^(\d*\.?\d+)(ms|s)$/.exec(text);
      return found && { value: Number(found[1]), unit: found[2]! };
    }
    case "ease": {
      const found = /^cubic-bezier\(([^)]+)\)$/.exec(text);
      return found && found[1]!.split(",").map(Number);
    }
    default: return sizeOut(text);
  }
}

export function toTokens(config: Partial<Config>): Exported {
  const left: string[] = [];
  const tokens: Record<string, Json> = {};
  for (const [scale, type] of Object.entries(TYPES) as [ScaleName, string][]) {
    const group: Record<string, Json> = { $type: type };
    for (const [name, value] of Object.entries(config[scale] ?? {})) {
      const [light, dark] = typeof value === "string" ? [value] : value;
      const [out, night] = [valueOut(scale, light), dark === undefined ? undefined : valueOut(scale, dark)];
      if (out === null || night === null) left.push(`${scale}.${name}: the format cannot say ${JSON.stringify(out === null ? light : dark)}`);
      else group[name] = { $value: out, ...(night !== undefined && { $extensions: { cordwain: { dark: night } } }) };
    }
    if (Object.keys(group).length > 1) tokens[scale] = group;
  }
  const text: Record<string, Json> = { $type: "typography" };
  for (const [name, { size, line, weight }] of Object.entries(config.text ?? {})) {
    const [fontSize, height] = [sizeOut(size), sizeOut(line)] as { value: number; unit: string }[];
    if (!fontSize || !height || fontSize.unit !== height.unit || !fontSize.value) left.push(`text.${name}: the format cannot say ${size} on ${line}`);
    else text[name] = { $value: { fontFamily: ["title", "headline", "figure"].includes(name) && config.font?.display ? "{font.display}" : config.font?.ui ? "{font.ui}" : "system-ui", fontSize, fontWeight: weight, letterSpacing: { value: 0, unit: "px" }, lineHeight: round(height.value / fontSize.value) } };
  }
  if (Object.keys(text).length > 1) tokens.text = text;
  return { tokens, left };
}

// ---- in

const DEEP = 32;
const MANY = 5000;
/** Other names people give to the same scales. */
const SCALES: Readonly<Record<string, ScaleName | "text">> = {
  color: "color", colors: "color", colour: "color", space: "space", spacing: "space", radius: "radius", radii: "radius", control: "control", width: "width", border: "width", font: "font", "font-family": "font",
  shadow: "shadow", shadows: "shadow", elevation: "shadow", dur: "dur", duration: "dur", ease: "ease", easing: "ease", z: "z", text: "text", typography: "text",
};
const WEIGHTS: Readonly<Record<string, number>> = {
  thin: 100, hairline: 100, "extra-light": 200, "ultra-light": 200, light: 300, normal: 400, regular: 400, book: 400, medium: 500, "semi-bold": 600, "demi-bold": 600, bold: 700, "extra-bold": 800, "ultra-bold": 800, black: 900, heavy: 900, "extra-black": 950, "ultra-black": 950,
};
class Unusable extends Error {}

/** Follows `{group.name}` and `{ "$ref": "#/group/name" }`, through any number of others, but never in a circle. */
class Reader {
  constructor(private readonly root: Tree) {}

  private walk(path: readonly string[], said: string): Json {
    let at: Json = this.root;
    for (const key of path) {
      if (typeof at !== "object" || at === null || !Object.hasOwn(at, key)) throw new Unusable(`${said} points to nothing`);
      at = (at as Record<string, Json>)[key]!;
    }
    return at;
  }
  private target(v: Json): { readonly path: readonly string[]; readonly said: string } | null {
    if (typeof v === "string") {
      const found = /^\{([^{}]+)\}$/.exec(v);
      return found && { path: [...found[1]!.split("."), "$value"], said: v };
    }
    if (!isTree(v) || typeof v.$ref !== "string") return null;
    if (!v.$ref.startsWith("#/")) throw new Unusable(`${v.$ref} is in another file`);
    const path = v.$ref.slice(2).split("/").map((p) => p.replaceAll("~1", "/").replaceAll("~0", "~"));
    return { path, said: v.$ref };
  }
  /** The value with every reference in it replaced. */
  value(v: Json, seen: readonly string[] = [], deep = 0): Json {
    if (deep > DEEP) throw new Unusable("it is nested too deeply");
    const to = this.target(v);
    if (to) {
      const key = to.path.join("/");
      if (seen.includes(key)) throw new Unusable(`${to.said} points back to itself`);
      if (seen.length > DEEP) throw new Unusable("it goes through too many references");
      const found = this.walk(to.path, to.said);
      return this.value(isTree(found) && "$value" in found ? found.$value! : found, [...seen, key], deep + 1);
    }
    if (Array.isArray(v)) return v.slice(0, 256).map((x) => this.value(x, seen, deep + 1));
    if (isTree(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.value(x, seen, deep + 1)]));
    return v;
  }
  /** The type of what a reference leads to, when the token does not say its own. */
  typeAt(v: Json, deep = 0): string | undefined {
    const to = deep > DEEP ? null : this.target(v);
    if (!to) return undefined;
    let [at, type]: [Json, string | undefined] = [this.root, undefined];
    for (const key of to.path) {
      if (!isTree(at)) break;
      if (typeof at.$type === "string") type = at.$type;
      at = Object.hasOwn(at, key) ? at[key]! : null;
    }
    return type ?? this.typeAt(at, deep + 1);
  }
  group(v: Json): Tree {
    const found = this.target(v);
    const at = found && this.walk(found.path.filter((p) => p !== "$value"), found.said);
    if (!isTree(at) || "$value" in at) throw new Unusable(`${typeof v === "string" ? v : "$extends"} is not a group`);
    return at;
  }
}

const num = (v: Json | undefined): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Unusable(`${JSON.stringify(v)} is not a number`);
  return v;
};
const HSL = (h: number, s: number, l: number) => [0, 8, 4].map((n) => {
  const k = (n + h / 30) % 12;
  return l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
});
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function colorIn(v: Json): string {
  if (!isTree(v)) throw new Unusable("a colour is an object with colorSpace and components");
  const alpha = v.alpha === undefined ? 1 : num(v.alpha);
  const given = Array.isArray(v.components) ? (v.components as readonly Json[]).map((c) => (c === "none" ? 0 : num(c))) : [];
  const [a = NaN, b = NaN, c = NaN] = given;
  let rgb: readonly number[] | null = null;
  if (given.length === 3) {
    if (v.colorSpace === "srgb") rgb = [a, b, c];
    if (v.colorSpace === "srgb-linear") rgb = [a, b, c].map(gamma);
    if (v.colorSpace === "hsl") rgb = HSL(((a % 360) + 360) % 360, b, c);
    if (v.colorSpace === "oklch") rgb = bytes(toHex({ l: a, c: b, h: c }));
  }
  if (!rgb && typeof v.hex === "string" && /^#[\da-f]{6}$/i.test(v.hex)) rgb = bytes(v.hex);
  if (!rgb) throw new Unusable(`the colour space ${JSON.stringify(v.colorSpace)} is not read, and there is no hex beside it`);
  const whole = rgb.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255));
  if (alpha < 0 || alpha > 1) throw new Unusable("alpha goes from 0 to 1");
  return alpha === 1 ? `#${whole.map((x) => x.toString(16).padStart(2, "0")).join("")}`.toUpperCase() : `rgb(${whole.join(" ")} / ${round(alpha)})`;
}
const bytes = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
function unitIn(v: Json, units: readonly string[]): string {
  if (!isTree(v) || typeof v.unit !== "string" || !units.includes(v.unit)) throw new Unusable(`it wants a value with ${units.join(" or ")}`);
  return `${round(num(v.value))}${v.unit}`;
}
const sizeIn = (v: Json) => unitIn(v, ["px", "rem"]);
function fontIn(v: Json): string {
  const names = typeof v === "string" ? [v] : Array.isArray(v) ? (v as readonly Json[]) : [];
  if (!names.length) throw new Unusable("a font is a name or a list of names");
  return names.map((n) => {
    // It ends up in a style sheet, so nothing that could end the value there.
    if (typeof n !== "string" || !/^[\p{L}\p{N} ._+'-]{1,80}$/u.test(n)) throw new Unusable(`${JSON.stringify(n)} is not the name of a font`);
    return /^[a-z-]+$/.test(n) ? n : `"${n}"`;
  }).join(", ");
}
function shadowIn(v: Json): string {
  const all = Array.isArray(v) ? (v as readonly Json[]) : [v];
  if (!all.length) return "none";
  return all.map((s) => {
    if (!isTree(s)) throw new Unusable("a shadow is an object");
    return `${s.inset === true ? "inset " : ""}${[s.offsetX, s.offsetY, s.blur, s.spread].map((x) => sizeIn(x ?? null)).join(" ")} ${colorIn(s.color ?? null)}`;
  }).join(", ");
}
const READ: Readonly<Record<string, (v: Json) => string>> = {
  color: colorIn, dimension: sizeIn, fontFamily: fontIn, shadow: shadowIn, duration: (v) => unitIn(v, ["ms", "s"]), number: (v) => String(Math.round(num(v))),
  cubicBezier: (v) => {
    const at = Array.isArray(v) ? (v as readonly Json[]).map(num) : [];
    if (at.length !== 4 || at[0]! < 0 || at[0]! > 1 || at[2]! < 0 || at[2]! > 1) throw new Unusable("a curve is four numbers, the first and third from 0 to 1");
    return `cubic-bezier(${at.map((n) => round(n)).join(", ")})`;
  },
};

function textIn(v: Json): TextStyle {
  if (!isTree(v)) throw new Unusable("a text style is an object");
  const size = sizeIn(v.fontSize ?? null);
  const weight = typeof v.fontWeight === "string" ? WEIGHTS[v.fontWeight] : num(v.fontWeight);
  if (weight === undefined || weight < 1 || weight > 1000) throw new Unusable(`${JSON.stringify(v.fontWeight)} is no weight`);
  return { size, line: `${round(Number.parseFloat(size) * num(v.lineHeight), 2)}${size.replace(/[-\d.]/g, "")}`, weight };
}

/** Reads a token file. What cannot be used is named with its reason, and the rest is taken. Throws only when it is no token file at all. */
export function fromTokens(file: unknown): Imported {
  if (!isTree(file)) throw new Unreadable("A token file is one JSON object.");
  const reader = new Reader(file);
  const left: string[] = [];
  const scales = new Map<ScaleName, Map<string, TokenValue>>();
  const texts = new Map<string, TextStyle>();

  let looked = 0;

  const take = (path: readonly string[], token: Tree, inherited: string | undefined) => {
    const said = path.join(".");
    const type = typeof token.$type === "string" ? token.$type : (reader.typeAt(token.$value!) ?? inherited);
    const first = path[0]!.toLowerCase();
    const scale = Object.hasOwn(SCALES, first) ? SCALES[first] : type === "color" ? "color" : undefined;
    const inner = path.slice(Object.hasOwn(SCALES, first) ? 1 : 0).filter((p) => p !== "$root");
    const name = inner.join("-").trim().replace(/[\s_]+/g, "-");
    if (!scale) throw new Unusable(`its place is not clear. Put it in a group called ${[...new Set(Object.values(SCALES))].join(", ")}`);
    if (!/^[a-z\d][\w-]{0,60}$/i.test(name)) throw new Unusable("its name cannot be the name of a variable");
    if (!type) throw new Unusable("it has no $type, and neither has its group");
    const value = reader.value(token.$value!);
    if (scale === "text") {
      if (type !== "typography") throw new Unusable(`it is a ${type} among text styles`);
      texts.set(name, textIn(value));
    } else {
      if (type !== TYPES[scale]) throw new Unusable(`it is a ${type}, and ${scale} holds ${TYPES[scale]}`);
      const read = READ[type]!;
      const own = isTree(token.$extensions) && isTree(token.$extensions.cordwain) ? token.$extensions.cordwain.dark : undefined;
      const light = read(value);
      const group = scales.get(scale) ?? new Map<string, TokenValue>();
      scales.set(scale, group.set(name, own === undefined ? light : [light, read(reader.value(own))]));
    }
  };
  const visit = (group: Tree, path: readonly string[], type: string | undefined, through: readonly Tree[]) => {
    if (path.length > DEEP || through.includes(group)) throw new Unusable("its groups go in a circle or too deep");
    const own = typeof group.$type === "string" ? group.$type : type;
    const all: Record<string, Json> = Object.create(null) as Record<string, Json>;
    if (group.$extends !== undefined) {
      const from = reader.group(group.$extends);
      if ([...through, group].includes(from)) throw new Unusable("its groups go in a circle or too deep");
      visit(from, path, own, [...through, group]);
    }
    Object.assign(all, group);
    for (const [name, child] of Object.entries(all)) {
      if (name.startsWith("$") && name !== "$root") continue;
      const at = [...path, name];
      if (++looked > MANY) throw new Unreadable(`A token file with more than ${MANY} tokens is not read.`);
      try {
        if (!isTree(child)) throw new Unusable("it is no token and no group");
        if ("$value" in child) take(at, child, own);
        else visit(child, at, own, [...through, group]);
      } catch (error) {
        if (!(error instanceof Unusable)) throw error;
        left.push(`${at.join(".")}: ${error.message}`);
      }
    }
  };
  try {
    visit(file, [], undefined, []);
  } catch (error) {
    if (!(error instanceof Unusable)) throw error;
    left.push(error.message);
  }

  const config: Record<string, unknown> = {};
  for (const [scale, group] of scales) config[scale] = { ...defaultConfig[scale], ...Object.fromEntries(group) };
  if (texts.size) config.text = { ...defaultConfig.text, ...Object.fromEntries(texts) };
  const count = [...scales.values()].reduce((sum, group) => sum + group.size, texts.size);
  return { config: config as Partial<Config>, count, left };
}
