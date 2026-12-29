/** `[order, rule]`. Order "" is for rules that no order matters to. */
export type Rule = readonly [order: string, css: string];

const seen = new Set<string>();
const sheets = new Map<string, CSSStyleSheet>();

function sheetFor(order: string): CSSStyleSheet {
  let sheet = sheets.get(order);
  if (sheet) return sheet;
  const element = document.createElement("style");
  element.dataset.ui = order;
  // One sheet for each order, sorted in the document: the same cascade as the file a build writes.
  const after = [...document.querySelectorAll<HTMLStyleElement>("style[data-ui]")].find((el) => (el.dataset.ui ?? "") > order);
  if (after) after.before(element);
  else document.head.append(element);
  sheet = element.sheet!;
  sheets.set(order, sheet);
  return sheet;
}

/** The browser drops a declaration it cannot read without a word, so say it here. */
function check(rule: CSSRule | undefined, css: string): void {
  let inner: CSSRule | undefined = rule;
  while (inner instanceof CSSGroupingRule) inner = inner.cssRules[0];
  if (inner === undefined || (inner instanceof CSSStyleRule && inner.style.length === 0)) {
    console.warn(`This browser does not understand a style: ${css}`);
  }
}

/** Adds rules to the page, each one once. Does nothing where there is no page. */
export function insert(rules: readonly Rule[]): void {
  for (const [order, css] of rules) {
    if (seen.has(css)) continue;
    seen.add(css);
    if (typeof document === "undefined") continue;
    const sheet = sheetFor(order);
    check(sheet.cssRules[sheet.insertRule(css, sheet.cssRules.length)], css);
  }
}

export const insertedRules = (): readonly string[] => [...seen];
