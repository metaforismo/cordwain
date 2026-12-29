import { extras, type Atom } from "./atoms";
import type { Config } from "./config";
import { StyleError } from "./error";

export const compareAtoms = (a: Atom, b: Atom): number =>
  a.order < b.order ? -1 : a.order > b.order ? 1
  : a.at.join() < b.at.join() ? -1 : a.at.join() > b.at.join() ? 1
  : a.className < b.className ? -1 : a.className > b.className ? 1 : 0;

export const wrapped = (atom: Atom): string => atom.at.reduceRight((css, at) => `${at}{${css}}`, atom.rule);

/** Every class once, weakest condition first. The same atoms give the same text, whatever order they arrive in. */
export function print(atoms: Iterable<Atom>, config: Config): string {
  const unique = new Map<string, Atom>();
  for (const atom of atoms) {
    const known = unique.get(atom.className);
    if (known && known.rule !== atom.rule) {
      throw new StyleError(`Two styles share the class ${atom.className}: ${known.rule} and ${atom.rule}. Please report this.`);
    }
    unique.set(atom.className, atom);
  }
  const sorted = [...unique.values()].sort(compareAtoms);
  const once = new Set(sorted.flatMap((a) => extras(a, config)));
  let css = [...once].sort().join("\n");
  let open: readonly string[] = [];
  for (const atom of sorted) {
    if (atom.at.join() !== open.join()) {
      css += "}".repeat(open.length) + "\n" + atom.at.map((at) => `${at}{`).join("");
      open = atom.at;
    } else css += "\n";
    css += atom.rule;
  }
  return `${css + "}".repeat(open.length)}\n`.trimStart();
}
