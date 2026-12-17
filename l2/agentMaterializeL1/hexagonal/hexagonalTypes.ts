/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/hexagonalTypes.ts" enhancement="_blank"/>

import type { M12StorEntry } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';

/**
 * d1_477. The defs of the hexagonal path written by the defs agent (phase 3) are plain: they have no envelope of the v2 defs. The old reader of the module must not take them for a
 * def of its own that is invalid, so it leaves them to the hexagonal path.
 */
export const HEXAGONAL_DEF_TYPES: ReadonlySet<string> = new Set(['l1Endpoint', 'l1Usecase', 'l1Assembly', 'l1Derived']);

/**
 * d1_494. Defs written by the stage pipeline. `l1Port`, `l1Table` and `l1Adapter` also exist as v2 envelopes;
 * `stageDefs` keeps those on the old reader. The other names never go through it.
 */
export const STAGE_DEF_TYPES: ReadonlySet<string> = new Set(['l1DomainEntity', 'l1DomainErrors', 'l1Port', 'l1Ports', 'l1Table', 'l1Adapter', 'l1Outbound']);

/** The module has the def of an assembly: the hexagonal path is its own. */
export function hasHexagonalDefs(project: number, moduleName: string, entries: readonly M12StorEntry[]): boolean {
  return entries.some(file => file.project === project && file.level === 1 && file.folder === `${moduleName}/layer_1_external` && file.shortName === 'assembly' && file.extension === '.defs.ts' && file.status !== 'deleted');
}
