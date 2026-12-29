import ts from "typescript";
import type { Config, ScaleName } from "../style/config";
import { StyleError } from "../style/error";
import { HINTS, property } from "../style/properties";
import { getWasmCompiler } from "../compiler/wasm";

/** Why an element was left as it is. */
export interface Left {
  readonly line: number;
  readonly why: string;
}
export interface Converted {
  readonly code: string;
  readonly done: number;
  readonly left: readonly Left[];
  /** Properties that now follow the writing direction: `paddingLeft` became `ps`. */
  readonly directional: number;
}
export interface ConvertOptions {
  readonly config: Config;
  /** Where to import `style` from. */
  readonly from: string;
  /** The token for a variable of the old style sheet, or null to keep the variable. */
  readonly tokenOf: (variable: string, scale: ScaleName) => string | null;
}

class Leave extends Error {}

const NAMES: Readonly<Record<string, string>> = {
  ...HINTS, insetInline: "insetX", insetBlock: "insetY", insetBlockStart: "top", insetBlockEnd: "bottom", paddingInlineStart: "ps", paddingInlineEnd: "pe", marginInlineStart: "ms", marginInlineEnd: "me",
  paddingBlockStart: "pt", paddingBlockEnd: "pb", marginBlockStart: "mt", marginBlockEnd: "mb", borderInlineStart: "borderS", borderInlineEnd: "borderE", borderColor: "",
};
const LINES = new Set(["border", "borderT", "borderB", "borderS", "borderE", "borderX", "borderY", "outline"]);
const PHYSICAL = new Set(["paddingLeft", "paddingRight", "marginLeft", "marginRight", "borderLeft", "borderRight"]);
/** CSS takes up to four values here, the kit one for each side. */
const SIDES: Readonly<Record<string, readonly [all: string, y: string, x: string, top: string, end: string, bottom: string, start: string]>> = {
  padding: ["p", "py", "px", "pt", "pe", "pb", "ps"],
  margin: ["m", "my", "mx", "mt", "me", "mb", "ms"],
  inset: ["inset", "insetY", "insetX", "top", "end", "bottom", "start"],
};
const parts = (value: string) => value.trim().split(/\s+(?![^(]*\))/);
const isLiteral = (node: ts.Node): node is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral | ts.NumericLiteral | ts.PrefixUnaryExpression =>
  ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isNumericLiteral(node) || (ts.isPrefixUnaryExpression(node) && ts.isNumericLiteral(node.operand));
const valueOf = (node: ts.Node, source: ts.SourceFile): string | number =>
  ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : Number(node.getText(source));
const print = (value: string | number) => (typeof value === "number" ? String(value) : JSON.stringify(value));
/** "12px" is 12, which reads better and is the same. */
const short = (value: string): string | number => (/^-?\d+(\.\d+)?px$/.test(value) ? Number.parseFloat(value) : value === "0" ? 0 : value);

/** Rewrites `style={{ … }}` on elements to `{...style({ … })}`. Whatever cannot be shown to stay the same is left alone, with the reason. */
export function convert(code: string, file: string, options: ConvertOptions): Converted {
  const { config, tokenOf } = options;
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits: { start: number; end: number; text: string }[] = [];
  const left: Left[] = [];
  let done = 0;
  let directional = 0;
  let taken = false;
  let known: string | null = null;
  const imports: ts.ImportDeclaration[] = [];
  const lineOf = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

  const token = (value: string, scale: ScaleName | undefined): string => {
    const whole = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    const direct = whole && scale ? tokenOf(whole, scale) : null;
    if (direct) return direct;
    // Inside longer CSS a token is written with a dollar sign.
    return value.replace(/var\((--[\w-]+)\)/g, (as, name: string) => {
      for (const [s, path] of [["color", ""], ["radius", "radius-"], ["space", "space-"], ["control", "control-"], ["width", "width-"], ["dur", "dur-"], ["ease", "ease-"], ["font", "font-"], ["shadow", "shadow-"], ["z", "z-"]] as const) {
        const found = tokenOf(name, s);
        if (found) return `$${path}${found}`;
      }
      return as;
    });
  };
  const border = (value: string): string | number => {
    if (value === "none" || value === "0") return 0;
    const [width, line, ...tone] = parts(value);
    if (!width || !line || !tone.length) throw new Leave(`border "${value}" has no colour`);
    const thin = /^var\((--[\w-]+)\)$/.exec(width)?.[1];
    const colour = token(tone.join(" "), "color");
    const start = thin && tokenOf(thin, "width") ? "" : `${token(width, "width")} `;
    return `${start}${line === "solid" ? "" : `${line} `}${colour}`;
  };

  /** One literal in the place of another. */
  const literal = (name: string, to: string, value: string | number): string | number => {
    if (typeof value === "number") {
      if (to === "lineHeight") return String(value);
      if (LINES.has(to)) return value === 0 ? 0 : border(String(value));
      return value;
    }
    if (LINES.has(to)) return border(value);
    if (name === "background" && value === "none") return "transparent";
    if (["p", "m", "inset", "gap", "px", "py", "mx", "my", "insetX", "insetY"].includes(to) && parts(value).length > 1) throw new Leave(`${name} has several values that depend on something`);
    const prop = property(to);
    const long = prop?.longhands[0];
    return short(token(value, long?.kind === "color" ? "color" : long?.scale));
  };
  /** Follows choices down to their literals. The rest stays as it is written, and becomes a variable. */
  const value = (name: string, to: string, node: ts.Expression): string => {
    if (ts.isParenthesizedExpression(node)) return `(${value(name, to, node.expression)})`;
    if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return value(name, to, node.expression);
    if (isLiteral(node)) return print(literal(name, to, valueOf(node, source)));
    if (ts.isConditionalExpression(node)) return `${node.condition.getText(source)} ? ${value(name, to, node.whenTrue)} : ${value(name, to, node.whenFalse)}`;
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind)) return `${value(name, to, node.left)} ${node.operatorToken.getText(source)} ${value(name, to, node.right)}`;
    if (ts.isIdentifier(node) && node.text === "undefined") return "undefined";
    if (to === "lineHeight") throw new Leave("lineHeight is worked out, and a bare number means something else there");
    if (property(to)?.longhands[0]?.kind === "color") throw new Leave("the colour is worked out, and may be a gradient. By hand: `bg: x as Color`");
    return node.getText(source);
  };

  const transition = (text: string): string => {
    const list = text.split(/,(?![^(]*\))/).map((one) => {
      const [prop, time, ease = "ease", ...more] = parts(one);
      if (!prop || !time || more.length || !/^(var\(|[\d.]+m?s$)/.test(time)) throw new Leave(`transition "${text}" has more than a property, a time and a curve`);
      return { prop, rest: `duration: ${print(token(time, "dur"))}, ease: ${print(token(ease, "ease"))}` };
    });
    if (new Set(list.map((l) => l.rest)).size > 1) throw new Leave("transition has different times");
    return `transition: ${print(list.map((l) => (l.prop === "background" ? "background-color" : l.prop)).join(", "))}, ${list[0]!.rest}`;
  };

  const member = (node: ts.ObjectLiteralElementLike): string => {
    if (ts.isSpreadAssignment(node)) throw new Leave("it spreads another object");
    if (!ts.isPropertyAssignment(node) && !ts.isShorthandPropertyAssignment(node)) throw new Leave("it has a method");
    if (!ts.isIdentifier(node.name) && !ts.isStringLiteral(node.name)) throw new Leave("a property name is worked out");
    const name = node.name.text;
    const init = ts.isPropertyAssignment(node) ? node.initializer : node.name;
    const fixed = ts.isExpression(init) && isLiteral(init) ? valueOf(init, source) : undefined;
    if (name.startsWith("--")) return `${JSON.stringify(name)}: ${init.getText(source)}`;
    if (name === "transition") {
      if (fixed === "none") return `transition: "none"`;
      if (typeof fixed !== "string") throw new Leave("transition is worked out");
      return transition(fixed);
    }
    if (name === "font") throw new Leave("font sets several things at once");
    if (name === "flex" && typeof fixed === "string" && parts(fixed).length === 3) {
      const [grow, shrink, basis] = parts(fixed);
      return `grow: ${Number(grow)}, shrink: ${Number(shrink)}, basis: ${print(short(basis!))}`;
    }
    const sides = SIDES[name];
    if (sides && typeof fixed === "string" && parts(fixed).length > 1) {
      const [all, y, x, top, end, bottom, start] = sides;
      const v = parts(fixed).map((p) => print(literal(name, all, p)));
      if (v.length === 2) return `${y}: ${v[0]}, ${x}: ${v[1]}`;
      if (v.length === 3) return `${top}: ${v[0]}, ${x}: ${v[1]}, ${bottom}: ${v[2]}`;
      if (v.length !== 4) throw new Leave(`${name} has ${v.length} values`);
      if (v[1] === v[3]) return `${top}: ${v[0]}, ${x}: ${v[1]}, ${bottom}: ${v[2]}`;
      directional++;
      return `${top}: ${v[0]}, ${end}: ${v[1]}, ${bottom}: ${v[2]}, ${start}: ${v[3]}`;
    }
    if (name === "gap" && typeof fixed === "string" && parts(fixed).length === 2) {
      const [y, x] = parts(fixed).map((p) => print(literal(name, "gapY", p)));
      return `gapY: ${y}, gapX: ${x}`;
    }
    const to = sides?.[0] ?? NAMES[name] ?? name;
    if (!to || !property(to)) throw new Leave(`there is no ${name}`);
    if (PHYSICAL.has(name)) directional++;
    return `${to}: ${value(name, to, init as ts.Expression)}`;
  };

  /** In CSS the later one wins, in the kit the specific one. They differ when a general one comes after a specific one. */
  const order = (names: readonly string[]) => {
    names.forEach((name, i) => {
      for (const before of names.slice(0, i)) {
        const [general, specific] = [property(SIDES[name]?.[0] ?? NAMES[name] ?? name), property(NAMES[before] ?? before)];
        if (general && specific && general.level < specific.level && specific.longhands.some((l) => general.longhands.includes(l))) throw new Leave(`${name} comes after ${before} and takes it back`);
      }
    });
  };

  const element = (node: ts.JsxOpeningLikeElement) => {
    const attributes = node.attributes.properties;
    const named = (name: string) => attributes.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText(source) === name);
    const attribute = named("style");
    if (!attribute) return;
    try {
      if (!/^[a-z]/.test(node.tagName.getText(source))) throw new Leave("style is a property of a component");
      const object = attribute.initializer && ts.isJsxExpression(attribute.initializer) ? attribute.initializer.expression : undefined;
      if (!object || !ts.isObjectLiteralExpression(object)) throw new Leave("the style is made somewhere else");
      if (attributes.some(ts.isJsxSpreadAttribute)) throw new Leave("the element also spreads properties, which may hold a class");
      const before = directional;
      const texts: { start: number; end: number; text: string }[] = [];
      try {
        order(object.properties.flatMap((p) => (p.name && ts.isIdentifier(p.name) ? [p.name.text] : [])));
        for (const p of object.properties) texts.push({ start: p.getStart(source), end: p.end, text: member(p) });
        let inner = code.slice(object.getStart(source), object.end);
        for (const t of [...texts].reverse()) inner = inner.slice(0, t.start - object.getStart(source)) + t.text + inner.slice(t.end - object.getStart(source));
        // The compiler has the last word.
        const check = getWasmCompiler().compile({
          code: `import { style } from ${JSON.stringify(options.from)};\nexport const x = () => style(${inner});`,
          file: "check.tsx",
          config,
          sources: [options.from],
        });
        const [problem] = check.problems;
        if (problem) throw new Leave(problem.message);
        const className = named("className");
        let names = "";
        if (className?.initializer) {
          const init = className.initializer;
          names = `, { className: ${ts.isJsxExpression(init) ? init.expression!.getText(source) : init.getText(source)} }`;
          let start = className.getFullStart();
          if (/^\s*$/.test(code.slice(start, className.getStart(source))) === false) start = className.getStart(source);
          edits.push({ start, end: className.end, text: "" });
        }
        edits.push({ start: attribute.getStart(source), end: attribute.end, text: `{...STYLE(${inner}${names})}` });
        done++;
      } catch (error) {
        directional = before;
        throw error;
      }
    } catch (error) {
      if (!(error instanceof Leave) && !(error instanceof StyleError)) throw error;
      left.push({ line: lineOf(attribute), why: error.message });
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      imports.push(node);
      const bindings = node.importClause?.namedBindings;
      if (ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === options.from && bindings && ts.isNamedImports(bindings)) {
        known = bindings.elements.find((e) => (e.propertyName ?? e.name).text === "style")?.name.text ?? null;
      }
    }
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node) || ts.isFunctionDeclaration(node) || ts.isImportSpecifier(node)) && node.name && ts.isIdentifier(node.name) && node.name.text === "style") taken = true;
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) element(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!done) return { code, done, left, directional };

  const name = known ?? (taken ? "css" : "style");
  if (!known) {
    const last = imports.at(-1);
    const text = `import { ${name === "style" ? "style" : `style as ${name}`} } from ${JSON.stringify(options.from)};\n`;
    // After "use client" and the like, which have to come first.
    const directive = source.statements.filter((s, i) => ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression) && source.statements.slice(0, i).every((b) => ts.isExpressionStatement(b))).at(-1);
    const after = (last ?? directive)?.end;
    const at = after === undefined ? 0 : after + (code[after] === "\n" ? 1 : 0);
    edits.push({ start: at, end: at, text: after !== undefined && code[after] !== "\n" ? `\n${text}` : text });
  }
  let out = code;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text.replace(/^\{\.\.\.STYLE/, () => `{...${name}`) + out.slice(e.end);
  return { code: out, done, left, directional };
}
