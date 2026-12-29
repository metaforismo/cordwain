/** `[order, rule]`. Order "" is for rules that no order matters to. */
export type Rule = readonly [order: string, css: string];

const seen = new Set<string>();
const sheets = new Map<string, CSSStyleSheet>();
const ruleNodes = new Map<string, { readonly sheet: CSSStyleSheet; readonly node: CSSRule }>();
const refCounts = new Map<string, number>();
const moduleRules = new Map<string, Map<string, string>>();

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

function addRule(order: string, css: string): void {
  if (seen.has(css)) return;
  seen.add(css);
  if (typeof document === "undefined") return;
  const sheet = sheetFor(order);
  const index = sheet.insertRule(css, sheet.cssRules.length);
  const node = sheet.cssRules[index];
  check(node, css);
  if (node) ruleNodes.set(css, { sheet, node });
}

function deleteRule(css: string): void {
  seen.delete(css);
  const entry = ruleNodes.get(css);
  if (!entry) return;
  ruleNodes.delete(css);
  const { sheet, node } = entry;
  for (let i = 0; i < sheet.cssRules.length; i++) {
    if (sheet.cssRules[i] === node) {
      sheet.deleteRule(i);
      break;
    }
  }
}

/** Adds rules to the page, each one once. Does nothing where there is no page. */
export function insert(rules: readonly Rule[]): void {
  for (const [order, css] of rules) {
    if (!refCounts.has(css)) refCounts.set(css, 1);
    else refCounts.set(css, (refCounts.get(css) ?? 0) + 1);
    addRule(order, css);
  }
}

/**
 * Replaces the rules owned by one module during hot reload.
 * Keeps shared rules and deletes any rule no module uses anymore, without touching React state.
 */
export function updateModule(moduleId: string, rules: readonly Rule[]): void {
  const prev = moduleRules.get(moduleId) ?? new Map<string, string>();
  const next = new Map<string, string>();
  for (const [order, css] of rules) next.set(css, order);

  for (const [css, order] of next) {
    if (prev.has(css)) continue;
    const count = (refCounts.get(css) ?? 0) + 1;
    refCounts.set(css, count);
    if (count === 1) addRule(order, css);
  }

  for (const [css] of prev) {
    if (next.has(css)) continue;
    const count = (refCounts.get(css) ?? 1) - 1;
    if (count <= 0) {
      refCounts.delete(css);
      deleteRule(css);
    } else {
      refCounts.set(css, count);
    }
  }

  if (next.size) moduleRules.set(moduleId, next);
  else moduleRules.delete(moduleId);
}

export function removeModule(moduleId: string): void {
  updateModule(moduleId, []);
}

export const insertedRules = (): readonly string[] => [...seen];
