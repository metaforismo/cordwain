#!/usr/bin/env node
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defaultConfig } from "../style/config";
import { convert } from "./convert";
import { tokenFinder } from "./tokens";

const HELP = `Turns style={{ … }} on elements into {...style({ … })}.

  cordwain-codemod <files or folders> [--write] [--from cordwain/style] [--tokens old.css --prefix ls] [--skip part-of-a-path] [--all]

Without --write it only says what it would do. With --tokens the variables of the old style sheet become tokens where the
name fits and the values are the same. --all lists every element that is left as it is, not only how many.
Afterwards run the type checker: it is the second check.`;

const args = process.argv.slice(2);
const flags = new Map<string, string[]>();
const paths: string[] = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i]!;
  if (["--write", "--all", "--help"].includes(arg)) flags.set(arg, []);
  else if (["--from", "--tokens", "--prefix", "--skip"].includes(arg)) {
    const value = args[++i];
    if (value === undefined) fail(`${arg} needs a value.`);
    flags.set(arg, [...(flags.get(arg) ?? []), value]);
  } else if (arg.startsWith("--")) fail(`There is no ${arg}.`);
  else paths.push(arg);
}
function fail(why: string): never {
  console.error(`${why}\n\n${HELP}`);
  process.exit(2);
}
if (flags.has("--help") || !paths.length) {
  console.log(HELP);
  process.exit(flags.has("--help") ? 0 : 2);
}

const filesIn = (path: string): string[] =>
  statSync(path).isDirectory()
    ? readdirSync(path, { withFileTypes: true }).filter((e) => !e.isSymbolicLink() && e.name !== "node_modules" && !e.name.startsWith(".")).flatMap((e) => filesIn(join(path, e.name)))
    : /\.[jt]sx$/.test(path) ? [path] : [];
const skip = flags.get("--skip") ?? [];
const css = (flags.get("--tokens") ?? []).map((f) => readFileSync(f, "utf8")).join("\n");
const options = { config: defaultConfig, from: flags.get("--from")?.at(-1) ?? "cordwain/style", tokenOf: tokenFinder(css, flags.get("--prefix")?.at(-1) ?? "ls", defaultConfig) };

let [done, files, directional] = [0, 0, 0];
const reasons = new Map<string, number>();
for (const file of new Set(paths.flatMap(filesIn))) {
  if (skip.some((s) => file.includes(s))) continue;
  const result = convert(readFileSync(file, "utf8"), file, options);
  done += result.done;
  directional += result.directional;
  if (result.done) files++;
  for (const { line, why } of result.left) {
    reasons.set(why, (reasons.get(why) ?? 0) + 1);
    if (flags.has("--all")) console.log(`${relative(process.cwd(), file)}:${line}  ${why}`);
  }
  if (result.done && flags.has("--write")) writeFileSync(file, result.code);
}
console.log(`${flags.has("--write") ? "Changed" : "Would change"} ${done} elements in ${files} files. Left ${[...reasons.values()].reduce((a, b) => a + b, 0)} as they are:`);
for (const [why, count] of [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${String(count).padStart(5)}  ${why}`);
if (directional) console.log(`${directional} values named a left or right side and now follow the writing direction.`);
