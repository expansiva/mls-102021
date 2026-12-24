/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/package.ts" enhancement="_blank"/>

import ts from 'typescript';

import { REFUSALS } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { L1EndpointProse } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { usecaseCallName } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/pageEmitter.js';

export type RouteKind = 'read' | 'write';

export interface RoutePackageInput {
  route: L1EndpointProse;
  page: string;
  /** The L2 contract of the route. */
  contractText: string;
  /** `.d.ts` of each candidate, with the JSDoc, by use case name. */
  declarations: Readonly<Record<string, string>>;
  /** `read` when the use case has no transaction; `write` when it does. */
  kinds: Readonly<Record<string, RouteKind>>;
  /** The authority map text. */
  authorityText: string;
  /** Error codes the module declares. A route that cannot calculate throws one of these. */
  errorCodes: readonly string[];
  /** Signatures of the helpers the route may call, read from `assembly.ts`. */
  helpers: string;
  /** `description` of each candidate def, by use case name. Absent when the def has none. */
  descriptions?: Readonly<Record<string, string>>;
  /** `rule: how` of each candidate def, by use case name. */
  rules?: Readonly<Record<string, readonly string[]>>;
  /** `code (category): defaultTextEn` of each candidate def, by use case name. */
  refusals?: Readonly<Record<string, readonly string[]>>;
  /** Body of `Entity types`: the cited entity types and their field descriptions. `(none)` when absent. */
  entityTypes?: string;
}

const section = (title: string, body: string): string => `## ${title}\n${body}`;

/** `transaction: true` (or `one` / `write`) is a write. Anything else only reads. */
export function kindOfDef(value: unknown): RouteKind {
  if (!value || typeof value !== 'object') return 'read';
  const transaction = (value as Record<string, unknown>).transaction;
  if (transaction === true || transaction === 'write' || transaction === 'one') return 'write';
  return 'read';
}

const SKIP_HELPERS = new Set(['authorizeRoute', 'actorOf', 'checkInput']);

/** JSDoc sitting immediately before `exportAt`, or empty. */
function precedingJsdoc(source: string, exportAt: number): string {
  const before = source.slice(0, exportAt);
  if (!before.trimEnd().endsWith('*/')) return '';
  const close = before.lastIndexOf('*/');
  const open = before.lastIndexOf('/**', close);
  if (open < 0) return '';
  return source.slice(open, close + 2).trim();
}

/** Index of the `{` that opens the function body, after the parameter list. */
function bodyBrace(source: string, exportAt: number): number {
  const head = /^export (?:async )?function [A-Za-z0-9_]+/u.exec(source.slice(exportAt));
  let i = exportAt + (head?.[0].length ?? 0);
  const skipAngles = (): void => {
    if (source[i] !== '<') return;
    let depth = 0;
    for (; i < source.length; i++) {
      if (source[i] === '<') depth++;
      else if (source[i] === '>') {
        depth--;
        if (depth === 0) { i++; return; }
      }
    }
  };
  skipAngles();
  if (source[i] !== '(') return source.indexOf('{', exportAt);
  let depth = 0;
  for (; i < source.length; i++) {
    const ch = source[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) { i++; break; }
    }
  }
  return source.indexOf('{', i);
}

/**
 * JSDoc and signature of each exported function in `assembly.ts`, in file order.
 * The code writes `authorizeRoute` and `actorOf` itself, so they stay out. `checkInput` stays out
 * too: the generated page does not import it. Bodies stay out.
 * No file, or no callable helper, is `(none)`.
 */
export function assemblyHelpers(source: string): string {
  const blocks: string[] = [];
  for (const match of source.matchAll(/^export (?:async )?function ([A-Za-z0-9_]+)/gm)) {
    const name = match[1] ?? '';
    if (SKIP_HELPERS.has(name)) continue;
    const start = match.index ?? 0;
    const brace = bodyBrace(source, start);
    if (brace < 0) continue;
    const signature = source.slice(start, brace).trim();
    const jsdoc = precedingJsdoc(source, start);
    blocks.push(jsdoc ? `${jsdoc}\n${signature}` : signature);
  }
  return blocks.join('\n\n') || '(none)';
}

/** Reads already belong to the actor's organization. The route must not refuse them for lack of a scope. */
export const PLATFORM_GUARANTEE = 'Every read through the platform is already limited to the organization of the actor. A use case does not scope by organization again and a route must not refuse a read for lack of an organization scope. Pages are counted from 1. A page that does not come is 1. A page size that does not come is 20, the default page of the platform.';

const ENTITY_IMPORT = /from\s+['"][^'"]*\/layer_3_domain\/entities\/([A-Za-z0-9_]+)\.js['"]/gu;

/** Entity names imported from `layer_3_domain/entities/<Name>.js`, in file order, once each. */
export function entityNamesIn(source: string): string[] {
  const names: string[] = [];
  for (const match of source.matchAll(ENTITY_IMPORT)) {
    const name = match[1] ?? '';
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** The emitted `export type`, without imports and without the storage constant. */
export function entityTypeText(source: string): string {
  return source.split('\n').filter(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith('import ')) return false;
    if (trimmed.startsWith('export const storage')) return false;
    if (trimmed.startsWith('///')) return false;
    return true;
  }).join('\n').trim();
}

/** `- <path>: <description>` for every ontology field that has a description, including nested branches. */
export function ontologyDescriptionLines(source: string): string {
  const parsed = parseDefsText(source);
  const record = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as { record?: unknown }).record : null;
  const fields = record && typeof record === 'object' && !Array.isArray(record) ? (record as { fields?: unknown }).fields : null;
  const lines: string[] = [];
  const walk = (node: unknown, prefix: string): void => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    for (const [name, meta] of Object.entries(node as Record<string, unknown>)) {
      if (!meta || typeof meta !== 'object' || Array.isArray(meta)) continue;
      const row = meta as { description?: unknown; fields?: unknown };
      const path = prefix ? `${prefix}.${name}` : name;
      if (typeof row.description === 'string' && row.description.trim()) lines.push(`- ${path}: ${row.description.trim()}`);
      walk(row.fields, path);
    }
  };
  walk(fields, '');
  return lines.join('\n');
}

/** One block per entity that has a type, sorted by name, then one `Entity types: <name> missing` line per cited name without a type. No cited name is `(none)`. */
export function entityTypesSection(blocks: ReadonlyArray<{ name: string; typeText: string; descriptions: string }>, missing: readonly string[] = []): string {
  const rows = blocks.filter(block => block.name && block.typeText.trim());
  const absent = [...new Set(missing.map(name => name.trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right, 'en'));
  const parts: string[] = [];
  if (rows.length) {
    parts.push([...rows].sort((left, right) => left.name.localeCompare(right.name, 'en')).map(block => {
      const descriptions = block.descriptions.trim();
      const type = `### ${block.name}\n\`\`\`ts\n${block.typeText.trim()}\n\`\`\``;
      return descriptions ? `${type}\n${descriptions}` : type;
    }).join('\n\n'));
  }
  if (absent.length) parts.push(absent.map(name => `Entity types: ${name} missing`).join('\n'));
  return parts.join('\n\n') || '(none)';
}

/** What the model receives for one route. */
export function routePackage(input: RoutePackageInput): string {
  const { route } = input;
  const declarations = route.usecases.map(name => {
    const text = input.declarations[name]?.trim();
    const kind = input.kinds[name] ?? 'read';
    const description = input.descriptions?.[name]?.trim();
    const descriptionLine = description ? `description: ${description}\n` : '';
    const list = (title: string, lines: readonly string[] | undefined): string => lines?.length ? `\n${title}:\n${lines.map(line => `- ${line}`).join('\n')}` : '';
    return `### ${name}\nkind: ${kind}\n${descriptionLine}\`\`\`ts\n${text || '(declaration missing)'}\n\`\`\`${list('Rules', input.rules?.[name])}${list('Refusals', input.refusals?.[name])}`;
  });
  return [
    section('Route', `${input.page} ${route.route}\nfunction: ${route.function}`),
    section('Needs', route.needs.map(line => `- ${line}`).join('\n') || '(none)'),
    section('L2 contract', input.contractText.trim() ? `\`\`\`ts\n${input.contractText.trim()}\n\`\`\`` : '(none)'),
    section('Candidate use cases', declarations.join('\n\n') || '(none)'),
    section('Entity types', input.entityTypes?.trim() || '(none)'),
    section('Helpers of the page', input.helpers.trim() || '(none)'),
    section('Platform guarantees', PLATFORM_GUARANTEE),
    section('Error category to status', Object.entries(REFUSALS).map(([category, status]) => `- ${category}: ${status}`).join('\n')),
    section('Authority map', input.authorityText.trim() || '(none)'),
    section('Declared errors', input.errorCodes.map(code => `- ${code}`).join('\n') || '(none)'),
    section('What you return', 'The tool `writeRoute`.'),
  ].join('\n\n');
}

export interface RouteAnswer {
  body: string;
  /** Set when the candidates are not enough. The body then throws a declared error. */
  note: string;
}

export const ANSWER_TOOL = 'writeRoute';
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['body', 'note'],
  properties: {
    body: { type: 'string', description: 'Statements inside the route function, after the authorization lines the code already wrote.' },
    note: { type: 'string', description: 'Empty when the route can be calculated. Otherwise one sentence on what the candidates lack; the body then throws a declared error.' },
  },
} as const;

/** The answer of the tool. A shape that is not this one is not an answer. */
export function readRouteAnswer(payload: unknown): RouteAnswer {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = call && typeof call === 'object' ? call as Record<string, unknown> : {};
  const flexible = root.result as { arguments?: unknown } | undefined;
  let args: unknown = root.type === 'flexible' ? flexible?.arguments : root.arguments ?? root;
  if (typeof args === 'string') args = JSON.parse(args);
  const row = args && typeof args === 'object' ? args as Record<string, unknown> : {};
  if (typeof row.body !== 'string' || typeof row.note !== 'string') throw new Error('the answer needs body and note');
  return { body: row.body, note: row.note };
}

const NUMERIC_STATUS = /\b(400|401|403|404|409|422|500|501|502)\b/u;
const CALL = /\b(callRead|callWrite)\s*\(\s*input\.ctx\s*,\s*([A-Za-z_][A-Za-z0-9_]*)/gu;

/** Use case names the body passes to `callRead` or `callWrite`, in source order. */
export function calledUsecases(body: string, candidates: readonly string[]): string[] {
  const byCall = new Map(candidates.map(name => [usecaseCallName(name), name]));
  const found: string[] = [];
  for (const match of body.matchAll(CALL)) {
    const name = byCall.get(match[2] ?? '');
    if (name && !found.includes(name)) found.push(name);
  }
  return found;
}

/**
 * The conference of a route, before the compiler.
 * A candidate is called only through `callRead` or `callWrite`, and that call matches the kind.
 * Authorization is already written by the code, so the body does not choose it.
 * A note means the body throws a declared error with `STATUS.unavailable`.
 */
/** Paths of list fields in the output type of one route (`items.items` when that field is `T[]`). Types named in the same contract file are followed. */
export function outputListPaths(contractText: string, routeId: string): string[] {
  const file = ts.createSourceFile('contract.ts', contractText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const output = outputTypeOf(file, routeId);
  if (!output) return [];
  const lists: string[] = [];
  collectLists(output, namedTypes(contractText), '', new Set(), lists, 0);
  return [...new Set(lists)];
}

/** Interfaces and type aliases of one contract, by name. The smoke reader does the same; this step cannot import it. */
function namedTypes(source: string): Map<string, ts.TypeNode> {
  const table = new Map<string, ts.TypeNode>();
  const file = ts.createSourceFile('contract.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  for (const statement of file.statements) {
    if (ts.isInterfaceDeclaration(statement) && !statement.typeParameters) table.set(statement.name.text, ts.factory.createTypeLiteralNode(statement.members.filter(ts.isTypeElement)));
    else if (ts.isTypeAliasDeclaration(statement) && !statement.typeParameters) table.set(statement.name.text, statement.type);
  }
  return table;
}

function propertyName(name: ts.PropertyName | undefined): string {
  if (!name) return '';
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return '';
}

function outputTypeOf(file: ts.SourceFile, routeId: string): ts.TypeNode | undefined {
  let found: ts.TypeNode | undefined;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (ts.isPropertySignature(node) && propertyName(node.name) === routeId && node.type) found = node.type;
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (!found) return undefined;
  const type = resolveNamed(found, namedTypes(file.text), new Set());
  if (!ts.isTypeLiteralNode(type)) return undefined;
  for (const member of type.members) {
    if (ts.isPropertySignature(member) && propertyName(member.name) === 'output' && member.type) return member.type;
  }
  return undefined;
}

function resolveNamed(node: ts.TypeNode, table: ReadonlyMap<string, ts.TypeNode>, seen: ReadonlySet<string>): ts.TypeNode {
  if (ts.isParenthesizedTypeNode(node) || ts.isTypeOperatorNode(node)) return resolveNamed(node.type, table, seen);
  if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && !node.typeArguments) {
    const target = table.get(node.typeName.text);
    if (target && !seen.has(node.typeName.text)) return resolveNamed(target, table, new Set([...seen, node.typeName.text]));
  }
  return node;
}

function arrayElement(node: ts.TypeNode): ts.TypeNode | undefined {
  if (ts.isArrayTypeNode(node)) return node.elementType;
  if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && (node.typeName.text === 'Array' || node.typeName.text === 'ReadonlyArray')) return node.typeArguments?.[0];
  if (ts.isUnionTypeNode(node)) {
    for (const part of node.types) {
      const found = arrayElement(part);
      if (found) return found;
    }
  }
  if (ts.isParenthesizedTypeNode(node)) return arrayElement(node.type);
  return undefined;
}

function collectLists(node: ts.TypeNode, table: ReadonlyMap<string, ts.TypeNode>, prefix: string, seen: ReadonlySet<string>, lists: string[], depth: number): void {
  if (depth > 12) return;
  const type = resolveNamed(node, table, seen);
  const element = arrayElement(type);
  if (element) {
    if (prefix) lists.push(prefix);
    collectLists(element, table, prefix, seen, lists, depth + 1);
    return;
  }
  if (ts.isUnionTypeNode(type) || ts.isIntersectionTypeNode(type)) {
    for (const part of type.types) collectLists(part, table, prefix, seen, lists, depth + 1);
    return;
  }
  if (!ts.isTypeLiteralNode(type)) return;
  for (const member of type.members) {
    if (!ts.isPropertySignature(member) || !member.type) continue;
    const name = propertyName(member.name);
    if (!name) continue;
    collectLists(member.type, table, prefix ? `${prefix}.${name}` : name, seen, lists, depth + 1);
  }
}

interface PathSegment { name: string; list: boolean }

function pathSegments(raw: string): PathSegment[] {
  return raw.split('.').filter(Boolean).map(part => ({ name: part.replace(/\[\]/gu, ''), list: part.includes('[]') }));
}

/** A `projectOutput` target that steps inside a contract list needs `[]` on that list in the target and in the source. Copying the list itself is allowed. Absent lists skip the gate. */
function outputListErrors(body: string, lists: readonly string[] | undefined): string[] {
  if (!lists) return [];
  const file = ts.createSourceFile('body.ts', body, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const errors: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'projectOutput') {
      const map = node.arguments[1];
      if (map && ts.isObjectLiteralExpression(map)) {
        for (const prop of map.properties) {
          if (!ts.isPropertyAssignment(prop) || !ts.isStringLiteral(prop.initializer)) continue;
          const target = propertyName(prop.name);
          if (target) errors.push(...listBoundaryErrors(target, prop.initializer.text, lists));
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return errors;
}

function listBoundaryErrors(target: string, source: string, lists: readonly string[]): string[] {
  const targetSegments = pathSegments(target);
  const names = targetSegments.map(part => part.name);
  const errors: string[] = [];
  for (const list of lists) {
    const listNames = list.split('.');
    if (names.length <= listNames.length) continue;
    if (!listNames.every((part, index) => names[index] === part)) continue;
    const restNames = names.slice(listNames.length);
    const rest = restNames.join('.');
    const targetOk = targetSegments[listNames.length - 1]?.list === true;
    const sourceSegments = pathSegments(source);
    const sourceNames = sourceSegments.map(part => part.name);
    const aligned = sourceNames.length >= restNames.length && restNames.every((part, index) => sourceNames[sourceNames.length - restNames.length + index] === part);
    const sourceIndex = aligned ? sourceNames.length - restNames.length - 1 : -1;
    const sourceOk = sourceIndex >= 0 && sourceSegments[sourceIndex]?.list === true;
    if (targetOk && sourceOk) continue;
    const fromList = sourceIndex >= 0 ? sourceNames.slice(0, sourceIndex + 1).join('.') : (sourceNames[0] ?? source);
    errors.push(`output ${target} is inside the list ${list} of the contract: write the target as ${list}[].${rest} and the source as ${fromList}[].${rest}`);
  }
  return errors;
}

export function checkRouteAnswer(route: L1EndpointProse, answer: RouteAnswer, errorCodes: readonly string[], kinds: Readonly<Record<string, RouteKind>>, lists?: readonly string[]): string[] {
  const errors: string[] = [];
  const text = answer.body;
  if (!text.trim()) errors.push('the body is empty');
  if (/\bauthorizeRoute\b/u.test(text)) errors.push('authorization is written by the code');
  if (/\bactorOf\b/u.test(text)) errors.push('authorization is written by the code');
  if (/\broles\s*=/u.test(text)) errors.push('authorization is written by the code');
  if (/\bports\b/u.test(text)) errors.push('a route does not use a port');
  if (/\brules\b/u.test(text)) errors.push('a route does not use a rule');
  if (/\bsessionContext\b/u.test(text)) errors.push('the actor comes from the code, not from sessionContext');
  if (NUMERIC_STATUS.test(text)) errors.push('a route uses the status map, not a numeric status');
  const candidates = new Map(route.usecases.map(name => [usecaseCallName(name), name]));
  for (const callName of candidates.keys()) {
    if (new RegExp(`\\b${callName}\\s*\\(`, 'u').test(text)) errors.push(`${callName} is called without callRead or callWrite`);
  }
  for (const match of text.matchAll(CALL)) {
    const call = match[1] ?? '';
    const callName = match[2] ?? '';
    const usecase = candidates.get(callName);
    if (!usecase) {
      errors.push(`${callName} is not a candidate use case`);
      continue;
    }
    const kind = kinds[usecase] ?? 'read';
    if (call === 'callRead' && kind === 'write') errors.push(`callRead is for a use case that only reads: ${usecase} writes`);
    if (call === 'callWrite' && kind === 'read') errors.push(`callWrite is for a use case that writes: ${usecase} only reads`);
  }
  if (answer.note.trim()) {
    if (!/\bthrow\b/u.test(text) || !/\bnew\s+AppError\b/u.test(text)) errors.push('a route that cannot be calculated throws the declared error');
    if (!errorCodes.some(code => text.includes(code))) errors.push('a route that cannot be calculated throws a declared error code');
    if (!/STATUS\.unavailable/u.test(text)) errors.push('a route that cannot be calculated uses STATUS.unavailable');
  }
  errors.push(...outputListErrors(text, lists));
  return errors;
}
