/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/report.ts" enhancement="_blank"/>

import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

/** How a route asked again was settled, in the words of the report (d1_476 s5). Kept in `fase3.json` as data (`RouteSettle`); this is how it reads. */
export interface SettleView {
  keep: 'prior' | 'new';
  contentSame: boolean;
  hadGap: boolean;
  directChanges: readonly string[];
  withoutDirectCause: boolean;
  changedNeeds: readonly string[];
  before: 'recorded' | 'copy' | 'same L4' | 'missing';
  explicit?: boolean;
  contract?: 'same' | 'changed' | 'unknown';
  contractText?: boolean;
  diff?: readonly string[];
}

export function settleLines(settle: SettleView): string[] {
  if (settle.explicit) return ['  earlier answer given back by keep= (explicit)'];
  const lines: string[] = [];
  if (settle.keep === 'prior') {
    lines.push(`  earlier answer kept: same content, no gap, same direct slice of the L4 (before: ${settle.before})`);
  } else {
    const why = [
      settle.contentSame ? 'same content' : `content changed (needs ${settle.changedNeeds.join(', ') || 'gaps'})`,
      settle.directChanges.length ? `direct slice changed: ${settle.directChanges.join(', ')}` : 'direct slice not changed',
      ...(settle.hadGap ? ['a route with a gap always receives the new answer'] : []),
    ];
    lines.push(`  new answer entered: ${why.join('; ')}`);
  }
  if (settle.withoutDirectCause) lines.push('  CHANGED WITHOUT DIRECT CAUSE: nothing the route uses directly changed; it may be the variation of the model. Read it; keep=<route> gives the earlier answer back.');
  for (const line of settle.diff ?? []) lines.push(`    ${line}`);
  if (settle.contract === 'changed') lines.push('  the form of the contract changed (types, optional or interfaces)');
  if (settle.contractText) lines.push('  the text of the contract changed (not direct: the route was read again with it)');
  if (settle.before === 'missing') lines.push('  no record of the L4 of before: everything counted as changed');
  return lines;
}

const related = (inventory: ModuleInventory, left: string, right: string): boolean => {
  const a = inventory.entities.find(entity => entity.entityId === left);
  const b = inventory.entities.find(entity => entity.entityId === right);
  return Boolean(a?.references.some(item => item.to === right) || b?.references.some(item => item.to === left));
};

/**
 * One line for each entity that changed: the use cases that are kept and return a field the L4 marks derived of an entity linked to it. The L4 does not say
 * where the derived field comes from, so the warning is conservative: any entity linked to the owner of the field counts (d1_476, the case c of the s0).
 */
export function derivedWarnings(inventory: ModuleInventory, changedEntities: readonly string[], kept: ReadonlyArray<{ name: string; def: L1UsecaseDef }>): string[] {
  const lines: string[] = [];
  for (const changed of [...new Set(changedEntities)].sort()) {
    const names = kept.filter(({ def }) => {
      const used = new Set([...def.reads, ...def.writes].map(item => item.entity));
      return [...used].some(owner => owner !== changed
        && inventory.entities.find(entity => entity.entityId === owner)?.fields.some(field => field.derived)
        && related(inventory, owner, changed));
    }).map(item => item.name).sort();
    if (names.length) lines.push(`kept: returns a derived field, and ${changed} changed: ${names.join(', ')}`);
  }
  return lines;
}
