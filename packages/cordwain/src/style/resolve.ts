import { atom, checkSides, conditionKey, conditionsOf, keyOf, PSEUDO_ELEMENTS, targets, type Atom, type Origin, type Target, type Value } from "./atoms";
import type { Config } from "./config";
import { StyleError } from "./error";

export type Nothing = undefined | null | false | "";
export const isNothing = (v: unknown): v is Nothing => v === undefined || v === null || v === false || v === "";

export type LooseValue = Value | true | Nothing | { readonly [condition: string]: LooseValue };
export type LooseObject = { readonly [name: string]: LooseValue };

export const isPseudoElement = (name: string): boolean => (PSEUDO_ELEMENTS as readonly string[]).includes(name);

/** `{ default: 1, hover: { default: 2, dark: 3 } }` as a flat list of conditions and values. */
export function flatten<V>(entries: readonly (readonly [string, V])[], nested: (value: V) => readonly (readonly [string, V])[] | undefined, inside: readonly string[] = []): { names: readonly string[]; value: V }[] {
  if (inside.length > 6) throw new StyleError("Conditions are nested more than six deep.");
  return entries.flatMap(([name, value]) => {
    const names = name === "default" ? inside : [...inside, name];
    const more = nested(value);
    return more ? flatten(more, nested, names) : [{ names, value }];
  });
}

/** Every longhand one object writes, general properties first, so that the specific ones come later and win. */
export function writes<V>(object: readonly (readonly [string, V])[], nested: (value: V) => readonly (readonly [string, V])[] | undefined): { target: Target; value: V }[] {
  const out: { target: Target; value: V }[] = [];
  for (const [name, value] of object) {
    if (name.startsWith("::")) {
      if (!isPseudoElement(name)) throw new StyleError(`There is no element "${name}". Known: ${PSEUDO_ELEMENTS.join(", ")}.`);
      const inner = nested(value);
      if (!inner) throw new StyleError(`"${name}" takes an object of styles.`);
      for (const [prop, v] of inner) for (const target of targets(prop, name)) out.push({ target, value: v });
    } else for (const target of targets(name)) out.push({ target, value });
  }
  return out.sort((a, b) => a.target.level - b.target.level);
}

const entriesOf = (value: LooseValue): readonly (readonly [string, LooseValue])[] | undefined => {
  if (Array.isArray(value)) throw new StyleError("A value cannot be a list.");
  return typeof value === "object" && value !== null ? Object.entries(value) : undefined;
};

/** Two values for the same conditions, written in a different order. */
export function unique(entries: readonly { names: readonly string[] }[], config: Config): string[] {
  const keys = entries.map((e) => conditionKey(conditionsOf(e.names, config)));
  keys.forEach((key, i) => {
    if (keys.indexOf(key) !== i) throw new StyleError(`"${entries[i]!.names.join(" and ") || "default"}" is set twice.`);
  });
  return keys;
}

/**
 * Objects whose values are all known, later ones on top.
 * A value replaces what the property had. An object without `default` only adds its own conditions.
 */
export function resolve(objects: readonly LooseObject[], origin: Origin, config: Config): Atom[] {
  const state = new Map<string, Map<string, Atom>>();
  for (const object of objects) {
    for (const { target, value } of writes(Object.entries(object), entriesOf)) {
      if (isNothing(value)) continue;
      const nested = entriesOf(value);
      const entries = flatten(nested ?? [["default", value]], entriesOf);
      const keys = unique(entries, config);
      const base = entries.findIndex((e) => e.names.length === 0);
      const key = keyOf(target);
      const slots = base >= 0 && !isNothing(entries[base]!.value) ? new Map<string, Atom>() : (state.get(key) ?? new Map<string, Atom>());
      entries.forEach(({ names, value: v }, i) => {
        if (isNothing(v)) return;
        if (v === true && target.name !== "truncate" && target.name !== "container") throw new StyleError(`${target.name}: true is not a value.`);
        slots.set(keys[i]!, atom(target, conditionsOf(names, config), v as Value, origin, config));
      });
      state.set(key, slots);
    }
  }
  checkSides([...state].filter(([, slots]) => slots.size).map(([key]) => key));
  return [...state.values()].flatMap((slots) => [...slots.values()]);
}
