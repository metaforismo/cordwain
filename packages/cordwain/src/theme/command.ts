import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { defaultConfig, themeCss, type Config } from "../style/config";
import { auditColors, colorsOf, type Measured } from "./audit";
import { parseColor, Unreadable, type Oklch } from "./color";
import { makeTheme, type MadeTheme } from "./make";
import { fromTokens, toTokens } from "./tokens";

export const THEME_HELP = `  cordwain theme <accent> [<thread>] [<ground>] [--format config|tokens|css] [--out file] [--force] [--json]
  cordwain theme --import <tokens.json> [--format …] [--out file]
  cordwain theme --check [config.json]
`;
const FORMATS = ["config", "tokens", "css"] as const;
type Format = (typeof FORMATS)[number];

interface Asked {
  readonly colors: string[];
  readonly format: Format;
  readonly json: boolean;
  readonly force: boolean;
  readonly out?: string;
  readonly from?: string;
  readonly check?: string | true;
}

function read(args: readonly string[]): Asked {
  const asked: { -readonly [K in keyof Asked]: Asked[K] } = { colors: [], format: "config", json: false, force: false };
  const rest = [...args];
  const next = (flag: string) => {
    const value = rest.shift();
    if (value === undefined || value.startsWith("--")) throw new Unreadable(`${flag} wants a value after it.`);
    return value;
  };
  for (let arg = rest.shift(); arg !== undefined; arg = rest.shift()) {
    if (arg === "--json") asked.json = true;
    else if (arg === "--force") asked.force = true;
    else if (arg === "--out") asked.out = next(arg);
    else if (arg === "--import") asked.from = next(arg);
    else if (arg === "--check") asked.check = rest[0] && !rest[0].startsWith("--") ? rest.shift()! : true;
    else if (arg === "--format") {
      const format = next(arg);
      if (!FORMATS.includes(format as Format)) throw new Unreadable(`There is no format "${format}". There are ${FORMATS.join(", ")}.`);
      asked.format = format as Format;
    } else if (arg.startsWith("--")) throw new Unreadable(`Unknown flag "${arg}".`);
    else asked.colors.push(arg);
  }
  const kinds = [asked.colors.length > 0, asked.from !== undefined, asked.check !== undefined].filter(Boolean).length;
  if (kinds !== 1) throw new Unreadable(kinds ? "Give colours, --import or --check, one of them." : "Give one to three colours.");
  if (asked.colors.length > 3) throw new Unreadable("A theme is made from one to three colours: accent, thread, ground.");
  return asked;
}

function parse(path: string): unknown {
  if (!existsSync(path)) throw new Unreadable(`There is no file ${path}.`);
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch (error) {
    throw new Unreadable(`${path} is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const said = (m: Measured) => `${m.token} on ${m.on}: ${m.wcag.toFixed(2)} to 1, Lc ${Math.round(m.apca)}. It needs ${m.needs.wcag} to 1${m.needs.apca ? ` and Lc ${m.needs.apca}` : ""}.`;

interface Checked {
  readonly theme: string;
  readonly pairs: number;
  readonly low: readonly Measured[];
  readonly unread: readonly string[];
}
const checkAll = (config: Config): readonly Checked[] => ["light", "dark", ...Object.keys(config.themes)].map((theme) => ({ theme, ...auditColors(colorsOf(config, theme)) }));
const lines = (all: readonly Checked[]) => all.flatMap(({ theme, pairs, low, unread }) => [
  `${theme}: ${pairs} pairs measured, ${low.length ? `${low.length} too weak` : "all can be read"}`,
  ...low.map((m) => `  ${said(m)}`),
  ...(unread.length ? [`  Not measured, since these are not plain colours: ${unread.join(", ")}`] : []),
]);

/** `cordwain theme`: makes one, reads one, or checks one. The theme goes to stdout or a file, what there is to say to stderr. */
export function themeCommand(args: readonly string[]): number {
  const say = (text: string) => process.stderr.write(`${text}\n`);
  try {
    if (args.includes("--help") || args.includes("-h")) {
      process.stdout.write(THEME_HELP);
      return 0;
    }
    const asked = read(args);
    if (asked.check !== undefined) {
      const own = asked.check === true ? {} : parse(asked.check);
      if (typeof own !== "object" || own === null || Array.isArray(own)) throw new Unreadable("A config is one JSON object.");
      const { color, themes } = own as Partial<Config>;
      const all = checkAll({ ...defaultConfig, color: { ...defaultConfig.color, ...color }, themes: { ...themes } });
      const ok = all.every((c) => c.low.length === 0);
      process.stdout.write(asked.json ? `${JSON.stringify({ ok, themes: all })}\n` : `${lines(all).join("\n")}\n`);
      return ok ? 0 : 1;
    }

    let made: Partial<Config>;
    let theme: MadeTheme | null = null;
    const report: string[] = [];
    let left: readonly string[] = [];
    if (asked.from !== undefined) {
      const got = fromTokens(parse(asked.from));
      made = got.config;
      left = got.left;
      report.push(`Read ${got.count} tokens.`, ...left.map((l) => `  Left out ${l}`));
      if (!got.count) throw new Unreadable(`${report.join("\n")}\nNothing in ${asked.from} could be used.`);
    } else {
      const colors = asked.colors.map((text): Oklch => {
        const color = parseColor(text);
        if (!color) throw new Unreadable(`"${text}" is not a colour this reads. Write it as "#531C26" or "oklch(0.31 0.08 12)", in quotes.`);
        return color;
      });
      theme = makeTheme(colors);
      made = { color: theme.color, shadow: theme.shadow };
      report.push(...theme.moved.map((m) => `Moved ${m.token} in the ${m.scheme} theme from ${m.from} to ${m.to}, ${m.why}.`), ...theme.notes.map((n) => `Note: ${n}`));
    }
    const full = { ...defaultConfig, ...made } as Config;
    const checked = checkAll({ ...full, themes: {} });
    report.push(...lines(checked));

    let output: string;
    if (asked.format === "css") output = themeCss(full);
    else if (asked.format === "tokens") {
      const { tokens, left: lost } = toTokens(full);
      left = [...left, ...lost];
      report.push(...lost.map((l) => `  Left out ${l}`));
      output = `${JSON.stringify(tokens, null, 2)}\n`;
    } else output = `${JSON.stringify(made, null, 2)}\n`;

    if (asked.out) {
      if (existsSync(asked.out) && !asked.force) throw new Unreadable(`${asked.out} is there already. Add --force to write over it.`);
      writeFileSync(asked.out, output);
      report.push(`Wrote ${asked.out}.`);
    }
    if (asked.json) {
      process.stdout.write(`${JSON.stringify({ ok: checked.every((c) => !c.low.length), theme: asked.format === "css" ? output : (JSON.parse(output) as unknown), moved: theme?.moved ?? [], notes: theme?.notes ?? [], left, checked })}\n`);
      return 0;
    }
    if (!asked.out) process.stdout.write(output);
    for (const line of report) say(line);
    return 0;
  } catch (error) {
    // A folder that is not there, or a file that may not be written, is for the person too.
    const known = error instanceof Unreadable || (error instanceof Error && "syscall" in error);
    if (!known) throw error;
    say(`${error.message}\n\n${THEME_HELP}`);
    return 2;
  }
}
