/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.ts" enhancement="_blank"/>

// The output of a use case is TypeScript the model writes into the def. This file reads that text.

import ts from 'typescript';

/** The amount type. The code declares it in the def when the interfaces cite it. */
export const MONEY = 'Money';

export interface OutputTypes {
  /** One line per thing that keeps the def from existing. */
  errors: string[];
  /** Models the interfaces cite, sorted. */
  models: string[];
  money: boolean;
}

const BASIC: ReadonlySet<ts.SyntaxKind> = new Set([ts.SyntaxKind.StringKeyword, ts.SyntaxKind.NumberKeyword, ts.SyntaxKind.BooleanKeyword]);
const HTTP_OUTPUT: ReadonlySet<string> = new Set(['page', 'pageSize', 'hasMore', 'offset']);
/** The readers of a def take the first `= {` of the file for the start of the definition. */
const DEFINITION_START = /=\s*\{/u;

/** Reads the interfaces of one use case. Comments and whether an `extends` fits its model are not checked. */
export function readOutputTypes(text: string, usecase: string, models: readonly string[]): OutputTypes {
  const errors: string[] = [];
  const cited = new Set<string>();
  let money = false;
  if (DEFINITION_START.test(text)) errors.push('output has `= {`, which the def readers take for the start of the definition');
  const syntax = ts.transpileModule(text, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022 } }).diagnostics ?? [];
  if (syntax.length) {
    errors.push(...syntax.map(item => `output syntax: ${ts.flattenDiagnosticMessageText(item.messageText, ' ')}`));
    return { errors, models: [], money };
  }

  const source = ts.createSourceFile('output.ts', text, ts.ScriptTarget.Latest, true);
  const interfaces: ts.InterfaceDeclaration[] = [];
  for (const statement of source.statements) {
    // A default export would collide with the one of the definition.
    if (ts.isInterfaceDeclaration(statement) && !statement.modifiers?.some(item => item.kind === ts.SyntaxKind.DefaultKeyword)) {
      interfaces.push(statement);
    } else {
      errors.push(`output takes only export interface declarations, not: ${statement.getText(source).split('\n')[0]}`);
    }
  }
  const declared = new Set(interfaces.map(item => item.name.text));
  for (const name of declared) {
    if (name === MONEY || models.includes(name)) errors.push(`output interface ${name} takes the name of a model or of ${MONEY}`);
  }
  const main = `${usecase}Output`;
  const mains = interfaces.filter(item => item.name.text === main);
  if (!mains.length) errors.push(`output has no interface ${main}`);
  // `extends` alone returns the model itself, which is the preferred form.
  else if (!mains.some(item => item.members.some(ts.isPropertySignature) || item.heritageClauses?.length)) errors.push(`output interface ${main} has no field`);

  const named = (name: string, where: string): void => {
    if (models.includes(name)) cited.add(name);
    else if (name === MONEY) money = true;
    else if (!declared.has(name)) errors.push(`output ${where}: ${name} is not a model, an interface of the output or a basic type`);
  };
  const walk = (node: ts.Node, where: string): void => {
    if (ts.isPropertySignature(node)) {
      const field = ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : node.name.getText(source);
      if (HTTP_OUTPUT.has(field)) errors.push(`output ${where}.${field} is an HTTP form`);
      if (node.type) walk(node.type, `${where}.${field}`);
      else errors.push(`output ${where}.${field} has no type`);
      return;
    }
    if (ts.isLiteralTypeNode(node)) return;
    if (ts.isImportTypeNode(node) || ts.isTypeQueryNode(node)) {
      errors.push(`output ${where}: ${node.getText(source)} is not a type the output takes`);
      return;
    }
    if (ts.isTypeReferenceNode(node)) named(node.typeName.getText(source), where);
    else if (ts.isExpressionWithTypeArguments(node)) named(node.expression.getText(source), where);
    else if (node.kind >= ts.SyntaxKind.FirstKeyword && node.kind <= ts.SyntaxKind.LastKeyword && !BASIC.has(node.kind)) {
      errors.push(`output ${where}: ${node.getText(source)} is not a model, an interface of the output or a basic type`);
    }
    ts.forEachChild(node, child => walk(child, where));
  };
  for (const item of interfaces) {
    for (const child of [...(item.heritageClauses ?? []), ...item.members]) walk(child, item.name.text);
  }
  return { errors, models: [...cited].sort((a, b) => a.localeCompare(b, 'en')), money };
}

/**
 * The name of the main interface belongs to the code. Without `<usecase>Output`, the interface that differs from it
 * only in the case of the first letter takes that name, where it is declared and where it is cited.
 */
export function nameMainInterface(text: string, usecase: string): string {
  const main = `${usecase}Output`;
  const source = ts.createSourceFile('output.ts', text, ts.ScriptTarget.Latest, true);
  const declared = source.statements.filter(ts.isInterfaceDeclaration).map(item => item.name.text);
  if (declared.includes(main)) return text;
  const written = declared.find(name => name.slice(1) === main.slice(1) && name.charAt(0).toLowerCase() === main.charAt(0).toLowerCase());
  if (!written) return text;
  const names: ts.Node[] = [];
  const walk = (node: ts.Node): void => {
    const name = ts.isInterfaceDeclaration(node) ? node.name
      : ts.isTypeReferenceNode(node) ? node.typeName
        : ts.isExpressionWithTypeArguments(node) ? node.expression
          : undefined;
    if (name && ts.isIdentifier(name) && name.text === written) names.push(name);
    ts.forEachChild(node, walk);
  };
  walk(source);
  // From the end, so the positions still to be replaced do not move.
  return names.reduceRight((out, node) => `${out.slice(0, node.getStart(source))}${main}${out.slice(node.end)}`, text);
}

/** The interfaces of a use case def file, with their comments, in one line. */
export function interfacesLine(text: string): string {
  const source = ts.createSourceFile('usecase.defs.ts', text, ts.ScriptTarget.Latest, true);
  return source.statements
    .filter(ts.isInterfaceDeclaration)
    .map(item => text.slice(item.getStart(source, true), item.end))
    .join(' ')
    .replace(/\s+/gu, ' ')
    .trim();
}
