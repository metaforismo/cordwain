/** Colour in numbers: OKLCH in and out, and the two ways to measure whether text can be read. */

export interface Oklch {
  /** Lightness, 0 to 1. */
  readonly l: number;
  /** Chroma, 0 to about 0.37 on a screen. */
  readonly c: number;
  /** Hue in degrees. */
  readonly h: number;
}
type Rgb = readonly [red: number, green: number, blue: number];

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function linearOf({ l, c, h }: Oklch): Rgb {
  const angle = (h * Math.PI) / 180;
  const [a, b] = [c * Math.cos(angle), c * Math.sin(angle)];
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const middle = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * middle + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * middle - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * middle + 1.707614701 * short,
  ];
}

const inside = (rgb: Rgb) => rgb.every((v) => v >= -0.0001 && v <= 1.0001);

/** The same lightness and hue with as much chroma as a screen has, so that nothing is clipped into another hue. */
export function inGamut(color: Oklch): Oklch {
  const l = Math.max(0, Math.min(1, color.l));
  if (inside(linearOf({ ...color, l }))) return { ...color, l };
  let [low, high] = [0, color.c];
  for (let i = 0; i < 20; i++) {
    const c = (low + high) / 2;
    if (inside(linearOf({ l, c, h: color.h }))) low = c;
    else high = c;
  }
  return { l, c: low, h: color.h };
}

export function toHex(color: Oklch): string {
  const rgb = linearOf(inGamut(color));
  return `#${rgb.map((v) => Math.round(Math.max(0, Math.min(1, toGamma(Math.max(0, v)))) * 255).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function rgbOf(hex: string): Rgb {
  const text = hex.length === 4 ? [...hex.slice(1)].map((d) => d + d).join("") : hex.slice(1);
  const at = (i: number) => parseInt(text.slice(i, i + 2), 16) / 255;
  return [at(0), at(2), at(4)];
}

function fromRgb(rgb: Rgb): Oklch {
  const [r, g, b] = rgb.map(toLinear) as unknown as Rgb;
  const long = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const middle = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const short = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const l = 0.2104542553 * long + 0.793617785 * middle - 0.0040720468 * short;
  const a = 1.9779984951 * long - 2.428592205 * middle + 0.4505937099 * short;
  const bb = 0.0259040371 * long + 0.7827717662 * middle - 0.8086757660 * short;
  const c = Math.hypot(a, bb);
  return { l, c, h: c < 0.0005 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 };
}

/** Reads "#a1b", "#aa11bb" and "oklch(0.5 0.1 20)". Null for anything else. */
export function parseColor(text: string): Oklch | null {
  const value = text.trim();
  if (/^#([\da-f]{3}|[\da-f]{6})$/i.test(value)) return fromRgb(rgbOf(value));
  const found = /^oklch\(\s*(\d*\.?\d+)(%?)\s+(\d*\.?\d+)\s+(\d*\.?\d+)(?:deg)?\s*\)$/i.exec(value);
  if (!found) return null;
  const l = Number(found[1]) / (found[2] ? 100 : 1);
  const [c, h] = [Number(found[3]), Number(found[4]) % 360];
  return l <= 1 && c <= 0.5 ? { l, c, h } : null;
}

const luminance = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map(toLinear) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG 2 contrast of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** APCA lightness contrast, 0 to about 108, without its sign. Text of 14 px wants 75, a large title 45. */
export function apca(text: string, ground: string): number {
  const y = (hex: string) => {
    const [r, g, b] = rgbOf(hex);
    const v = 0.2126729 * r ** 2.4 + 0.7151522 * g ** 2.4 + 0.072175 * b ** 2.4;
    return v > 0.022 ? v : v + (0.022 - v) ** 1.414;
  };
  const [t, g] = [y(text), y(ground)];
  if (Math.abs(t - g) < 0.0005) return 0;
  const raw = g > t ? (g ** 0.56 - t ** 0.57) * 1.14 : (g ** 0.65 - t ** 0.62) * 1.14;
  return Math.abs(raw) < 0.1 ? 0 : (Math.abs(raw) - 0.027) * 100;
}

/** Something given from outside that cannot be used. Its message is for the person who gave it. */
export class Unreadable extends Error {}
