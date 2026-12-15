/// <mls fileReference="_102021_/l2/agentDefsL1/steps/derived/derivedSlice.ts" enhancement="_blank"/>

import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import type { L1DerivedField } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

const hash = (value: unknown): string => packageHash(JSON.stringify(value));

/**
 * d1_477 s1e. What the answers of a derived def rest on DIRECTLY, by name and hash: the field itself (what the L4 says of it), each rule they cite (its text) and each field they read
 * (type, derived, words). The same account as the direct slice of a route (d1_476): a rule or a datum that changes in the L4 changes the hash, and the def is asked again.
 */
export function derivedSlice(inventory: ModuleInventory, entityId: string, fields: readonly L1DerivedField[]): Record<string, string> {
  const slice: Record<string, string> = {};
  const entity = inventory.entities.find(item => item.entityId === entityId);
  const describe = (item: { type: string; required: boolean; derived: boolean; description: string }): string => hash({ type: item.type, required: item.required, derived: item.derived, description: item.description });
  for (const answer of fields) {
    const own = entity?.fields.find(item => item.path === answer.field);
    slice[`field:${entityId}.${answer.field}`] = own ? describe(own) : 'absent';
    for (const id of answer.rules ?? []) {
      const rule = inventory.rules.find(item => item.ruleId === id);
      slice[`rule:${id}`] = rule ? hash(rule.text) : 'absent';
    }
    for (const name of answer.from ?? []) {
      const flat = name.replaceAll('[]', '');
      const dot = flat.indexOf('.');
      const qualified = dot > 0 && inventory.entities.some(item => item.entityId === flat.slice(0, dot));
      const holders = inventory.entities.flatMap(item => item.fields.filter(field => qualified
        ? item.entityId === flat.slice(0, dot) && (field.path === flat.slice(dot + 1) || field.path.endsWith(`.${flat.slice(dot + 1)}`))
        : field.path === flat || field.path.endsWith(`.${flat}`)).map(field => ({ entityId: item.entityId, field })));
      if (!holders.length) slice[`data:${name}`] = inventory.entities.some(item => item.entityId === flat) ? 'entity' : 'absent';
      for (const holder of holders) slice[`data:${holder.entityId}.${holder.field.path}`] = describe(holder.field);
    }
  }
  return slice;
}

/** The names whose hash is not the same: what changed under a def kept before. */
export function sliceChanged(before: Record<string, string> | undefined, now: Record<string, string>): string[] {
  if (!before) return ['(no slice recorded)'];
  return [...new Set([...Object.keys(before), ...Object.keys(now)])].filter(name => before[name] !== now[name]).sort();
}
