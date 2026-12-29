/**
 * Compiles the phone kit when Cordwain itself is built (and in its tests): the native back end turns every
 * `baseStyle` of `src/kit-native` into frozen tables, read by `src/kit-native/compiled.ts`.
 */
import { formatDiagnostics } from "./src/compiler/session";
import { getWasmCompiler } from "./src/compiler/wasm";
import { defaultConfig } from "./src/style/config";
import { touchConfig } from "./src/kit-native/touch";

export const KIT_FILE = /[\\/]src[\\/]kit-native[\\/][^\\/]+\.tsx?$/;

/** The end of the JSON object that starts at `from`, or -1. */
function closing(code: string, from: number): number {
  let depth = 0;
  let quoted = false;
  for (let i = from; i < code.length; i++) {
    const ch = code[i];
    if (quoted) {
      if (ch === "\\") i++;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}

/** What the kit's reader never looks at is left out of the package. */
const unused = new Set(["o", "deps", "keys"]);
const lean = (key: string, value: unknown) => (unused.has(key) || (key === "r" && typeof value === "string") ? undefined : value);

export function compileKit(code: string, file: string, wasmPath?: string): string | null {
  if (!/\bbaseStyle\s*\(/.test(code)) return null;
  const result = getWasmCompiler(wasmPath).compile({ file, code, config: touchConfig(defaultConfig), sources: ["../style"], target: "native", emitCode: true });
  if (result.problems.length) throw new Error(formatDiagnostics(file, code, result.problems));
  const out = result.code;
  if (!out) return null;
  // A style that is put together at run time would bring the whole runtime with it.
  if (/__cw(Sub|Merge|State|MergeEntries)\(/.test(out)) throw new Error(`${file}: a style of the phone kit must be a constant at the top of the file, not built inside a component.`);
  const from = out.indexOf("__cwTable(") + "__cwTable(".length;
  const to = closing(out, from);
  if (to < from) throw new Error(`${file}: the compiled table could not be read.`);
  const table = JSON.stringify(JSON.parse(out.slice(from, to + 1)), lean);
  const dynamic = /"slots":|"k":"(fluid|vp|font)"/.exec(table);
  if (dynamic) throw new Error(`${file}: the phone kit has no reader for ${dynamic[0]}.`);
  return (out.slice(0, from) + table + out.slice(to + 1))
    .replace(/import \{[^}]*\} from "cordwain\/native";/, 'import { createTable as __cwTable, resolveProps as __cwProps } from "./compiled";')
    .replace(/import \{ baseStyle \} from "\.\.\/style";\n?/, "")
    // What is the same in every theme is written as a ready object; the reader wants the entry itself.
    .replace(/\b__cw\.(\w+)\.p\b/g, "__cwProps(__cw.$1)")
    // So that a bundler drops the tables of the components an app does not use.
    .replace(/\b__cw(Table|Props)\(/g, "/* @__PURE__ */ __cw$1(");
}
