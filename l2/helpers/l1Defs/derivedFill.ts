/// <mls fileReference="_102021_/l2/helpers/l1Defs/derivedFill.ts" enhancement="_blank"/>

import ts from 'typescript';

function visit(node: ts.Node, onNode: (node: ts.Node) => void): void {
  onNode(node);
  ts.forEachChild(node, child => visit(child, onNode));
}

function callName(expression: ts.Expression): string | null {
  const parts: string[] = [];
  let node: ts.Expression | undefined = expression;
  while (node && ts.isPropertyAccessExpression(node)) {
    parts.unshift(node.name.text);
    node = node.expression;
  }
  if (node && ts.isIdentifier(node)) parts.unshift(node.text);
  if (parts[0] === 'this') parts.shift();
  if (parts.length < 2) return null;
  return parts.join('.');
}

function containsCtxCall(node: ts.Node): boolean {
  let found = false;
  visit(node, child => {
    if (!ts.isCallExpression(child)) return;
    const name = callName(child.expression);
    if (name?.startsWith('ctx.')) found = true;
  });
  return found;
}

/**
 * A derived leaf assigned from a `ctx.*` call, including a shorthand whose const comes from that call. `source` is ONE method of an adapter (it is wrapped in a class to be read).
 * Shared by the two agents: the defs agent asks it of the adapter that exists, the materializer of the method it is writing.
 */
export function filledDerivedLeaves(source: string, leaves: readonly string[]): string[] {
  const file = ts.createSourceFile('host.ts', `class Host {\n${source}\n}`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const host = file.statements.find(ts.isClassDeclaration) ?? null;
  const method = host?.members.find(ts.isMethodDeclaration) ?? null;
  if (!method) return [];
  const inits = new Map<string, ts.Expression>();
  visit(method, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) inits.set(node.name.text, node.initializer);
  });
  const leafSet = new Set(leaves);
  const found = new Set<string>();
  const fromCall = (expression: ts.Expression): boolean => {
    if (ts.isIdentifier(expression)) {
      const init = inits.get(expression.text);
      return init ? containsCtxCall(init) : false;
    }
    return containsCtxCall(expression);
  };
  visit(method, node => {
    if (ts.isShorthandPropertyAssignment(node) && leafSet.has(node.name.text)) {
      const init = inits.get(node.name.text);
      if (init && containsCtxCall(init)) found.add(node.name.text);
    }
    if (ts.isPropertyAssignment(node) && node.name && ts.isIdentifier(node.name) && leafSet.has(node.name.text) && fromCall(node.initializer)) {
      found.add(node.name.text);
    }
  });
  return [...found];
}

/**
 * The derived leaves a whole adapter `.ts` fills from a platform call, by the method that fills them: `{ method: [leaf, …] }`. A leaf is a name (`loginEmail`, not its path).
 */
export function adapterFilledLeaves(adapterSource: string, leaves: readonly string[]): Record<string, string[]> {
  const file = ts.createSourceFile('adapter.ts', adapterSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out: Record<string, string[]> = {};
  for (const statement of file.statements) {
    if (!ts.isClassDeclaration(statement)) continue;
    for (const member of statement.members) {
      if (!ts.isMethodDeclaration(member) || !ts.isIdentifier(member.name)) continue;
      const filled = filledDerivedLeaves(member.getText(file), leaves);
      if (filled.length) out[member.name.text] = filled;
    }
  }
  return out;
}
