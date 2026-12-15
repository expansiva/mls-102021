/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/derivedFacts.ts" enhancement="_blank"/>

import { isMdmPlatformDetailKey } from '/_102034_/l1/mdm/defs/platformDetailKeys.js';
import type { InventoryEntity } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

export interface EntityDerived {
  entityId: string;
  /** The derived leaves the record carries (`id`, `version`, the platform catalog of an MDM role). */
  carried: string[];
  /** The derived leaves the record does NOT carry: the module works them out. */
  notCarried: string[];
}

/**
 * d1_477 s1d. Whether the record of an entity carries each derived field, from the L4 and the catalog of the platform, never from a list of ours or from the name of a field:
 * the engine gives `id` and `version`; an MDM role (`kind` role) carries the keys of the platform catalog (`isMdmPlatformDetailKey`, shared by the platform); an own table
 * (`kind` entity) and the namespace of the module in a role carry only what was written. What the code cannot tell is "does not carry": the model explains it or declares it filled.
 * A derived field that is a container of other derived fields is not a leaf: the leaves are.
 */
export function derivedOfEntity(entity: InventoryEntity, moduleName: string): EntityDerived {
  const derived = entity.fields.filter(field => field.derived);
  const leaves = derived.filter(field => !derived.some(other => other.path.startsWith(`${field.path}.`)));
  const carried: string[] = [];
  const notCarried: string[] = [];
  for (const field of leaves) {
    const parts = field.path.split('.');
    const last = parts[parts.length - 1] ?? field.path;
    // The block of the module in a role (`details.<module>.…`) is the module's: a key of the platform catalog inside it is still the module's to explain. Only what is outside the block is the platform's.
    const inModuleBlock = parts.length >= 3 && parts[1] === moduleName;
    if (field.path === 'id' || field.path === 'version') carried.push(field.path);
    else if (entity.kind === 'role' && !inModuleBlock && isMdmPlatformDetailKey(last)) carried.push(field.path);
    else notCarried.push(field.path);
  }
  return { entityId: entity.entityId, carried: carried.sort(), notCarried: notCarried.sort() };
}

/** The entities of the module that have a derived field the record does not carry: each one needs a derived def. */
export function entitiesNeedingDerived(entities: readonly InventoryEntity[], moduleName: string): EntityDerived[] {
  return entities.map(entity => derivedOfEntity(entity, moduleName)).filter(item => item.notCarried.length > 0).sort((left, right) => left.entityId.localeCompare(right.entityId, 'en'));
}
