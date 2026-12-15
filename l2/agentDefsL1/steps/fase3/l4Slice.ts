/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/l4Slice.ts" enhancement="_blank"/>

import type { L1Need, L1Gap, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import type { InventoryRoute, ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';

/** The direct slice of the L4 of a route or a use case: one hash per name (`entity:X`, `rule:R`, `grant:G`, `event:E`). d1_476. */
export type Slice = Record<string, string>;

/** What a route or a use case uses or cites of the L4, by name, before the L4 is read. */
export interface SliceInput {
  entities: Set<string>;
  rules: Set<string>;
  grants: Set<string>;
  events: Set<string>;
}

const hashOf = (value: unknown): string => packageHash(JSON.stringify(value));
const bare = (name: string): string => name.replaceAll('[]', '');

function emptyInput(): SliceInput {
  return { entities: new Set(), rules: new Set(), grants: new Set(), events: new Set() };
}

/** What a name cited in a `basedOn` stands for: an entity (alone or as the head of a path or of a port), a rule, a grant. The rest (free text, a session path) stands for nothing. */
function cite(input: SliceInput, name: string, inventory: ModuleInventory): void {
  const flat = bare(name);
  if (inventory.rules.some(rule => rule.ruleId === flat)) input.rules.add(flat);
  if (inventory.grants.some(grant => grant.grantId === flat)) input.grants.add(flat);
  const head = flat.split('.')[0] ?? '';
  const entity = head.endsWith('Port') ? head.slice(0, -4) : head;
  if (inventory.entities.some(item => item.entityId === entity)) input.entities.add(entity);
}

/** A datum a calculation uses: the entity it names, or else every entity that has a field of that name (the L4 may be cited by the field alone). */
function citeDatum(input: SliceInput, name: string, inventory: ModuleInventory): void {
  cite(input, name, inventory);
  const flat = bare(name);
  for (const entity of inventory.entities) {
    if (entity.fields.some(field => field.path === flat || field.path.endsWith(`.${flat}`) || flat.endsWith(`.${field.path}`))) input.entities.add(entity.entityId);
  }
}

function addUsecase(input: SliceInput, def: L1UsecaseDef, inventory: ModuleInventory): void {
  for (const item of [...def.reads, ...def.writes]) input.entities.add(item.entity);
  for (const check of def.checks) {
    if (check.rule) input.rules.add(check.rule);
    if (check.grant) input.grants.add(check.grant);
  }
  // A rule cited in the formula of a compute is cited by the use case.
  const computes = JSON.stringify(def.computes);
  for (const rule of inventory.rules) if (new RegExp(`(?<![A-Za-z0-9_])${rule.ruleId}(?![A-Za-z0-9_])`, 'u').test(computes)) input.rules.add(rule.ruleId);
  for (const row of def.authority) {
    input.grants.add(row.grant);
    input.entities.add(row.entity);
  }
  for (const event of def.events) input.events.add(event.eventId);
}

/** What a route cites: the needs (rules, readings and gaps by `basedOn`), the use cases it calls and the grants of its contract. */
export function routeSliceInput(
  inventory: ModuleInventory,
  routeId: string,
  needs: readonly L1Need[],
  gaps: readonly L1Gap[],
  usecases: readonly L1UsecaseDef[],
): SliceInput {
  const input = emptyInput();
  const route = inventory.routes.find(item => item.routeId === routeId || item.routeId === `${inventory.moduleName}.${routeId}`);
  for (const grant of route?.route.access.grants ?? []) input.grants.add(grant);
  for (const need of needs) {
    for (const rule of need.rules) input.rules.add(rule);
    // d1_476 s7: the rules and the data a calculated value is worked out from are read directly: if one of them changes, the route is asked again.
    for (const row of need.computed ?? []) {
      for (const rule of row.rules) input.rules.add(rule);
      for (const name of row.from) citeDatum(input, name, inventory);
    }
    for (const reading of need.interpretations ?? []) for (const name of reading.basedOn) cite(input, name, inventory);
  }
  for (const gap of gaps) for (const name of gap.basedOn) cite(input, name, inventory);
  for (const def of usecases) addUsecase(input, def, inventory);
  closeOver(input, inventory);
  return input;
}

export function usecaseSliceInput(inventory: ModuleInventory, def: L1UsecaseDef): SliceInput {
  const input = emptyInput();
  addUsecase(input, def, inventory);
  closeOver(input, inventory);
  return input;
}

/** The entities that own a cited rule are used too (the rule is a rule of that entity). */
function closeOver(input: SliceInput, inventory: ModuleInventory): void {
  for (const rule of [...input.rules]) {
    for (const entity of inventory.entities) if (entity.ruleIds.includes(rule)) input.entities.add(entity.entityId);
  }
}

/**
 * The hash of each name the input stands for, read in this inventory. An entity is its fields, its references and the LIST of its rules (not their text);
 * a rule is its text, and only a rule that is cited is in the slice; a grant is its definition; an event is the one the entity publishes.
 * A name that is not in this inventory has the hash `absent`: it changed if it was there before.
 */
export function sliceOf(inventory: ModuleInventory, input: SliceInput): Slice {
  const slice: Slice = {};
  for (const id of [...input.entities].sort()) {
    const entity = inventory.entities.find(item => item.entityId === id);
    slice[`entity:${id}`] = entity ? hashOf({ fields: entity.fields, references: entity.references, rules: [...entity.ruleIds].sort() }) : 'absent';
  }
  for (const id of [...input.rules].sort()) {
    const rule = inventory.rules.find(item => item.ruleId === id);
    slice[`rule:${id}`] = rule ? hashOf(rule.text) : 'absent';
  }
  for (const id of [...input.grants].sort()) {
    const grant = inventory.grants.find(item => item.grantId === id);
    slice[`grant:${id}`] = grant ? hashOf(grant) : 'absent';
  }
  for (const id of [...input.events].sort()) {
    const event = inventory.entities.flatMap(entity => entity.events).find(item => item.eventId === id);
    slice[`event:${id}`] = event ? hashOf(event) : 'absent';
  }
  return slice;
}

/**
 * The names that changed between the slice of before and the slice of now: in one and not in the other, or with another hash.
 * Without a slice of before (`null`, no copy of the L4 of that revision) everything counts as changed.
 */
export function sliceChanges(before: Slice | null, now: Slice): string[] {
  if (!before) return ['(no slice of the L4 of before)'];
  const names = new Set([...Object.keys(before), ...Object.keys(now)]);
  return [...names].filter(name => before[name] !== now[name]).sort();
}

/** The names of several inputs together: what any of them cites (d1_476 s2b: the answer of before and the answer of now are read as one set of names). */
export function unionInput(inputs: readonly SliceInput[]): SliceInput {
  const out = emptyInput();
  for (const input of inputs) {
    for (const name of input.entities) out.entities.add(name);
    for (const name of input.rules) out.rules.add(name);
    for (const name of input.grants) out.grants.add(name);
    for (const name of input.events) out.events.add(name);
  }
  return out;
}

/** The interfaces a text names, and the ones those name in turn. */
function referencedProjections(route: InventoryRoute): Array<{ name: string; body: string }> {
  const byName = new Map(route.projections.map(item => [item.name, item.body]));
  const found = new Map<string, string>();
  const visit = (text: string): void => {
    for (const word of text.match(/[A-Za-z_][A-Za-z0-9_]*/gu) ?? []) {
      const body = byName.get(word);
      if (body === undefined || found.has(word)) continue;
      found.set(word, body);
      visit(body);
    }
  };
  visit(`${route.route.input} ${route.route.output}`);
  return [...found.entries()].sort((left, right) => left[0].localeCompare(right[0])).map(([name, body]) => ({ name, body }));
}

/** The form of the contract of a route: kind, write, input, output and the interfaces they use; never the comment (JSDoc). */
export function contractShape(route: InventoryRoute): string {
  return hashOf({ kind: route.route.kind, writes: route.route.writes ?? '', input: route.route.input, output: route.route.output, interfaces: referencedProjections(route) });
}
