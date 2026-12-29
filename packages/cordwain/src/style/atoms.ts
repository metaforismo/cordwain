import type { Config } from "./config";
import { condition, orderOf, type Condition } from "./conditions";
import { StyleError, suggest } from "./error";
import { hasRuntimeKeyframe, runtimeKeyframeBody } from "./keyframes";
import { HINTS, property, propertyNames, type Longhand } from "./properties";
import { border, number, toCss } from "./value";

/** One class with one declaration. */
export interface Atom {
  readonly className: string;
  /** Rules are written in this order, which is the only thing that decides between two conditions. */
  readonly order: string;
  readonly at: readonly string[];
  readonly rule: string;
}

/** `app` styles win over `base` ones, the defaults of a component library. */
export type Origin = "app" | "base";
export const PREFIX: Readonly<Record<Origin, string>> = { app: "x-", base: "u-" };

export type Value = string | number;
export const PSEUDO_ELEMENTS = ["::before", "::after", "::placeholder", "::backdrop", "::marker", "::selection", "::file-selector-button"] as const;

/** What one property of one object writes, before anything is known about its value. */
export interface Target {
  readonly name: string;
  /** "" or a pseudo element. */
  readonly pseudo: string;
  readonly long: Longhand;
  readonly level: number;
  /** The text for this longhand, given the value of the property as written. */
  css(value: Value, config: Config): string;
  /** How `dyn` has to read the value while the app runs, or why it cannot. */
  readonly dynamic: { readonly mode: DynMode; readonly path: string } | { readonly refuse: string };
}

/** 0 colour, 1 length, 2 bare number or raw CSS, 3 a part of a text style. */
export type DynMode = 0 | 1 | 2 | 3;

function parts(name: string, pseudo: string): Target[] {
  if (name.startsWith("--")) {
    if (!/^--[a-zA-Z][\w-]*$/.test(name)) throw new StyleError(`"${name}" is not a name for a CSS variable.`);
    const long: Longhand = { key: `$${name.slice(2).replaceAll("-", "_")}`, css: [name], kind: "raw" };
    return [{ name, pseudo, long, level: 0, css: (v, c) => toCss(name, long, v, c), dynamic: { mode: 2, path: "" } }];
  }
  const found = property(name);
  if (!found) {
    const hint = Object.hasOwn(HINTS, name) ? HINTS[name] : undefined;
    throw new StyleError(`There is no property "${name}".${hint ? ` Use "${hint}".` : suggest(name, propertyNames())}`);
  }
  const { special, level } = found;
  return found.longhands.map((long): Target => {
    const base = { name, pseudo, long, level };
    const plain: Target["dynamic"] =
      long.kind === "color" ? { mode: 0, path: "" }
      : long.kind === "length" ? { mode: 1, path: long.scale ? `${long.scale}-` : "" }
      : long.kind === "content" ? { refuse: "Put changing text in the element, or in an attribute read with attr()." }
      : { mode: 2, path: long.scale ? `${long.scale}-` : "" };
    switch (special) {
      case undefined:
        return { ...base, css: (v, c) => toCss(name, long, v, c), dynamic: plain };
      case "border":
        return { ...base, css: (v, c) => border(name, v, c), dynamic: { refuse: 'Choose between known values: on ? "accent" : "line".' } };
      case "text": {
        const part = long.key === "fontSize" ? "size" : long.key === "lineHeight" ? "line" : "weight";
        return {
          ...base,
          css: (v, c) => {
            if (typeof v === "string" && Object.hasOwn(c.text, v)) return `var(--${c.prefix}-text-${v}-${part})`;
            throw new StyleError(`text: there is no text style "${v}".${suggest(String(v), Object.keys(c.text))}`);
          },
          dynamic: { mode: 3, path: part },
        };
      }
      case "flex":
        return {
          ...base,
          css: (v) => {
            if (typeof v === "string" && v !== "none" && v !== "auto") {
              throw new StyleError(`flex takes a number, "auto" or "none". For "${v}" use grow, shrink and basis.`);
            }
            if (long.key === "basis") return typeof v === "number" ? "0%" : "auto";
            if (typeof v === "number") return long.key === "grow" ? number(name, v, "") : "1";
            return v === "auto" ? "1" : "0";
          },
          dynamic: { refuse: "Use grow, shrink and basis for a value that changes." },
        };
      case "animation":
        return {
          ...base,
          css: (v, c) => {
            const text = toCss(name, long, v, c);
            const word = /^[a-z][\w-]*/i.exec(text)?.[0] ?? "";
            if (text === "none" || hasRuntimeKeyframe(word)) return text;
            if (!Object.hasOwn(c.keyframes, word)) {
              throw new StyleError(`animation: "${text}" has to start with the name of a keyframes entry.${suggest(word, Object.keys(c.keyframes))}`);
            }
            return `${c.prefix}-${text}`;
          },
          dynamic: { refuse: 'Choose between known values: busy ? "spin 1s linear infinite" : "none".' },
        };
      case "columns":
        return {
          ...base,
          css: (v, c) => (typeof v === "number" ? `repeat(${number(name, v, "")},minmax(0,1fr))` : toCss(name, long, v, c)),
          dynamic: { mode: 2, path: "" },
        };
      case "truncate":
      case "container":
        return {
          ...base,
          css: () => (special === "container" ? "inline-size" : long.key === "textOverflow" ? "ellipsis" : long.key === "whiteSpace" ? "nowrap" : "hidden"),
          dynamic: { refuse: `Write ${name}: on ? true : undefined.` },
        };
    }
  });
}

const targetCache = new Map<string, readonly Target[]>();
export function targets(name: string, pseudo = ""): readonly Target[] {
  const id = pseudo + name;
  let found = targetCache.get(id);
  if (!found) targetCache.set(id, (found = parts(name, pseudo)));
  return found;
}

/** The property and element part of a class name, `bg` or `before.bg`. */
export const keyOf = (target: Target): string => (target.pseudo ? `${target.pseudo.slice(2)}.` : "") + target.long.key;

function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  // One more round, because FNV alone leaves the last character weak.
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0).toString(36);
}

/** A readable end for the class name, with a hash as soon as something had to be left out. */
function valueName(value: Value, css: string): string {
  const text = String(value);
  if (typeof value === "number" ? /^-?\d+$/.test(text) : /^[a-zA-Z0-9][\w-]{0,23}$/.test(text)) return text;
  const slug = text.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 16);
  return `${slug}_${hash(css)}`;
}

const escape = (className: string) => className.replace(/[^\w-]/g, "\\$&");

export type ConditionKey = string;
/** Conditions as they appear in a class name. Sorted, so that hover in dark is dark in hover. */
export function conditionKey(conditions: readonly Condition[]): ConditionKey {
  return conditions.map((c) => c.name).sort().join("+");
}

/** Rules for the variables and keyframes an atom needs, by name. */
export const extras = (atom: Atom, config: Config): string[] => {
  const out: string[] = [];
  for (const [, name] of atom.rule.matchAll(/var\((--x-[\w-]+)\)/g)) out.push(`@property ${name}{syntax:"*";inherits:false}`);
  const customAnim = /animation:([\w-]+)/.exec(atom.rule)?.[1];
  if (customAnim) {
    const body = runtimeKeyframeBody(customAnim);
    if (body) out.push(`@keyframes ${customAnim}{${body}}`);
  }
  const animated = new RegExp(`animation:${config.prefix}-([\\w-]+)`).exec(atom.rule)?.[1];
  if (animated) {
    const name = Object.keys(config.keyframes).filter((k) => animated.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (name) out.push(`@keyframes ${config.prefix}-${name}{${config.keyframes[name]}}`);
  }
  return out;
};

function build(target: Target, conditions: readonly Condition[], origin: Origin, end: string, css: string, config: Config): Atom {
  const cond = conditionKey(conditions);
  const className = `${PREFIX[origin]}${keyOf(target)}${cond && `:${cond}`}-${end}`;
  const sorted = [...conditions].sort((a, b) => (a.rank < b.rank ? -1 : 1));
  const dot = `.${escape(className)}`;
  // Both beat `button:disabled` and other resets. An app style also beats every class, as an inline style would.
  const strength = origin === "app" ? ":not(#_)" : dot;
  const ancestors = sorted.map((c) => c.ancestor ?? "").join("");
  const pseudos = sorted.map((c) => c.pseudo ?? "").join("");
  return {
    className,
    order: orderOf(conditions),
    at: sorted.flatMap((c) => c.at ?? []).filter((at, i, all) => all.indexOf(at) === i),
    rule: `${ancestors}${dot}${strength}${pseudos}${target.pseudo}{${target.long.css.map((p) => `${p}:${css}`).join(";")}}`,
  };
}

export function atom(target: Target, conditions: readonly Condition[], value: Value, origin: Origin, config: Config): Atom {
  const css = target.css(value, config);
  return build(target, conditions, origin, valueName(value, css), css, config);
}

/** The class for a value only known while the app runs, and the variable that carries it. */
export function dynamicAtom(target: Target, conditions: readonly Condition[], origin: Origin, config: Config): Atom & { readonly variable: string } {
  if ("refuse" in target.dynamic) {
    throw new StyleError(`${target.name} needs a value that is known when the app is built. ${target.dynamic.refuse}`);
  }
  const cond = conditionKey(conditions).replace(/[<>=@]+/g, (s) => ({ "@": "in", "<": "lt", ">=": "ge", "@<": "inlt", "@>=": "inge" })[s] ?? "_").replaceAll("+", "_");
  const variable = `--x-${origin === "base" ? "u-" : ""}${keyOf(target).replace(/[^\w-]/g, "_")}${cond && `-${cond}`}`;
  const made = build(target, conditions, origin, "var", `var(${variable})`, config);
  return { ...made, variable };
}

export const conditionsOf = (names: readonly string[], config: Config): Condition[] => {
  const seen = new Set<string>();
  return names.map((name) => {
    if (seen.has(name)) throw new StyleError(`The condition "${name}" is inside itself.`);
    seen.add(name);
    return condition(name, config);
  });
};

/** `left` and `start` are the same side in one language and opposite sides in another, so one of them has to go. */
export function checkSides(keys: Iterable<string>): void {
  const all = new Set(keys);
  for (const key of all) {
    const [, element = "", side] = /^(.*\.)?(left|right)$/.exec(key) ?? [];
    if (side && (all.has(`${element}start`) || all.has(`${element}end`))) {
      throw new StyleError(`"${side}" and "start" or "end" set the same place. Keep start and end, which follow the reading direction.`);
    }
  }
}
