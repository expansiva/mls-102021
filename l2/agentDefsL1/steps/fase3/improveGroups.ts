/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/improveGroups.ts" enhancement="_blank"/>

import type { L1Gap, L1Unavailable } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';

/** A gap of one route. The gaps that cite a common name are one missing thing (d1_475 s5), whatever the route. */
export interface RouteGap {
  route: string;
  gap: L1Gap;
}

/** What the L4 holds, by kind: the tie of a group name goes first to a rule id, then to a field. */
export interface L4Kinds {
  /** Every name the L4 has (`l4NamesFrom`). */
  names: ReadonlySet<string>;
  rules: ReadonlySet<string>;
  fields: ReadonlySet<string>;
}

/** One missing thing: the gaps that cite a common name (connected by shared names), in one family (`l4Gap.` or `l2Contract.`). */
export interface GapGroup4 {
  /** `l4Gap.<name>` or `l2Contract.<name>`. */
  cause: string;
  name: string;
  family: 'l4Gap' | 'l2Contract';
  items: RouteGap[];
  routes: string[];
  /** The `what` of the gaps, each text once. */
  whats: string[];
}

/** The L4 by kind, from the inventory (the rules and the fields, by path and by tail); `names` is the list the Improve and the message read (`l4NamesFrom`). */
export function l4KindsOf(inventory: ModuleInventory, names: ReadonlySet<string>): L4Kinds {
  const rules = new Set<string>();
  const fields = new Set<string>();
  for (const rule of inventory.rules) rules.add(rule.ruleId);
  for (const entity of inventory.entities) {
    for (const ruleId of entity.ruleIds) rules.add(ruleId);
    for (const field of entity.fields) {
      fields.add(field.path);
      fields.add(field.path.split('.').pop() ?? field.path);
    }
  }
  return { names, rules, fields };
}

/** The paging envelope of the platform (convention 20): its names are the contract's, not the L4's. */
const PAGING_ENVELOPE: readonly string[] = ['items', 'page', 'pageSize', 'hasMore'];

const bare = (name: string): string => name.replaceAll('[]', '');

export function gapFamily(gap: L1Gap): 'l4Gap' | 'l2Contract' | '' {
  return gap.cause.startsWith('l4Gap.') ? 'l4Gap' : gap.cause.startsWith('l2Contract.') ? 'l2Contract' : '';
}

/** A name that is a leaf of the contract of the route (input or output), written as the contract writes it or as its tail. */
export function isContractName(name: string, leaves: readonly string[]): boolean {
  const flat = bare(name).replace(/^input\./u, '');
  if (!flat) return false;
  if (PAGING_ENVELOPE.includes(flat)) return true;
  return leaves.some(raw => {
    const leaf = bare(raw);
    return leaf === flat || leaf.startsWith(`${flat}.`) || leaf.endsWith(`.${flat}`);
  });
}

/** Connected components of the gaps that cite a common name, per family; the name of each group is the name most gaps cite. */
export function groupGaps(items: readonly RouteGap[], kinds: L4Kinds): GapGroup4[] {
  const groups: GapGroup4[] = [];
  for (const family of ['l4Gap', 'l2Contract'] as const) {
    const own = items.filter(item => gapFamily(item.gap) === family);
    const parent = own.map((_, index) => index);
    const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index] as number)));
    const seen = new Map<string, number>();
    own.forEach((item, index) => {
      for (const name of item.gap.basedOn.map(bare).filter(Boolean)) {
        const other = seen.get(name);
        if (other === undefined) seen.set(name, index);
        else parent[find(index)] = find(other);
      }
    });
    const components = new Map<number, RouteGap[]>();
    own.forEach((item, index) => components.set(find(index), [...(components.get(find(index)) ?? []), item]));
    for (const members of components.values()) {
      const counts = new Map<string, number>();
      for (const item of members) for (const name of new Set(item.gap.basedOn.map(bare).filter(Boolean))) counts.set(name, (counts.get(name) ?? 0) + 1);
      const rank = (name: string): number => (kinds.rules.has(name) ? 0 : kinds.fields.has(name) ? 1 : 2);
      const name = [...counts.entries()].sort((left, right) => right[1] - left[1] || rank(left[0]) - rank(right[0]) || left[0].localeCompare(right[0]))[0]?.[0] ?? 'unplaced';
      const whats: string[] = [];
      for (const item of members) {
        const what = oneLine(item.gap.what);
        if (what && !whats.includes(what)) whats.push(what);
      }
      groups.push({ cause: `${family}.${name}`, name, family, items: members, routes: [...new Set(members.map(item => item.route))].sort(), whats });
    }
  }
  return groups.sort((left, right) => left.cause.localeCompare(right.cause));
}

/** The group of a gap of a route. */
export function groupOf(groups: readonly GapGroup4[], route: string, gap: L1Gap): GapGroup4 | undefined {
  return groups.find(group => group.items.some(item => item.route === route && item.gap === gap))
    ?? groups.find(group => group.items.some(item => item.route === route && item.gap.what === gap.what && item.gap.cause === gap.cause));
}

export function oneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim();
}

/** The request the New Release reads: what to change, not how, with what is missing today (the framing is fixed, by code). */
export function proposedChangeOf(group: GapGroup4, names: ReadonlySet<string>): string {
  const lead = names.has(group.name)
    ? `Change the module definition so that it states everything ${group.name} needs to be applied.`
    : `Change the module definition so that it defines ${group.name}.`;
  return oneLine(`${lead} What is missing today: ${group.whats.join(' ')}`);
}

/** The error a route with gaps answers (`MODULE_DEFINITION_MISSING`, 501). The message follows the L4: a name it has is incomplete, one it lacks is missing. */
export function missingDefinitionOf(routeGaps: ReadonlyArray<{ gap: L1Gap; group: GapGroup4 }>, names: ReadonlySet<string>): L1Unavailable {
  const l4 = routeGaps.filter(item => item.group.family === 'l4Gap');
  const ordered = [...l4, ...routeGaps.filter(item => item.group.family !== 'l4Gap')];
  const uniqueNames = (list: typeof routeGaps): string[] => [...new Set(list.map(item => item.group.name))];
  const present = uniqueNames(l4).filter(name => names.has(name));
  const absent = uniqueNames(l4).filter(name => !names.has(name));
  const parts = [
    ...(present.length ? [`is incomplete for ${present.join(', ')}`] : []),
    ...(absent.length ? [`is missing ${absent.join(', ')}`] : []),
  ];
  const message = l4.length
    ? `This route cannot answer: the module definition ${parts.join(' and ')}.`
    : `This route cannot answer: the contract of the route does not match the module definition (${uniqueNames(routeGaps).join(', ')}).`;
  return {
    code: 'MODULE_DEFINITION_MISSING',
    status: 501,
    message,
    details: { missing: ordered.map(item => ({ cause: item.group.cause, what: oneLine(item.gap.what) })) },
    improve: ordered[0]?.group.cause ?? 'l4Gap.unplaced',
    convention: '37',
  };
}

/** A route the generator could not close (call ceiling, wave ceiling, a refusal after the repair): the generation did not finish; the definition is not blamed. */
export function generationUnfinishedOf(reason: string, improve = 'generator.unfinished'): L1Unavailable {
  return {
    code: 'ROUTE_UNAVAILABLE',
    status: 501,
    message: 'This route cannot answer: its generation did not finish.',
    details: { missing: [], generator: oneLine(reason) },
    improve,
    convention: '37',
  };
}
