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
const NAMED: readonly (readonly [name: string, group: number, how: Pick<Condition, "pseudo" | "ancestor" | "at">])[] = [
  ["rtl", 10, { pseudo: ":where(:dir(rtl))" }],
  ["light", 11, { at: "@container style(--$-scheme:light)" }],
  ["dark", 12, { at: "@container style(--$-scheme:dark)" }],
  // Screens and containers sit here (30..33), see `width`.
  ["portrait", 35, { at: "@media (orientation:portrait)" }],
  ["landscape", 36, { at: "@media (orientation:landscape)" }],
  ["contrast", 37, { at: "@media (prefers-contrast:more)" }],
  ["forcedColors", 38, { at: "@media (forced-colors:active)" }],
  ["touch", 43, { at: "@media (pointer:coarse)" }],
  ["groupHover", 44, { ancestor: ":where([data-group]:hover) ", at: "@media (hover:hover)" }],
  ["peerHover", 44, { ancestor: ":where([data-peer]:hover ~ ) ", at: "@media (hover:hover)" }],
  ["peerFocus", 44, { ancestor: ":where([data-peer]:focus-visible ~ ) " }],
  ["peerChecked", 44, { ancestor: ":where([data-peer]:checked ~ ) " }],
  ["hover", 45, { pseudo: `:where(:hover${ON})`, at: "@media (hover:hover)" }],
  ["within", 46, { pseudo: ":where(:has(:focus-visible))" }],
  ["focus", 47, { pseudo: ":where(:focus-visible)" }],
  ["open", 48, { pseudo: ":where([open],:popover-open,[data-open],[aria-expanded=true])" }],
  ["selected", 49, { pseudo: ":where([aria-selected=true],[aria-pressed=true],[aria-current]:not([aria-current=false]),[data-selected])" }],
  ["checked", 50, { pseudo: ":where(:checked,[aria-checked=true],[data-checked],:has(:checked))" }],
  ["press", 51, { pseudo: `:where(:active${ON})` }],
  ["invalid", 52, { pseudo: ":where([aria-invalid=true],[data-invalid])" }],
  ["disabled", 53, { pseudo: ":where(:disabled,[aria-disabled=true],:has(>:disabled))" }],
  // Where a transition starts for something that just appeared.
  ["enter", 54, { at: "@starting-style" }],
  ["reduced", 55, { at: "@media (prefers-reduced-motion:reduce)" }],
  ["print", 56, { at: "@media print" }],
  ["web", 5, {}],
  ["native", 5, {}],
  ["ios", 6, {}],
  ["android", 6, {}],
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

/** Named group/peer and safe @supports conditions. */
function extraCondition(name: string): Condition | undefined {
  const gh = /^groupHover\/([\w-]{1,32})$/.exec(name);
  if (gh) return { name, rank: rank(44, 1), ancestor: `:where([data-group="${gh[1]}"]:hover) `, at: "@media (hover:hover)" };
  const gf = /^groupFocus\/([\w-]{1,32})$/.exec(name);
  if (gf) return { name, rank: rank(44, 2), ancestor: `:where([data-group="${gf[1]}"]:focus-visible) ` };
  const ph = /^peerHover\/([\w-]{1,32})$/.exec(name);
  if (ph) return { name, rank: rank(44, 3), ancestor: `:where([data-peer="${ph[1]}"]:hover ~ ) `, at: "@media (hover:hover)" };
  const pc = /^peerChecked\/([\w-]{1,32})$/.exec(name);
  if (pc) return { name, rank: rank(44, 4), ancestor: `:where([data-peer="${pc[1]}"]:checked ~ ) ` };
  const sup = /^supports\(([^;{}\\]+)\)$/.exec(name);
  if (sup && !sup[1]!.includes("/*") && sup[1]!.length <= 128) return { name, rank: rank(39, 0), at: `@supports (${sup[1]!.trim()})` };
  return undefined;
}

const cache = new WeakMap<Config, Map<string, Condition>>();

export function condition(name: string, config: Config): Condition {
  let known = cache.get(config);
  if (!known) {
    known = new Map();
    NAMED.forEach(([n, group, how]) => {
      const at = how.at?.replace("$", config.prefix);
      known!.set(n, { name: n, rank: rank(group), ...how, ...(at && { at }) });
    });
    cache.set(config, known);
  }
  let found = known.get(name);
  if (!found) {
    found = width(name, config) ?? extraCondition(name);
    if (found) known.set(name, found);
  }
  if (found) return found;
  const names = [...known.keys(), ...Object.keys(config.screens), ...Object.keys(config.screens).map((s) => `@${s}`)];
  throw new StyleError(`There is no condition "${name}".${suggest(name, names)}`);
}

/** The strongest first, so that comparing two of these as text compares the strongest conditions first. */
export const orderOf = (conditions: readonly Condition[]): string =>
  conditions.map((c) => c.rank).sort().reverse().join(".");
