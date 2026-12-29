/** Hue in degrees, saturation and brightness from 0 to 1: how people look for a colour on a screen. */
export interface Hsv {
  readonly h: number;
  readonly s: number;
  readonly v: number;
}

/** "#A1B2C3" of a hue, a saturation and a brightness. */
export function hexOf({ h, s, v }: Hsv): string {
  const part = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, "0");
  };
  return `#${part(5)}${part(3)}${part(1)}`.toUpperCase();
}

/** Of "#AABBCC". A grey has no hue, so it keeps the one from before. */
export function hsvOf(hex: string, before = 0): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  const h = range === 0 ? before : v === r ? (60 * ((g - b) / range) + 360) % 360 : v === g ? 60 * ((b - r) / range) + 120 : 60 * ((r - g) / range) + 240;
  return { h, s: v === 0 ? 0 : range / v, v };
}
