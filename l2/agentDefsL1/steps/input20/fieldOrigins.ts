/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/fieldOrigins.ts" enhancement="_blank"/>

// d1_413 s2: one closed question per field the system fills on an entity a write usecase stores.
// The code lists the candidates. resolve25 asks. A choice outside that list is an error, never a silent drop.

import {
  D1_FIELD_ORIGIN_ROUTE_PREFIX,
  type D1FieldOriginGap,
  type D1RequestGapAnswer,
} from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { lifecyclePath } from '/_102021_/l2/agentDefsL1/steps/support70/enumerations.js';

const WRITE_OPERATIONS = new Set(['create', 'update', 'transition']);

export function fieldOriginRoute(entityId: string, field: string): string {
  return `${D1_FIELD_ORIGIN_ROUTE_PREFIX}${entityId}.${field}`;
}

export function fieldOriginKey(entityId: string, field: string): string {
  return `${entityId}.${field}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A platform person: L4 `kind: 'role'` and `subtype: 'Person'` (the same mark `ontologyShape` reads). */
export function isPersonRole(body: unknown): boolean {
  return isRecord(body) && body.kind === 'role' && body.subtype === 'Person';
}

function writtenEntities(usecases: readonly { entity: string; operation: string }[]): Set<string> {
  return new Set(usecases.filter(item => WRITE_OPERATIONS.has(item.operation)).map(item => item.entity));
}

interface ScalarField {
  path: string;
  body: Record<string, unknown>;
}

/** Scalar fields, including those under an object. The object itself is not a field origin. */
function scalarFields(record: unknown): ScalarField[] {
  const out: ScalarField[] = [];
  const root = isRecord(record) && isRecord(record.record) ? record.record : record;
  const walk = (fields: unknown, prefix: string): void => {
    if (!isRecord(fields)) return;
    for (const [name, value] of Object.entries(fields)) {
      if (!isRecord(value)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      if (value.type === 'object') {
        walk(value.fields, path);
        continue;
      }
      out.push({ path, body: value });
    }
  };
  walk(isRecord(root) ? root.fields : null, '');
  return out;
}

function targetsOf(field: Record<string, unknown>): string[] {
  const to = field.to;
  if (typeof to === 'string' && to) return [to];
  if (!Array.isArray(to)) return [];
  return to.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function relationshipsOf(body: unknown): Array<{ id: string; to: string; cardinality: string }> {
  if (!isRecord(body) || !isRecord(body.relationships)) return [];
  const out: Array<{ id: string; to: string; cardinality: string }> = [];
  for (const [key, value] of Object.entries(body.relationships)) {
    if (!isRecord(value) || typeof value.to !== 'string' || !value.to) continue;
    const id = typeof value.relationshipId === 'string' && value.relationshipId ? value.relationshipId : key;
    out.push({ id, to: value.to, cardinality: typeof value.cardinality === 'string' ? value.cardinality : '' });
  }
  return out.sort((left, right) => left.id.localeCompare(right.id) || left.to.localeCompare(right.to));
}

function capabilitiesOf(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.capabilities)) return [];
  return Object.keys(body.capabilities).filter(name => name.startsWith('register.')).sort();
}

function allCapabilities(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.capabilities)) return [];
  return Object.keys(body.capabilities).sort();
}

/** Root names the L2 writes when the code, not a question, registers the person. `docType` and `docId` may be absent. */
const PERSON_ROUTE_NAMES = ['name', 'countryCode'] as const;

/** The route carries the person identification the L2 agreed to put at the root. */
export function routeIdentifiesPerson(rootNames: readonly string[]): boolean {
  return PERSON_ROUTE_NAMES.every(name => rootNames.includes(name));
}

/**
 * Fk fields of a person role that declares `register.createOrAttach`, when this create route
 * brings the identification names and does not bring the fk (the field path or its relationship id).
 * Any other route shape returns nothing, and the field-origin question stays.
 */
export function registerAttachByCode(entity: unknown, entities: Readonly<Record<string, unknown>>, rootNames: readonly string[]): string[] {
  if (!routeIdentifiesPerson(rootNames) || !isRecord(entity)) return [];
  const out: string[] = [];
  for (const field of scalarFields(entity)) {
    const targets = targetsOf(field.body).filter(id => entities[id] !== undefined);
    if (!targets.length) continue;
    const registers = targets.every(id => isPersonRole(entities[id]) && capabilitiesOf(entities[id]).includes('register.createOrAttach'));
    if (!registers) continue;
    if (rootNames.includes(field.path)) continue;
    const brought = relationshipsOf(entity).some(rel => targets.includes(rel.to) && rootNames.includes(rel.id));
    if (brought) continue;
    out.push(field.path);
  }
  return out;
}

/** Origins the code closes. A field stays out unless every create route of the entity closes it. */
export function codeRegisterOrigins(input: {
  entities: Readonly<Record<string, unknown>>;
  routes: readonly { entityId: string; rootNames: readonly string[] }[];
}): Record<string, string> {
  const byEntity = new Map<string, string[][]>();
  for (const route of input.routes) {
    const list = byEntity.get(route.entityId) ?? [];
    list.push([...route.rootNames]);
    byEntity.set(route.entityId, list);
  }
  const origins: Record<string, string> = {};
  for (const [entityId, routeNames] of byEntity) {
    let closed: string[] | null = null;
    for (const names of routeNames) {
      const fields = registerAttachByCode(input.entities[entityId], input.entities, names);
      closed = closed === null ? fields : closed.filter(field => fields.includes(field));
    }
    for (const field of closed ?? []) origins[fieldOriginKey(entityId, field)] = 'resolve:register.createOrAttach';
  }
  return origins;
}

function qualifies(path: string, field: Record<string, unknown>): boolean {
  if (field.filledBy !== 'system') return false;
  if (field.type === 'timestamp') return false;
  if (field.derived === true) return false;
  const name = path.split('.').pop();
  return name !== 'id' && name !== 'version';
}

function enumValues(field: Record<string, unknown>): string[] {
  if (field.type !== 'enum' || !Array.isArray(field.values)) return [];
  return field.values.flatMap(entry => {
    if (typeof entry === 'string' && entry) return [entry];
    if (isRecord(entry) && typeof entry.value === 'string' && entry.value) return [entry.value];
    return [];
  });
}

function lifecycleStateNames(entity: unknown): string[] {
  if (!isRecord(entity) || !Array.isArray(entity.lifecycleStates)) return [];
  return entity.lifecycleStates.flatMap(entry => {
    if (typeof entry === 'string' && entry) return [entry];
    if (isRecord(entry) && typeof entry.state === 'string' && entry.state) return [entry.state];
    return [];
  });
}

/** The lifecycle state field, by the same value-set match `lifecyclePath` already uses. Empty when there is none. */
function stateFieldPath(entityId: string, entity: unknown): string {
  const states = lifecycleStateNames(entity);
  if (!states.length || !isRecord(entity)) return '';
  const enumerations = scalarFields(entity)
    .map(field => ({ entityId, path: field.path, values: enumValues(field.body) }))
    .filter(item => item.values.length > 0);
  return lifecyclePath(entityId, states, enumerations);
}

function isReference(field: Record<string, unknown>): boolean {
  return targetsOf(field).length > 0 || field.type === 'record' || typeof field.ref === 'string';
}

function describe(field: Record<string, unknown>, entity: unknown, targets: readonly string[], entities: Readonly<Record<string, unknown>>): string {
  const description = typeof field.description === 'string' && field.description.trim() ? field.description.trim() : 'It has no description in L4.';
  const relations = relationshipsOf(entity).map(item => `${item.id} → ${item.to}`).join(', ') || '(none)';
  const caps = targets.flatMap(id => allCapabilities(entities[id]).map(name => `${id}.${name}`)).join(', ') || '(none)';
  return `Field: ${description} Relationships: ${relations}. MDM capabilities of the target: ${caps}.`;
}

interface TwoHop {
  choice: string;
  line: string;
}

/**
 * d1_432: the candidates two N:1 relationships away (`fromRelated:<rel1>.<rel2>.<path>`: the entity, its parent, its grandparent), no cycle: the grandparent is neither the entity nor the parent.
 * `line` says the path in words and what the L4 says of the field, for the context of the question.
 */
function twoHopCandidates(entityId: string, entity: unknown, field: Record<string, unknown>, entities: Readonly<Record<string, unknown>>): TwoHop[] {
  const out: TwoHop[] = [];
  for (const first of relationshipsOf(entity)) {
    if (first.cardinality !== 'N:1' || first.to === entityId) continue;
    const mid = entities[first.to];
    if (!isRecord(mid)) continue;
    for (const second of relationshipsOf(mid)) {
      if (second.cardinality !== 'N:1' || second.to === entityId || second.to === first.to) continue;
      const dest = entities[second.to];
      if (!isRecord(dest)) continue;
      for (const other of scalarFields(dest)) {
        if (other.body.type !== field.type) continue;
        const text = typeof other.body.description === 'string' && other.body.description.trim() ? other.body.description.trim() : 'no description in the L4';
        out.push({
          choice: `fromRelated:${first.id}.${second.id}.${other.path}`,
          line: `${entityId} → ${first.to} (${first.id}) → ${second.to} (${second.id}): ${second.to}.${other.path} — ${text}`,
        });
      }
    }
  }
  return out.sort((left, right) => left.choice.localeCompare(right.choice));
}

/** d1_432: an answer that is a real source stays with the question as it was (its answer key does not change); `computed`, `none`, no answer or one the old list does not hold reopens with the new candidates. */
function keepsOldQuestion(answers: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>> | undefined, entityId: string, field: string, oldCandidates: readonly string[]): boolean {
  const given = answers?.get(fieldOriginRoute(entityId, field));
  if (!given) return false;
  const key = fieldOriginKey(entityId, field);
  const choice = given.find(item => item.path === key || item.path === field)?.choice ?? '';
  return choice !== '' && choice !== 'computed' && choice !== 'none' && oldCandidates.includes(choice);
}

/** One gap per qualifying field of an entity a create, update or transition of the selection writes. Sorted. */
export function fieldOriginGaps(input: {
  entities: Readonly<Record<string, unknown>>;
  usecases: readonly { entity: string; operation: string }[];
  /** The answers of the receipt (d1_432): a field that has a real source keeps its old question. */
  answers?: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>>;
  /** Origins `codeRegisterOrigins` already closed. Those fields are not asked. */
  codeOrigins?: Readonly<Record<string, string>>;
}): D1FieldOriginGap[] {
  const written = writtenEntities(input.usecases);
  const gaps: D1FieldOriginGap[] = [];
  for (const entityId of [...written].sort()) {
    const entity = input.entities[entityId];
    if (!isRecord(entity)) continue;
    const stateField = stateFieldPath(entityId, entity);
    for (const field of scalarFields(entity)) {
      if (input.codeOrigins?.[fieldOriginKey(entityId, field.path)] === 'resolve:register.createOrAttach') continue;
      if (!qualifies(field.path, field.body)) continue;
      if (field.path === stateField) continue;
      const targets = targetsOf(field.body).filter(id => input.entities[id] !== undefined);
      const candidates = ['input'];
      if (targets.length > 0 && targets.every(id => isPersonRole(input.entities[id]))) candidates.push('session');
      if (!isReference(field.body)) candidates.push('computed');
      const related: string[] = [];
      for (const rel of relationshipsOf(entity)) {
        const dest = input.entities[rel.to];
        if (!isRecord(dest)) continue;
        for (const other of scalarFields(dest)) {
          if (other.body.type !== field.body.type) continue;
          related.push(`fromRelated:${rel.id}.${other.path}`);
        }
      }
      related.sort();
      const resolve = [...new Set(targets.flatMap(id => capabilitiesOf(input.entities[id]).map(name => `resolve:${name}`)))].sort();
      candidates.push(...related, ...resolve);
      const description = describe(field.body, entity, targets, input.entities);
      const farther = isReference(field.body) ? [] : twoHopCandidates(entityId, entity, field.body, input.entities);
      if (farther.length && !keepsOldQuestion(input.answers, entityId, field.path, candidates)) {
        gaps.push({
          entityId,
          field: field.path,
          candidates: [...candidates, ...farther.map(item => item.choice)],
          description: `${description} Candidates two relationships away: ${farther.map(item => item.line).join('; ')}.`,
        });
        continue;
      }
      gaps.push({ entityId, field: field.path, candidates, description });
    }
  }
  return gaps.sort((left, right) => fieldOriginKey(left.entityId, left.field).localeCompare(fieldOriginKey(right.entityId, right.field)));
}

export interface FieldOriginInvalid {
  entityId: string;
  field: string;
  choice: string;
  candidates: string[];
}

/**
 * Accepted choices. A route with no answer stays out (resolve25 still asks). A route that was answered
 * with anything outside its candidates, including `none` and an empty choice, is invalid.
 */
export function readFieldOrigins(
  gaps: readonly D1FieldOriginGap[],
  answers: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>>,
): { origins: Record<string, string>; invalid: FieldOriginInvalid[] } {
  const origins: Record<string, string> = {};
  const invalid: FieldOriginInvalid[] = [];
  for (const gap of gaps) {
    const route = fieldOriginRoute(gap.entityId, gap.field);
    if (!answers.has(route)) continue;
    const key = fieldOriginKey(gap.entityId, gap.field);
    const given = answers.get(route) ?? [];
    const found = given.find(item => item.path === key || item.path === gap.field);
    const choice = found?.choice ?? '';
    if (!gap.candidates.includes(choice)) {
      invalid.push({ entityId: gap.entityId, field: gap.field, choice, candidates: gap.candidates });
      continue;
    }
    origins[key] = choice;
  }
  return { origins, invalid };
}
