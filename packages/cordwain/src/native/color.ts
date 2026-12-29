/**
 * Clean-room CSS color parser, OKLCH/sRGB mixer, alpha blender, boxShadow & gradient resolver
 * for React Native and host runtimes. Mirrors `crates/compiler/src/native_color.rs`.
 */
import type { Config, ScaleName } from "../style/config";

export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

export interface BoxShadowValue {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly blurRadius: number;
  readonly spreadDistance: number;
  readonly color: string;
  readonly inset?: boolean;
}

export interface TokenLookup {
  readonly config: Config;
  readonly scheme: "light" | "dark";
  readonly theme: string;
  readonly customTokens?: Readonly<Record<string, string>>;
}

const NAMED: Readonly<Record<string, readonly [number, number, number]>> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  red: [255, 0, 0],
  green: [0, 128, 0],
  blue: [0, 0, 255],
  yellow: [255, 255, 0],
  cyan: [0, 255, 255],
  aqua: [0, 255, 255],
  magenta: [255, 0, 255],
  fuchsia: [255, 0, 255],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  silver: [192, 192, 192],
  maroon: [128, 0, 0],
  olive: [128, 128, 0],
  lime: [0, 255, 0],
  teal: [0, 128, 128],
  navy: [0, 0, 128],
  purple: [128, 0, 128],
  orange: [255, 165, 0],
  rebeccapurple: [102, 51, 153],
};

function clamp(n: number, lo: number, hi: number): number {
  return n < lo ? lo : n > hi ? hi : n;
}

export function formatRgba(c: Rgba): string {
  const r = Math.round(clamp(c.r, 0, 255));
  const g = Math.round(clamp(c.g, 0, 255));
  const b = Math.round(clamp(c.b, 0, 255));
  const a = Math.round(clamp(c.a, 0, 1) * 10_000) / 10_000;
  if (a >= 0.9999) {
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
  }
  if (a <= 0.0001) return `rgba(${r}, ${g}, ${b}, 0)`;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function packRgba32(c: Rgba): number {
  const r = Math.round(clamp(c.r, 0, 255)) & 0xff;
  const g = Math.round(clamp(c.g, 0, 255)) & 0xff;
  const b = Math.round(clamp(c.b, 0, 255)) & 0xff;
  const a = Math.round(clamp(c.a, 0, 1) * 255) & 0xff;
  return (((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
}

export function splitTopLevel(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
    else if (ch === sep && depth === 0) {
      out.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = s.slice(start).trim();
  if (tail || out.length) out.push(tail);
  return out;
}

export function splitWsOutsideParens(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === "(") {
      if (start < 0) start = i;
      depth++;
    } else if (ch === ")") {
      depth = Math.max(0, depth - 1);
    } else if (/\s/.test(ch) && depth === 0) {
      if (start >= 0) {
        out.push(s.slice(start, i));
        start = -1;
      }
    } else if (start < 0) {
      start = i;
    }
  }
  if (start >= 0) out.push(s.slice(start));
  return out;
}

export function resolveScaleToken(scale: ScaleName, token: string, ctx: TokenLookup): string | undefined {
  if (scale === "color" && ctx.customTokens && token in ctx.customTokens) {
    return ctx.customTokens[token];
  }
  const fullKey = `${scale}-${token}`;
  if (ctx.customTokens && fullKey in ctx.customTokens) {
    return ctx.customTokens[fullKey];
  }
  let scheme = ctx.scheme;
  const themeDef = ctx.config.themes?.[ctx.theme];
  if (themeDef) {
    const ov = themeDef[scale]?.[token];
    if (ov !== undefined) return ov;
    scheme = themeDef.scheme;
  }
  const entry = ctx.config[scale]?.[token];
  if (entry === undefined) return undefined;
  return typeof entry === "string" ? entry : scheme === "dark" ? entry[1] : entry[0];
}

function srgbToLinear(u: number): number {
  const c = clamp(u, 0, 1);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(u: number): number {
  const c = clamp(u, 0, 1);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

function rgbaToOklab(c: Rgba): readonly [number, number, number] {
  const r = srgbToLinear(c.r / 255);
  const g = srgbToLinear(c.g / 255);
  const b = srgbToLinear(c.b / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgba(L: number, a: number, b: number, alpha: number): Rgba {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return {
    r: linearToSrgb(r) * 255,
    g: linearToSrgb(g) * 255,
    b: linearToSrgb(bl) * 255,
    a: clamp(alpha, 0, 1),
  };
}

export function mixSrgb(c1: Rgba, c2: Rgba, t: number): Rgba {
  const p2 = clamp(t, 0, 1);
  const p1 = 1 - p2;
  const a = c1.a * p1 + c2.a * p2;
  if (a <= 1e-6) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (c1.r * c1.a * p1 + c2.r * c2.a * p2) / a,
    g: (c1.g * c1.a * p1 + c2.g * c2.a * p2) / a,
    b: (c1.b * c1.a * p1 + c2.b * c2.a * p2) / a,
    a,
  };
}

export function mixOklch(c1: Rgba, c2: Rgba, t: number): Rgba {
  const p2 = clamp(t, 0, 1);
  const p1 = 1 - p2;
  const a = c1.a * p1 + c2.a * p2;
  if (a <= 1e-6) return { r: 0, g: 0, b: 0, a: 0 };
  const [l1, a1, b1] = rgbaToOklab(c1);
  const [l2, a2, b2] = rgbaToOklab(c2);
  const ch1 = Math.hypot(a1, b1);
  const ch2 = Math.hypot(a2, b2);
  let h1 = ((Math.atan2(b1, a1) * 180) / Math.PI + 360) % 360;
  let h2 = ((Math.atan2(b2, a2) * 180) / Math.PI + 360) % 360;
  const p1Low = ch1 < 1e-5;
  const p2Low = ch2 < 1e-5;
  if (p1Low && p2Low) {
    h1 = 0;
    h2 = 0;
  } else if (p1Low) {
    h1 = h2;
  } else if (p2Low) {
    h2 = h1;
  }
  let diff = h2 - h1;
  if (diff > 180) diff -= 360;
  else if (diff < -180) diff += 360;
  const h = ((h1 + diff * p2) * Math.PI) / 180;
  const w1 = (c1.a * p1) / a;
  const w2 = (c2.a * p2) / a;
  const l = l1 * w1 + l2 * w2;
  const ch = ch1 * w1 + ch2 * w2;
  return oklabToRgba(l, ch * Math.cos(h), ch * Math.sin(h), a);
}

function parseAlpha(s: string): number | null {
  const t = s.trim();
  if (t.endsWith("%")) {
    const n = Number(t.slice(0, -1));
    return Number.isFinite(n) ? clamp(n / 100, 0, 1) : null;
  }
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return n > 1 && n <= 100 ? clamp(n / 100, 0, 1) : clamp(n, 0, 1);
}

function parseAngle(s: string): number | null {
  const t = s.trim();
  if (t.endsWith("deg")) return Number(t.slice(0, -3));
  if (t.endsWith("turn")) return Number(t.slice(0, -4)) * 360;
  if (t.endsWith("rad")) return (Number(t.slice(0, -3)) * 180) / Math.PI;
  if (t.endsWith("grad")) return Number(t.slice(0, -4)) * 0.9;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function splitSpaceSlash(inner: string): readonly [string[], string | undefined] {
  const slash = inner.indexOf("/");
  if (slash >= 0) {
    return [inner.slice(0, slash).trim().split(/\s+/).filter(Boolean), inner.slice(slash + 1).trim()];
  }
  if (inner.includes(",")) {
    const parts = inner.split(",").map((x) => x.trim());
    return parts.length === 4 ? [parts.slice(0, 3), parts[3]] : [parts, undefined];
  }
  return [inner.trim().split(/\s+/).filter(Boolean), undefined];
}

export function parseColor(raw: string, ctx: TokenLookup, depth = 0): Rgba | null {
  if (depth > 12) return null;
  const s = raw.trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  if (lower === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const named = NAMED[lower];
  if (named) return { r: named[0], g: named[1], b: named[2], a: 1 };

  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0]! + hex[0]!, 16);
      const g = parseInt(hex[1]! + hex[1]!, 16);
      const b = parseInt(hex[2]! + hex[2]!, 16);
      return Number.isNaN(r + g + b) ? null : { r, g, b, a: 1 };
    }
    if (hex.length === 4) {
      const r = parseInt(hex[0]! + hex[0]!, 16);
      const g = parseInt(hex[1]! + hex[1]!, 16);
      const b = parseInt(hex[2]! + hex[2]!, 16);
      const a = parseInt(hex[3]! + hex[3]!, 16) / 255;
      return Number.isNaN(r + g + b + a) ? null : { r, g, b, a };
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return Number.isNaN(r + g + b) ? null : { r, g, b, a: 1 };
    }
    if (hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = parseInt(hex.slice(6, 8), 16) / 255;
      return Number.isNaN(r + g + b + a) ? null : { r, g, b, a };
    }
    return null;
  }

  if (s.startsWith("$")) {
    const tok = resolveScaleToken("color", s.slice(1), ctx);
    return tok ? parseColor(tok, ctx, depth + 1) : null;
  }

  if (lower.startsWith("var(") && s.endsWith(")")) {
    const inner = s.slice(4, -1);
    const [varName = "", fallback] = inner.split(",");
    const pref = `--${ctx.config.prefix}-`;
    const trimmedVar = varName.trim();
    if (trimmedVar.startsWith(pref)) {
      const tok = resolveScaleToken("color", trimmedVar.slice(pref.length), ctx);
      if (tok) return parseColor(tok, ctx, depth + 1);
    }
    return fallback ? parseColor(fallback.trim(), ctx, depth + 1) : null;
  }

  if (!s.includes("(")) {
    const slash = s.indexOf("/");
    if (slash > 0) {
      const tok = resolveScaleToken("color", s.slice(0, slash).trim(), ctx);
      const alpha = parseAlpha(s.slice(slash + 1));
      if (tok && alpha !== null) {
        const base = parseColor(tok, ctx, depth + 1);
        return base ? { ...base, a: clamp(base.a * alpha, 0, 1) } : null;
      }
    } else {
      const tok = resolveScaleToken("color", s, ctx);
      if (tok) return parseColor(tok, ctx, depth + 1);
    }
    return null;
  }

  const open = s.indexOf("(");
  if (!s.endsWith(")")) return null;
  const fn = lower.slice(0, open);
  const inner = s.slice(open + 1, -1);

  if (fn === "rgb" || fn === "rgba") {
    const [ch, alphaS] = splitSpaceSlash(inner);
    if (ch.length !== 3) return null;
    const chan = (x: string) => (x.endsWith("%") ? (Number(x.slice(0, -1)) / 100) * 255 : Number(x));
    const r = chan(ch[0]!);
    const g = chan(ch[1]!);
    const b = chan(ch[2]!);
    const a = alphaS !== undefined ? parseAlpha(alphaS) : 1;
    if (a === null || !Number.isFinite(r + g + b)) return null;
    return { r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255), a };
  }

  if (fn === "hsl" || fn === "hsla") {
    const [ch, alphaS] = splitSpaceSlash(inner);
    if (ch.length !== 3) return null;
    const hRaw = parseAngle(ch[0]!);
    const sat = clamp(Number(ch[1]!.replace("%", "")), 0, 100) / 100;
    const lig = clamp(Number(ch[2]!.replace("%", "")), 0, 100) / 100;
    const a = alphaS !== undefined ? parseAlpha(alphaS) : 1;
    if (hRaw === null || a === null || !Number.isFinite(sat + lig)) return null;
    const h = ((hRaw % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lig - c / 2;
    const [r1, g1, b1] =
      h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return { r: (r1 + m) * 255, g: (g1 + m) * 255, b: (b1 + m) * 255, a };
  }

  if (fn === "oklab") {
    const [ch, alphaS] = splitSpaceSlash(inner);
    if (ch.length !== 3) return null;
    const u = (x: string, scale: number) => (x.endsWith("%") ? (Number(x.slice(0, -1)) / 100) * scale : Number(x));
    const l = u(ch[0]!, 1);
    const aCh = u(ch[1]!, 0.4);
    const bCh = u(ch[2]!, 0.4);
    const a = alphaS !== undefined ? parseAlpha(alphaS) : 1;
    if (a === null || !Number.isFinite(l + aCh + bCh)) return null;
    return oklabToRgba(l, aCh, bCh, a);
  }

  if (fn === "oklch") {
    const [ch, alphaS] = splitSpaceSlash(inner);
    if (ch.length !== 3) return null;
    const u = (x: string, scale: number) => (x.endsWith("%") ? (Number(x.slice(0, -1)) / 100) * scale : Number(x));
    const l = u(ch[0]!, 1);
    const c = Math.max(0, u(ch[1]!, 0.4));
    const hDeg = ch[2]!.toLowerCase() === "none" ? 0 : parseAngle(ch[2]!);
    const a = alphaS !== undefined ? parseAlpha(alphaS) : 1;
    if (hDeg === null || a === null || !Number.isFinite(l + c)) return null;
    const hRad = (hDeg * Math.PI) / 180;
    return oklabToRgba(l, c * Math.cos(hRad), c * Math.sin(hRad), a);
  }

  if (fn === "alpha") {
    const parts = splitTopLevel(inner, ",");
    if (parts.length !== 2) return null;
    const base = parseColor(parts[0]!, ctx, depth + 1);
    const a = parseAlpha(parts[1]!);
    return base && a !== null ? { ...base, a: clamp(base.a * a, 0, 1) } : null;
  }

  if (fn === "mix") {
    const parts = splitTopLevel(inner, ",");
    if (parts.length !== 3) return null;
    const c1 = parseColor(parts[0]!, ctx, depth + 1);
    const c2 = parseColor(parts[1]!, ctx, depth + 1);
    const t = parseAlpha(parts[2]!);
    return c1 && c2 && t !== null ? mixOklch(c1, c2, t) : null;
  }

  if (fn === "color-mix") {
    const parts = splitTopLevel(inner, ",");
    if (parts.length !== 3) return null;
    const useOklch = parts[0]!.toLowerCase().includes("oklch") || parts[0]!.toLowerCase().includes("oklab");
    const parseStop = (part: string): readonly [string, number | undefined] => {
      const toks = splitWsOutsideParens(part.trim());
      if (toks.length >= 2 && toks[toks.length - 1]!.endsWith("%")) {
        const pct = Number(toks[toks.length - 1]!.slice(0, -1));
        if (Number.isFinite(pct)) return [toks.slice(0, -1).join(" "), pct];
      }
      return [part.trim(), undefined];
    };
    const [c1s, p1] = parseStop(parts[1]!);
    const [c2s, p2] = parseStop(parts[2]!);
    const c1 = parseColor(c1s, ctx, depth + 1);
    const c2 = parseColor(c2s, ctx, depth + 1);
    if (!c1 || !c2) return null;
    let w1 = 0.5;
    let w2 = 0.5;
    let mul = 1;
    if (p1 !== undefined && p2 === undefined) {
      w1 = p1 / 100;
      w2 = (100 - p1) / 100;
    } else if (p1 === undefined && p2 !== undefined) {
      w1 = (100 - p2) / 100;
      w2 = p2 / 100;
    } else if (p1 !== undefined && p2 !== undefined) {
      const sum = p1 + p2;
      if (sum <= 0) return null;
      w1 = p1 / sum;
      w2 = p2 / sum;
      if (sum < 100) mul = sum / 100;
    }
    const t = clamp(w2 / Math.max(w1 + w2, 1e-9), 0, 1);
    const mixed = useOklch ? mixOklch(c1, c2, t) : mixSrgb(c1, c2, t);
    return { ...mixed, a: clamp(mixed.a * mul, 0, 1) };
  }

  if (fn === "light-dark") {
    const parts = splitTopLevel(inner, ",");
    if (parts.length !== 2) return null;
    const themeScheme = ctx.config.themes?.[ctx.theme]?.scheme ?? ctx.scheme;
    return parseColor(themeScheme === "dark" ? parts[1]! : parts[0]!, ctx, depth + 1);
  }

  return null;
}

export function resolveColorString(raw: string, ctx: TokenLookup): string {
  const rgba = parseColor(raw, ctx);
  return rgba ? formatRgba(rgba) : raw;
}

function parsePx(s: string): number | null {
  const t = s.trim();
  if (t === "0") return 0;
  if (t.endsWith("px")) {
    const n = Number(t.slice(0, -2));
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function parseBoxShadow(raw: string, ctx: TokenLookup): BoxShadowValue[] {
  const resolved = resolveScaleToken("shadow", raw.trim(), ctx) ?? raw.trim();
  if (resolved === "none" || !resolved) return [];
  const out: BoxShadowValue[] = [];
  for (const layerRaw of splitTopLevel(resolved, ",")) {
    const tokens = splitWsOutsideParens(layerRaw.trim());
    if (!tokens.length) continue;
    let inset = false;
    const nums: number[] = [];
    let colorStr: string | undefined;
    for (const tok of tokens) {
      if (tok.toLowerCase() === "inset") inset = true;
      else if (/^[+-]?[\d.]/.test(tok) && nums.length < 4) {
        const px = parsePx(tok);
        if (px !== null) nums.push(px);
      } else if (!colorStr) {
        colorStr = tok;
      }
    }
    if (nums.length < 2) continue;
    const color = colorStr ? resolveColorString(colorStr, ctx) : "rgba(0, 0, 0, 1)";
    out.push({
      offsetX: nums[0]!,
      offsetY: nums[1]!,
      blurRadius: Math.max(0, nums[2] ?? 0),
      spreadDistance: nums[3] ?? 0,
      color,
      ...(inset ? { inset: true } : {}),
    });
  }
  return out;
}

export function resolveGradientString(raw: string, ctx: TokenLookup): string {
  return raw.replace(/(linear-gradient|radial-gradient)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/gi, (_, fn: string, inner: string) => {
    const args = splitTopLevel(inner, ",").map((arg, idx) => {
      const t = arg.trim();
      const l = t.toLowerCase();
      if (
        idx === 0 &&
        (l.startsWith("to ") ||
          l.endsWith("deg") ||
          l.endsWith("rad") ||
          l.endsWith("turn") ||
          l.startsWith("circle") ||
          l.startsWith("ellipse") ||
          l.startsWith("at "))
      ) {
        return t;
      }
      const parts = splitWsOutsideParens(t);
      if (!parts.length) return t;
      const rgba = parseColor(parts[0]!, ctx);
      if (!rgba) return t;
      return [formatRgba(rgba), ...parts.slice(1)].join(" ");
    });
    return `${fn}(${args.join(", ")})`;
  });
}
