/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/requestSources.ts" enhancement="_blank"/>

// d1_399 s1: the lists a request needs to compute a derived field of another entity. The code closes the candidates; resolve25 asks
// the model, which reads the field descriptions (or the route processing) and chooses, or none. The answer is applied only here, on `uses`.

import {
  D1_REQUEST_SOURCES_ROUTE_PREFIX,
  D1_REQUEST_VALUE_ROUTE_PREFIX,
  type D1RequestGapAnswer,
  type D1RequestSourcesGap,
  type D1SelectedRequest,
  type D1SelectedUsecase,
} from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { hasByWindow } from '/_102021_/l2/agentDefsL1/steps/input20/derivedSources.js';

export interface RequestSourcesInput {
  usecases: readonly D1SelectedUsecase[];
  entities: Readonly<Record<string, unknown>>;
  requests: readonly D1SelectedRequest[];
  /** Route → L2 `doc.processing` (the JSDoc Processing section). */
  processing: ReadonlyMap<string, string>;
  /**
   * d1_466: qry routes whose root output has a scalar that used to be a `value` gap.
   * The source question stays after that scalar is resolved.
   */
  valueRoutes?: ReadonlySet<string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function listedEntities(usecases: readonly D1SelectedUsecase[]): string[] {
  return [...new Set(usecases.filter(item => item.operation === 'list').map(item => item.entity))].sort();
}

function storageTarget(body: unknown): string {
  return isRecord(body) && isRecord(body.storage) && typeof body.storage.target === 'string' ? body.storage.target : '';
}

function entityKind(body: unknown): string {
  return isRecord(body) && typeof body.kind === 'string' ? body.kind : '';
}

function entityTitle(body: unknown, entityId: string): string {
  return isRecord(body) && typeof body.title === 'string' && body.title.trim() ? body.title.trim() : entityId;
}

/**
 * Descriptions of `derived: true` fields, skipping `id`, `version` and `filledBy: system`.
 * On a role, only fields under an object whose `owner` is `module`. An object with another
 * owner, or with no owner, stays out. Other entities walk every object, as before.
 */
export function derivedFieldDescriptions(body: unknown): string[] {
  const moduleOwnedOnly = entityKind(body) === 'role';
  const out: string[] = [];
  const walk = (fields: unknown, prefix: string, underModule: boolean): void => {
    if (!isRecord(fields)) return;
    for (const [name, value] of Object.entries(fields)) {
      if (!isRecord(value)) continue;
      const path = prefix ? `${prefix}.${name}` : name;
      const owner = typeof value.owner === 'string' ? value.owner : '';
      if (moduleOwnedOnly && owner !== '' && owner !== 'module') continue;
      const here = owner === 'module' || (owner === '' && underModule);
      const skip = name === 'id' || name === 'version' || value.filledBy === 'system';
      if (!skip && value.derived === true && (!moduleOwnedOnly || here)) {
        const description = typeof value.description === 'string' ? value.description.trim() : '';
        out.push(description || path);
      }
      if (value.type === 'object') walk(value.fields, path, moduleOwnedOnly ? here : false);
    }
  };
  const record = isRecord(body) && isRecord(body.record) ? body.record : body;
  walk(isRecord(record) ? record.fields : null, '', false);
  return out;
}

function relationshipLabel(fromId: string, toId: string, entities: Readonly<Record<string, unknown>>): string {
  const fromBody = entities[fromId];
  const fromRels = isRecord(fromBody) && isRecord(fromBody.relationships) ? fromBody.relationships : {};
  for (const value of Object.values(fromRels)) {
    if (!isRecord(value) || value.to !== toId) continue;
    if (typeof value.title === 'string' && value.title.trim()) return value.title.trim();
    if (typeof value.relationshipId === 'string') return value.relationshipId;
  }
  const toBody = entities[toId];
  const toRels = isRecord(toBody) && isRecord(toBody.relationships) ? toBody.relationships : {};
  for (const value of Object.values(toRels)) {
    if (!isRecord(value) || value.to !== fromId) continue;
    if (typeof value.title === 'string' && value.title.trim()) return value.title.trim();
    if (typeof value.relationshipId === 'string') return value.relationshipId;
  }
  return '';
}

function candidatesOf(
  listed: readonly string[],
  except: string | undefined,
  entities: Readonly<Record<string, unknown>>,
  relatedTo: string | undefined,
): D1RequestSourcesGap['candidates'] {
  return listed
    .filter(id => id !== except)
    .map(entityId => ({
      entityId,
      title: entityTitle(entities[entityId], entityId),
      relationship: relatedTo ? relationshipLabel(relatedTo, entityId, entities) : '',
    }));
}

/** The name of the unit and of the answers of one entity or one value route in resolve25. */
export function requestSourcesAnswerRoute(gap: Pick<D1RequestSourcesGap, 'entityId' | 'route'>): string {
  if (gap.entityId) return `${D1_REQUEST_SOURCES_ROUTE_PREFIX}${gap.entityId}`;
  return `${D1_REQUEST_VALUE_ROUTE_PREFIX}${gap.route ?? ''}`;
}

/** The key of the answer for one candidate: each candidate is its own yes-or-none gap. */
export function requestSourcePath(candidate: string): string {
  return `source.${candidate}`;
}

/** One gap per moduleDatabase entity with a derived field, one per role that has a derived field under `owner: "module"`, and one per qry whose output is a value. A window-read summary and an external stay out. Sorted: entities, then routes. */
export function requestSourcesGaps(input: RequestSourcesInput): D1RequestSourcesGap[] {
  const listed = listedEntities(input.usecases);
  const gaps: D1RequestSourcesGap[] = [];
  for (const entityId of Object.keys(input.entities).sort()) {
    const body = input.entities[entityId];
    const kind = entityKind(body);
    if (kind === 'external') continue;
    if (kind !== 'role' && storageTarget(body) !== 'moduleDatabase') continue;
    if (hasByWindow(body)) continue;
    const description = derivedFieldDescriptions(body).join('\n');
    if (!description) continue;
    const candidates = candidatesOf(listed, entityId, input.entities, entityId);
    if (candidates.length === 0) continue;
    gaps.push({ entityId, candidates, description });
  }
  for (const request of [...input.requests].sort((left, right) => left.route.localeCompare(right.route))) {
    if (!opensValueSource(request, input.valueRoutes)) continue;
    const candidates = candidatesOf(listed, undefined, input.entities, undefined);
    if (candidates.length === 0) continue;
    gaps.push({
      route: request.route,
      candidates,
      description: input.processing.get(request.route) ?? '',
    });
  }
  return gaps;
}

/** The sources chosen for one gap. A choice that is not that candidate, and `none`, are left out. */
export function requestSourcesOf(
  gap: D1RequestSourcesGap,
  answers: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>>,
): string[] {
  const given = answers.get(requestSourcesAnswerRoute(gap)) ?? [];
  return gap.candidates
    .map(item => item.entityId)
    .filter(candidate => given.find(item => item.path === requestSourcePath(candidate))?.choice === candidate);
}

export function requestSourcesMap(
  gaps: readonly D1RequestSourcesGap[],
  answers: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const gap of gaps) {
    const key = gap.entityId ?? gap.route;
    if (!key) continue;
    out[key] = requestSourcesOf(gap, answers);
  }
  return out;
}

function closeSources(start: readonly string[], chosen: Readonly<Record<string, string[]>>): string[] {
  const seen = new Set<string>();
  const queue = [...start];
  while (queue.length) {
    const entityId = queue.shift();
    if (!entityId || seen.has(entityId)) continue;
    seen.add(entityId);
    for (const next of chosen[entityId] ?? []) queue.push(next);
  }
  return [...seen].sort();
}

/** A qry whose output is still a value, or that had a root scalar value before d1_466 resolved it. */
function opensValueSource(request: Pick<D1SelectedRequest, 'kind' | 'route' | 'unresolved'>, valueRoutes: ReadonlySet<string> | undefined): boolean {
  if (request.kind !== 'qry') return false;
  if (request.unresolved?.some(item => item.kind === 'value')) return true;
  return valueRoutes?.has(request.route) ?? false;
}

function listUsecaseId(usecases: readonly D1SelectedUsecase[], entity: string): string | undefined {
  return [...usecases].filter(item => item.entity === entity && item.operation === 'list').sort((left, right) => left.usecaseId.localeCompare(right.usecaseId))[0]?.usecaseId;
}

/** Adds `list<Fonte>` to each request that returns a field of a sourced entity, or whose output is a value, closed by transitivity. */
export function applyRequestSourceUses(
  requests: D1SelectedRequest[],
  usecases: readonly D1SelectedUsecase[],
  gaps: readonly D1RequestSourcesGap[],
  answers: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>>,
  valueRoutes?: ReadonlySet<string>,
): void {
  const chosen = requestSourcesMap(gaps, answers);
  for (const request of requests) {
    const start: string[] = [];
    for (const output of request.outputs) {
      start.push(...(chosen[output.entity] ?? []));
    }
    if (opensValueSource(request, valueRoutes)) {
      start.push(...(chosen[request.route] ?? []));
    }
    for (const entityId of closeSources(start, chosen)) {
      const usecaseId = listUsecaseId(usecases, entityId);
      if (usecaseId && !request.uses.includes(usecaseId)) request.uses.push(usecaseId);
    }
  }
}
