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
  // Shell cordovan, the leather the trade is named after, on quiet surfaces that carry a trace of its hue.
  // `docs/look.md` has the reasons for every value here.
  color: {
    well: ["#E6E1E3", "#0F090B"],
    base: ["#F2EFF0", "#171113"],
    raised: ["#FBF9FA", "#21181B"],
    overlay: ["#FFFFFF", "#2C2226"],
    control: ["#EBE6E8", "#392D32"],
    "control-hover": ["#E2DCDF", "#44373C"],
    selected: ["#F4E0E4", "#49282E"],
    ink: ["#271A1E", "#F2EDED"],
    "ink-secondary": ["#5C4E52", "#C2B7B9"],
    "ink-tertiary": ["#6C5F62", "#B8ACAE"],
    line: ["rgb(39 26 30 / .11)", "rgb(242 237 237 / .10)"],
    "line-strong": ["rgb(39 26 30 / .22)", "rgb(242 237 237 / .20)"],
    "line-control": ["#85797D", "#8E8285"],
    /** Falls on what goes on behind an edge. */
    shade: ["rgb(39 26 30 / .14)", "rgb(0 0 0 / .55)"],
    /** The leather: the one thing to do next, and whatever is switched on. */
    accent: ["#531C26", "#7A2C35"],
    "accent-hover": ["#6D2833", "#8D363F"],
    "on-accent": ["#FEF4F4", "#FFF6F6"],
    /** The same hue as text: links and chosen words. */
    "accent-ink": ["#732031", "#F1B1B5"],
    /** The waxed thread: where you are. Current page, chosen tab, how far, and the focus. Never for a decoration. */
    thread: ["#B56A17", "#F1AF57"],
    focus: ["#B56A17", "#F1AF57"],
    success: ["#296A3B", "#76CF8A"],
    warning: ["#735600", "#E5C95E"],
    danger: ["#BD1D1B", "#FF8D80"],
    "danger-hover": ["#A91514", "#FFA297"],
    "on-danger": ["#FFF8F7", "#2B0603"],
    /** The ground of a button that destroys something. White text on it, in the light and in the dark. */
    "danger-fill": ["#BD1D1B", "#BF2516"],
    "danger-fill-hover": ["#A91514", "#D0341F"],
    /** The part a finger takes: the knob of a switch, the thumb of a slider. */
    knob: ["#FFFFFF", "#EDE5E6"],
    info: ["#246099", "#7CBBF0"],
    scrim: ["rgb(30 21 24 / .34)", "rgb(6 2 3 / .62)"],
  },
  space: { xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "24px", "2xl": "32px" },
  // A quarter of the height for what is pressed. A box around such things adds its own padding.
  radius: { xs: "4px", sm: "7px", md: "9px", lg: "14px", xl: "18px", full: "999px" },
  control: { sm: "28px", md: "34px", lg: "42px", hit: "24px", box: "18px" },
  width: {
    hairline: "1px",
    /** The line around something to press or fill in. */
    edge: "1px",
    /** The focus. */
    ring: "2px",
    /** A seam: how thick the thread is, how long a stitch, how far to the next one, and the hole that waits for it. */
    seam: "2px",
    stitch: "6px",
    pitch: "9px",
    hole: ".9px",
  },
  font: {
    ui: "system-ui, sans-serif",
    display: 'Optima, Candara, "Noto Sans", source-sans-pro, system-ui, sans-serif',
    code: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
  },
  shadow: {
    thumb: ["0 0 0 .5px rgb(39 22 27 / .16), 0 1px 2px rgb(39 22 27 / .22)", "0 0 0 .5px rgb(0 0 0 / .5), 0 1px 2px rgb(0 0 0 / .5)"],
    /** The cut edge under something that can be pressed. It goes when it is pressed. */
    lip: ["0 1px 0 rgb(39 22 27 / .13)", "0 1px 0 rgb(0 0 0 / .45)"],
    /** The crease, a line pressed into the leather beside its edge. Only the main button has it. */
    crease: [
      "inset 0 0 0 2px #531C26, inset 0 0 0 3px rgb(255 236 236 / .17), 0 1px 0 rgb(39 22 27 / .3)",
      "inset 0 0 0 2px #7A2C35, inset 0 0 0 3px rgb(255 226 226 / .22), 0 1px 0 rgb(0 0 0 / .5)",
    ],
    /** A groove: tracks, wells and fields. */
    groove: ["inset 0 1px 1px rgb(39 22 27 / .10)", "inset 0 1px 1px rgb(0 0 0 / .4)"],
    float: [
      "0 1px 1px rgb(39 22 27 / .08), 0 6px 16px -4px rgb(39 22 27 / .20)",
      "0 0 0 1px rgb(0 0 0 / .4), 0 10px 24px -6px rgb(0 0 0 / .6)",
    ],
    dialog: [
      "0 1px 2px rgb(39 22 27 / .12), 0 22px 48px -14px rgb(39 22 27 / .38)",
      "0 0 0 1px rgb(0 0 0 / .4), 0 28px 60px -12px rgb(0 0 0 / .75)",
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
    /** On a control: buttons, tabs, names of fields. */
    label: { size: "13px", line: "18px", weight: 560 },
    body: { size: "14px", line: "20px", weight: 420 },
    strong: { size: "14px", line: "20px", weight: 600 },
    reading: { size: "16px", line: "26px", weight: 400 },
    title: { size: "20px", line: "26px", weight: 600 },
    headline: { size: "34px", line: "40px", weight: 500 },
    /** A number to be seen from afar. */
    figure: { size: "30px", line: "34px", weight: 500 },
    /** Text people type into. 16px on touch, or iOS zooms the page. */
    input: { size: "14px", line: "20px", weight: 420 },
  },
  keyframes: {
    spin: "to{rotate:1turn}",
    pulse: "50%{opacity:.45}",
    sew: "to{background-position-x:var(--sew)}",
    /** A run of stitches goes along the seam. */
    run: "from{clip-path:inset(0 100% 0 0)}50%{clip-path:inset(0 25% 0 25%)}to{clip-path:inset(0 0 0 100%)}",
    appear: "from{opacity:0}",
  },
  screens: { sm: 640, md: 768, lg: 1024, xl: 1280 },
  themes: {},
  media: [
    {
      query: "(pointer: coarse)",
      control: { sm: "36px", md: "44px", lg: "50px", hit: "44px", box: "24px" },
      radius: { sm: "9px", md: "11px" },
      text: {
        caption: { size: "13px", line: "18px" },
        label: { size: "15px", line: "20px" },
        body: { size: "16px", line: "22px" },
        strong: { size: "16px", line: "22px" },
        input: { size: "16px", line: "22px" },
      },
    },
    { query: "(min-resolution: 2dppx)", width: { hairline: ".5px" } },
    {
      query: "(prefers-reduced-motion: reduce)",
      dur: { press: "0ms", fast: "0ms", base: "0ms", slow: "0ms", spring: "0ms" },
    },
    // The system paints everything in its few colours. What says "here" or "on" takes the one it keeps for that.
    { query: "(forced-colors: active)", color: { accent: "Highlight", "accent-hover": "Highlight", "on-accent": "HighlightText", thread: "Highlight", focus: "Highlight" } },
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
