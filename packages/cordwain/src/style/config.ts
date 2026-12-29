/** A token's value: one for every theme, or one for light and one for dark. */
export type TokenValue = string | readonly [light: string, dark: string];
type Scale = Readonly<Record<string, TokenValue>>;

export interface TextStyle {
  readonly size: string;
  readonly line: string;
  readonly weight: number;
}

/** Every scale becomes a set of CSS variables: `--ui-accent`, `--ui-space-sm`, `--ui-dur-fast`. */
export interface Scales {
  readonly color: Scale;
  readonly space: Scale;
  readonly radius: Scale;
  readonly control: Scale;
  readonly width: Scale;
  readonly font: Scale;
  readonly shadow: Scale;
  readonly dur: Scale;
  readonly ease: Scale;
  readonly z: Scale;
}

export type ScaleName = keyof Scales;
type Overrides = { readonly [K in ScaleName]?: Readonly<Record<string, string>> } & {
  readonly text?: Readonly<Record<string, Partial<TextStyle>>>;
};

export interface Config extends Scales {
  /** Start of every variable name. Default "ui". */
  readonly prefix: string;
  readonly text: Readonly<Record<string, TextStyle>>;
  /** Names for `animation`, each with the inside of its `@keyframes` rule. */
  readonly keyframes: Readonly<Record<string, string>>;
  /** Smallest width in pixels of each named screen or container. */
  readonly screens: Readonly<Record<string, number>>;
  /** Themes besides "light" and "dark". Whatever one leaves out comes from its scheme. */
  readonly themes: Readonly<Record<string, Overrides & { readonly scheme: "light" | "dark" }>>;
  /** Values that change with a media query, such as larger controls for touch. */
  readonly media: readonly (Overrides & { readonly query: string })[];
}

/** Checks a config and keeps its exact names, so that `style` knows them. */
export function defineConfig<const T extends Partial<Config>>(config: T): T & Omit<typeof defaultConfig, keyof T> {
  return { ...defaultConfig, ...config };
}

export const defaultConfig = {
  prefix: "ui",
  color: {
    well: ["#DFE4E4", "#070B0B"],
    base: ["#EDF1F1", "#0E1414"],
    raised: ["#F9FAFA", "#161D1D"],
    overlay: ["#FFFFFF", "#1F2727"],
    control: ["#E6EBEA", "#283131"],
    "control-hover": ["#DBE1E0", "#323C3C"],
    selected: ["#C5E6E0", "#183A35"],
    ink: ["#151E1D", "#ECF1F1"],
    "ink-secondary": ["#495453", "#AAB5B5"],
    "ink-tertiary": ["#5A6666", "#939E9E"],
    line: ["rgb(21 30 29 / .14)", "rgb(236 241 241 / .12)"],
    "line-strong": ["rgb(21 30 29 / .26)", "rgb(236 241 241 / .22)"],
    "line-control": ["#717D7D", "#778383"],
    accent: ["#026E65", "#55C5B4"],
    "accent-hover": ["#005B54", "#69D7C6"],
    "on-accent": ["#F9FDFC", "#031A19"],
    focus: ["#026E65", "#55C5B4"],
    success: ["#2E7028", "#7ACE72"],
    warning: ["#8B5B0C", "#F1BA4B"],
    danger: ["#B82927", "#F46F68"],
    "danger-hover": ["#9E1F1E", "#FF8A83"],
    "on-danger": ["#FFFBFA", "#250706"],
    info: ["#27639C", "#80B7E7"],
    scrim: ["rgb(21 30 29 / .36)", "rgb(0 0 0 / .56)"],
  },
  space: { xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "24px", "2xl": "32px" },
  radius: { xs: "3px", sm: "6px", md: "10px", lg: "16px", full: "999px" },
  control: { sm: "24px", md: "28px", lg: "36px", hit: "24px" },
  width: { hairline: "1px" },
  font: {
    ui: "system-ui, sans-serif",
    code: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
  },
  shadow: {
    thumb: ["0 1px 1px rgb(0 0 0 / .08), 0 1px 3px rgb(21 30 29 / .16)", "0 1px 2px rgb(0 0 0 / .5)"],
    float: [
      "0 1px 2px rgb(21 30 29 / .10), 0 8px 20px -6px rgb(21 30 29 / .20)",
      "0 0 0 1px rgb(0 0 0 / .5), 0 10px 24px -6px rgb(0 0 0 / .6)",
    ],
    dialog: [
      "0 2px 4px rgb(21 30 29 / .10), 0 24px 56px -12px rgb(21 30 29 / .32)",
      "0 0 0 1px rgb(0 0 0 / .5), 0 28px 64px -12px rgb(0 0 0 / .75)",
    ],
  },
  dur: { press: "80ms", fast: "140ms", base: "200ms", slow: "280ms", spring: "420ms" },
  ease: {
    out: "cubic-bezier(.2, .8, .2, 1)",
    move: "cubic-bezier(.6, 0, .2, 1)",
    spring: "linear(0, .32 14%, .79 32%, 1.02 48%, 1.035 57%, 1.01 74%, 1)",
  },
  z: { pane: "10", dock: "20", pin: "30", popover: "40", dialog: "50", toast: "60" },
  text: {
    caption: { size: "12px", line: "16px", weight: 450 },
    body: { size: "13px", line: "20px", weight: 450 },
    strong: { size: "13px", line: "20px", weight: 600 },
    reading: { size: "16px", line: "26px", weight: 400 },
    title: { size: "20px", line: "26px", weight: 600 },
    headline: { size: "32px", line: "36px", weight: 600 },
    /** Text people type into. 16px on touch, or iOS zooms the page. */
    input: { size: "13px", line: "20px", weight: 450 },
  },
  keyframes: {
    spin: "to{rotate:1turn}",
    pulse: "50%{opacity:.45}",
  },
  screens: { sm: 640, md: 768, lg: 1024, xl: 1280 },
  themes: {},
  media: [
    {
      query: "(pointer: coarse)",
      control: { sm: "36px", md: "44px", lg: "48px", hit: "44px" },
      text: {
        body: { size: "15px", line: "22px" },
        strong: { size: "15px", line: "22px" },
        input: { size: "16px", line: "22px" },
      },
    },
    { query: "(min-resolution: 2dppx)", width: { hairline: ".5px" } },
    {
      query: "(prefers-reduced-motion: reduce)",
      dur: { press: "0ms", fast: "0ms", base: "0ms", slow: "0ms", spring: "0ms" },
    },
  ],
} as const satisfies Config;

const SCALES: readonly ScaleName[] = ["color", "space", "radius", "control", "width", "font", "shadow", "dur", "ease", "z"];

/** The part of a variable's name between the prefix and the token. */
export const scalePath = (scale: ScaleName): string => (scale === "color" ? "" : `${scale}-`);

/** Every variable name the config makes, without `--` and the prefix. */
export function variableNames(config: Config): Set<string> {
  const names = new Set<string>();
  for (const scale of SCALES) for (const name of Object.keys(config[scale])) names.add(scalePath(scale) + name);
  for (const name of Object.keys(config.text)) for (const part of ["size", "line", "weight"]) names.add(`text-${name}-${part}`);
  return names;
}

function declarations(config: Config, from: Overrides | Config, pick: (value: TokenValue) => string | undefined): string {
  let out = "";
  const add = (name: string, value: string | undefined) => {
    if (value !== undefined) out += `--${config.prefix}-${name}:${value};`;
  };
  for (const scale of SCALES) {
    for (const [name, value] of Object.entries(from[scale] ?? {})) add(scalePath(scale) + name, pick(value));
  }
  for (const [name, text] of Object.entries(from.text ?? {})) {
    for (const part of ["size", "line", "weight"] as const) {
      const value = text[part];
      if (value !== undefined) add(`text-${name}-${part}`, pick(String(value)));
    }
  }
  return out;
}

/**
 * The variables of every theme. The nearest `data-theme` decides, and with none the system does.
 * `--ui-scheme` lets the `dark` and `light` conditions ask which kind of theme they are in.
 */
export function themeCss(config: Config): string {
  const fixed = declarations(config, config, (v) => (typeof v === "string" ? v : undefined));
  const scheme = (index: 0 | 1) =>
    `color-scheme:${index ? "dark" : "light"};--${config.prefix}-scheme:${index ? "dark" : "light"};` +
    declarations(config, config, (v) => (typeof v === "string" ? undefined : v[index]));
  const names = Object.entries(config.themes);
  const selector = (kind: "light" | "dark") =>
    [kind, ...names.filter(([, t]) => t.scheme === kind).map(([n]) => n)].map((n) => `[data-theme="${n}"]`).join(",");
  const plain = (v: TokenValue) => (typeof v === "string" ? v : undefined);

  // Sizes include padding and border. The weakest selector there is, so any other rule wins.
  let css = `*,::before,::after{box-sizing:border-box}\n:root{${fixed}}\n:root,${selector("light")}{${scheme(0)}}\n${selector("dark")}{${scheme(1)}}\n`;
  css += `@media (prefers-color-scheme:dark){:root:not([data-theme]){${scheme(1)}}}\n`;
  for (const [name, theme] of names) css += `[data-theme="${name}"]{${declarations(config, theme, plain)}}\n`;
  for (const { query, ...tokens } of config.media) css += `@media ${query}{:root{${declarations(config, tokens, plain)}}}\n`;
  return css;
}
