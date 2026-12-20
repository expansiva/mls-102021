/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.ts" enhancement="_blank"/>

import type { ModuleInventory, InventoryRoute } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { explainedDerived, flattenLeaves, type DerivedDefText } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
import { SESSION_PATHS } from '/_102021_/l2/agentDefsL1/steps/stages/shared/sessionPaths.js';
import {
  outputSlots,
  parseTypeExpr,
  ruleOwner,
  scopeAudience,
  type CatalogGrant,
  type CatalogRoute,
  type OutputSlot,
  type StageEntityFields,
  type StageUsecaseSourceFile,
  type TypeNode,
} from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import type { L1Need, L1NeedDest, L1NeedParam, L1NeedSlice } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

/** Refusal category to HTTP status. Copied onto every request. */
export const REFUSALS: Record<string, number> = {
  notFound: 404,
  conflict: 409,
  forbidden: 403,
  ruleViolation: 422,
  unavailable: 501,
};

const PAGING_NAMES = new Set(['page', 'pageSize']);
const ENVELOPE_NAMES = new Set(['page', 'pageSize', 'hasMore']);

export interface EndpointRoutePlan {
  pageId: string;
  routeId: string;
  kind: 'qry' | 'cmd';
  actors: string[];
  access: InventoryRoute['route']['access'];
  requests: L1Need[];
  divergences: string[];
}

export interface EndpointPlan {
  routes: EndpointRoutePlan[];
}

interface InputLeaf {
  path: string;
  name: string;
  type: string;
}

/** One request per output slice, plus one write slice when the route writes. No model call. */
export function buildEndpointRequests(
  inventory: ModuleInventory,
  stage1: readonly StageUsecaseSourceFile[],
  stage2: readonly StageUsecaseSourceFile[],
): EndpointPlan {
  const writeFields = writeFieldNames(stage2);
  const derived = explainedDerived(derivedDefs(stage1, stage2));
  const derivedRules = derivedRulesOf(stage1, stage2);
  const grants = new Map<string, CatalogGrant>(inventory.grants.map(grant => [grant.grantId, {
    grantId: grant.grantId,
    actorRef: grant.actorRef,
    scopeMode: grant.scopeMode,
  }]));
  const entities = stageEntities(inventory);
  return {
    routes: inventory.routes.map(route => planRoute(route, inventory, entities, writeFields, derived, derivedRules, grants)),
  };
}

function planRoute(
  route: InventoryRoute,
  inventory: ModuleInventory,
  entities: readonly StageEntityFields[],
  writeFields: ReadonlySet<string>,
  derived: ReturnType<typeof explainedDerived>,
  derivedRules: ReadonlyMap<string, readonly string[]>,
  grants: ReadonlyMap<string, CatalogGrant>,
): EndpointRoutePlan {
  const divergences: string[] = [];
  const leaves = inputLeafList(route.route.input, route.projections.map(item => ({ name: item.name, body: item.body })));
  // A write field is an input of a route that writes. A query input is a filter or an identity, even when its name is a field of a port write.
  const routeWriteFields: ReadonlySet<string> = writtenEntities(route.route.writes).length > 0 ? writeFields : new Set<string>();
  const params = leaves.map(leaf => paramFor(leaf, routeWriteFields, divergences));
  const paging = pagingOf(route, params);
  const slots = outputGroups(route, entities);
  if (slots === null) divergences.push(`route ${route.routeId} output does not decide a slice`);
  const outputLeaves = outputLeafPaths(route);
  const slices: Array<{ slice: L1NeedSlice; entity: string; wants: string[] }> = [];
  const placed = new Map<string, number>();
  for (const slot of slots ?? []) {
    const wants = wantsOf(route, slot, slots ?? []);
    slices.push({ slice: slot.kind, entity: slot.entity, wants });
    for (const leaf of wants) placed.set(leaf, (placed.get(leaf) ?? 0) + 1);
  }
  for (const leaf of outputLeaves) {
    const count = placed.get(leaf) ?? 0;
    if (count !== 1) divergences.push(`output leaf ${leaf} is in ${count} slices`);
  }
  for (const entity of writtenEntities(route.route.writes)) {
    slices.push({ slice: 'write', entity, wants: [] });
  }
  const seen = new Map<string, number>();
  const readBack = route.route.kind === 'cmd' && slices.some(slice => slice.slice === 'record');
  const requests = slices.map(slice => {
    const token = `${slice.slice}:${slice.entity}`;
    const count = (seen.get(token) ?? 0) + 1;
    seen.set(token, count);
    const suffix = count === 1 ? '' : `~${count}`;
    const candidateRules = candidatesFor(route, slice.entity, slice.wants, inventory, derived, derivedRules);
    const need: L1Need = {
      needId: `${route.pageId}.${actionOf(route)}#${token}${suffix}`,
      entity: slice.entity,
      slice: slice.slice,
      mustCall: mustCallFor(route, slice.entity, inventory, grants),
      candidateRules,
      refusals: { ...REFUSALS },
      purpose: '',
      params: paramsOf(slice.slice, params, readBack),
      wants: slice.wants,
      writes: slice.slice === 'write',
      rules: [...route.route.rules],
      interpretations: [],
      paging: slice.slice === 'list' ? paging : null,
    };
    return need;
  });
  if (route.route.rules.length === 0) {
    const candidates = [...new Set(requests.flatMap(need => need.candidateRules ?? []))].sort((a, b) => a.localeCompare(b, 'en'));
    if (candidates.length > 0) divergences.push(`route ${route.routeId} lists no rules but the L4 has candidates: ${candidates.join(', ')}`);
  }
  return {
    pageId: route.pageId,
    routeId: route.routeId,
    kind: route.route.kind,
    actors: [...route.route.access.actors],
    access: route.route.access,
    requests,
    divergences: [...new Set(divergences)],
  };
}

function actionOf(route: InventoryRoute): string {
  const parts = route.routeId.split('.');
  return parts[parts.length - 1] ?? route.routeId;
}

function stageEntities(inventory: ModuleInventory): StageEntityFields[] {
  return inventory.entities.map(entity => ({
    id: entity.entityId,
    fields: entity.fields.map(field => ({ path: field.path, derived: field.derived })),
  }));
}

function outputGroups(route: InventoryRoute, entities: readonly StageEntityFields[]): OutputSlot[] | null {
  const projections = new Map(route.projections.map(item => [item.name, {
    leaves: (item.fields ?? []).map(field => ({
      name: field.name.split('.').at(-1) ?? field.name,
      readonly: field.readonly,
      type: field.type,
    })),
  }]));
  const names = flattenLeaves(route.route.input, route.projections.map(item => ({ name: item.name, body: item.body })))
    .map(path => path.split('.').pop() ?? path);
  return outputSlots(dropEnvelope(parseTypeExpr(route.route.output)), names, entities, projections);
}

function dropEnvelope(node: TypeNode): TypeNode {
  if (node.kind !== 'object') return node;
  return {
    ...node,
    fields: node.fields.filter(field => !(ENVELOPE_NAMES.has(field.name) && field.type.kind === 'other')),
  };
}

function outputLeafPaths(route: InventoryRoute): string[] {
  const projections = route.projections.map(item => ({ name: item.name, body: item.body }));
  return flattenLeaves(route.route.output, projections).filter(path => !isPagingEnvelope(path));
}

/** Leaves of this slice only: under its node, or, for a loose slice, under no list and no record. */
function wantsOf(route: InventoryRoute, slot: OutputSlot, slots: readonly OutputSlot[]): string[] {
  const covered = slots.filter(item => item.kind !== 'loose' && item.nodePath).map(item => item.nodePath);
  const leaves = outputLeafPaths(route).filter(path => (
    slot.kind === 'loose' ? !covered.some(nodePath => underNode(path, nodePath)) : underNode(path, slot.nodePath)
  ));
  return [...new Set(leaves)];
}

function underNode(path: string, nodePath: string): boolean {
  if (!nodePath) return false;
  return path === nodePath || path.startsWith(`${nodePath}.`);
}

function isPagingEnvelope(path: string): boolean {
  const name = path.split('.').pop()?.replace(/\[\]$/u, '') ?? path;
  return ENVELOPE_NAMES.has(name) && !path.includes('[]');
}

function writtenEntities(writes: string | undefined): string[] {
  const ids: string[] = [];
  for (const part of (writes ?? '').split(',')) {
    const name = part.trim().split('.')[0] ?? '';
    if (name && !ids.includes(name)) ids.push(name);
  }
  return ids;
}

function candidatesFor(
  route: InventoryRoute,
  entity: string,
  wants: readonly string[],
  inventory: ModuleInventory,
  derived: ReturnType<typeof explainedDerived>,
  derivedRules: ReadonlyMap<string, readonly string[]>,
): string[] {
  const ids = new Set<string>(route.route.rules);
  // A rule with an empty sentence is an ontology id, not a key of rules.defs.ts.
  // The package also carries the L4 of the entities the slice entity points to by a foreign key, so the rules of those entities are candidates too.
  const linked = new Set<string>([entity]);
  for (const ref of inventory.entities.find(item => item.entityId === entity)?.references ?? []) linked.add(ref.to);
  for (const rule of inventory.rules.filter(item => item.text !== '')) {
    if (linked.has(ruleOwner(rule.ruleId, inventory))) ids.add(rule.ruleId);
  }
  const answers = derived.get(entity);
  for (const path of wants) {
    const leaf = path.replaceAll('[]', '').split('.').pop() ?? path;
    const field = inventory.entities.find(item => item.entityId === entity)?.fields.find(item => item.path === leaf || item.path.endsWith(`.${leaf}`));
    if (!field?.derived) continue;
    if (answers && answers.get(field.path) !== 'computed' && answers.has(field.path)) continue;
    for (const ruleId of derivedRules.get(`${entity}.${field.path}`) ?? []) ids.add(ruleId);
  }
  return [...ids].sort((a, b) => a.localeCompare(b, 'en'));
}

function mustCallFor(
  route: InventoryRoute,
  entity: string,
  inventory: ModuleInventory,
  grants: ReadonlyMap<string, CatalogGrant>,
): string[] {
  const actors = new Set(route.route.access.actors);
  const catalogRoute: CatalogRoute = {
    routeId: route.routeId,
    kind: route.route.kind,
    writes: route.route.writes ?? '',
    rules: route.route.rules,
    access: route.route.access,
    input: route.route.input,
    output: route.route.output,
  };
  const routeById = new Map([[route.routeId, catalogRoute]]);
  const ids: string[] = [];
  for (const grant of inventory.grants) {
    if (grant.scopeMode !== 'custom') continue;
    if (!grant.entityRefs.includes(entity)) continue;
    if (!actors.has(grant.actorRef)) continue;
    const audience = scopeAudience(grant.grantId, [route.routeId], routeById, grants);
    if (!audience.appliesTo.includes(grant.actorRef)) continue;
    ids.push(grant.grantId);
  }
  return ids.sort((a, b) => a.localeCompare(b, 'en'));
}

function pagingOf(route: InventoryRoute, params: readonly L1NeedParam[]): L1Need['paging'] {
  const page = params.find(param => param.dest === 'paging' && param.name === 'page');
  const pageSize = params.find(param => param.dest === 'paging' && param.name === 'pageSize');
  if (!page || !pageSize) return null;
  const projections = route.projections.map(item => ({ name: item.name, body: item.body }));
  const leaves = flattenLeaves(route.route.output, projections).filter(path => {
    const name = path.split('.').pop()?.replace(/\[\]$/u, '') ?? path;
    return ENVELOPE_NAMES.has(name) && !path.includes('[]');
  });
  return { page: page.from, pageSize: pageSize.from, leaves };
}

/** A command record slice is the read-back of the written record: no write fields, and its identity comes from the write. */
function paramsOf(slice: L1NeedSlice, params: readonly L1NeedParam[], readBack: boolean): L1NeedParam[] {
  if (!readBack || slice !== 'record') return [...params];
  const kept = params
    .filter(param => param.dest !== 'writeField')
    .map(param => (param.dest === 'identity' ? { ...param, from: `write.${param.name}` } : param));
  if (!kept.some(param => param.dest === 'identity' && param.name === 'id')) {
    kept.unshift({ name: 'id', type: 'string', from: 'write.id', dest: 'identity' });
  }
  return kept;
}

function paramFor(leaf: InputLeaf, writeFields: ReadonlySet<string>, divergences: string[]): L1NeedParam {
  const session = sessionFrom(leaf.path);
  const from = session ?? `input.${leaf.path}`;
  const dest = destOf(leaf, writeFields);
  if (!dest) {
    divergences.push(`input ${leaf.path} has no destination`);
    return { name: leaf.name, type: leaf.type, from };
  }
  const param: L1NeedParam = { name: leaf.name, type: leaf.type, from, dest: dest.dest };
  if (dest.path) param.path = dest.path;
  return param;
}

function destOf(leaf: InputLeaf, writeFields: ReadonlySet<string>): { dest: L1NeedDest; path?: string } | null {
  if (PAGING_NAMES.has(leaf.name)) return { dest: 'paging' };
  if (leaf.name === 'id' || leaf.name === 'version') return { dest: 'identity' };
  const matched = [...writeFields].find(field => field === leaf.path || field === leaf.name || field.endsWith(`.${leaf.name}`));
  if (matched) return { dest: 'writeField', path: matched };
  return { dest: 'filter' };
}

function sessionFrom(path: string): string | null {
  if ((SESSION_PATHS as readonly string[]).includes(path)) return path;
  const exact = `session.${path}`;
  return (SESSION_PATHS as readonly string[]).includes(exact) ? exact : null;
}

function writeFieldNames(files: readonly StageUsecaseSourceFile[]): Set<string> {
  const names = new Set<string>();
  for (const file of files) {
    const value = parseDefinition(file.text);
    if (!value || value.artifactType !== 'l1Port') continue;
    const data = record(value.data);
    const functions = Array.isArray(data.functions) ? data.functions : [];
    for (const item of functions) {
      const fn = record(item);
      if (!Array.isArray(fn.writeFields)) continue;
      for (const field of fn.writeFields) if (typeof field === 'string') names.add(field);
    }
  }
  return names;
}

function derivedDefs(stage1: readonly StageUsecaseSourceFile[], stage2: readonly StageUsecaseSourceFile[]): DerivedDefText[] {
  return [...stage1, ...stage2].flatMap(file => {
    const value = parseDefinition(file.text);
    if (!value || value.artifactType !== 'l1Derived') return [];
    return [{ name: file.path.split('/').pop() ?? file.path, text: file.text }];
  });
}

/** Rule ids that explain a derived field, keyed `entity.field`. Read from the stage derived defs. */
export function derivedRulesOf(stage1: readonly StageUsecaseSourceFile[], stage2: readonly StageUsecaseSourceFile[]): Map<string, string[]> {
  const index = new Map<string, string[]>();
  for (const file of [...stage1, ...stage2]) {
    const value = parseDefinition(file.text);
    if (!value || value.artifactType !== 'l1Derived' || typeof value.entityId !== 'string' || !Array.isArray(value.fields)) continue;
    for (const item of value.fields) {
      const field = record(item);
      if (typeof field.field !== 'string' || !Array.isArray(field.rules)) continue;
      const rules = field.rules.filter((rule): rule is string => typeof rule === 'string');
      if (rules.length) index.set(`${value.entityId}.${field.field}`, rules);
    }
  }
  return index;
}

function parseDefinition(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1)) as unknown;
    return record(value);
  } catch {
    return null;
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function inputLeafList(text: string, projections: ReadonlyArray<{ name: string; body: string }>): InputLeaf[] {
  const byName = new Map(projections.map(item => [item.name, item.body]));
  const out: InputLeaf[] = [];
  walkInput(text, '', byName, new Set<string>(), out);
  return out;
}

function walkInput(
  text: string,
  prefix: string,
  byName: ReadonlyMap<string, string>,
  visiting: ReadonlySet<string>,
  out: InputLeaf[],
): void {
  const clean = text.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/\/\/[^\n]*/gu, '');
  const body = clean.trim().startsWith('{') && clean.trim().endsWith('}') ? clean.trim().slice(1, -1) : clean.trim();
  for (const member of splitMembers(body)) {
    const colon = member.indexOf(':');
    if (colon < 0) continue;
    const name = member.slice(0, colon).replace(/\?$/u, '').replace(/^\s*(readonly|public|private)\s+/u, '').trim();
    if (!/^[A-Za-z_][\w]*$/u.test(name)) continue;
    const stripped = member.slice(colon + 1).trim().replace(/(\s*\|\s*(null|undefined))+$/u, '').trim();
    const list = /(\[\])+$/u.test(stripped);
    const type = stripped.replace(/(\[\])+$/u, '').trim();
    const path = `${prefix ? `${prefix}.` : ''}${name}${list ? '[]' : ''}`;
    if (type.startsWith('{')) walkInput(type, path, byName, visiting, out);
    else if (byName.has(type) && !visiting.has(type)) walkInput(byName.get(type) ?? '', path, byName, new Set([...visiting, type]), out);
    else out.push({ path, name, type });
  }
}

function splitMembers(body: string): string[] {
  const members: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of body) {
    if (char === '{' || char === '[' || char === '(' || char === '<') depth += 1;
    if ((char === '}' || char === ']' || char === ')' || char === '>') && depth > 0) depth -= 1;
    if (depth === 0 && (char === ';' || char === ',' || char === '\n')) {
      if (current.trim()) members.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) members.push(current);
  return members;
}
