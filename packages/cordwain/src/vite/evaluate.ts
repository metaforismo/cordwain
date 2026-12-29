import ts from "typescript";
import type { Scopes } from "./scope";

export type Known = string | number | boolean | null | undefined | readonly Known[] | { readonly [key: string]: Known };
export type Result = { readonly value: Known } | undefined;

/** Removes what only the type checker reads, and parentheses. */
export function bare(node: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node) || ts.isTypeAssertionExpression(node)) {
    node = node.expression;
  }
  return node;
}

export function propertyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) return name.text;
  if (ts.isNumericLiteral(name)) return String(Number(name.text));
  if (ts.isComputedPropertyName(name)) {
    const inner = bare(name.expression);
    if (ts.isStringLiteralLike(inner)) return inner.text;
  }
  return undefined;
}

const READERS = /^(style|baseStyle|Object\.(keys|entries|values|freeze)|JSON\.stringify)$/;
const isObject = (n: ts.Node) => ts.isObjectLiteralExpression(n) || ts.isArrayLiteralExpression(n);

/**
 * Whether something in the file could change what is inside this object. Reading a member, spreading it and exporting it
 * are safe. Anything else may keep a second name for the object, and then nothing is certain, unless it says `as const`.
 */
function isChanged(name: ts.Identifier, declaration: ts.VariableDeclaration, scopes: Scopes): boolean {
  const init = declaration.initializer!;
  const frozen = ts.isAsExpression(init) && init.type.getText() === "const";
  const safe = (node: ts.Identifier): boolean => {
    let top: ts.Node = node;
    let value: ts.Expression | undefined = bare(init);
    for (; (ts.isPropertyAccessExpression(top.parent) || ts.isElementAccessExpression(top.parent)) && top.parent.expression === top; top = top.parent) {
      const key: string | undefined = ts.isPropertyAccessExpression(top.parent) ? top.parent.name.text : undefined;
      const found: ts.ObjectLiteralElementLike | undefined =
        value && key !== undefined && ts.isObjectLiteralExpression(value)
          ? value.properties.find((p) => p.name && propertyName(p.name) === key) : undefined;
      value = found && ts.isPropertyAssignment(found) ? bare(found.initializer) : undefined;
    }
    let parent = top.parent;
    // `style(on ? LOOK : other)` hands the object to style, however deep the choice is.
    for (let up: ts.Node = top; ; up = up.parent) {
      const { parent: next } = up;
      const passes = ts.isParenthesizedExpression(next) || ts.isConditionalExpression(next)
        || (ts.isBinaryExpression(next) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(next.operatorToken.kind));
      if (passes) continue;
      if (up !== top && ts.isCallExpression(next) && next.expression !== up && READERS.test(next.expression.getText())) parent = next;
      break;
    }
    if (ts.isBinaryExpression(parent) && parent.left === top) {
      const op = parent.operatorToken.kind;
      if (op >= ts.SyntaxKind.FirstAssignment && op <= ts.SyntaxKind.LastAssignment) return false;
    }
    if (ts.isDeleteExpression(parent) || ts.isPostfixUnaryExpression(parent)) return false;
    if (ts.isPrefixUnaryExpression(parent)) return parent.operator !== ts.SyntaxKind.PlusPlusToken && parent.operator !== ts.SyntaxKind.MinusMinusToken;
    if (ts.isCallExpression(parent) && parent.expression === top) return top === node;
    if (frozen) return true;
    if (ts.isSpreadAssignment(parent) || ts.isSpreadElement(parent) || ts.isTypeQueryNode(parent) || ts.isExportSpecifier(parent) || ts.isExportAssignment(parent)) return true;
    if (ts.isCallExpression(parent) && READERS.test(parent.expression.getText())) return true;
    return top !== node && value !== undefined && !isObject(value) && !ts.isIdentifier(value);
  };
  let changed = false;
  const visit = (node: ts.Node): void => {
    if (changed) return;
    if (ts.isIdentifier(node) && node.text === name.text && node !== name && isReference(node) && scopes.lookup(node) === declaration && !safe(node)) changed = true;
    ts.forEachChild(node, visit);
  };
  visit(scopes.file);
  return changed;
}

/** Not the `a` in `x.a` or in `{ a: 1 }`. */
function isReference(node: ts.Identifier): boolean {
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent)) return parent.expression === node;
  if (ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertySignature(parent) || ts.isPropertyDeclaration(parent)) return parent.name !== node;
  return !ts.isJsxAttribute(parent);
}

const constants = new WeakMap<ts.Node, ts.Expression | null>();

/** What a name was first given, certain or not. */
export function initializerOf(node: ts.Expression, scopes: Scopes): ts.Expression | undefined {
  const found = ts.isIdentifier(node) ? scopes.lookup(node) : undefined;
  return found && ts.isVariableDeclaration(found) && found.initializer ? bare(found.initializer) : undefined;
}

/** The expression a `const` was given, when nothing can have changed it since. */
export function constantOf(id: ts.Identifier, scopes: Scopes): ts.Expression | undefined {
  const found = scopes.lookup(id);
  if (!found || !ts.isVariableDeclaration(found) || !found.initializer || !ts.isIdentifier(found.name)) return undefined;
  if (!ts.isVariableDeclarationList(found.parent) || !(found.parent.flags & ts.NodeFlags.Const) || ts.isForOfStatement(found.parent.parent) || ts.isForInStatement(found.parent.parent)) return undefined;
  let known = constants.get(found);
  if (known === undefined) {
    const init = bare(found.initializer);
    known = isObject(init) && isChanged(found.name, found, scopes) ? null : init;
    constants.set(found, known);
  }
  return known ?? undefined;
}

/** Follows `styles.row` to the expression written there. */
export function follow(node: ts.Expression, scopes: Scopes, depth = 0): ts.Expression {
  node = bare(node);
  if (depth > 20) return node;
  if (ts.isIdentifier(node)) {
    const init = constantOf(node, scopes);
    return init ? follow(init, scopes, depth + 1) : node;
  }
  if (ts.isPropertyAccessExpression(node) && !node.questionDotToken) return member(node, node.name.text, scopes, depth);
  if (ts.isElementAccessExpression(node) && !node.questionDotToken) {
    const key = evaluate(node.argumentExpression, scopes, depth + 1);
    if (key && (typeof key.value === "string" || typeof key.value === "number")) return member(node, String(key.value), scopes, depth);
  }
  return node;
}

function member(node: ts.PropertyAccessExpression | ts.ElementAccessExpression, key: string, scopes: Scopes, depth: number): ts.Expression {
  const object = follow(node.expression, scopes, depth + 1);
  if (!ts.isObjectLiteralExpression(object)) return node;
  let found: ts.Expression | undefined;
  for (const p of object.properties) {
    if (ts.isPropertyAssignment(p) && propertyName(p.name) !== undefined) {
      if (propertyName(p.name) === key) found = p.initializer;
    } else if (ts.isShorthandPropertyAssignment(p)) {
      if (p.name.text === key) found = p.name;
    } else return node; // A spread, a getter or a computed name: the answer is not certain.
  }
  return found ? follow(found, scopes, depth + 1) : node;
}

/** The value of an expression when it can only have one, or undefined. Never guesses. */
export function evaluate(node: ts.Expression, scopes: Scopes, depth = 0): Result {
  node = bare(node);
  if (depth > 40) return undefined;
  const next = (n: ts.Expression) => evaluate(n, scopes, depth + 1);
  if (ts.isStringLiteralLike(node)) return { value: node.text };
  if (ts.isNumericLiteral(node)) return { value: Number(node.text.replaceAll("_", "")) };
  switch (node.kind) {
    case ts.SyntaxKind.TrueKeyword: return { value: true };
    case ts.SyntaxKind.FalseKeyword: return { value: false };
    case ts.SyntaxKind.NullKeyword: return { value: null };
  }
  if (ts.isIdentifier(node)) {
    if (node.text === "undefined" && !scopes.lookup(node)) return { value: undefined };
    const init = constantOf(node, scopes);
    return init && next(init);
  }
  if (ts.isObjectLiteralExpression(node)) {
    const out: Record<string, Known> = Object.create(null) as Record<string, Known>;
    for (const p of node.properties) {
      if (ts.isSpreadAssignment(p)) {
        const inner = next(p.expression);
        if (!inner || Array.isArray(inner.value) || typeof inner.value === "string") return undefined;
        Object.assign(out, inner.value);
        continue;
      }
      const name = p.name && propertyName(p.name);
      const value = ts.isPropertyAssignment(p) ? next(p.initializer) : ts.isShorthandPropertyAssignment(p) ? next(p.name) : undefined;
      if (name === undefined || !value) return undefined;
      out[name] = value.value;
    }
    return { value: out };
  }
  if (ts.isVoidExpression(node)) return next(node.expression) && { value: undefined };
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    const target = follow(node, scopes, depth);
    return target === node ? undefined : next(target);
  }
  if (ts.isTemplateExpression(node)) {
    let text = node.head.text;
    for (const span of node.templateSpans) {
      const part = next(span.expression);
      if (!part || typeof part.value === "object") return undefined;
      text += String(part.value) + span.literal.text;
    }
    return { value: text };
  }
  if (ts.isPrefixUnaryExpression(node)) {
    const inner = next(node.operand);
    if (!inner) return undefined;
    if (node.operator === ts.SyntaxKind.ExclamationToken) return { value: !inner.value };
    if (typeof inner.value !== "number") return undefined;
    if (node.operator === ts.SyntaxKind.MinusToken) return { value: -inner.value };
    return node.operator === ts.SyntaxKind.PlusToken ? inner : undefined;
  }
  if (ts.isConditionalExpression(node)) {
    const test = next(node.condition);
    return test && next(test.value ? node.whenTrue : node.whenFalse);
  }
  if (ts.isBinaryExpression(node)) {
    const left = next(node.left);
    if (!left) return undefined;
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return left.value ? next(node.right) : left;
    if (op === ts.SyntaxKind.BarBarToken) return left.value ? left : next(node.right);
    if (op === ts.SyntaxKind.QuestionQuestionToken) return left.value !== null && left.value !== undefined ? left : next(node.right);
    const right = next(node.right);
    if (!right) return undefined;
    const [a, b] = [left.value, right.value];
    if (op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsEqualsToken) {
      if (typeof a === "object" || typeof b === "object") return undefined;
      return { value: (a === b) === (op === ts.SyntaxKind.EqualsEqualsEqualsToken) };
    }
    if (op === ts.SyntaxKind.PlusToken && (typeof a === "string" || typeof b === "string") && typeof a !== "object" && typeof b !== "object") return { value: String(a) + String(b) };
    if (typeof a !== "number" || typeof b !== "number") return undefined;
    switch (op) {
      case ts.SyntaxKind.PlusToken: return { value: a + b };
      case ts.SyntaxKind.MinusToken: return { value: a - b };
      case ts.SyntaxKind.AsteriskToken: return { value: a * b };
      case ts.SyntaxKind.SlashToken: return { value: a / b };
      case ts.SyntaxKind.PercentToken: return { value: a % b };
      default: return undefined;
    }
  }
  return undefined;
}
