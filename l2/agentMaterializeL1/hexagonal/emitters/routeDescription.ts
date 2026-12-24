/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeDescription.ts" enhancement="_blank"/>

/** d1_547 s2. What a route says about itself, by code, from the L2 contract and the L4 ontology. No model. The types mirror `_102034_` `layer_2_controllers/contracts.ts`. */

import ts from 'typescript';

export type RouteInputType = 'string' | 'text' | 'uuid' | 'record' | 'date' | 'timestamp' | 'money' | 'integer' | 'number' | 'boolean' | 'enum';

export interface RouteInput {
  path: string;
  type: RouteInputType;
  required?: true;
  role?: 'ref' | 'version';
  label?: string;
  values?: Array<{ value: string; label: string }>;
}

export interface RouteDescription {
  kind: 'cmd' | 'qry';
  title: string;
  actors: string[];
  inputs: RouteInput[];
  action?: string;
  paged?: true;
  purpose?: string;
  subject?: string;
}

export interface DescribedRoute {
  describe?: RouteDescription;
  /** Why there is no description. */
  reason: string;
  /** Optional inputs that are a list or an open object: the description leaves them out. */
  omitted?: string[];
}

export interface OntologyEntityFacts {
  entityId: string;
  title: string;
  /** By dotted path. */
  fields: Map<string, { type: string; title: string; values: Map<string, string>; link: boolean }>;
}

/** The L4 types that fit each type of the contract. The entity of a query is a guess, so the contract wins when they disagree. */
const FITS: Readonly<Record<'string' | 'number' | 'boolean' | 'money', ReadonlySet<string>>> = {
  string: new Set(['string', 'text', 'uuid', 'record', 'date', 'timestamp', 'money']),
  number: new Set(['integer', 'number']),
  boolean: new Set(['boolean']),
  money: new Set(['money']),
};

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export function ontologyEntity(value: unknown): OntologyEntityFacts | null {
  const root = record(value);
  const entityId = text(root.entityId);
  if (!entityId) return null;
  const fields: OntologyEntityFacts['fields'] = new Map();
  const walk = (node: unknown, prefix: string): void => {
    for (const [name, raw] of Object.entries(record(node))) {
      const field = record(raw);
      const path = prefix ? `${prefix}.${name}` : name;
      const values = Array.isArray(field.values) ? field.values.map(record).map(item => [text(item.value), text(item.title)] as const) : [];
      fields.set(path, { type: text(field.type), title: text(field.title), values: new Map(values), link: Array.isArray(field.to) ? field.to.length > 0 : Boolean(text(field.to)) });
      walk(field.fields, path);
    }
  };
  walk(record(root.record).fields, '');
  return { entityId, title: text(root.title), fields };
}

export function nameOf(name: ts.PropertyName | undefined): string {
  return name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : '';
}

export const member = (node: ts.TypeLiteralNode, name: string): ts.PropertySignature | undefined =>
  node.members.filter(ts.isPropertySignature).find(item => nameOf(item.name) === name);

export const literalText = (node: ts.TypeNode | undefined): string =>
  node && ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal) ? node.literal.text : '';

/** The first labelled text of the route comment (the purpose), in one line. */
function purposeOf(source: ts.SourceFile, node: ts.Node): string {
  const range = ts.getLeadingCommentRanges(source.text, node.pos)?.at(-1);
  if (!range) return '';
  const line = source.text.slice(range.pos, range.end).split('\n')
    .map(item => item.replace(/^\s*\/?\*+\/?/u, '').replace(/\*\/\s*$/u, '').trim())
    .find(Boolean) ?? '';
  return line.replace(/^[^:.]{1,30}:\s*/u, '').trim();
}

interface Leaf { path: string; required: boolean; wire: 'string' | 'number' | 'boolean' | 'money' | 'enum' | 'open'; values: string[] }

/** The leaves of the input type. `open` is a list or an object with no declared members. */
function leavesOf(node: ts.TypeNode, table: ReadonlyMap<string, ts.TypeNode>, path: string, required: boolean, seen: ReadonlySet<string>): Leaf[] {
  const leaf = (wire: Leaf['wire'], values: string[] = []): Leaf[] => [{ path, required, wire, values }];
  if (ts.isParenthesizedTypeNode(node)) return leavesOf(node.type, table, path, required, seen);
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText();
    if (name === 'Money') return leaf('money');
    // `Record<string, never>` is an input with nothing in it.
    if (name === 'Record' && node.typeArguments?.[1]?.kind === ts.SyntaxKind.NeverKeyword) return [];
    const target = table.get(name);
    return target && !seen.has(name) ? leavesOf(target, table, path, required, new Set([...seen, name])) : leaf('open');
  }
  if (ts.isUnionTypeNode(node)) {
    const parts = node.types.filter(part => part.kind !== ts.SyntaxKind.UndefinedKeyword && !(ts.isLiteralTypeNode(part) && part.literal.kind === ts.SyntaxKind.NullKeyword));
    if (parts.length === 1) return leavesOf(parts[0]!, table, path, required, seen);
    const values = parts.map(literalText);
    return values.every(Boolean) ? leaf('enum', values) : leaf('open');
  }
  if (literalText(node)) return leaf('enum', [literalText(node)]);
  if (node.kind === ts.SyntaxKind.StringKeyword) return leaf('string');
  if (node.kind === ts.SyntaxKind.NumberKeyword) return leaf('number');
  if (node.kind === ts.SyntaxKind.BooleanKeyword) return leaf('boolean');
  if (!ts.isTypeLiteralNode(node) || !node.members.every(ts.isPropertySignature)) return leaf('open');
  return node.members.filter(ts.isPropertySignature).flatMap(item => (item.type
    ? leavesOf(item.type, table, path ? `${path}.${nameOf(item.name)}` : nameOf(item.name), required && !item.questionToken, seen)
    : []));
}

export type RouteWire = 'string' | 'number' | 'boolean' | 'money' | 'enum';

/** Who is a reference, a version or an integer. One rule for the description and for the input check. */
export function fieldKind(path: string, wire: RouteWire, entity: OntologyEntityFacts | undefined, entities: ReadonlyMap<string, OntologyEntityFacts>): { type: RouteInputType; role?: 'ref' | 'version' } {
  const last = path.split('.').at(-1) ?? path;
  const field = entity?.fields.get(path);
  if (last === 'id') return { type: 'uuid', role: 'ref' };
  const linked = field?.link || [...entities.keys()].some(id => last === `${id.charAt(0).toLowerCase()}${id.slice(1)}Id`);
  const role = last === 'version' ? { role: 'version' as const } : linked ? { role: 'ref' as const } : {};
  if (wire === 'enum') return { type: 'enum', ...role };
  return { type: field && FITS[wire].has(field.type) ? field.type as RouteInputType : wire, ...role };
}

function inputOf(leaf: Leaf, entity: OntologyEntityFacts | undefined, entities: ReadonlyMap<string, OntologyEntityFacts>): RouteInput {
  const last = leaf.path.split('.').at(-1) ?? leaf.path;
  const base = { path: leaf.path, ...(leaf.required ? { required: true as const } : {}) };
  const kind = fieldKind(leaf.path, leaf.wire as RouteWire, entity, entities);
  if (kind.type !== 'enum') return { ...base, ...kind };
  // The field of the L4 is the one of this input only when it has every value of the contract.
  const field = entity?.fields.get(leaf.path);
  const same = field && leaf.values.every(value => field.values.has(value)) ? field : undefined;
  const values = leaf.values.map(value => ({ value, label: same?.values.get(value) || value }));
  return { ...base, ...kind, label: same?.title || last, values };
}

export interface ContractRoute {
  source: ts.SourceFile;
  /** Type aliases and interfaces of the contract, by name. */
  types: ReadonlyMap<string, ts.TypeNode>;
  /** Interfaces whose entry in `types` leaves something out (`extends`, a member that is not a property). */
  partial: ReadonlySet<string>;
  found?: ts.PropertySignature;
}

/** The types of a contract and the member of one route. */
export function readContractRoute(contractText: string, routeKey: string): ContractRoute {
  const source = ts.createSourceFile('contract.ts', contractText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const types = new Map<string, ts.TypeNode>();
  const partial = new Set<string>();
  let found: ts.PropertySignature | undefined;
  for (const statement of source.statements) {
    if (ts.isTypeAliasDeclaration(statement)) types.set(statement.name.text, statement.type);
    if (!ts.isInterfaceDeclaration(statement)) continue;
    const members = statement.members.filter(ts.isPropertySignature);
    if (statement.heritageClauses?.length || members.length !== statement.members.length) partial.add(statement.name.text);
    types.set(statement.name.text, ts.factory.createTypeLiteralNode(members));
    found ??= members.find(item => nameOf(item.name) === routeKey);
  }
  return { source, types, partial, ...(found ? { found } : {}) };
}

/** A command takes the entity of its `writes`; a query, the one it reads. */
export function routeEntity(route: ts.TypeLiteralNode, entities: ReadonlyMap<string, OntologyEntityFacts>, readEntity: string): OntologyEntityFacts | undefined {
  const writes = literalText(member(route, 'writes')?.type);
  return entities.get(literalText(member(route, 'kind')?.type) === 'cmd' ? writes.split('.')[0] ?? '' : readEntity);
}

/** `readEntity` is the entity a query reads; a command takes the one of its `writes`. */
export function describeRoute(contractText: string, routeKey: string, entities: ReadonlyMap<string, OntologyEntityFacts>, readEntity: string): DescribedRoute {
  const { source, types: table, found } = readContractRoute(contractText, routeKey);
  if (!found?.type || !ts.isTypeLiteralNode(found.type)) return { reason: 'the contract has no type for the route' };
  const route = found.type;
  const kind = literalText(member(route, 'kind')?.type);
  if (kind !== 'cmd' && kind !== 'qry') return { reason: 'the contract does not say cmd or qry' };
  const purpose = purposeOf(source, found);
  if (!purpose) return { reason: 'the route has no purpose in its comment' };
  const title = /^.*?[.!?](?=\s|$)/u.exec(purpose)?.[0] ?? purpose;
  const access = member(route, 'access')?.type;
  const actorsType = access && ts.isTypeLiteralNode(access) ? member(access, 'actors')?.type : undefined;
  const actors = actorsType && ts.isTupleTypeNode(actorsType) ? actorsType.elements.map(item => literalText(item as ts.TypeNode)).filter(Boolean) : [];
  const writes = kind === 'cmd' ? literalText(member(route, 'writes')?.type) : '';
  const entity = routeEntity(route, entities, readEntity);
  const inputType = member(route, 'input')?.type;
  let leaves = inputType ? leavesOf(inputType, table, '', true, new Set()) : [];
  const paged = kind === 'qry' && ['page', 'pageSize'].every(name => leaves.some(leaf => leaf.path === name));
  if (paged) leaves = leaves.filter(leaf => leaf.path !== 'page' && leaf.path !== 'pageSize');
  const open = leaves.find(leaf => leaf.wire === 'open' && leaf.required);
  if (open) return { reason: `the required input ${open.path || '(the whole input)'} is a list or an open object` };
  const omitted = leaves.filter(leaf => leaf.wire === 'open').map(leaf => leaf.path);
  return {
    reason: '',
    ...(omitted.length ? { omitted } : {}),
    describe: {
      kind,
      title,
      actors,
      inputs: leaves.filter(leaf => leaf.wire !== 'open').map(leaf => inputOf(leaf, entity, entities)),
      ...(writes ? { action: writes } : {}),
      ...(paged ? { paged: true as const } : {}),
      ...(purpose !== title ? { purpose } : {}),
      ...(kind === 'cmd' && entity?.title ? { subject: entity.title } : {}),
    },
  };
}
