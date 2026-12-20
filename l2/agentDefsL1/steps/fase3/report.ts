/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/report.ts" enhancement="_blank"/>

import type { L1Interpretation, L1Need, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { sameName } from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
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

/** One line for each calculated value of a route (d1_476 s7): the leaf, the rules or the reading that say how, the data it is worked out from and the calculation as the model wrote it. */
export function computedLines(routeId: string, needs: readonly L1Need[]): string[] {
  const lines: string[] = [];
  for (const need of needs) {
    for (const row of need.computed ?? []) {
      const reading = (need.interpretations ?? []).find((item: L1Interpretation) => item.basedOn.some(name => sameName(name, row.leaf)));
      const origin = row.rules.length ? `rules ${row.rules.join(', ')}` : `reading: ${reading?.reading ?? '(none)'}`;
      lines.push(`  computed ${row.leaf} (${need.needId}): ${origin}; from ${row.from.join(', ')}; how: ${row.how}`);
    }
  }
  return lines.length ? [`${routeId}:`, ...lines] : [];
}

/**
 * A warning, never a refusal (nobody measured the failure yet): a use case that serves a need with a calculated value but has no `computes` entry for the leaf,
 * or reads nothing of the entity a datum of the calculation belongs to. The code does not know the calculation; this only points where to read.
 */
export function computedWarnings(
  inventory: ModuleInventory,
  routes: ReadonlyArray<{ routeId: string; needs?: readonly L1Need[] }>,
  usecases: ReadonlyArray<{ name: string; def: L1UsecaseDef }>,
): string[] {
  const lines: string[] = [];
  for (const { name, def } of usecases) {
    const entities = new Set([...def.reads, ...def.writes].map(item => item.entity));
    for (const serve of def.serves) {
      const route = routes.find(item => item.routeId === serve.endpoint);
      const need = route?.needs?.find(item => item.needId === serve.needId);
      for (const row of need?.computed ?? []) {
        const at = `${name} serves ${serve.endpoint} ${serve.needId}`;
        if (!(def.computes ?? []).some(item => item.field && sameName(item.field, row.leaf))) lines.push(`${at}: no computes entry for ${row.leaf}`);
        for (const datum of row.from) {
          const flat = datum.replaceAll('[]', '');
          const owners = inventory.entities.filter(entity => entity.entityId === flat.split('.')[0] || entity.fields.some(field => field.path === flat || field.path.endsWith(`.${flat}`) || flat.endsWith(`.${field.path}`)));
          if (owners.length && !owners.some(entity => entities.has(entity.entityId))) lines.push(`${at}: ${datum} (of ${owners.map(entity => entity.entityId).join(', ')}) is not covered by a read of the use case, for ${row.leaf}`);
        }
      }
    }
  }
  return lines;
}
