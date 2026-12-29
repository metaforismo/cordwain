import ts from "typescript";
import { atom, checkSides, conditionsOf, dynamicAtom, keyOf, type Atom, type Origin, type Target, type Value } from "../style/atoms";
import type { Config } from "../style/config";
import { StyleError } from "../style/error";
import { flatten, isNothing, unique, writes } from "../style/resolve";
import { bare, evaluate, follow, initializerOf, propertyName, type Known } from "./evaluate";
import { Scopes } from "./scope";
import { atomsIn, branch, classText, hasValue, isPure, variableText, type Test, type Tree } from "./tree";

export interface Problem {
  readonly message: string;
  /** Position in the source, from 0. */
  readonly start: number;
  readonly line: number;
  readonly column: number;
}

export interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface Compilation {
  readonly edits: readonly Edit[];
  readonly atoms: readonly Atom[];
  readonly problems: readonly Problem[];
  /** Helpers the new code calls. */
  readonly helpers: ReadonlySet<Helper>;
  /** Where an import can be added: after "use client" and the like. */
  readonly head: number;
}

export type Helper = "merge" | "dyn" | "is";

export interface CompileOptions {
  readonly config: Config;
  /** Whether an import path is the one `style` comes from. */
  readonly isSource: (specifier: string) => boolean;
}

/** One value as the source has it: known, asked for, or only there at run time. */
type Node =
  | { readonly kind: "nothing" }
  | { readonly kind: "value"; readonly value: Value | true }
  | { readonly kind: "dynamic"; readonly text: string; readonly sure: boolean }
  | { readonly kind: "if"; readonly test: Test; readonly yes: Node; readonly no: Node }
  | { readonly kind: "map"; readonly entries: readonly (readonly [string, Located])[] };
interface Located {
  readonly node: Node;
  readonly at: ts.Node;
}

type Layer =
  | { readonly kind: "object"; readonly entries: readonly (readonly [string, Located])[]; readonly at: ts.Node }
  /** A class name written as text, or a style from somewhere else. */
  | { readonly kind: "names"; readonly names: string }
  | { readonly kind: "other"; readonly text: string };

class Mistake extends Error {
  constructor(message: string, readonly node: ts.Node) {
    super(message);
  }
}

/** Thrown while reading a constant from somewhere else in the file, when it holds more than constants. */
const UNKNOWN = Symbol("unknown");

const NOTHING: Node = { kind: "nothing" };
const entriesOf = (node: Node) => (node.kind === "map" ? node.entries : undefined);
const nested = (value: Located) => (value.node.kind === "map" ? value.node.entries : undefined);

export function compile(code: string, fileName: string, { config, isSource }: CompileOptions): Compilation {
  const kind = /\.[mc]?tsx?$/.test(fileName) ? (fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS) : ts.ScriptKind.JSX;
  const file = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, kind);
  const scopes = new Scopes(file);
  const edits: Edit[] = [];
  const atoms: Atom[] = [];
  const problems: Problem[] = [];
  const helpers = new Set<Helper>();

  const functions = new Map<ts.Node, Origin>();
  const wholes = new Set<ts.Node>();
  for (const s of file.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier) || !isSource(s.moduleSpecifier.text) || s.importClause?.isTypeOnly) continue;
    const bindings = s.importClause?.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) wholes.add(bindings);
    if (bindings && ts.isNamedImports(bindings)) {
      for (const e of bindings.elements) {
        const name = (e.propertyName ?? e.name).text;
        if (!e.isTypeOnly && (name === "style" || name === "baseStyle")) functions.set(e, name === "style" ? "app" : "base");
      }
    }
  }

  const report = (message: string, node: ts.Node) => {
    const start = node.getStart(file);
    const { line, character } = file.getLineAndCharacterOfPosition(start);
    if (!problems.some((p) => p.start === start && p.message === message)) problems.push({ message, start, line: line + 1, column: character + 1 });
  };
  const originOf = (node: ts.Expression): Origin | undefined => {
    if (!ts.isIdentifier(node)) return undefined;
    const declaration = scopes.lookup(node);
    return declaration && functions.get(declaration);
  };
  const isStyleCall = (node: ts.Node): node is ts.CallExpression => ts.isCallExpression(node) && originOf(node.expression) !== undefined;

  /** The source of a node with the style calls inside it already compiled. */
  function textOf(node: ts.Node): string {
    const inner: Edit[] = [];
    const visit = (n: ts.Node): void => {
      if (isStyleCall(n)) inner.push({ start: n.getStart(file), end: n.end, text: compileCall(n).expression });
      else ts.forEachChild(n, visit);
    };
    visit(node);
    const start = node.getStart(file);
    let out = "";
    let from = start;
    for (const edit of inner) {
      out += code.slice(from, edit.start) + edit.text;
      from = edit.end;
    }
    return out + code.slice(from, node.end);
  }

  /** Above 0 while reading a constant defined elsewhere: its names may mean something else here, so only plain values count. */
  let strict = 0;
  function constant<T>(read: () => T): T | undefined {
    strict++;
    try {
      return read();
    } catch (error) {
      if (error === UNKNOWN) return undefined;
      throw error;
    } finally {
      strict--;
    }
  }

  /** What has to be asked once, in the order of the source, before the classes are chosen. */
  let temps: { readonly name: string; readonly text: string; readonly guard: string }[] = [];
  let guards: readonly string[] = [];
  let counter = 0;
  function under<T>(guard: string, run: () => T): T {
    const before = guards;
    guards = [...before, guard];
    try {
      return run();
    } finally {
      guards = before;
    }
  }
  /** Text that can be repeated or left out: the expression itself, or the name of a variable that holds its value. */
  function repeatable(node: ts.Expression): Test {
    if (strict) throw UNKNOWN;
    const inner = bare(node);
    const text = textOf(inner);
    if (isPure(inner)) return { text: /^[\w.$]+$/.test(text) ? text : `(${text})`, pure: true };
    if (hasAwait(inner)) throw new Mistake("await and yield cannot be inside a style. Put the value in a variable above.", node);
    const name = `__${counter++}`;
    temps.push({ name, text, guard: guards.join(" && ") });
    return { text: name, pure: true };
  }
  function hasAwait(node: ts.Node): boolean {
    if (ts.isAwaitExpression(node) || ts.isYieldExpression(node)) return true;
    return !ts.isFunctionLike(node) && (ts.forEachChild(node, hasAwait) ?? false);
  }
  function choose<T>(test: Test, yes: () => T, no: () => T): [T, T] {
    return [under(test.text, yes), under(`!${test.text}`, no)];
  }

  /** `MAP[key]` for a constant MAP: one test for every entry. */
  function choices<T>(node: ts.Expression, read: (value: ts.Expression) => T): { test: Test; value: T }[] | undefined {
    if (!ts.isElementAccessExpression(node) || node.questionDotToken) return undefined;
    const object = follow(node.expression, scopes);
    if (!ts.isObjectLiteralExpression(object) || object.properties.length > 24) return undefined;
    const names = object.properties.map((p) => (ts.isPropertyAssignment(p) ? propertyName(p.name) : undefined));
    if (names.some((n, i) => n === undefined || names.indexOf(n) !== i)) return undefined;
    const values = constant(() => object.properties.map((p) => read((p as ts.PropertyAssignment).initializer)));
    if (!values) return undefined;
    const key = repeatable(node.argumentExpression);
    return values.map((value, i) => ({ test: { text: `(${key.text} == ${JSON.stringify(names[i])})`, pure: true }, value }));
  }

  const boolean = (node: ts.Expression): boolean => {
    node = bare(node);
    if (ts.isPrefixUnaryExpression(node)) return node.operator === ts.SyntaxKind.ExclamationToken;
    if (!ts.isBinaryExpression(node)) return node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword;
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken || op === ts.SyntaxKind.BarBarToken) return boolean(node.left) && boolean(node.right);
    return op >= ts.SyntaxKind.LessThanToken && op <= ts.SyntaxKind.ExclamationEqualsEqualsToken;
  };

  const known = (value: Known, at: ts.Node): Node => {
    if (isNothing(value) && value !== "") return NOTHING;
    if (Array.isArray(value)) throw new Mistake("A value cannot be a list.", at);
    if (typeof value === "object") return { kind: "map", entries: Object.entries(value as Record<string, Known>).map(([k, v]) => [k, { node: known(v, at), at }]) };
    if (value === "") return NOTHING;
    return { kind: "value", value: value as Value | true };
  };

  function valueOf(source: ts.Expression): Node {
    const own = bare(source);
    if (ts.isObjectLiteralExpression(own)) return { kind: "map", entries: objectOf(own) };
    const value = evaluate(own, scopes);
    if (value) return known(value.value, source);
    if (ts.isObjectLiteralExpression(follow(own, scopes))) throw new Mistake("This object holds values only known while the app runs. Write them here.", source);
    if (ts.isArrayLiteralExpression(own)) throw new Mistake("A value cannot be a list.", source);
    if (ts.isConditionalExpression(own)) {
      const answer = evaluate(own.condition, scopes);
      if (answer) return valueOf(answer.value ? own.whenTrue : own.whenFalse);
      const test = repeatable(own.condition);
      const [yes, no] = choose(test, () => valueOf(own.whenTrue), () => valueOf(own.whenFalse));
      return { kind: "if", test, yes, no };
    }
    // `count && 4` is 0 when count is 0, and 0 is a length. Only a real yes or no can choose between classes.
    if (ts.isBinaryExpression(own) && own.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && boolean(own.left)) {
      const test = repeatable(own.left);
      return { kind: "if", test, yes: under(test.text, () => valueOf(own.right)), no: NOTHING };
    }
    const list = choices(own, valueOf);
    if (list) return list.reduceRight<Node>((no, { test, value: yes }) => ({ kind: "if", test, yes, no }), NOTHING);
    const sure = ts.isTemplateExpression(own) && [own.head, ...own.templateSpans.map((t) => t.literal)].some((t) => t.text.trim() !== "");
    return { kind: "dynamic", text: repeatable(own).text, sure };
  }

  function objectOf(node: ts.ObjectLiteralExpression): (readonly [string, Located])[] {
    // As JavaScript does it: a later key replaces an earlier one, in the place of the first.
    const out = new Map<string, Located>();
    for (const p of node.properties) {
      if (ts.isSpreadAssignment(p)) {
        const own = bare(p.expression);
        const inner = ts.isObjectLiteralExpression(own) ? undefined : evaluate(own, scopes);
        if (inner && isNothing(inner.value)) continue;
        const entries = ts.isObjectLiteralExpression(own) ? objectOf(own) : inner && entriesOf(known(inner.value, p));
        if (!entries) throw new Mistake("What is spread here is not known when the app is built. Pass it as another argument: style({ … }, other).", p);
        for (const [name, value] of entries) out.set(name, value);
        continue;
      }
      if (ts.isShorthandPropertyAssignment(p)) {
        out.set(p.name.text, { node: valueOf(p.name), at: p });
        continue;
      }
      if (!ts.isPropertyAssignment(p)) throw new Mistake("A style object holds values, not functions.", p);
      const computed = ts.isComputedPropertyName(p.name) ? evaluate(p.name.expression, scopes) : undefined;
      const name = propertyName(p.name) ?? (typeof computed?.value === "string" ? computed.value : undefined);
      if (name === undefined) throw new Mistake("The name of a property or condition has to be known when the app is built.", p.name);
      out.set(name, { node: valueOf(p.initializer), at: p });
    }
    return [...out];
  }

  const when = (test: Test, value: Located, yes: boolean): Located => ({
    at: value.at,
    node: yes ? { kind: "if", test, yes: value.node, no: NOTHING } : { kind: "if", test, yes: NOTHING, no: value.node },
  });
  /** `on && { a, b }` is `{ a: on ? a : nothing, b: … }`, also for the parts of a pseudo element. */
  function guard(layer: Layer, test: Test, yes: boolean): Layer | undefined {
    if (layer.kind !== "object") return undefined;
    const entries = layer.entries.map(([name, value]) => {
      if (!name.startsWith("::") || value.node.kind !== "map") return [name, when(test, value, yes)] as const;
      return [name, { at: value.at, node: { kind: "map", entries: value.node.entries.map(([n, v]) => [n, when(test, v, yes)] as const) } }] as const;
    });
    return { ...layer, entries };
  }

  /** A choice between styles that are not all written here stays a choice, with each side compiled. */
  const either = (test: string, yes: readonly Layer[], no: readonly Layer[] | undefined, origin: Origin): Layer[] => [
    { kind: "other", text: no ? `(${test} ? ${side(yes, origin)} : ${side(no, origin)})` : `(${test} && ${side(yes, origin)})` },
  ];
  const side = (layers: readonly Layer[], origin: Origin): string => {
    const [only, more] = layers;
    return only?.kind === "other" && !more ? only.text : emit(layers, origin).expression;
  };
  function pair(test: Test, yes: readonly Layer[], no: readonly Layer[], origin: Origin): Layer[] {
    const guarded = [...yes.map((l) => guard(l, test, true)), ...no.map((l) => guard(l, test, false))];
    if (guarded.every((l) => l !== undefined)) return guarded;
    return either(test.text, yes, no.length ? no : undefined, origin);
  }

  function layersOf(source: ts.Expression, origin: Origin): Layer[] {
    const own = bare(source);
    const other = (): Layer[] => {
      if (strict) throw UNKNOWN;
      return [{ kind: "other", text: textOf(own) }];
    };
    if (ts.isObjectLiteralExpression(own)) {
      const names = own.properties.map((p) => p.name && propertyName(p.name));
      if (!names.includes("className") && !names.includes("style")) return [{ kind: "object", entries: objectOf(own), at: own }];
      const only = own.properties.length === 1 ? own.properties[0] : undefined;
      const text = only && ts.isPropertyAssignment(only) && names[0] === "className" ? evaluate(only.initializer, scopes) : undefined;
      return typeof text?.value === "string" && /^[\w :.-]*$/.test(text.value) ? [{ kind: "names", names: text.value }] : other();
    }
    if (isStyleCall(own)) return originOf(own.expression) === origin ? own.arguments.flatMap((a) => layersOf(argument(a), origin)) : other();
    const value = evaluate(own, scopes);
    if (value) {
      if (isNothing(value.value)) return [];
      const entries = entriesOf(known(value.value, source));
      if (entries) return entries.some(([n]) => n === "className" || n === "style") ? other() : [{ kind: "object", entries, at: source }];
      throw new Mistake(`${JSON.stringify(value.value)} is not a style. Pass an object.`, source);
    }
    const first = initializerOf(own, scopes);
    if (first && ts.isObjectLiteralExpression(first) && follow(own, scopes) === own && !first.properties.some((p) => p.name && /^(className|style)$/.test(propertyName(p.name) ?? ""))) {
      throw new Mistake("This object can change before it gets here. Add `as const` where it is written, or wrap it in style() there.", source);
    }
    const target = follow(own, scopes);
    if (target !== own) {
      if (ts.isObjectLiteralExpression(target) && !target.properties.some((p) => p.name && /^(className|style)$/.test(propertyName(p.name) ?? ""))) {
        throw new Mistake("This object holds values only known while the app runs. Wrap it in style() where it is written.", source);
      }
      return (isStyleCall(target) ? constant(() => layersOf(target, origin)) : undefined) ?? other();
    }
    if (ts.isConditionalExpression(own)) {
      const test = repeatable(own.condition);
      const [yes, no] = choose(test, () => layersOf(own.whenTrue, origin), () => layersOf(own.whenFalse, origin));
      return pair(test, yes, no, origin);
    }
    if (ts.isBinaryExpression(own)) {
      const op = own.operatorToken.kind;
      if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
        const test = repeatable(own.left);
        return pair(test, under(test.text, () => layersOf(own.right, origin)), [], origin);
      }
      if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
        const left = repeatable(own.left).text;
        const found = op === ts.SyntaxKind.BarBarToken ? left : `${left} != null`;
        return [{ kind: "other", text: `(${found} ? ${left} : ${under(`!(${found})`, () => side(layersOf(own.right, origin), origin))})` }];
      }
    }
    const list = choices(own, (v) => layersOf(v, origin));
    if (list) {
      const all = list.map(({ test, value: v }) => v.map((l) => guard(l, test, true)));
      if (all.flat().every((l) => l !== undefined)) return all.flat() as Layer[];
    }
    return other();
  }

  const argument = (node: ts.Expression): ts.Expression => {
    if (ts.isSpreadElement(node)) throw new Mistake("A list cannot be spread into style(). Pass each style by itself.", node);
    return node;
  };

  /** The classes for a run of objects, as strings of code. */
  function group(layers: readonly Layer[], origin: Origin): { names: string[]; trees: Tree[]; variables: [string, Tree][] } {
    const names: string[] = [];
    const slots = new Map<string, { target: Target; conditions: string[]; tree: Tree }>();
    for (const layer of layers) {
      if (layer.kind === "names") names.push(...layer.names.split(/\s+/).filter(Boolean));
      if (layer.kind !== "object") continue;
      const located = <T>(at: ts.Node, run: () => T): T => {
        try {
          return run();
        } catch (error) {
          throw error instanceof StyleError ? new Mistake(error.message, at) : error;
        }
      };
      const all: { target: Target; value: Located }[] = [];
      for (const entry of layer.entries) {
        // One bad property should not hide the next.
        try {
          all.push(...located(entry[1].at, () => writes([entry], nested)));
        } catch (error) {
          if (!(error instanceof Mistake)) throw error;
          report(error.message, error.node);
        }
      }
      all.sort((a, b) => a.target.level - b.target.level);
      for (const { target, value } of all) {
        try {
          write(target, value, located);
        } catch (error) {
          if (!(error instanceof Mistake)) throw error;
          report(error.message, error.node);
        }
      }
      located(layer.at, () => checkSides([...slots].filter(([, s]) => atomsIn(s.tree).length).map(([, s]) => keyOf(s.target))));
    }

    function write(target: Target, value: Located, located: <T>(at: ts.Node, run: () => T) => T): void {
      const key = keyOf(target);
      const conditions = new Map<string, string[]>([["", []]]);
      const collect = ({ node, at }: Located): void => {
        if (node.kind === "if") {
          collect({ node: node.yes, at });
          collect({ node: node.no, at });
        } else if (node.kind === "map") {
          const flat = located(at, () => flatten(node.entries, nested));
          const keys = located(at, () => unique(flat, config));
          flat.forEach((e, i) => conditions.set(keys[i]!, [...e.names]));
        }
      };
      collect(value);
      for (const slot of slots.values()) if (keyOf(slot.target) === key) conditions.set(located(value.at, () => unique([{ names: slot.conditions }], config)[0]!), slot.conditions);

      const next: [string, { target: Target; conditions: string[]; tree: Tree }][] = [];
      for (const [name, list] of conditions) {
        const id = `${key}|${name}`;
        const rest = slots.get(id)?.tree ?? null;
        next.push([id, { target, conditions: list, tree: located(value.at, () => place(value.node, value.at, target, name, list, rest)) }]);
      }
      for (const [id, slot] of next) slots.set(id, slot);
    }

    /** What the slot for one condition holds after this value is written over `rest`. */
    function place(node: Node, at: ts.Node, target: Target, name: string, list: readonly string[], rest: Tree): Tree {
      switch (node.kind) {
        case "nothing": return rest;
        case "value": return single(node, at, target, list, name === "", rest);
        case "dynamic": return single(node, at, target, list, name === "", rest);
        case "if": return branch(node.test, place(node.yes, at, target, name, list, rest), place(node.no, at, target, name, list, rest));
        case "map": {
          const flat = flatten(node.entries, nested);
          const keys = unique(flat, config);
          const base = flat[keys.indexOf("")]?.value;
          const mine = flat[keys.indexOf(name)]?.value;
          if (name === "") return base ? single(base.node, base.at, target, list, true, rest) : rest;
          // With a default the property starts again, so conditions from before are gone.
          const under = base ? single(base.node, base.at, target, [], false, rest) : rest;
          return mine ? single(mine.node, mine.at, target, list, true, under) : under;
        }
      }
    }

    /** `write` false: nothing is set here, but a value that is there still clears what was before. */
    function single(node: Node, at: ts.Node, target: Target, list: readonly string[], write: boolean, rest: Tree): Tree {
      const run = <T>(make: () => T): T => {
        try {
          return make();
        } catch (error) {
          throw error instanceof StyleError ? new Mistake(error.message, at) : error;
        }
      };
      switch (node.kind) {
        case "nothing": return rest;
        case "map": throw new Mistake("Put the choice inside each condition: { hover: on ? a : b }.", at);
        case "if": return branch(node.test, single(node.yes, at, target, list, write, rest), single(node.no, at, target, list, write, rest));
        case "value": {
          if (node.value === true && target.name !== "truncate" && target.name !== "container") throw new Mistake(`${target.name}: true is not a value.`, at);
          return write ? { atom: run(() => atom(target, conditionsOf(list, config), node.value as Value, origin, config)) } : null;
        }
        case "dynamic": {
          const made = run(() => dynamicAtom(target, conditionsOf(list, config), origin, config));
          const dynamic = target.dynamic;
          if ("refuse" in dynamic) return null;
          const { text } = node;
          const leaf: Tree = write ? { atom: made, value: `__dyn(${text}, ${dynamic.mode}, ${JSON.stringify(config.prefix)}, ${JSON.stringify(dynamic.path)})` } : null;
          if (node.sure) return leaf;
          return branch({ text: /^[\w.$]+$/.test(text) ? `(${text} || ${text} === 0)` : `__is(${text})`, pure: true }, leaf, rest);
        }
      }
    }

    const variables: [string, Tree][] = [];
    const trees: Tree[] = [];
    for (const { tree } of slots.values()) {
      atoms.push(...atomsIn(tree));
      trees.push(tree);
      if (hasValue(tree)) {
        const withValue = atomsIn(tree).map((a) => /var\((--x-[\w-]+)\)/.exec(a.rule)?.[1]).find((v) => v !== undefined);
        if (withValue) variables.push([withValue, tree]);
      }
    }
    return { names, trees, variables };
  }

  interface Output {
    readonly expression: string;
    /** Plain text when no question is left. */
    readonly className?: string;
    readonly parts?: { readonly className: string; readonly style: string | undefined };
    /** For a result inside a function: whether it can hold a `style`. */
    readonly hidden?: boolean;
  }
  const EMPTY: Output = { expression: '({ className: "" })', className: "" };
  const done = new Map<ts.CallExpression, Output>();

  function compileCall(call: ts.CallExpression): Output {
    const before = done.get(call);
    if (before) return before;
    const origin = originOf(call.expression)!;
    const outer = { temps, guards, strict };
    [temps, guards, strict] = [[], [], 0];
    let out = EMPTY;
    try {
      const layers: Layer[] = [];
      for (const a of call.arguments) {
        try {
          layers.push(...layersOf(argument(a), origin));
        } catch (error) {
          if (!(error instanceof Mistake)) throw error;
          report(error.message, error.node);
        }
      }
      out = hoist(emit(layers, origin));
    } catch (error) {
      if (!(error instanceof Mistake)) throw error;
      report(error.message, error.node);
    }
    ({ temps, guards, strict } = outer);
    if (/__is\(/.test(out.expression)) helpers.add("is");
    if (/__dyn\(/.test(out.expression)) helpers.add("dyn");
    if (/__merge\(/.test(out.expression)) helpers.add("merge");
    done.set(call, out);
    return out;
  }

  /** Puts the variables around the result, unless there is only one and it is read once whatever the answer. */
  function hoist(out: Output): Output {
    if (!temps.length) return out;
    const [first] = temps;
    const uses = out.expression.split(first!.name).length - 1;
    const swap = (text: string) => text.replaceAll(first!.name, () => `(${first!.text})`);
    if (temps.length === 1 && uses === 1 && !first!.guard && out.expression.split(" ? ").length <= 2) {
      return { expression: swap(out.expression), ...(out.parts && { parts: { className: swap(out.parts.className), style: out.parts.style && swap(out.parts.style) } }) };
    }
    const lines = temps.map(({ name, text, guard }) => `const ${name} = ${guard ? `${guard} ? (${text}) : undefined` : `(${text})`};`);
    return { expression: `(() => { ${lines.join(" ")} return ${out.expression}; })()`, hidden: out.parts?.style !== undefined || !out.parts };
  }

  function emit(layers: readonly Layer[], origin: Origin): Output {
    const runs: string[] = [];
    let current: Layer[] = [];
    let last: Output | undefined;
    const flush = () => {
      if (!current.length) return;
      const { names, trees, variables } = group(current, origin);
      const className = classText(names, trees);
      const style = variables.length ? `{ ${variables.map(([name, tree]) => `${JSON.stringify(name)}: ${variableText(tree)}`).join(", ")} }` : undefined;
      const body = `{ className: ${className}${style ? `, style: ${style}` : ""} }`;
      const isPlain = !style && /^"(?:[^"\\]|\\.)*"$/.test(className);
      last = { expression: `(${body})`, ...(isPlain && { className: JSON.parse(className) as string }), parts: { className, style } };
      runs.push(body);
      current = [];
    };
    for (const layer of layers) {
      if (layer.kind === "other") {
        flush();
        runs.push(layer.text);
      } else current.push(layer);
    }
    flush();
    if (!runs.length) return EMPTY;
    return runs.length > 1 || !last ? { expression: `__merge(${runs.join(", ")})` } : last;
  }

  function checkElement(attribute: ts.JsxSpreadAttribute, out: Output): void {
    for (const p of attribute.parent.properties) {
      if (!ts.isJsxAttribute(p) || !ts.isIdentifier(p.name)) continue;
      if (p.name.text === "className") report("This element has a className and a style(), and only one of them survives. Write style({ className: … }, { … }).", p);
      if (p.name.text === "style" && (out.parts?.style !== undefined || (out.hidden ?? !(out.parts || out.className !== undefined)))) report("This element has a style and a style() with values that change, and only one of them survives. Write style({ style: … }, { … }).", p);
    }
  }

  const visit = (node: ts.Node): void => {
    if (isStyleCall(node)) {
      const out = compileCall(node);
      const spread = node.parent;
      if (ts.isJsxSpreadAttribute(spread) && spread.expression === node) {
        checkElement(spread, out);
        const text = out.className !== undefined ? (out.className ? `className="${out.className}"` : "")
          : out.parts ? `className={${out.parts.className}}${out.parts.style ? ` style={${out.parts.style}}` : ""}`
          : `{...${out.expression}}`;
        edits.push({ start: spread.getStart(file), end: spread.end, text });
      } else edits.push({ start: node.getStart(file), end: node.end, text: out.expression });
      return;
    }
    if (ts.isIdentifier(node)) {
      const declaration = scopes.lookup(node);
      const { parent } = node;
      const isName = (ts.isPropertyAccessExpression(parent) && parent.name === node) || (ts.isPropertyAssignment(parent) && parent.name === node) || ts.isJsxAttribute(parent) || ts.isImportSpecifier(parent) || ts.isPropertySignature(parent) || ts.isTypeQueryNode(parent) || ts.isBindingElement(parent) && parent.propertyName === node;
      if (declaration && !isName && functions.has(declaration)) report(`Call ${node.text}() where the style is written. Passed around, the compiler cannot follow it.`, node);
      if (declaration && wholes.has(declaration) && ts.isPropertyAccessExpression(parent) && parent.expression === node && /^(style|baseStyle)$/.test(parent.name.text)) {
        report(`Import it by name: import { ${parent.name.text} } from "…". The compiler does not look inside a namespace.`, parent);
      }
    }
    ts.forEachChild(node, visit);
  };
  if (functions.size || wholes.size) visit(file);

  let head = 0;
  for (const s of file.statements) {
    if (!ts.isExpressionStatement(s) || !ts.isStringLiteral(s.expression)) break;
    head = s.end;
  }
  problems.sort((a, b) => a.start - b.start);
  return { edits, atoms, problems, helpers, head };
}
