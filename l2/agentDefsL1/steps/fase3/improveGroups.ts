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
  /** The fields by path, by tail and with the name of the entity in front (`Veiculo.details.plate`). */
  fields: ReadonlySet<string>;
  /** The grants of the `access.defs` (`grantId`). */
  grants: ReadonlySet<string>;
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
  const grants = new Set<string>();
  for (const rule of inventory.rules) rules.add(rule.ruleId);
  for (const grant of inventory.grants) grants.add(grant.grantId);
  for (const entity of inventory.entities) {
    for (const ruleId of entity.ruleIds) rules.add(ruleId);
    for (const field of entity.fields) {
      fields.add(field.path);
      fields.add(`${entity.entityId}.${field.path}`);
      fields.add(field.path.split('.').pop() ?? field.path);
    }
  }
  return { names, rules, fields, grants };
}

/** The paging envelope of the platform (convention 20): its names are the contract's, not the L4's. */
const PAGING_ENVELOPE: readonly string[] = ['items', 'page', 'pageSize', 'hasMore'];

const bare = (name: string): string => name.replaceAll('[]', '');

export function gapFamily(gap: L1Gap): 'l4Gap' | 'l2Contract' | '' {
  return gap.cause.startsWith('l4Gap.') ? 'l4Gap' : gap.cause.startsWith('l2Contract.') ? 'l2Contract' : '';
}

/**
 * A name of the contract that is no field of the L4: the paging envelope (with or without `input.`) or the root of the output (the container of its leaves).
 * A leaf of a field, or a parameter that is not of the envelope, is a name the L4 must give: a gap that cites one is a gap of the L4.
 */
export function isContractName(name: string, outputLeaves: readonly string[]): boolean {
  const flat = bare(name).replace(/^input\./u, '');
  if (!flat) return false;
  if (PAGING_ENVELOPE.includes(flat)) return true;
  return !name.startsWith('input.') && outputLeaves.some(raw => {
    const parts = bare(raw).split('.');
    return parts.length > 1 && parts[0] === flat;
  });
}

/** `l2Contract.` only when every name a gap cites is of the contract and at least one is of the paging envelope; in doubt it is the L4 (d1_475 s6b). */
export function isContractGap(basedOn: readonly string[], outputLeaves: readonly string[]): boolean {
  const names = basedOn.filter(item => item.length > 0);
  return names.length > 0
    && names.every(name => isContractName(name, outputLeaves))
    && names.some(name => PAGING_ENVELOPE.includes(bare(name).replace(/^input\./u, '')));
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
export function missingDefinitionOf(routeGaps: ReadonlyArray<{ gap: L1Gap; group: GapGroup4 }>, names: ReadonlySet<string>, wordsOf?: (name: string, what: string) => string): L1Unavailable {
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
    details: { missing: ordered.map(item => ({ cause: item.group.cause, what: oneLine(item.gap.what), ...(wordsOf ? { words: oneLine(wordsOf(item.group.name, item.gap.what)) } : {}) })) },
    improve: ordered[0]?.group.cause ?? 'l4Gap.unplaced',
    convention: '37',
  };
}

/**
 * What a missing name is, in words, for the person who sees the 501 (d1_477 s1a): the text of the rule the L4 has under that name, else the description of the field
 * (with or without the name of the entity), else the text of the gap, which is what the model said was missing. Nothing is composed here: the words are the L4's.
 */
export function l4WordsOf(inventory: ModuleInventory): (name: string, what: string) => string {
  return (name, what) => {
    const flat = bare(name);
    const rule = inventory.rules.find(item => item.ruleId === flat);
    if (rule?.text.trim()) return rule.text;
    for (const entity of inventory.entities) {
      const field = entity.fields.find(item => item.path === flat || item.path.endsWith(`.${flat}`) || flat.endsWith(`.${item.path}`));
      if (field?.description.trim()) return field.description;
    }
    return what;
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

/** A name the L4 has: a rule, a field (with or without the name of the entity) or a grant of the access. A port, a session path or free text is not. */
export function existsInL4(name: string, kinds: L4Kinds): boolean {
  const flat = bare(name);
  return kinds.rules.has(flat) || kinds.fields.has(flat) || kinds.grants.has(flat);
}

/**
 * The cause an interpretation takes in the report to the Improve: the first name of its `basedOn` that the L4 has, in the order the model wrote.
 * A reading that cites nothing of the L4 has no cause there: it stays in the report of the round. The `cause` kept in the def does not change.
 */
export function readingCauseOf(basedOn: readonly string[], kinds: L4Kinds): string | null {
  const name = basedOn.map(item => item.replace(/^ambiguity\./u, '')).find(item => item.length > 0 && existsInL4(item, kinds));
  return name ? `ambiguity.${name}` : null;
}
