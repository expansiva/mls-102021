/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/derivedSources.ts" enhancement="_blank"/>

// d1_396 s2: the entities a `ddm` read is computed from. The code does not find them in the prose of the L4: it closes the candidates (the other entities of
// the module with a `list`) and resolve25 asks the model, which reads the `description` of the aggregate entity and chooses one or more, or none.

import { D1_DERIVED_ROUTE_PREFIX, type D1DerivedSourcesGap, type D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';

/** The capability that makes an entity a `ddm`: a summary computed over a window. */
export const BY_WINDOW = 'aggregate.byWindow';

const READ_OPERATIONS = new Set(['list', 'get']);

export interface DerivedSourcesInput {
  usecases: readonly D1SelectedUsecase[];
  entities: Readonly<Record<string, unknown>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** True when the ontology of the entity declares `aggregate.byWindow`. */
export function hasByWindow(body: unknown): boolean {
  return isRecord(body) && isRecord(body.capabilities) && typeof body.capabilities[BY_WINDOW] === 'string';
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

/** One gap per `ddm` that has a read usecase and at least one other entity with a `list`. Sorted by entity. */
export function derivedSourcesGaps(input: DerivedSourcesInput): D1DerivedSourcesGap[] {
  const listed = [...new Set(input.usecases.filter(usecase => usecase.operation === 'list').map(usecase => usecase.entity))].sort();
  const gaps: D1DerivedSourcesGap[] = [];
  const readers = [...new Set(input.usecases.filter(usecase => READ_OPERATIONS.has(usecase.operation)).map(usecase => usecase.entity))].sort();
  for (const entityId of readers) {
    const body = input.entities[entityId];
    if (!hasByWindow(body)) continue;
    const candidates = listed.filter(id => id !== entityId);
    if (candidates.length === 0) continue;
    gaps.push({ entityId, candidates, description: entityDescription(body) });
  }
  return gaps;
}

/** The sources chosen for one entity, from the answers of its unit (`derivedRead:<entityId>`, path `source.<candidate>`). A choice that is not that candidate, and `none`, are left out. */
export function derivedSourcesOf(
  entityId: string,
  gaps: readonly D1DerivedSourcesGap[],
  answers: ReadonlyMap<string, ReadonlyArray<{ path: string; choice: string }>>,
): string[] {
  const gap = gaps.find(item => item.entityId === entityId);
  const given = answers.get(derivedSourcesRoute(entityId)) ?? [];
  if (!gap) return [];
  return gap.candidates.filter(candidate => given.find(item => item.path === derivedSourcePath(candidate))?.choice === candidate);
}
