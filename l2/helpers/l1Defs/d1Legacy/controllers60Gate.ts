/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Gate.ts" enhancement="_blank"/>

import type { D1ControllerUsecase, D1ControllerGrant } from '/_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Contracts.js';

/** Operations that only read: a usecase with any other operation writes its entity (a `custom` one counts, so no grant is lost). */
const READ_OPERATIONS: readonly string[] = ['list', 'get', 'read'];

/** d1_422: the entities a route writes, from the operation of the usecases it uses. */
export function writtenEntities(uses: readonly string[], usecases: readonly Pick<D1ControllerUsecase, 'usecaseId' | 'entity' | 'operation'>[]): Set<string> {
  const written = new Set<string>();
  for (const usecaseId of uses) {
    const usecase = usecases.find(item => item.usecaseId === usecaseId);
    if (usecase && !READ_OPERATIONS.includes(usecase.operation)) written.add(usecase.entity);
  }
  return written;
}

/** d1_422 s3: a route that returns no entity and writes none (a summary, an export) shows what it reads: its entities count as shown. */
function showsWhatItReads(returned: ReadonlySet<string>, written: ReadonlySet<string>): boolean {
  return returned.size === 0 && written.size === 0;
}

/**
 * The grants `sealRoute` attaches for the entities a route uses. One rule, shared with the materialize report (d1_422, decision 118).
 * An entity the route shows (`returned`) or writes (`written`) gives its grants, but a shown entity gives no `aggregateOnly` grant.
 * An entity the route only reads (a source that feeds a calculated field, a check before a write) gives only its `aggregateOnly`
 * grants, unless the route shows no entity and writes none: then what it reads is what it shows, and the grants are as before: the route shows an aggregate of it, and a full-record grant about something the route does not show is not asked for.
 */
export function grantsForRoute(input: {
  actors: readonly string[];
  entities: readonly string[];
  returned: ReadonlySet<string> | readonly string[];
  written?: ReadonlySet<string> | readonly string[];
  grants: readonly D1ControllerGrant[];
}): D1ControllerGrant[] {
  const allowed = new Set(input.actors);
  const returned = input.returned instanceof Set ? input.returned : new Set(input.returned);
  const written = input.written instanceof Set ? input.written : new Set(input.written ?? []);
  const matched: D1ControllerGrant[] = [];
  for (const entity of input.entities) {
    const readOnly = !showsWhatItReads(returned, written) && !returned.has(entity) && !written.has(entity);
    for (const grant of input.grants) {
      if (!allowed.has(grant.actorRef) || !grant.entityRefs.includes(entity)) continue;
      if (grant.disclosure === 'aggregateOnly' && returned.has(entity)) continue;
      if (readOnly && grant.disclosure !== 'aggregateOnly') continue;
      if (!matched.includes(grant)) matched.push(grant);
    }
  }
  return matched;
}

/** The entities a route shows or writes that no grant covers. A source the route only reads is not asked to be covered. */
export function uncoveredEntities(input: {
  actors: readonly string[];
  entities: readonly string[];
  returned: ReadonlySet<string> | readonly string[];
  written?: ReadonlySet<string> | readonly string[];
  grants: readonly D1ControllerGrant[];
}): string[] {
  const returned = input.returned instanceof Set ? input.returned : new Set(input.returned);
  const written = input.written instanceof Set ? input.written : new Set(input.written ?? []);
  return input.entities.filter(entity => (showsWhatItReads(returned, written) || returned.has(entity) || written.has(entity)) && grantsForRoute({ ...input, entities: [entity], returned, written }).length === 0);
}
