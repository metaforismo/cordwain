import { targets, type Value } from "./atoms";
import type { Config } from "./config";
import { StyleError } from "./error";
import { insert } from "./insert";
import { activeConfig } from "./runtime";
import type { StyleObject } from "./types";

const runtimeKeyframes = new Map<string, string>();

export const hasRuntimeKeyframe = (name: string): boolean => runtimeKeyframes.has(name);
export const runtimeKeyframeBody = (name: string): string | undefined => runtimeKeyframes.get(name);

function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0).toString(36);
}

function validStop(stop: string): boolean {
  return stop.split(",").every((p) => /^(from|to|\d+(?:\.\d+)?%)$/.test(p.trim()));
}

export type KeyframeStops = string | Readonly<Record<string, StyleObject>>;

/**
 * Declares a `@keyframes` rule and returns its generated name.
 * With a compiler plugin the call becomes the name string and the `@keyframes` rule moves to CSS.
 */
export function keyframes(stops: KeyframeStops, config: Config = activeConfig()): string {
  let body = "";
  if (typeof stops === "string") {
    body = stops.trim();
    if (!body || body.includes("</") || body.includes("/*")) {
      throw new StyleError("keyframes(): invalid CSS keyframes body.");
    }
  } else {
    for (const [stop, props] of Object.entries(stops)) {
      const s = stop.trim();
      if (!validStop(s)) throw new StyleError(`keyframes(): "${stop}" is not a valid stop (use from, to, or percentages).`);
      const decls: string[] = [];
      for (const [propName, val] of Object.entries(props as Record<string, unknown>)) {
        if (val === undefined || val === null || val === false || val === "") continue;
        for (const t of targets(propName)) {
          const css = t.css(val as Value, config);
          for (const cssProp of t.long.css) decls.push(`${cssProp}:${css}`);
        }
      }
      if (decls.length) body += `${s}{${decls.join(";")}}`;
    }
  }
  const name = `${config.prefix}-kf-${hash(body)}`;
  runtimeKeyframes.set(name, body);
  insert([["", `@keyframes ${name}{${body}}`]]);
  return name;
}
