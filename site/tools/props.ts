import { resolve } from "node:path";
import ts from "typescript";

export interface Prop {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly fallback?: string;
  readonly doc: string;
}
export interface Part {
  readonly name: string;
  readonly doc: string;
  readonly props: readonly Prop[];
  /** What the types in the props are made of, each once. */
  readonly types: readonly { readonly name: string; readonly text: string }[];
  /** The element whose own attributes it takes too, such as "button". */
  readonly also?: string;
}

/** What means the same everywhere is said once. */
const COMMON: Readonly<Record<string, string>> = {
  label: "Its name, also for a screen reader.", value: "What is chosen or written now.", onChange: "Told the new value.", disabled: "Cannot be used, and is not sent.", readOnly: "Can be read and copied, not changed.", name: "Its name in a form.", children: "What is in it.",
  size: "How tall it is.", placeholder: "Shown while it is empty.", hint: "Help below it.", error: "What is wrong, below it.", optional: "Says so beside the label.", aside: "At the other end of the title or label.", hideLabel: "Keeps the name for screen readers only.", options: "What there is to choose from.",
  min: "The smallest it can be.", max: "The largest it can be.", step: "How far one press goes.", placement: "On which side it opens. It turns round when there is no room.", open: "Whether it is open.", onOpenChange: "Told when it opens or closes.", onClose: "Told that somebody wants it closed.", title: "Its title, also its name.", description: "One sentence under the title.",
  footer: "Buttons at the bottom.", icon: "A sign before the text.", iconEnd: "A sign after the text.", id: "The id of the control.", ref: "The element.", format: "Writes the value for people.", locale: "The language, such as \"de\". Default: the language of the page.", trigger: "What opens it. Spread the props onto a button.", items: "What is in it, in order.", many: "Any number of them instead of one.",
  as: "The element it becomes.", gap: "Space between, in pixels.", rows: "The data, one object for each row.", columns: "What each column is called and shows.", rowKey: "What makes a row this row and no other.", empty: "Shown when there is nothing.", selected: "What is chosen.", required: "A form does not go without it.", shortcut: "Keys to show, such as \"Mod K\".", checked: "Whether it is on.", onSelect: "Told what was chosen.",
};
const say = (parts: readonly ts.SymbolDisplayPart[]) => parts.map((p) => p.text).join("").replace(/\s+/g, " ").trim();

/** TypeScript gives no comment to a prop that is written on the same line as the bracket before it. */
const besides = (node: ts.Node): string => /\/\*\*\s*([^*]*?)\s*\*\/\s*$/.exec(node.getSourceFile().text.slice(node.pos, node.getStart()))?.[1] ?? "";

/** Reads every component the kit exports, with its props, their defaults and what the source says about them. */
export function readParts(root: string, entry = "packages/cordwain/src/components/index.ts", attributes?: Map<string, Set<string>>): ReadonlyMap<string, Part> {
  entry = resolve(root, entry);
  const { config } = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent({ ...config, files: [entry], include: [] }, ts.sys, root);
  const program = ts.createProgram([entry], { ...options, noEmit: true });
  const checker = program.getTypeChecker();
  const own = resolve(root, "packages/cordwain/src");
  const found = new Map<string, Part>();
  const flat = (text: string) => text.replace(/\/\*\*[\s\S]*?\*\//g, "").replace(/readonly /g, "").replace(/\s+/g, " ").trim();
  /** The kit's own types that a prop names, one level and what they name themselves. */
  const typesIn = (node: ts.Node, into: Map<string, string>): void => {
    if (ts.isTypeReferenceNode(node)) {
      const named = checker.getSymbolAtLocation(node.typeName);
      const type = named && named.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(named) : named;
      const where = type?.declarations?.find((d) => ts.isInterfaceDeclaration(d) || ts.isTypeAliasDeclaration(d));
      if (type && where?.getSourceFile().fileName.startsWith(own) && !into.has(type.name) && into.size < 6) {
        into.set(type.name, "");
        if (ts.isTypeAliasDeclaration(where)) into.set(type.name, flat(where.type.getText()));
        else {
          const all = checker.getDeclaredTypeOfSymbol(type).getProperties().filter((p) => p.declarations?.[0]?.getSourceFile().fileName.startsWith(own));
          into.set(type.name, `{ ${all.map((p) => flat(p.declarations![0]!.getText()).replace(/;$/, "")).join("; ")} }`);
        }
        ts.forEachChild(where, (n) => typesIn(n, into));
      }
    }
    ts.forEachChild(node, (n) => typesIn(n, into));
  };

  for (const exported of checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(entry)!)!)) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const at = symbol.valueDeclaration;
    if (at?.getSourceFile().fileName === resolve(own, "kit-native/absent.ts")) continue;
    if (!at || !/^[A-Z]/.test(exported.name) || /.Icon$/.test(exported.name)) continue;
    const call = checker.getTypeOfSymbolAtLocation(symbol, at).getCallSignatures()[0];
    if (!call) continue;
    const made = ts.isVariableDeclaration(at) && at.initializer ? at.initializer : at;
    const input = ts.isFunctionLike(made) ? made.parameters[0] : undefined;
    const defaults = new Map<string, string>();
    if (input && ts.isObjectBindingPattern(input.name)) for (const e of input.name.elements) if (e.initializer) defaults.set((e.propertyName ?? e.name).getText(), e.initializer.getText());
    const taken = call.parameters[0];
    const props: Prop[] = [];
    const inherited = new Set<string>();
    attributes?.set(exported.name, inherited);
    const types = new Map<string, string>();
    let also: string | undefined;
    if (taken) for (const p of checker.getTypeOfSymbolAtLocation(taken, at).getProperties()) {
      const where = p.declarations?.[0];
      // What every element has is not listed again on every page.
      if (!where || !where.getSourceFile().fileName.startsWith(own)) {
        inherited.add(p.name);
        const holder = where?.parent;
        if (holder && ts.isInterfaceDeclaration(holder)) also ??= /^(\w+?)HTMLAttributes$/.exec(holder.name.text)?.[1]?.toLowerCase();
        continue;
      }
      if (p.name === "className" || p.name === "style") {
        inherited.add(p.name);
        continue;
      }
      for (const d of p.declarations ?? []) if (ts.isPropertySignature(d) && d.type) typesIn(d.type, types);
      const optional = Boolean(p.flags & ts.SymbolFlags.Optional);
      // With `many` or without: a prop of two shapes has two types.
      const said = [...new Set((p.declarations ?? []).flatMap((d) => (ts.isPropertySignature(d) && d.type ? [d.type.getText()] : [])))];
      const node = said.length ? said.join(" | ") : checker.typeToString(checker.getTypeOfSymbolAtLocation(p, at), at, ts.TypeFormatFlags.NoTruncation);
      const fallback = defaults.get(p.name);
      props.push({ name: p.name, type: node.replace(/\s+/g, " ").replace(/readonly /g, "").replace(/ \| undefined$/, ""), required: !optional, ...(fallback !== undefined && { fallback }), doc: say(p.getDocumentationComment(checker)) || besides(where) || (COMMON[p.name] ?? "") });
    }
    props.sort((a, b) => Number(b.required) - Number(a.required));
    found.set(exported.name, { name: exported.name, doc: say(symbol.getDocumentationComment(checker)), props, types: [...types].map(([name, text]) => ({ name, text })), ...(also && { also }) });
  }
  return found;
}
