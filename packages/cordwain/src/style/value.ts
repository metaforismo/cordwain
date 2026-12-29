import { scalePath, variableNames, type Config, type ScaleName } from "./config";
import { StyleError, suggest } from "./error";
import type { Longhand } from "./properties";

/** Words that are CSS, not tokens. Shared with `dyn`, which has to tell them apart while the app runs. */
export const KEYWORD =
  /^(auto|none|normal|inherit|initial|unset|revert|revert-layer|transparent|currentcolor|content|(min|max|fit)-content|stretch|all)$/i;
const NUMBER_UNIT = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(%|[a-z]+)$/i;
const FUNCTION = /^-?[a-z][\w-]*\(/i;
const HEX = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;

const names = new WeakMap<Config, Set<string>>();
function variables(config: Config): Set<string> {
  let found = names.get(config);
  if (!found) names.set(config, (found = variableNames(config)));
  return found;
}

/** Refuses whatever could end the declaration it is put into. */
function whole(name: string, value: string): string {
  const open: string[] = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[" };
  for (let i = 0; i < value.length; i++) {
    const c = value[i]!;
    if (c === '"' || c === "'") {
      const from = i;
      for (i++; i < value.length && value[i] !== c; i++) {
        if (value[i] === "\\") i++;
        else if (value[i] === "\n") break;
      }
      if (value[i] !== c) throw new StyleError(`${name}: a quote opens at character ${from + 1} and never closes.`);
    } else if (c === "(" || c === "[") open.push(c);
    else if (c === ")" || c === "]") {
      if (open.pop() !== pairs[c]) throw new StyleError(`${name}: "${value}" has a "${c}" too many.`);
    } else if (";{}\\".includes(c) || value.startsWith("/*", i)) {
      throw new StyleError(`${name}: a value cannot contain "${c === "/" ? "/*" : c}".`);
    }
  }
  if (open.length) throw new StyleError(`${name}: "${value}" is missing a closing "${open.at(-1) === "(" ? ")" : "]"}".`);
  return value;
}

/** `$accent` and `$space-sm` inside CSS as written. */
function references(name: string, value: string, config: Config): string {
  return value.replace(/\$([a-zA-Z0-9][\w-]*)/g, (_, token: string) => {
    if (!variables(config).has(token)) throw new StyleError(`${name}: there is no token "$${token}".${suggest(token, variables(config))}`);
    return `var(--${config.prefix}-${token})`;
  });
}

const variable = (scale: ScaleName, token: string, config: Config) => `var(--${config.prefix}-${scalePath(scale)}${token})`;

export function color(name: string, value: string, config: Config): string {
  const [, token, alpha] = /^([\w-]+)(?:\/(\d{1,3}))?$/.exec(value) ?? [];
  if (token && Object.hasOwn(config.color, token)) {
    const full = variable("color", token, config);
    if (alpha === undefined) return full;
    if (Number(alpha) > 100) throw new StyleError(`${name}: "${value}" asks for more than 100 percent.`);
    return `color-mix(in srgb,${full} ${alpha}%,transparent)`;
  }
  if (KEYWORD.test(value) || HEX.test(value)) return value;
  if (FUNCTION.test(value) || value.startsWith("$")) {
    if (/gradient\(|^url\(/i.test(value)) throw new StyleError(`${name}: a gradient or an image goes in backgroundImage.`);
    return whole(name, references(name, value, config));
  }
  if (value.startsWith("#")) throw new StyleError(`${name}: "${value}" is not a colour. Use 3, 4, 6 or 8 hex digits.`);
  throw new StyleError(`${name}: there is no colour "${value}".${suggest(token ?? value, Object.keys(config.color))}`);
}

function length(name: string, value: string, scale: ScaleName | undefined, config: Config): string {
  const minus = value.startsWith("-");
  const token = minus ? value.slice(1) : value;
  if (scale && Object.hasOwn(config[scale], token)) {
    const full = variable(scale, token, config);
    return minus ? `calc(${full}*-1)` : full;
  }
  if (KEYWORD.test(value) || NUMBER_UNIT.test(value)) return value;
  if (/^[+-]?[\d.]+$/.test(value) && Number(value) !== 0) {
    throw new StyleError(`${name}: "${value}" has no unit. Write the number ${value} for pixels, or add a unit.`);
  }
  if (FUNCTION.test(value) || /[\s/$]/.test(value) || value === "0") return whole(name, references(name, value, config));
  const known = scale ? Object.keys(config[scale]) : [];
  throw new StyleError(`${name}: "${value}" is neither a length nor a token.${suggest(token, known)}`);
}

export function number(name: string, value: number, unit: "px" | ""): string {
  if (!Number.isFinite(value)) throw new StyleError(`${name}: ${value} is not a number CSS can use.`);
  // Never the 1e-7 form, and no more digits than a screen can show.
  const text = String(Number(value.toFixed(4)));
  return text === "0" || text === "-0" ? "0" : text + unit;
}

/** The CSS text of one value of one longhand. */
export function toCss(name: string, long: Longhand, value: string | number, config: Config): string {
  if (typeof value === "number") {
    if (long.kind === "color") throw new StyleError(`${name}: a colour cannot be the number ${value}.`);
    if (long.kind === "content") return JSON.stringify(String(value));
    return number(name, value, long.kind === "length" ? "px" : "");
  }
  const text = value.trim();
  if (long.kind === "content") {
    return /^(["']|attr\(|counter\(|none$|normal$|open-quote$|close-quote$)/.test(text) ? whole(name, text) : JSON.stringify(value);
  }
  if (text === "") throw new StyleError(`${name}: the value is empty.`);
  if (long.kind === "color") return color(name, text, config);
  // The one length that may be a plain factor.
  if (long.key === "lineHeight" && /^(\d+\.?\d*|\.\d+)$/.test(text)) return text;
  if (long.kind === "length") return length(name, text, long.scale, config);
  if (long.scale && Object.hasOwn(config[long.scale], text)) return variable(long.scale, text, config);
  if (long.scale && long.scale !== "font" && /^[a-z][\w-]*$/i.test(text) && !KEYWORD.test(text) && !/^(linear|ease(-in|-out|-in-out)?|step-(start|end)|inset)$/.test(text)) {
    throw new StyleError(`${name}: there is no ${long.scale} token "${text}".${suggest(text, Object.keys(config[long.scale]))}`);
  }
  if (long.kind === "number" && !/^[-+.\d]/.test(text) && !KEYWORD.test(text) && !FUNCTION.test(text) && !/^(bold|bolder|lighter)$/.test(text)) {
    throw new StyleError(`${name}: "${text}" is not a number.`);
  }
  return whole(name, references(name, text, config));
}

/** `border: "line"`, `border: "2px dashed accent"`, `border: "none"`. */
export function border(name: string, value: string | number, config: Config): string {
  if (value === 0 || value === "none" || value === "0") return "0 none";
  if (typeof value === "number") throw new StyleError(`${name}: write the colour too, for example "${value}px line".`);
  let [width, style, tone] = ["", "solid", ""];
  for (const part of whole(name, value.trim()).split(/\s+(?![^(]*\))/)) {
    if (/^(solid|dashed|dotted|double)$/.test(part)) style = part;
    else if (Object.hasOwn(config.width, part) && !width) width = variable("width", part, config);
    else if (/^[\d.]/.test(part) && !width) width = length(name, part, undefined, config);
    else if (!tone) tone = color(name, part, config);
    else throw new StyleError(`${name}: "${value}" is not a width, a style and a colour.`);
  }
  if (!tone) throw new StyleError(`${name}: "${value}" has no colour. Write for example "${value} line".`);
  return `${width || variable("width", Object.keys(config.width)[0]!, config)} ${style} ${tone}`;
}
