import type { CompileResult, ComponentPosition, Diagnostic } from "../compiler/wasm";
import missing from "../kit-native/missing.json";

export function phoneDiagnostics(result: CompileResult, source: string): Diagnostic[] {
  const diagnostics = [...result.problems];
  const imports = new Map(result.componentImports?.map(entry => [entry.binding, entry]));
  const used = new Set<number>();

  function check(name: string, position: ComponentPosition, prop?: string) {
    const gap = missing.find(entry => entry.name === name && entry.prop === prop);
    if (!gap) return;
    const { start, end, line, column } = position;
    const lines = source.slice(start, end).split("\n");
    const what = prop ? `${name} has no prop "${prop}"` : `${name} does not exist`;
    diagnostics.push({
      code: "CW035", severity: "error", start, end, line, column,
      endLine: line + lines.length - 1,
      endColumn: lines.length === 1 ? column + end - start : lines.at(-1)!.length + 1,
      message: `${what} on the phone. ${gap.reason} ${gap.instead}`,
    });
  }

  for (const tag of result.jsxUses ?? []) {
    const entry = imports.get(tag.binding);
    if (!entry) continue;
    used.add(tag.binding);
    const name = tag.name || entry.name;
    check(name, tag);
    for (const attr of tag.attributes ?? []) check(name, attr, attr.name);
  }
  for (const entry of imports.values()) {
    if (!used.has(entry.binding) && entry.name !== "*") check(entry.name, entry);
  }
  return diagnostics.sort((a, b) => a.start - b.start);
}
