/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/derivedSources.ts" enhancement="_blank"/>

// d1_396 s2: the entities a `ddm` read is computed from. The code does not find them in the prose of the L4: it closes the candidates and resolve25 asks
// the model, which reads the `description` of the aggregate entity and chooses one or more, or none.
// d1_405 B: when the caller passes the entities that have a port or a table in the plan, those are candidates too (a selected `list` is not required); an entity with a selected `list` stays one.

import { D1_DERIVED_ROUTE_PREFIX, type D1DerivedSourcesGap, type D1RequestGapAnswer, type D1SelectedRequest, type D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { derivedReadAnswersOf, derivedReadAsks, derivedReadSourcesOf, type D1DerivedReadAnswers } from '/_102021_/l2/agentDefsL1/steps/input20/derivedAsk.js';
import { BY_WINDOW, hasWindowRead } from '/_102021_/l2/helpers/l1Defs/windowRead.js';

export { BY_WINDOW };

const READ_OPERATIONS = new Set(['list', 'get']);

export interface DerivedSourcesInput {
  usecases: readonly D1SelectedUsecase[];
  entities: Readonly<Record<string, unknown>>;
  /**
   * Entities with a port or a table in the plan (`selectedPorts` / `selectedTables`, before the closure filter).
   * When set, they are candidates together with the entities that have a selected `list`. When omitted, candidates stay the other entities with a `list`.
   */
  anchored?: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** True when the ontology of the entity declares a window-read summary (`read.window` or `aggregate.byWindow`). */
export function hasByWindow(body: unknown): boolean {
  return hasWindowRead(body);
}

/** The `description` of the entity in L4, or empty. */
export function entityDescription(body: unknown): string {
  return isRecord(body) && typeof body.description === 'string' ? body.description.trim() : '';
}

/** The name of the unit and of the answers of one entity in resolve25. */
export function derivedSourcesRoute(entityId: string): string {
  return `${D1_DERIVED_ROUTE_PREFIX}${entityId}`;
}

/** The key of the answer for one candidate: each candidate is its own yes-or-none gap, so the model can choose several. */
export function derivedSourcePath(candidate: string): string {
  return `source.${candidate}`;
}

/** One gap per `ddm` that has a read usecase and at least one other candidate. Sorted by entity. */
export function derivedSourcesGaps(input: DerivedSourcesInput): D1DerivedSourcesGap[] {
  const listed = [...new Set(input.usecases.filter(usecase => usecase.operation === 'list').map(usecase => usecase.entity))].sort();
  // An entity with a port or a table in the plan, plus the ones a selected `list` already reads (a role has no table: its `list` is its only mark).
  const pool = input.anchored ? [...new Set([...input.anchored, ...listed])].sort() : listed;
  const gaps: D1DerivedSourcesGap[] = [];
  const readers = [...new Set(input.usecases.filter(usecase => READ_OPERATIONS.has(usecase.operation)).map(usecase => usecase.entity))].sort();
  for (const entityId of readers) {
    const body = input.entities[entityId];
    if (!hasByWindow(body)) continue;
    const candidates = pool.filter(id => id !== entityId);
    if (candidates.length === 0) continue;
    const asks = derivedReadAsks({ entityId, body, candidates, entities: input.entities });
    gaps.push({ entityId, candidates, description: entityDescription(body), ...(asks.length ? { asks } : {}) });
  }
  return gaps;
}

/**
 * The sources of one entity, from the answers of its unit (`derivedRead:<entityId>`): the candidates chosen at `source.<candidate>`, and (d1_424) the entities its measures, its window and
 * its groups name. A choice that is not that candidate, and `none`, are left out.
 */
export function derivedSourcesOf(
  entityId: string,
  gaps: readonly D1DerivedSourcesGap[],
  answers: ReadonlyMap<string, ReadonlyArray<{ path: string; choice: string }>>,
): string[] {
  const gap = gaps.find(item => item.entityId === entityId);
  const given = answers.get(derivedSourcesRoute(entityId)) ?? [];
  if (!gap) return [];
  const named = new Set(derivedReadSourcesOf(derivedReadOf(entityId, gaps, answers) ?? { measures: [], groups: [], unstated: [] }));
  return gap.candidates.filter(candidate => given.find(item => item.path === derivedSourcePath(candidate))?.choice === candidate || named.has(candidate));
}

/** What the answers say of how the panel is computed (d1_424), or null when the panel asked nothing. */
export function derivedReadOf(
  entityId: string,
  gaps: readonly D1DerivedSourcesGap[],
  answers: ReadonlyMap<string, ReadonlyArray<{ path: string; choice: string }>>,
): D1DerivedReadAnswers | null {
  const asks = gaps.find(item => item.entityId === entityId)?.asks;
  if (!asks?.length) return null;
  const given = answers.get(derivedSourcesRoute(entityId)) ?? [];
  return derivedReadAnswersOf(asks, path => given.find(item => item.path === path)?.choice ?? '');
}

function listUsecaseId(usecases: readonly D1SelectedUsecase[], entity: string): string | undefined {
  return [...usecases].filter(item => item.entity === entity && item.operation === 'list').sort((left, right) => left.usecaseId.localeCompare(right.usecaseId))[0]?.usecaseId;
}

/**
 * Adds `list<Fonte>` (from the plan, whether or not a route already calls it) to each request whose output is a sourced panel.
 * One pass: the source is not walked as another panel.
 */
export function applyDerivedSourceUses(
  requests: D1SelectedRequest[],
  usecases: readonly D1SelectedUsecase[],
  gaps: readonly D1DerivedSourcesGap[],
  answers: ReadonlyMap<string, ReadonlyArray<D1RequestGapAnswer>>,
): void {
  for (const request of requests) {
    const sources = [...new Set(request.outputs.flatMap(output => derivedSourcesOf(output.entity, gaps, answers)))].sort();
    for (const entityId of sources) {
      const usecaseId = listUsecaseId(usecases, entityId);
      if (usecaseId && !request.uses.includes(usecaseId)) request.uses.push(usecaseId);
    }
  }
}
