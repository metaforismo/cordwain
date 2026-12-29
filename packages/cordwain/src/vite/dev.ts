import { relative } from "node:path";
import { extras, type Atom } from "../style/atoms";
import type { Config } from "../style/config";
import type { Rule } from "../style/insert";
import { wrapped } from "../style/sheet";
import type { Edit, Problem } from "./compile";

export const devRules = (atoms: readonly Atom[], config: Config): Rule[] => {
  const rules = new Map<string, Rule>();
  for (const atom of atoms) {
    for (const css of extras(atom, config)) rules.set(css, ["", css]);
    const css = wrapped(atom);
    rules.set(css, [atom.order, css]);
  }
  return [...rules.values()];
};

/** The line with the mistake and the one before it, with a mark under the place. */
export function frame(code: string, problem: Problem): string {
  const lines = code.split("\n");
  const width = String(problem.line).length;
  const show = (n: number) => `${String(n).padStart(width)} | ${(lines[n - 1] ?? "").replaceAll("\t", " ").slice(0, 160)}`;
  return [...(problem.line > 1 ? [show(problem.line - 1)] : []), show(problem.line), `${" ".repeat(width)} | ${" ".repeat(problem.column - 1)}^`].join("\n");
}

/** Says on the element where its style is written. Only while developing, and only where the style is spread on an element. */
export function sourceAttributes(code: string, file: string, root: string, edits: readonly Edit[]): Edit[] {
  const name = relative(root, file).replaceAll("\\", "/");
  return edits
    .filter((e) => /^(className=|\{\.\.\.)/.test(e.text) && code.startsWith("{", e.start))
    .map((e) => ({ start: e.end, end: e.end, text: ` data-style=${JSON.stringify(`${name}:${code.slice(0, e.start).split("\n").length}`)}` }));
}
