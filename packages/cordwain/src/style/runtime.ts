import { extras, type Origin } from "./atoms";
import { defaultConfig, themeCss, type Config } from "./config";
import { StyleError } from "./error";
import { merge, type Classes, type Compiled } from "./helpers";
import { insert } from "./insert";
import { isNothing, resolve, type LooseObject } from "./resolve";
import { wrapped } from "./sheet";
import type { StyleInput } from "./types";

let config: Config = defaultConfig;
let themed = false;

/** Tokens for pages without the build step. Call it before anything is drawn. */
export function configure(next: Config): void {
  config = next;
  known.clear();
}

export const activeConfig = (): Config => config;

function theme(): void {
  if (themed || typeof document === "undefined") return;
  themed = true;
  if (document.getElementById("ui-theme")) return;
  const element = document.createElement("style");
  element.id = "ui-theme";
  element.textContent = themeCss(config);
  document.head.prepend(element);
}

const known = new Map<string, Compiled>();

function make(origin: Origin, inputs: readonly StyleInput[]): Compiled {
  const parts: Classes[] = [];
  let objects: LooseObject[] = [];
  const flush = () => {
    if (!objects.length) return;
    const id = origin + JSON.stringify(objects);
    let done = known.get(id);
    if (!done) {
      const atoms = resolve(objects, origin, config);
      theme();
      insert(atoms.flatMap((a) => [...extras(a, config).map((css) => ["", css] as const), [a.order, wrapped(a)] as const]));
      done = { className: atoms.map((a) => a.className).join(" ") };
      if (known.size > 5000) known.clear();
      known.set(id, done);
    }
    parts.push(done);
    objects = [];
  };
  for (const input of inputs) {
    if (isNothing(input)) continue;
    if (typeof input !== "object") throw new StyleError(`style() takes objects, not ${JSON.stringify(input)}.`);
    if ("className" in input || "style" in input) {
      flush();
      parts.push(input as Classes);
    } else objects.push(input as LooseObject);
  }
  flush();
  return parts.length === 1 && parts[0]!.className !== undefined ? (parts[0] as Compiled) : merge(...parts);
}

/**
 * Styles for an element: `<div {...style({ px: 4, bg: "control" })} />`.
 * With the Vite plugin nothing of this function is left in the build. Without it, the rules are added as the page runs.
 */
export function style(...inputs: readonly StyleInput[]): Compiled {
  return make("app", inputs);
}

/** The same for a component library: whatever `style` says about the same property wins over it. */
export function baseStyle(...inputs: readonly StyleInput[]): Compiled {
  return make("base", inputs);
}
