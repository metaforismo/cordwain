import { defaultConfig } from "../style/config";
import { RULES, type Colors, type Scheme } from "./audit";
import { apca, contrast, inGamut, parseColor, toHex, Unreadable, type Oklch } from "./color";

/** A colour that is not where it was asked or expected to be. */
export interface Move {
  readonly token: string;
  readonly scheme: Scheme;
  readonly from: string;
  readonly to: string;
  readonly why: string;
}
type Pairs = Readonly<Record<string, readonly [light: string, dark: string]>>;
export interface MadeTheme {
  readonly color: Pairs;
  readonly shadow: Readonly<Record<string, string | readonly [light: string, dark: string]>>;
  readonly moved: readonly Move[];
  /** What no measuring finds, but a person will see. */
  readonly notes: readonly string[];
}

const SCHEMES = ["light", "dark"] as const;
type Name = keyof typeof defaultConfig.color;
/** The default theme is the recipe: how light everything is and how strong, for any hue. */
const recipe = (name: Name, scheme: Scheme): Oklch => parseColor(defaultConfig.color[name][scheme === "dark" ? 1 : 0])!;
const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const isGrey = (c: Oklch) => c.c < 0.025;
const hexOf = (c: Oklch) => toHex(c);
const fmt = (n: number) => (Math.floor(n * 100) / 100).toFixed(2);

/** Whether a text can be read on all of these, by the same rules the check uses. */
const passes = (token: string, text: string, colors: Colors, only?: readonly string[]): boolean =>
  RULES.every((r) => r.token !== token || r.on.every((on) => (only && !only.includes(on)) || !colors[on] || (contrast(text, colors[on]) >= r.wcag && apca(text, colors[on]) >= r.apca)));

/** The nearest lightness at which `ok` is true, looked for in one direction or in both. Null when there is none. */
function nearest(color: Oklch, ok: (hex: string) => boolean, way: -1 | 0 | 1 = 0): Oklch | null {
  for (let step = 0; step <= 200; step++) for (const sign of way ? [way] : [-1, 1]) {
    const l = color.l + sign * step * 0.005;
    if (l < 0 || l > 1) continue;
    const tried = inGamut({ ...color, l });
    if (ok(hexOf(tried))) return tried;
  }
  return null;
}

/**
 * A whole theme, light and dark, from one to three colours: the accent, the thread that marks where you are, and the
 * ground. What is given stays as it is wherever it can be read. What had to be moved is said.
 */
export function makeTheme(given: readonly Oklch[]): MadeTheme {
  const [accent, thread, ground] = given;
  if (!accent || given.length > 3) throw new Unreadable("A theme is made from one to three colours.");
  const moved: Move[] = [];
  const notes: string[] = [];
  const made = { light: {} as Record<string, string>, dark: {} as Record<string, string> };

  for (const scheme of SCHEMES) {
    const dark = scheme === "dark";
    const colors = made[scheme];
    const put = (token: string, wanted: Oklch, got: Oklch, why: string) => {
      colors[token] = hexOf(got);
      if (hexOf(wanted) !== hexOf(got)) moved.push({ token, scheme, from: hexOf(wanted), to: hexOf(got), why });
    };
    /** Text and marks go away from the ground they lie on. */
    const write = (token: string, wanted: Oklch, name = token) => {
      const got = nearest(wanted, (hex) => passes(name, hex, colors), dark ? 1 : -1) ?? { l: dark ? 1 : 0, c: 0, h: 0 };
      put(token, wanted, got, `to be ${name === "thread" || name === "line-control" ? "seen" : "read"} on every surface`);
    };

    // Surfaces. A trace of the ground's hue, or of the accent's.
    const tint = ground ?? accent;
    const base = recipe("base", scheme);
    const isOwn = ground !== undefined && ground.l >= 0.5 !== dark;
    const strength = (name: Name) => {
      const own = recipe(name, scheme).c;
      if (isGrey(accent) && !ground) return 0;
      if (!ground) return own;
      // What lies higher is paler, as in the recipe, and a dark ground never glows.
      const rise = name === "overlay" ? 0.4 : name === "raised" ? 0.7 : 1;
      return dark ? Math.min(ground.c, 0.03) * (isOwn ? 1 : 0.6) * (0.6 + rise * 0.4) : Math.min(ground.c, 0.045) * (isOwn ? 1 : 0.4) * rise;
    };
    const lift = isOwn ? (dark ? Math.max(0.1, Math.min(0.27, ground.l)) : Math.max(0.93, Math.min(0.99, ground.l))) - base.l : 0;
    for (const name of ["well", "base", "raised", "overlay", "control", "control-hover"] as const) {
      const at = recipe(name, scheme);
      const wanted = { l: Math.min(1, at.l + lift), c: strength(name), h: tint.h };
      put(name, name === "base" && isOwn ? ground : wanted, inGamut(wanted), dark ? "a dark ground that text can lie on" : "a light ground that text can lie on");
    }
    const chosen = recipe("selected", scheme);
    colors.selected = hexOf(inGamut({ l: chosen.l + lift, c: Math.min(chosen.c, accent.c), h: accent.h }));

    // Words. The recipe's lightness, darker or lighter where these surfaces ask for it.
    for (const name of ["ink", "ink-secondary", "ink-tertiary", "line-control"] as const) {
      const at = recipe(name, scheme);
      write(name, { l: at.l, c: isGrey(tint) ? tint.c / 2 : at.c, h: tint.h });
    }
    const link = recipe("accent-ink", scheme);
    write("accent-ink", isGrey(accent) ? { ...accent, l: link.l } : { l: link.l, c: Math.min(accent.c, dark ? 0.12 : 0.16), h: accent.h });
    for (const name of ["success", "warning", "danger", "info"] as const) write(name, recipe(name, scheme));

    // The fill of the main button. As it was given, with white or with dark text, whichever moves it less.
    const paper = { l: 0.98, c: isGrey(accent) ? 0 : 0.01, h: accent.h };
    const pitch = { l: 0.2, c: Math.min(accent.c, 0.03), h: accent.h };
    const wanted = dark && isGrey(accent) && accent.l < 0.4 ? { ...accent, l: 0.93 } : accent;
    const fills = [paper, pitch].flatMap((text) => {
      // On a dark ground it has to stand out, on a light one the edge below it and its text do that.
      const ok = (hex: string) => passes("on-accent", hexOf(text), { accent: hex }) && (!dark || contrast(hex, colors.base!) >= 3);
      const fill = nearest(wanted, ok);
      return fill ? [{ text, fill, far: Math.abs(fill.l - wanted.l) }] : [];
    });
    const best = fills.reduce((a, b) => (b.far < a.far - 0.02 ? b : a));
    const carries = fills.some((f) => passes("on-accent", hexOf(f.text), { accent: hexOf(accent) }));
    const hidden = dark && contrast(hexOf(accent), colors.base!) < 3;
    put("accent", accent, best.fill, [hidden && "to stand out from the dark ground", !carries && "to carry its text"].filter(Boolean).join(" and ") || "to carry its text");
    colors["on-accent"] = hexOf(best.text);
    const readable = (hex: string) => passes("on-accent", colors["on-accent"]!, { accent: hex });
    const away = best.text === paper ? -1 : 1;
    // Under the pointer a little lighter, as leather in the light. A colour that is light already gets deeper, or it would wash out.
    const seen = (hex: string) => readable(hex) && contrast(hex, colors.accent!) >= 1.15;
    const first = best.fill.l > 0.72 ? -1 : 1;
    colors["accent-hover"] = hexOf(nearest(best.fill, seen, first) ?? nearest(best.fill, seen, first === 1 ? -1 : 1) ?? best.fill);

    // The thread. Wax is amber, unless that is the accent already.
    const wax = recipe("thread", scheme);
    const seam = thread ?? { ...wax, h: !isGrey(accent) && gap(wax.h, accent.h) < 45 ? 200 : wax.h };
    write("thread", seam);
    colors.focus = colors.thread!;

    // What destroys carries the same text as the main button.
    const red = recipe("danger-fill", scheme);
    const fill = nearest(red, (hex) => passes("on-accent", colors["on-accent"]!, { "danger-fill": hex }))!;
    colors["danger-fill"] = hexOf(fill);
    const redder = nearest({ ...fill, l: fill.l + away * 0.04 }, (hex) => passes("on-accent", colors["on-accent"]!, { "danger-fill": hex }), away)!;
    colors["danger-fill-hover"] = hexOf(redder);
    const word = parseColor(colors.danger!)!;
    const hover = inGamut({ ...word, l: word.l + (dark ? 0.045 : -0.043) });
    colors["danger-hover"] = hexOf(hover);
    const on = nearest(recipe("on-danger", scheme), (hex) => passes("on-danger", hex, colors))!;
    colors["on-danger"] = hexOf(on);
    colors.knob = dark ? hexOf({ l: 0.928, c: isGrey(tint) ? 0 : 0.009, h: tint.h }) : "#FFFFFF";

    if (!dark && contrast(colors.accent!, colors.base!) < 1.6) notes.push(`accent is ${fmt(contrast(colors.accent!, colors.base!))} to 1 against the ground in the light. Its text can be read, but the button itself is pale. A darker accent is seen from further away.`);
  }

  const red = recipe("danger", "light");
  if (!isGrey(accent) && accent.c > 0.08 && gap(accent.h, red.h) < 18 && Math.abs(accent.l - red.l) < 0.15) notes.push("accent is close to the red of what destroys. Keep a delete button away from the main one, or give the accent another hue.");
  const [a, t] = [parseColor(made.light.accent!)!, parseColor(made.light.thread!)!];
  if (Math.hypot(a.l - t.l, 2 * a.c * Math.cos((a.h * Math.PI) / 180) - 2 * t.c * Math.cos((t.h * Math.PI) / 180), 2 * a.c * Math.sin((a.h * Math.PI) / 180) - 2 * t.c * Math.sin((t.h * Math.PI) / 180)) < 0.2) notes.push("thread and accent look alike, so where you are and what to press next look alike too.");

  return { ...finish(made), moved, notes };
}

const triplet = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");

/** Lines and shadows are the ink and the accent with less of them. */
function finish(made: Readonly<Record<Scheme, Colors>>): Pick<MadeTheme, "color" | "shadow"> {
  const [lightInk, darkInk] = [triplet(made.light.ink!), triplet(made.dark.ink!)];
  const night = triplet(toHex({ ...parseColor(made.dark.well!)!, l: 0.09 }));
  const own: Record<string, readonly [string, string]> = {
    line: [`rgb(${lightInk} / .11)`, `rgb(${darkInk} / .10)`],
    "line-strong": [`rgb(${lightInk} / .22)`, `rgb(${darkInk} / .20)`],
    shade: [`rgb(${lightInk} / .14)`, "rgb(0 0 0 / .55)"],
    scrim: [`rgb(${lightInk} / .34)`, `rgb(${night} / .62)`],
  };
  const color = Object.fromEntries(Object.keys(defaultConfig.color).map((name) => [name, own[name] ?? ([made.light[name]!, made.dark[name]!] as const)]));
  const dye = (text: string, scheme: Scheme) => {
    const from = defaultConfig.color.accent[scheme === "dark" ? 1 : 0];
    return text.replaceAll("39 22 27", lightInk).replaceAll(from, made[scheme].accent!).replace(/255 2[23]6 2[23]6/g, triplet(made[scheme]["on-accent"]!));
  };
  const shadow = Object.fromEntries(Object.entries(defaultConfig.shadow).map(([name, [light, dark]]) => [name, [dye(light, "light"), dye(dark, "dark")] as const]));
  return { color, shadow };
}
