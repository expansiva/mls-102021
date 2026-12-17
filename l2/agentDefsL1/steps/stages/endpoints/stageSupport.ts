/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.ts" enhancement="_blank"/>

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

/** A stage file the endpoint runner reads from disk. */
export interface StageUsecaseSourceFile {
  path: string;
  text: string;
}

/** One contract route. Stage 4 reads this when it builds units from decisions. */
export interface CatalogRoute {
  routeId: string;
  kind: string;
  writes: string;
  rules: string[];
  access: { actors: string[]; grants: string[]; scope: string };
  jsdoc?: { purpose?: string; input?: string; processing?: string; output?: string };
  /** Route input type, context for the package. */
  input: string;
  /** Route output type, context for the package. */
  output: string;
}

export interface CatalogGrant {
  grantId: string;
  actorRef: string;
  scopeMode: string;
}

/** Entity of the unit, plus entities one foreign key away, either direction. */
export function linkedEntityIds(
  entities: ReadonlyArray<{ entityId: string; fields: ReadonlyArray<{ to?: readonly string[] }> }>,
  entityId: string,
): string[] {
  if (!entityId) return [];
  const ids = new Set<string>([entityId]);
  for (const field of entities.find(entity => entity.entityId === entityId)?.fields ?? []) {
    for (const name of field.to ?? []) ids.add(name);
  }
  for (const entity of entities) {
    if (entity.fields.some(field => (field.to ?? []).includes(entityId))) ids.add(entity.entityId);
  }
  return [...ids].sort((a, b) => a.localeCompare(b, 'en'));
}

/** Port names of `linkedEntityIds`. A port is `<Entity>Port`. */
export function portsForEntity(
  entities: ReadonlyArray<{ entityId: string; fields: ReadonlyArray<{ to?: readonly string[] }> }>,
  portNames: readonly string[],
  entityId: string,
): string[] {
  const ids = new Set(linkedEntityIds(entities, entityId));
  return portNames.filter(port => {
    const match = /([A-Za-z0-9_]+)Port$/u.exec(port);
    return !!match && ids.has(match[1] ?? '');
  });
}

export function ruleOwner(ruleId: string, inventory: ModuleInventory): string {
  const listed = inventory.rules.find(rule => rule.ruleId === ruleId)?.entities ?? [];
  if (listed.length > 0) return [...listed].sort((a, b) => a.localeCompare(b, 'en'))[0] ?? '';
  const owners = inventory.entities.filter(entity => entity.ruleIds.includes(ruleId)).map(entity => entity.entityId);
  return owners.sort((a, b) => a.localeCompare(b, 'en'))[0] ?? '';
}

/** Actor refs for one scope, from the grants of the routes that reach it. */
export function scopeAudience(
  grantId: string,
  routeIds: readonly string[],
  routeById: ReadonlyMap<string, CatalogRoute>,
  grants: ReadonlyMap<string, CatalogGrant>,
): { appliesTo: string[]; passThroughFor: string[] } {
  const appliesTo = new Set<string>();
  const passThroughFor = new Set<string>();
  for (const routeId of routeIds) {
    const route = routeById.get(routeId);
    if (!route) continue;
    for (const id of route.access.grants) {
      const grant = grants.get(id);
      if (!grant?.actorRef) continue;
      if (grant.scopeMode === 'custom') {
        if (id === grantId) appliesTo.add(grant.actorRef);
      } else {
        passThroughFor.add(grant.actorRef);
      }
    }
  }
  const sort = (ids: ReadonlySet<string>) => [...ids].sort((a, b) => a.localeCompare(b, 'en'));
  return { appliesTo: sort(appliesTo), passThroughFor: sort(passThroughFor) };
}

/** The fixed contract of an `l1ScopeUsecase`. The model does not choose these fields. */
export function scopeContract(entity: string): {
  input: Array<{ name: 'records'; type: string; required: true }>;
  output: Array<{ name: 'visible'; type: string; required: true }>;
} {
  const type = `${entity}Row[]`;
  return {
    input: [{ name: 'records', type, required: true }],
    output: [{ name: 'visible', type, required: true }],
  };
}

export interface StageField {
  path: string;
  derived: boolean;
}

export interface StageEntityFields {
  id: string;
  fields: StageField[];
}

export interface TypeField {
  name: string;
  readonly: boolean;
  type: TypeNode;
}

export interface TypeNode {
  kind: 'name' | 'array' | 'object' | 'other';
  name: string;
  fields: TypeField[];
}

export interface ProjectionShape {
  leaves: ReadonlyArray<{ name: string; readonly: boolean; type: string }>;
}

export interface OutputSlot {
  kind: 'list' | 'record' | 'loose';
  entity: string;
  leaves: ReadonlyArray<{ name: string; readonly: boolean }>;
  /** Shared with the route input, and present on the list item. */
  foreignKey: boolean;
  /**
   * Path of the output node this slice reads, in the same shape as `flattenLeaves`
   * (`rows[]`, `card.items[]`, `row`). Empty on a loose slice: its leaves are the ones under no list and no record.
   */
  nodePath: string;
}

/** Route → use cases, from the contract types and the catalog. No model call. A route that does not decide is `leftover`. */
export function outputSlots(
  output: TypeNode,
  inputNames: readonly string[],
  entities: readonly StageEntityFields[],
  projections: ReadonlyMap<string, ProjectionShape>,
  acceptWriteEntity = '',
): OutputSlot[] | null {
  const loose: Array<{ name: string; readonly: boolean }> = [];
  const slots: OutputSlot[] = [];
  const keys = output.kind === 'object' ? output.fields : [];
  const pushNode = (node: TypeNode, readonly: boolean, nodePath: string): boolean => {
    if (node.kind === 'array') {
      const shape = node.name ? projections.get(node.name) : undefined;
      const leaves = shape ? expandLeaves(node.name, projections, readonly) : flattenFields(node.fields, readonly);
      const slot = listSlot(node.name, leaves, inputNames, entities);
      if (!slot) return false;
      slots.push({ ...slot, nodePath: nodePath.endsWith('[]') ? nodePath : `${nodePath}[]` });
      return true;
    }
    if (node.kind === 'object') {
      const items = node.fields.find(field => field.name === 'items' && field.type.kind === 'array');
      if (items && items.type.kind === 'array') return pushNode(items.type, false, joinNode(nodePath, 'items'));
      if (node.fields.every(field => field.type.kind !== 'array' && field.type.kind !== 'name')) {
        loose.push(...flattenFields(node.fields, readonly));
        return true;
      }
      for (const field of node.fields) {
        if (field.type.kind === 'other') {
          loose.push({ name: field.name, readonly: field.readonly || readonly });
          continue;
        }
        if (field.type.kind === 'object') {
          loose.push(...flattenFields(field.type.fields, field.readonly || readonly));
          continue;
        }
        if (!pushNode(field.type, field.readonly || readonly, joinNode(nodePath, field.name))) return false;
      }
      return true;
    }
    if (node.kind === 'name') {
      const leaves = expandLeaves(node.name, projections, readonly);
      const decided = decideEntity(node.name, leaves.map(leaf => leaf.name), entities);
      const named = namedEntity(node.name, entities);
      const entity = 'entity' in decided
        ? decided.entity
        : (acceptWriteEntity && named === acceptWriteEntity ? acceptWriteEntity : '');
      if (!entity) return false;
      slots.push({ kind: 'record', entity, leaves, foreignKey: false, nodePath });
      return true;
    }
    return false;
  };
  if (output.kind === 'object') {
    for (const field of keys) {
      if (field.type.kind === 'other') {
        loose.push({ name: field.name, readonly: field.readonly });
        continue;
      }
      if (!pushNode(field.type, field.readonly, field.name)) return null;
    }
  } else if (!pushNode(output, false, '')) return null;
  if (loose.length) {
    const idEntity = entityFromInputId(inputNames, entities);
    const decided = decideEntity('', loose.map(leaf => leaf.name), entities);
    const entity = 'entity' in decided ? decided.entity : idEntity;
    if (!entity || (idEntity && 'entity' in decided && decided.entity !== idEntity)) return null;
    if (!idEntity && !('entity' in decided)) return null;
    slots.unshift({ kind: 'loose', entity, leaves: loose, foreignKey: false, nodePath: '' });
  }
  return slots;
}

function joinNode(prefix: string, name: string): string {
  return prefix ? `${prefix}.${name}` : name;
}

function flattenFields(fields: readonly TypeField[], readonly: boolean): Array<{ name: string; readonly: boolean }> {
  const out: Array<{ name: string; readonly: boolean }> = [];
  for (const field of fields) {
    const marked = field.readonly || readonly;
    if (field.type.kind === 'object') out.push(...flattenFields(field.type.fields, marked));
    else if (field.type.kind !== 'array') out.push({ name: field.name, readonly: marked });
  }
  return out;
}

function expandLeaves(
  typeName: string,
  projections: ReadonlyMap<string, ProjectionShape>,
  readonly: boolean,
  seen: Set<string> = new Set(),
): Array<{ name: string; readonly: boolean }> {
  if (!typeName || seen.has(typeName)) return [];
  const shape = projections.get(typeName);
  if (!shape) return [];
  seen.add(typeName);
  const out: Array<{ name: string; readonly: boolean }> = [];
  for (const leaf of shape.leaves) {
    const marked = leaf.readonly || readonly;
    if (projections.has(leaf.type)) out.push(...expandLeaves(leaf.type, projections, marked, seen));
    else out.push({ name: leaf.name, readonly: marked });
  }
  return out;
}

export function listSlot(
  typeName: string,
  leaves: ReadonlyArray<{ name: string; readonly: boolean }>,
  inputNames: readonly string[],
  entities: readonly StageEntityFields[],
): OutputSlot | null {
  const decided = decideEntity(typeName, leaves.map(leaf => leaf.name), entities);
  if (!('entity' in decided)) return null;
  const foreignKey = inputNames.some(name => name.endsWith('Id') && name !== 'id' && leaves.some(leaf => leaf.name === name));
  return { kind: 'list', entity: decided.entity, leaves, foreignKey, nodePath: '' };
}

function entityFromInputId(inputNames: readonly string[], entities: readonly StageEntityFields[]): string {
  const hits: string[] = [];
  for (const name of inputNames) {
    if (!name.endsWith('Id') || name === 'id') continue;
    const stem = name.slice(0, -2);
    for (const entity of entities) {
      const camel = entity.id.slice(0, 1).toLowerCase() + entity.id.slice(1);
      if (camel === stem) hits.push(entity.id);
    }
  }
  return hits.length === 1 ? hits[0] ?? '' : '';
}

function namedEntity(typeName: string, entities: readonly StageEntityFields[]): string {
  const named = typeName ? entities.filter(entity => typeName.includes(entity.id)).map(entity => entity.id) : [];
  return named.length === 1 ? named[0] ?? '' : '';
}

export function decideEntity(typeName: string, leaves: readonly string[], entities: readonly StageEntityFields[]): { entity: string } | { fail: 'conflict' | 'none' } {
  const byName = namedEntity(typeName, entities);
  const owners = new Set<string>();
  for (const leaf of leaves) {
    const hits = entities.filter(entity => entity.fields.some(field => field.path === leaf || field.path.endsWith(`.${leaf}`)));
    if (hits.length !== 1) continue;
    owners.add(hits[0]?.id ?? '');
  }
  if (owners.size > 1) return { fail: 'conflict' };
  const byLeaves = owners.size === 1 ? [...owners][0] ?? '' : '';
  if (byName && byLeaves && byName !== byLeaves) return { fail: 'conflict' };
  if (byName || byLeaves) return { entity: byName || byLeaves };
  return { fail: 'none' };
}

export function parseTypeExpr(source: string): TypeNode {
  const cursor = { s: source, i: 0 };
  return readTypeNode(cursor);
}

function readTypeNode(cursor: { s: string; i: number }): TypeNode {
  skipType(cursor);
  if (cursor.s[cursor.i] === '{') return withArray(cursor, { kind: 'object', name: '', fields: readTypeFields(cursor) });
  if (cursor.s[cursor.i] === "'" || cursor.s[cursor.i] === '"') {
    readStringLiteral(cursor);
    readUnionTail(cursor);
    return withArray(cursor, { kind: 'other', name: '', fields: [] });
  }
  const ident = readTypeIdent(cursor);
  if (!ident) return withArray(cursor, { kind: 'other', name: '', fields: [] });
  skipType(cursor);
  if (cursor.s[cursor.i] === '|') {
    readUnionTail(cursor);
    return { kind: 'other', name: ident, fields: [] };
  }
  const node: TypeNode = ident[0] && ident[0] === ident[0].toLowerCase()
    ? { kind: 'other', name: ident, fields: [] }
    : { kind: 'name', name: ident, fields: [] };
  return withArray(cursor, node);
}

/** A quoted literal. The closing quote is consumed when it is present. */
function readStringLiteral(cursor: { s: string; i: number }): void {
  const quote = cursor.s[cursor.i];
  if (quote !== "'" && quote !== '"') return;
  cursor.i += 1;
  while (cursor.i < cursor.s.length && cursor.s[cursor.i] !== quote) {
    if (cursor.s[cursor.i] === '\\') cursor.i += 1;
    cursor.i += 1;
  }
  if (cursor.s[cursor.i] === quote) cursor.i += 1;
}

/** The rest of a union (`| 'b' | number`), after the first member was read. */
function readUnionTail(cursor: { s: string; i: number }): void {
  while (cursor.i < cursor.s.length) {
    const before = cursor.i;
    skipType(cursor);
    if (cursor.s[cursor.i] !== '|') return;
    cursor.i += 1;
    skipType(cursor);
    if (cursor.s[cursor.i] === "'" || cursor.s[cursor.i] === '"') {
      readStringLiteral(cursor);
      continue;
    }
    if (!readTypeIdent(cursor)) {
      if (cursor.i === before) cursor.i += 1;
      return;
    }
  }
}

function withArray(cursor: { s: string; i: number }, node: TypeNode): TypeNode {
  skipType(cursor);
  if (!cursor.s.startsWith('[]', cursor.i)) return node;
  cursor.i += 2;
  return { kind: 'array', name: node.kind === 'name' ? node.name : '', fields: node.kind === 'object' ? node.fields : [] };
}

export function readTypeFields(cursor: { s: string; i: number }): TypeField[] {
  cursor.i += 1;
  const fields: TypeField[] = [];
  while (cursor.i < cursor.s.length) {
    const before = cursor.i;
    skipType(cursor);
    if (cursor.s[cursor.i] === '}') {
      cursor.i += 1;
      break;
    }
    let readonly = false;
    if (cursor.s.startsWith('readonly ', cursor.i)) {
      readonly = true;
      cursor.i += 'readonly '.length;
    }
    const name = readTypeIdent(cursor);
    skipType(cursor);
    if (cursor.s[cursor.i] === '?') cursor.i += 1;
    skipType(cursor);
    if (cursor.s[cursor.i] === ':') cursor.i += 1;
    const type = readTypeNode(cursor);
    skipType(cursor);
    if (cursor.s[cursor.i] === ';') cursor.i += 1;
    if (name) fields.push({ name, readonly, type });
    // A character the reader does not know (a union bar, a quote, `<`, `,`) would loop forever: step over it.
    if (cursor.i === before) cursor.i += 1;
  }
  return fields;
}

function readTypeIdent(cursor: { s: string; i: number }): string {
  skipType(cursor);
  const start = cursor.i;
  while (cursor.i < cursor.s.length && /[A-Za-z0-9_]/u.test(cursor.s[cursor.i] ?? '')) cursor.i += 1;
  return cursor.s.slice(start, cursor.i);
}

function skipType(cursor: { s: string; i: number }): void {
  while (cursor.s[cursor.i] === ' ' || cursor.s[cursor.i] === '\n' || cursor.s[cursor.i] === '\r' || cursor.s[cursor.i] === '\t') cursor.i += 1;
}

interface StorFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

/** Level-1 defs of one module that are still on disk. */
export async function readStageFiles(project: number, moduleName: string): Promise<StageUsecaseSourceFile[]> {
  const found: StageUsecaseSourceFile[] = [];
  for (const file of levelFiles(project, 1, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.endsWith('.defs.ts')) continue;
    found.push({ path: `l1/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return found;
}

export function levelFiles(project: number, level: number, moduleName: string): StorFile[] {
  const found: StorFile[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || Number(file.level) !== level || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    if (folder !== moduleName && !folder.startsWith(`${moduleName}/`)) continue;
    found.push(file);
  }
  return found;
}

export function relative(moduleName: string, file: StorFile): string {
  const folder = String(file.folder ?? '');
  const rest = folder === moduleName ? '' : folder.slice(moduleName.length + 1);
  const name = `${file.shortName ?? ''}${file.extension ?? ''}`;
  return rest ? `${rest}/${name}` : name;
}

export async function readText(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}
