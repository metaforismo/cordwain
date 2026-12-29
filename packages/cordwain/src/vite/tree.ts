import ts from "typescript";
import type { Atom } from "../style/atoms";

/** A question asked while the app runs, as the text that asks it. */
export interface Test {
  readonly text: string;
  /** Asking twice, or not at all, makes no difference. */
  readonly pure: boolean;
}

export interface Leaf {
  readonly atom: Atom;
  /** For a value only known at run time: the text of the call that turns it into CSS. */
  readonly value?: string;
}

/** Which class one property ends up with. `null` is none. */
export type Tree = Leaf | null | { readonly test: Test; readonly yes: Tree; readonly no: Tree };
const isBranch = (t: Tree): t is Exclude<Tree, Leaf | null> => t !== null && "test" in t;

export function branch(test: Test, yes: Tree, no: Tree): Tree {
  yes = assume(yes, test, true);
  no = assume(no, test, false);
  return same(yes, no) ? yes : { test, yes, no };
}

/** Below a test, the same test has only one answer. */
function assume(tree: Tree, test: Test, answer: boolean): Tree {
  if (!isBranch(tree)) return tree;
  if (test.pure && tree.test.text === test.text) return assume(answer ? tree.yes : tree.no, test, answer);
  return branch(tree.test, assume(tree.yes, test, answer), assume(tree.no, test, answer));
}

function same(a: Tree, b: Tree): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (isBranch(a) || isBranch(b)) {
    return isBranch(a) && isBranch(b) && a.test.pure && a.test.text === b.test.text && same(a.yes, b.yes) && same(a.no, b.no);
  }
  return a.atom.className === b.atom.className && a.value === b.value;
}

const quote = (text: string) => JSON.stringify(text);

/** `"a b" + (on ? " c" : " d")`: one string with every test asked as few times as possible. */
export function classText(fixed: readonly string[], trees: readonly Tree[]): string {
  const constant = [...fixed];
  const groups = new Map<string, { test: Test; yes: Tree[]; no: Tree[] }>();
  for (const tree of trees) {
    if (tree === null) continue;
    if (!isBranch(tree)) {
      constant.push(tree.atom.className);
      continue;
    }
    let group = groups.get(tree.test.text);
    if (!group) groups.set(tree.test.text, (group = { test: tree.test, yes: [], no: [] }));
    group.yes.push(tree.yes);
    group.no.push(tree.no);
  }
  const parts = constant.length ? [quote(constant.join(" "))] : [];
  for (const { test, yes, no } of groups.values()) {
    const [a, b] = [classText([], yes), classText([], no)];
    parts.push(a === b ? a : `(${test.text} ? ${a} : ${b})`);
  }
  return parts.length ? parts.map((p, i) => (i ? `" " + ${p}` : p)).join(" + ") : '""';
}

/** What a variable holds: the value where its class is used, `undefined` elsewhere. */
export function variableText(tree: Tree): string {
  if (tree === null) return "undefined";
  if (!isBranch(tree)) return tree.value ?? "undefined";
  const [yes, no] = [variableText(tree.yes), variableText(tree.no)];
  return yes === no ? yes : `(${tree.test.text} ? ${yes} : ${no})`;
}

export const hasValue = (tree: Tree): boolean => tree !== null && (isBranch(tree) ? hasValue(tree.yes) || hasValue(tree.no) : tree.value !== undefined);
export const atomsIn = (tree: Tree): Atom[] => (tree === null ? [] : isBranch(tree) ? [...atomsIn(tree.yes), ...atomsIn(tree.no)] : [tree.atom]);

/** Reading it again gives the same answer and changes nothing. */
export function isPure(node: ts.Node): boolean {
  if (ts.isCallExpression(node) && /^(Math\.(?!random)\w+|String|Number|Boolean)$/.test(node.expression.getText())) return node.arguments.every(isPure);
  if (
    ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isTaggedTemplateExpression(node) || ts.isAwaitExpression(node) || ts.isYieldExpression(node) ||
    ts.isDeleteExpression(node) || ts.isPostfixUnaryExpression(node) || ts.isFunctionLike(node) || ts.isClassLike(node) || ts.isJsxElement(node) ||
    ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node) || ts.isObjectLiteralExpression(node) || ts.isArrayLiteralExpression(node)
  ) return false;
  if (ts.isPrefixUnaryExpression(node) && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken)) return false;
  if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) return false;
  return !ts.forEachChild(node, (child) => !isPure(child) || undefined);
}
