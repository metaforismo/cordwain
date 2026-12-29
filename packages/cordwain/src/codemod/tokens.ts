import type { Config, ScaleName } from "../style/config";

const same = (a: string, b: string) => a.replace(/\s+/g, " ").replace(/\b0\./g, ".").toLowerCase() === b.replace(/\s+/g, " ").replace(/\b0\./g, ".").toLowerCase();

/** Every value each variable has anywhere in the style sheet, in the order it is written. */
function valuesIn(css: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const [, name, value] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+)\s*:\s*([^;}]+)[;}]/g)) found.set(name!, [...(found.get(name!) ?? []), value!.trim()]);
  return found;
}

/**
 * Finds the token that stands for an old variable. The name has to fit, `--ls-surface-well` for `well`, and the values
 * have to be the same in light and in dark. Anything else keeps its variable.
 */
export function tokenFinder(css: string, prefix: string, config: Config): (variable: string, scale: ScaleName) => string | null {
  const old = valuesIn(css);
  return (variable, scale) => {
    const values = old.get(variable);
    if (!values?.length || !variable.startsWith(`--${prefix}-`)) return null;
    const name = variable.slice(prefix.length + 3);
    const names = scale === "color" ? [name, name.replace(/^surface-/, "")] : scale === "width" ? [name] : name.startsWith(`${scale}-`) ? [name.slice(scale.length + 1)] : [];
    const tokens = config[scale];
    for (const candidate of names) {
      if (!Object.hasOwn(tokens, candidate)) continue;
      const mine = tokens[candidate]!;
      const both = typeof mine === "string" ? [mine] : mine;
      if (both.every((v) => values.some((o) => same(o, v))) && same(values[0]!, both[0]!)) return candidate;
    }
    return null;
  };
}
