import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { readParts, type Part } from "./props";

/** The groups in the order of the list, each with its file. */
export const GROUPS = [
  ["actions", "Doing"], ["forms", "Asking"], ["choices", "Choosing"], ["dates", "Dates and times"], ["overlays", "Above the page"], ["ways", "Finding the way"], ["data", "Rows and trees"], ["states", "How it is going"], ["content", "Content"], ["layout", "Order on the page"],
] as const;
export const WORDS = [["start", "Start", "Set it up, and write the first style"], ["themes", "Themes", "Light, dark, your own from one colour, and the check for contrast"], ["motion", "Motion", "Springs, things a finger can catch, and leaving"]] as const;

export interface Shown {
  readonly say: string;
  readonly code: string;
}
export interface PageData {
  readonly name: string;
  readonly slug: string;
  readonly group: string;
  readonly file: string;
  readonly doc: string;
  readonly when: string;
  readonly code: string;
  readonly keys: readonly (readonly [string, string])[];
  readonly reads: string;
  readonly yes: Shown;
  readonly no: Shown;
  readonly parts: readonly Part[];
}
export const slugOf = (name: string): string => name.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();

const dedent = (text: string) => {
  const lines = text.split("\n");
  const by = Math.min(...lines.slice(1).filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length));
  return lines.map((l, i) => (i && Number.isFinite(by) ? l.slice(by) : l)).join("\n");
};

/** A literal as it is written. Anything else in the words of a page is a mistake, and says where. */
function valueOf(node: ts.Expression): unknown {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(valueOf);
  throw new Error(`${node.getSourceFile().fileName}: ${node.getText().slice(0, 60)} is no plain text`);
}

function readFile(path: string): ReadonlyMap<string, Record<string, unknown>> {
  const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const imports = new Map<string, string>();
  const consts = new Map<string, string>();
  let pages: ts.ObjectLiteralExpression | undefined;
  for (const s of file.statements) {
    if (ts.isImportDeclaration(s) && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings)) for (const e of s.importClause.namedBindings.elements) imports.set(e.name.text, (e.isTypeOnly ? "type " : "") + (s.moduleSpecifier as ts.StringLiteral).text);
    if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) consts.set(s.name.text, s.getText());
    if (!ts.isVariableStatement(s)) continue;
    for (const d of s.declarationList.declarations) {
      if (d.name.getText() === "pages" && d.initializer && ts.isObjectLiteralExpression(d.initializer)) pages = d.initializer;
      else consts.set(d.name.getText(), s.getText());
    }
  }
  if (!pages) throw new Error(`${path} has no pages`);

  /** The example as somebody would write it: with its imports, and with what it uses from the top of the file. */
  const sourceOf = (method: ts.MethodDeclaration, whole: boolean): string => {
    const used = new Set<string>();
    const names = (text: string) => {
      for (const [name] of text.matchAll(/[A-Za-z_$][\w$]*/g)) {
        if (used.has(name)) continue;
        if (consts.has(name)) {
          used.add(name);
          names(consts.get(name)!);
        } else if (imports.has(name)) used.add(name);
      }
    };
    const body = method.body!;
    const [only] = body.statements;
    let code: string;
    if (body.statements.length === 1 && only && ts.isReturnStatement(only) && only.expression) {
      const inner = ts.isParenthesizedExpression(only.expression) ? only.expression.expression : only.expression;
      code = dedent(`${" ".repeat(file.getLineAndCharacterOfPosition(inner.getStart()).character)}${inner.getText()}`.trimStart());
      names(code);
      if (!whole) return code;
    } else {
      names(body.getText());
      code = `function Example() ${dedent(body.getText())}`;
      if (!whole) return code;
    }
    const from = new Map<string, string[]>();
    for (const name of [...used].sort()) {
      const [where, kind = ""] = (imports.get(name) ?? "").split(" ").reverse();
      if (where && !where.startsWith(".")) from.set(where, [...(from.get(where) ?? []), `${kind && "type "}${name}`]);
    }
    const top = [...from].map(([where, what]) => `import { ${what.join(", ")} } from "${where}";`);
    const own = [...consts].filter(([name]) => used.has(name)).map(([, text]) => dedent(text));
    return [top.join("\n"), own.join("\n"), code].filter(Boolean).join("\n\n");
  };
  const objectOf = (node: ts.ObjectLiteralExpression, whole: boolean): Record<string, unknown> => Object.fromEntries(node.properties.map((p) => {
    if (ts.isMethodDeclaration(p)) return ["code", sourceOf(p, whole)];
    if (!ts.isPropertyAssignment(p)) throw new Error(`${path}: ${p.getText().slice(0, 60)} cannot be read`);
    return [p.name.getText().replace(/"/g, ""), ts.isObjectLiteralExpression(p.initializer) ? objectOf(p.initializer, false) : valueOf(p.initializer)];
  }));
  return new Map(pages.properties.map((p) => {
    if (!ts.isPropertyAssignment(p) || !ts.isObjectLiteralExpression(p.initializer)) throw new Error(`${path}: a page is an object`);
    return [p.name.getText(), objectOf(p.initializer, true)];
  }));
}

/** Every page with its words, its code and the props of what it is about. */
export function readPages(root: string): readonly PageData[] {
  const parts = readParts(root);
  const pages = GROUPS.flatMap(([file, group]) => [...readFile(resolve(root, `site/pages/${file}.tsx`))].map(([name, page]): PageData => {
    const about = [name, ...((page.parts as string[] | undefined) ?? [])].map((n) => {
      const part = parts.get(n);
      if (!part) throw new Error(`site/pages/${file}.tsx: the kit has no part called ${n}`);
      return part;
    });
    return { name, slug: slugOf(name), group, file, doc: about[0]!.doc, keys: [], ...(page as unknown as Pick<PageData, "when" | "code" | "reads" | "yes" | "no">), parts: about };
  }));
  const told = new Set(pages.flatMap((p) => p.parts.map((x) => x.name)));
  const missing = [...parts.keys()].filter((n) => !told.has(n));
  if (missing.length) throw new Error(`No page tells about ${missing.join(", ")}`);
  return pages;
}
