import type { Config } from "./config";
import { StyleError, suggest } from "./error";

export interface Condition {
  readonly name: string;
  /**
   * Which condition wins when two hold at once: the higher rank, always. Seven digits, so that ranks compare as text.
   * The order in the source has no say.
   */
  readonly rank: string;
  /** Added after the class: `:where(:hover)`. */
  readonly pseudo?: string;
  /** Put before the class, for something an ancestor decides. */
  readonly ancestor?: string;
  /** An at-rule around it all. */
  readonly at?: string;
}

const ON = ":not(:disabled,[aria-disabled=true])";

/** From weakest to strongest. */
const NAMED: readonly (readonly [name: string, how: Pick<Condition, "pseudo" | "ancestor" | "at">])[] = [
  ["rtl", { pseudo: ":where(:dir(rtl))" }],
  ["light", { at: "@container style(--$-scheme:light)" }],
  ["dark", { at: "@container style(--$-scheme:dark)" }],
  // Screens and containers sit here, see `width`.
  ["touch", { at: "@media (pointer:coarse)" }],
  ["groupHover", { ancestor: ":where([data-group]:hover) ", at: "@media (hover:hover)" }],
  ["hover", { pseudo: `:where(:hover${ON})`, at: "@media (hover:hover)" }],
  ["within", { pseudo: ":where(:has(:focus-visible))" }],
  ["focus", { pseudo: ":where(:focus-visible)" }],
  ["open", { pseudo: ":where([open],:popover-open,[data-open],[aria-expanded=true])" }],
  ["selected", { pseudo: ":where([aria-selected=true],[aria-pressed=true],[aria-current]:not([aria-current=false]),[data-selected])" }],
  ["checked", { pseudo: ":where(:checked,[aria-checked=true],[data-checked],:has(:checked))" }],
  ["press", { pseudo: `:where(:active${ON})` }],
  ["invalid", { pseudo: ":where([aria-invalid=true],[data-invalid])" }],
  ["disabled", { pseudo: ":where(:disabled,[aria-disabled=true],:has(>:disabled))" }],
  // Where a transition starts for something that just appeared.
  ["enter", { at: "@starting-style" }],
  ["reduced", { at: "@media (prefers-reduced-motion:reduce)" }],
  ["print", { at: "@media print" }],
];

export const CONDITION_NAMES: readonly string[] = NAMED.map(([name]) => name);

const rank = (group: number, value = 0) => String(group * 100_000 + value).padStart(7, "0");

/** Wider "from" conditions beat narrower ones, narrower "below" conditions beat wider ones. */
function width(name: string, config: Config): Condition | undefined {
  const inContainer = name.startsWith("@");
  const text = inContainer ? name.slice(1) : name;
  const named = Object.hasOwn(config.screens, text) ? config.screens[text] : undefined;
  const typed = /^(<|>=)(\d{1,5})$/.exec(text);
  if (named === undefined && !typed) return undefined;
  const below = typed?.[1] === "<";
  const px = named ?? Number(typed![2]);
  const query = below ? `(width<${px}px)` : `(width>=${px}px)`;
  const group = (inContainer ? 32 : 30) + (below ? 0 : 1);
  return { name, rank: rank(group, below ? 99_999 - px : px), at: `${inContainer ? "@container" : "@media"} ${query}` };
}

const cache = new WeakMap<Config, Map<string, Condition>>();

export function condition(name: string, config: Config): Condition {
  let known = cache.get(config);
  if (!known) {
    known = new Map();
    NAMED.forEach(([n, how], i) => {
      const at = how.at?.replace("$", config.prefix);
      known!.set(n, { name: n, rank: rank(i < 3 ? 10 + i : 40 + i), ...how, ...(at && { at }) });
    });
    cache.set(config, known);
  }
  let found = known.get(name);
  if (!found) {
    found = width(name, config);
    if (found) known.set(name, found);
  }
  if (found) return found;
  const names = [...known.keys(), ...Object.keys(config.screens), ...Object.keys(config.screens).map((s) => `@${s}`)];
  throw new StyleError(`There is no condition "${name}".${suggest(name, names)}`);
}

/** The strongest first, so that comparing two of these as text compares the strongest conditions first. */
export const orderOf = (conditions: readonly Condition[]): string =>
  conditions.map((c) => c.rank).sort().reverse().join(".");
