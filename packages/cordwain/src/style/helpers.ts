import type { CSSProperties } from "react";

/** What `style` gives back: spread it on an element, or pass it to another `style`. */
export interface Compiled {
  readonly className: string;
  readonly style?: CSSProperties;
}

/** Anything that carries classes: a compiled style, or the props a component was given. */
export interface Classes {
  readonly className?: string | undefined;
  readonly style?: CSSProperties | undefined;
}

/** `x-bg:hover-accent` is the property `x-bg` under the condition `:hover`. Other classes are left alone. */
const ATOM = /^([xu]-[^-:]+)(:[^-]+)?-/;
const known = new Map<string, string>();

function join(parts: readonly string[]): string {
  const all = parts.join(" ");
  const seen = known.get(all);
  if (seen !== undefined) return seen;
  const out: string[] = [];
  const replaced = new Set<string>();
  const taken = new Set<string>();
  for (let i = parts.length - 1; i >= 0; i--) {
    const here: string[] = [];
    const kept: string[] = [];
    for (const name of parts[i]!.split(/\s+/)) {
      if (!name) continue;
      const [, prop, condition = ""] = ATOM.exec(name) ?? [];
      if (prop) {
        if (replaced.has(prop) || taken.has(prop + condition)) continue;
        here.push(prop + condition);
      }
      kept.push(name);
    }
    for (const slot of here) (slot.includes(":") ? taken : replaced).add(slot);
    out.unshift(...kept);
  }
  const text = out.join(" ");
  if (known.size > 2000) known.clear();
  known.set(all, text);
  return text;
}

/** Joins styles that come from different places. The last one to set a property wins. */
export function merge(...parts: readonly (Classes | false | null | undefined | "" | 0)[]): Compiled {
  const names: string[] = [];
  let style: CSSProperties | undefined;
  for (const part of parts) {
    if (!part) continue;
    if (typeof part !== "object" || !("className" in part || "style" in part)) {
      for (const _ in part as object) throw new Error("style() got an object that was never compiled. Wrap it in style() where it is written.");
      continue;
    }
    if (part.className) names.push(part.className);
    if (part.style) {
      if (!style) style = part.style;
      // A variable that is not set here must not clear one that was.
      else style = { ...style, ...Object.fromEntries(Object.entries(part.style).filter(([, v]) => v !== undefined)) };
    }
  }
  const className = names.length > 1 ? join(names) : (names[0] ?? "");
  return style ? { className, style } : { className };
}

/** Whether a value sets anything. 0 does. */
export const is = (value: unknown): boolean => !!value || value === 0;

const KEYWORD =
  /^(auto|none|normal|inherit|initial|unset|revert|revert-layer|transparent|currentcolor|content|(min|max|fit)-content|stretch|all)$/i;

/**
 * A value only known now, as text for a CSS variable. `mode` and `path` come from the compiler:
 * 0 colour, 1 length, 2 bare number or raw CSS, 3 a part of a text style.
 */
export function dyn(value: unknown, mode: 0 | 1 | 2 | 3, prefix: string, path: string): string | undefined {
  if (value === undefined || value === null || value === false || value === "") return undefined;
  if (typeof value === "number") return mode === 1 && value ? `${value}px` : String(value);
  const text = String(value).replace(/\$([a-zA-Z0-9][\w-]*)/g, `var(--${prefix}-$1)`);
  const token = /^(-?)([a-zA-Z0-9][\w-]*?)(?:\/(\d+))?$/.exec(text);
  if (mode === 3) return `var(--${prefix}-text-${text}-${path})`;
  if (!token || KEYWORD.test(text) || (mode && !path) || /^-?[\d.]+([a-z]+|%)?$/i.test(text) && !/^-?\dxl$/.test(text)) return text;
  const name = `var(--${prefix}-${path}${token[2]})`;
  if (token[3]) return `color-mix(in srgb,${name} ${token[3]}%,transparent)`;
  return token[1] ? `calc(${name}*-1)` : name;
}
