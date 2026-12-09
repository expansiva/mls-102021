/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/mdmArguments.ts" enhancement="_blank"/>

// d1_414 s2a: one closed question per scalar input of a route that creates an entity a resolve:* answer names.
// The code lists the candidates from the role that field points at. resolve25 asks. A choice outside that list is an error.

import {
  D1_MDM_ARGUMENT_ROUTE_PREFIX,
  type D1MdmArgumentGap,
  type D1RequestGapAnswer,
} from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { inputNamesOf, inputScalarsOf } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { registerAttachByCode } from '/_102021_/l2/agentDefsL1/steps/input20/fieldOrigins.js';

const CONTACT_TYPES = ['email', 'phone', 'whatsapp'] as const;

export function mdmArgumentRoute(route: string, field: string): string {
  return `${D1_MDM_ARGUMENT_ROUTE_PREFIX}${route}.${field}`;
}

export function mdmArgumentKey(route: string, field: string): string {
  return `${route}.${field}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function capabilityNames(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.capabilities)) return [];
  return Object.keys(body.capabilities);
}

function targetsOf(field: Record<string, unknown>): string[] {
  const to = field.to;
  if (typeof to === 'string' && to) return [to];
  if (!Array.isArray(to)) return [];
  return to.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function fieldAt(entity: unknown, path: string): Record<string, unknown> | null {
  if (!isRecord(entity) || !isRecord(entity.record) || !isRecord(entity.record.fields)) return null;
  let current: Record<string, unknown> | null = entity.record.fields;
  let node: Record<string, unknown> | null = null;
  for (const part of path.split('.')) {
    if (!current || !isRecord(current[part])) return null;
    node = current[part];
    current = isRecord(node.fields) ? node.fields : null;
  }
  return node;
}

/** `details.identification.docType` values the role declares. Empty when it declares none. */
export function roleDocumentTypes(body: unknown): string[] {
  const field = fieldAt(body, 'details.identification.docType');
  if (!field || !Array.isArray(field.values)) return [];
  const values = field.values.flatMap(entry => {
    if (typeof entry === 'string' && entry) return [entry];
    if (isRecord(entry) && typeof entry.value === 'string' && entry.value) return [entry.value];
    return [];
  });
  return [...new Set(values)].sort();
}

function isStringType(type: string): boolean {
  return type === 'string' || type.startsWith('string ');
}

/**
 * Roles named by a `resolve:*` answer on `entityId`. The answer says the write resolves a record;
 * the field's `to` says which role.
 */
function rolesFor(entityId: string, entities: Readonly<Record<string, unknown>>, origins: Readonly<Record<string, string>>): unknown[] {
  const prefix = `${entityId}.`;
  const roles: unknown[] = [];
  const seen = new Set<string>();
  for (const [key, choice] of Object.entries(origins)) {
    if (!key.startsWith(prefix) || !choice.startsWith('resolve:')) continue;
    const entity = entities[entityId];
    const field = fieldAt(entity, key.slice(prefix.length));
    if (!field) continue;
    for (const id of targetsOf(field)) {
      if (seen.has(id) || entities[id] === undefined) continue;
      seen.add(id);
      roles.push(entities[id]);
    }
  }
  return roles;
}

function entityHasResolve(entityId: string, origins: Readonly<Record<string, string>>): boolean {
  const prefix = `${entityId}.`;
  return Object.entries(origins).some(([key, choice]) => key.startsWith(prefix) && choice.startsWith('resolve:'));
}

function candidatesFor(type: string, roles: readonly unknown[]): string[] {
  const names = roles.flatMap(capabilityNames);
  const candidates: string[] = [];
  if (names.includes('locate.byContact') || names.includes('link.contact')) {
    candidates.push(...CONTACT_TYPES.map(item => `contact:${item}`));
  }
  if (names.includes('locate.byDocument')) {
    const types = [...new Set(roles.flatMap(roleDocumentTypes))].sort();
    candidates.push(...types.map(item => `document:${item}`));
  }
  if (isStringType(type)) candidates.push('name');
  candidates.push('none');
  return candidates;
}

/** One gap per scalar input of a route that `create`s an entity a `resolve:*` origin names. Sorted. */
export function mdmArgumentGaps(input: {
  entities: Readonly<Record<string, unknown>>;
  usecases: readonly { usecaseId: string; entity: string; operation: string }[];
  requests: readonly { route: string; uses: readonly string[] }[];
  routes: readonly { route: string; input: string; description: string }[];
  origins: Readonly<Record<string, string>>;
}): D1MdmArgumentGap[] {
  const creates = input.usecases.filter(item => item.operation === 'create');
  const byRoute = new Map(input.routes.map(item => [item.route, item]));
  const gaps: D1MdmArgumentGap[] = [];
  for (const request of input.requests) {
    const written = creates.filter(item => request.uses.includes(item.usecaseId) && entityHasResolve(item.entity, input.origins));
    if (!written.length) continue;
    const contract = byRoute.get(request.route);
    if (!contract) continue;
    const rootNames = inputNamesOf(contract.input);
    // The route already names the person fields. Arguments bind by those names; the question stays out.
    if (written.some(item => registerAttachByCode(input.entities[item.entity], input.entities, rootNames).length > 0)) continue;
    const roles = written.flatMap(item => rolesFor(item.entity, input.entities, input.origins));
    const description = contract.description.trim() || 'It has no description in L4.';
    for (const field of inputScalarsOf(contract.input)) {
      gaps.push({
        route: request.route,
        field: field.path,
        candidates: candidatesFor(field.type, roles),
        description: `Field ${field.path} (${field.type}). ${description}`,
      });
    }
  }
  return gaps.sort((left, right) => mdmArgumentKey(left.route, left.field).localeCompare(mdmArgumentKey(right.route, right.field)));
}

export interface MdmArgumentInvalid {
  route: string;
  field: string;
  choice: string;
  candidates: string[];
}

/**
 * Accepted choices. A route with no answer stays out (resolve25 still asks). A route that was answered
 * with anything outside its candidates, including `none` when `none` is not a candidate, and an empty choice, is invalid.
 * `none` is a candidate, so choosing it is accepted.
 */
export function readMdmArguments(
  gaps: readonly D1MdmArgumentGap[],
  answers: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>>,
): { arguments: Record<string, string>; invalid: MdmArgumentInvalid[] } {
  const chosen: Record<string, string> = {};
  const invalid: MdmArgumentInvalid[] = [];
  for (const gap of gaps) {
    const route = mdmArgumentRoute(gap.route, gap.field);
    if (!answers.has(route)) continue;
    const key = mdmArgumentKey(gap.route, gap.field);
    const given = answers.get(route) ?? [];
    const found = given.find(item => item.path === key || item.path === gap.field);
    const choice = found?.choice ?? '';
    if (!gap.candidates.includes(choice)) {
      invalid.push({ route: gap.route, field: gap.field, choice, candidates: gap.candidates });
      continue;
    }
    chosen[key] = choice;
  }
  return { arguments: chosen, invalid };
}
