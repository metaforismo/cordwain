import type { Config } from "../style/config";
import { apca, contrast, parseColor, toHex } from "./color";

export type Scheme = "light" | "dark";
export type Colors = Readonly<Record<string, string>>;

/** What something can lie on. */
export const SURFACES = ["well", "base", "raised", "overlay", "control", "control-hover", "selected"] as const;
/** Where most text is read. The others are under a pointer, chosen, or pressed. */
const OPEN = ["base", "raised", "overlay"];
const FILLS = ["accent", "accent-hover", "danger-fill", "danger-fill-hover"];

/** What must be readable or visible on what, and how well. `wcag` is a ratio, `apca` a lightness contrast. */
export interface Rule {
  readonly token: string;
  readonly on: readonly string[];
  readonly wcag: number;
  readonly apca: number;
}
const words = (token: string): readonly Rule[] => [
  { token, on: SURFACES, wcag: 4.5, apca: 45 },
  { token, on: OPEN, wcag: 4.5, apca: 55 },
];
export const RULES: readonly Rule[] = [
  { token: "ink", on: SURFACES, wcag: 7, apca: 75 },
  ...["ink-secondary", "ink-tertiary", "accent-ink", "success", "warning", "danger", "info"].flatMap(words),
  ...["line-control", "thread", "focus"].map((token): Rule => ({ token, on: SURFACES, wcag: 3, apca: 0 })),
  { token: "on-accent", on: FILLS, wcag: 4.5, apca: 55 },
  { token: "on-danger", on: ["danger", "danger-hover"], wcag: 4.5, apca: 55 },
];

export interface Measured {
  readonly token: string;
  readonly on: string;
  readonly wcag: number;
  readonly apca: number;
  readonly needs: { readonly wcag: number; readonly apca: number };
}
export interface Audit {
  /** Pairs that were measured. */
  readonly pairs: number;
  readonly low: readonly Measured[];
  /** Tokens whose value is no colour that can be measured, such as a system colour or one with alpha. */
  readonly unread: readonly string[];
}

/** Measures every text on every surface it can lie on. */
export function auditColors(colors: Colors): Audit {
  const unread = new Set<string>();
  const hex = (name: string) => {
    const read = parseColor(colors[name] ?? "");
    if (!read) unread.add(name);
    return read && toHex(read);
  };
  const seen = new Map<string, Measured>();
  for (const { token, on, wcag, apca: lc } of RULES) for (const ground of on) {
    const [text, under] = [hex(token), hex(ground)];
    if (!text || !under) continue;
    const old = seen.get(`${token} ${ground}`)?.needs;
    seen.set(`${token} ${ground}`, { token, on: ground, wcag: contrast(text, under), apca: apca(text, under), needs: { wcag: Math.max(wcag, old?.wcag ?? 0), apca: Math.max(lc, old?.apca ?? 0) } });
  }
  const all = [...seen.values()];
  return { pairs: all.length, low: all.filter((m) => m.wcag < m.needs.wcag || m.apca < m.needs.apca), unread: [...unread] };
}

/** The colours as one theme has them: "light", "dark", or a name from `themes`. */
export function colorsOf(config: Pick<Config, "color" | "themes">, theme: string): Colors {
  const own = Object.hasOwn(config.themes, theme) ? config.themes[theme] : undefined;
  const index = (own?.scheme ?? theme) === "dark" ? 1 : 0;
  return Object.fromEntries(Object.entries({ ...config.color, ...own?.color }).map(([name, v]) => [name, typeof v === "string" ? v : v[index]]));
}
