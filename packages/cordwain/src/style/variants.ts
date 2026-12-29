import { merge, type Compiled } from "./helpers";
import { style } from "./runtime";
import type { StyleInput, StyleObject } from "./types";

type AxisMap<V> = Readonly<Record<string, Readonly<Record<string, V>>>>;
type OptionKey<M, K extends keyof M> = keyof M[K] extends infer R ? (R extends "true" | "false" ? boolean : Extract<R, string>) : never;

type Selection<A extends AxisMap<unknown>> = {
  readonly [K in keyof A]?: OptionKey<A, K>;
};

export interface VariantConfig<A extends AxisMap<StyleObject> = AxisMap<StyleObject>> {
  readonly base?: StyleObject;
  readonly when?: readonly (Selection<A> & { readonly style: StyleObject })[];
  readonly default?: Selection<A>;
}

export interface SlottedVariantConfig<
  S extends string,
  A extends AxisMap<Partial<Record<S, StyleObject>>> = AxisMap<Partial<Record<S, StyleObject>>>,
> {
  readonly slots: readonly S[];
  readonly base?: Partial<Record<S, StyleObject>>;
  readonly when?: readonly (Selection<A> & { readonly style: Partial<Record<S, StyleObject>> })[];
  readonly default?: Selection<A>;
}

type VariantProps<C> = {
  readonly [K in Exclude<keyof C, "slots" | "base" | "when" | "default">]?: keyof C[K] extends "true" | "false"
    ? boolean
    : Extract<keyof C[K], string>;
};

const RESERVED = new Set(["slots", "base", "when", "default"]);

/**
 * Defines a reusable set of typed style variants (optionally with named slots).
 * With a compiler plugin every variant branch compiles to atomic CSS classes at build time.
 */
export function variants<const S extends string, const C extends { readonly slots: readonly S[] }>(
  config: C,
): (props?: VariantProps<C>) => Record<S, Compiled>;
export function variants<
  const C extends {
    readonly base?: StyleObject;
    readonly when?: readonly Record<string, unknown>[];
    readonly default?: Record<string, string | boolean | undefined>;
  },
>(config: C): (props?: VariantProps<C>) => Compiled;
export function variants(rawConfig: object): (props?: never) => Compiled | Record<string, Compiled> {
  const config = rawConfig as Record<string, unknown>;
  const slots = Array.isArray(config.slots) ? (config.slots as readonly string[]) : undefined;
  const defaults = (config.default as Record<string, unknown> | undefined) ?? {};
  const when = (config.when as readonly Record<string, unknown>[] | undefined) ?? [];
  const axes = Object.entries(config).filter(([k]) => !RESERVED.has(k));

  if (slots) {
    const base = (config.base as Record<string, StyleObject> | undefined) ?? {};
    return (rawProps?: never) => {
      const props = (rawProps ?? {}) as Record<string, unknown>;
      const out: Record<string, Compiled> = {};
      for (const slot of slots) {
        const parts: StyleInput[] = [];
        if (base[slot]) parts.push(base[slot]);
        for (const [axis, options] of axes) {
          const val = props[axis] ?? defaults[axis];
          if (val === undefined) continue;
          const opt = (options as Record<string, Record<string, StyleObject>>)[String(val)];
          if (opt?.[slot]) parts.push(opt[slot]);
        }
        for (const rule of when) {
          let matched = true;
          for (const [k, expected] of Object.entries(rule)) {
            if (k === "style") continue;
            const actual = props[k] ?? defaults[k];
            if (String(actual) !== String(expected)) {
              matched = false;
              break;
            }
          }
          const slotStyle = (rule.style as Record<string, StyleObject> | undefined)?.[slot];
          if (matched && slotStyle) parts.push(slotStyle);
        }
        out[slot] = parts.length ? style(...parts) : merge();
      }
      return out;
    };
  }

  const base = config.base as StyleObject | undefined;
  return (rawProps?: never) => {
    const props = (rawProps ?? {}) as Record<string, unknown>;
    const parts: StyleInput[] = [];
    if (base) parts.push(base);
    for (const [axis, options] of axes) {
      const val = props[axis] ?? defaults[axis];
      if (val === undefined) continue;
      const opt = (options as Record<string, StyleObject>)[String(val)];
      if (opt) parts.push(opt);
    }
    for (const rule of when) {
      let matched = true;
      for (const [k, expected] of Object.entries(rule)) {
        if (k === "style") continue;
        const actual = props[k] ?? defaults[k];
        if (String(actual) !== String(expected)) {
          matched = false;
          break;
        }
      }
      if (matched && rule.style) parts.push(rule.style as StyleObject);
    }
    return parts.length ? style(...parts) : merge();
  };
}
