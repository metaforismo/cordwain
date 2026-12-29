import ts from "typescript";

type Declaration = ts.Node;

function bind(name: ts.BindingName, node: Declaration, into: Map<string, Declaration>): void {
  if (ts.isIdentifier(name)) into.set(name.text, node);
  else for (const element of name.elements) if (ts.isBindingElement(element)) bind(element.name, element, into);
}

const isFunctionScope = (n: ts.Node) => ts.isFunctionLike(n) || ts.isSourceFile(n) || ts.isModuleBlock(n) || ts.isClassStaticBlockDeclaration(n);
const isScope = (n: ts.Node) =>
  isFunctionScope(n) || ts.isBlock(n) || ts.isForStatement(n) || ts.isForInStatement(n) || ts.isForOfStatement(n) || ts.isCatchClause(n) || ts.isCaseBlock(n) || ts.isClassLike(n);

/** Finds what a name means at a place in the file. Only what the compiler has to know: no types. */
export class Scopes {
  private readonly cache = new Map<ts.Node, Map<string, Declaration>>();
  constructor(readonly file: ts.SourceFile) {}

  lookup(id: ts.Identifier): Declaration | undefined {
    for (let node: ts.Node | undefined = id.parent; node; node = node.parent) {
      if (!isScope(node)) continue;
      const found = this.names(node).get(id.text);
      if (found) return found;
    }
    return undefined;
  }

  private names(scope: ts.Node): Map<string, Declaration> {
    let names = this.cache.get(scope);
    if (names) return names;
    names = new Map();
    this.cache.set(scope, names);
    if (ts.isFunctionLike(scope)) for (const p of scope.parameters) bind(p.name, p, names);
    if ((ts.isFunctionExpression(scope) || ts.isClassExpression(scope) || ts.isClassDeclaration(scope)) && scope.name) names.set(scope.name.text, scope);
    if (ts.isCatchClause(scope) && scope.variableDeclaration) bind(scope.variableDeclaration.name, scope.variableDeclaration, names);
    this.collect(scope, scope, names);
    return names;
  }

  private collect(node: ts.Node, scope: ts.Node, into: Map<string, Declaration>): void {
    ts.forEachChild(node, (child) => {
      if (ts.isVariableDeclarationList(child)) {
        const block = (child.flags & ts.NodeFlags.BlockScoped) !== 0;
        if (!block ? isFunctionScope(scope) : owner(child) === scope) for (const d of child.declarations) bind(d.name, d, into);
      } else if ((ts.isFunctionDeclaration(child) || ts.isClassDeclaration(child) || ts.isEnumDeclaration(child)) && child.name) {
        if (owner(child) === scope) into.set(child.name.text, child);
      } else if (ts.isImportDeclaration(child) && child.importClause) {
        const { name, namedBindings } = child.importClause;
        if (name) into.set(name.text, child.importClause);
        if (namedBindings && ts.isNamespaceImport(namedBindings)) into.set(namedBindings.name.text, namedBindings);
        if (namedBindings && ts.isNamedImports(namedBindings)) for (const e of namedBindings.elements) into.set(e.name.text, e);
      }
      // `var` climbs out of blocks, never out of functions.
      if (!isFunctionScope(child) && !ts.isClassLike(child)) this.collect(child, scope, into);
    });
  }
}

function owner(node: ts.Node): ts.Node | undefined {
  let up: ts.Node | undefined = node.parent;
  while (up && !isScope(up)) up = up.parent;
  return up;
}
