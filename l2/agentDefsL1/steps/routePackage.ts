/// <mls fileReference="_102021_/l2/agentDefsL1/steps/routePackage.ts" enhancement="_blank"/>

import { mdmPlatformCatalog } from '/_102034_/l4/ontology/platform.defs.js';
import type { D2ContractV2Projection } from '/_102020_/l2/helpers/contractV2/types.js';
import {
  findRoute,
  type InventoryActor,
  type InventoryEntity,
  type InventoryGrant,
  type InventoryRule,
  type ModuleInventory,
} from '/_102021_/l2/agentDefsL1/steps/inventory.js';

/** A use case already accepted in this round. Reads and writes are one line each. */
export interface CatalogUsecase {
  id: string;
  /** The route that wrote this use case (the latest one that did). */
  route: string;
  purpose: string;
  input: string;
  output: string;
  reads: string;
  writes: string;
  /** Convention 47: the main entity and the kind of the operation (`Veiculo list`, `Veiculo read`, `Abastecimento create`); empty when it reads and writes nothing. */
  operation: string;
  /** Required input fields (convention 46): every call of the use case needs an origin for each. */
  required: string[];
  /** Rule ids the use case covers: a check, a filter of a read, a compute, or an input rule. */
  rules: string[];
  /** Convention 44: the reading of each `ambiguity.*` cause this use case already carries. */
  interpretations: Array<{ cause: string; reading: string }>;
}

export interface RouteContractView {
  jsdoc: string;
  kind: string;
  writes: string;
  rules: string[];
  actors: string[];
  grants: string[];
  scope: string;
  input: string;
  output: string;
  interfaces: Array<{ name: string; jsdoc: string; body: string }>;
}

/** What one model call sees for one route. No network. */
export interface RoutePackage {
  routeId: string;
  pageId: string;
  contract: RouteContractView;
  actors: InventoryActor[];
  grants: InventoryGrant[];
  rules: InventoryRule[];
  entities: InventoryEntity[];
  catalog: CatalogUsecase[];
}

const TYPE_NAME = /\b[A-Z][A-Za-z0-9]*\b/gu;

export function buildRoutePackage(inventory: ModuleInventory, routeId: string, catalog: readonly CatalogUsecase[] = []): RoutePackage {
  const found = findRoute(inventory, routeId);
  const route = found.route;
  const named = interfacesNamedBy(route.input, route.output, found.projections);
  const actorIds = new Set(route.access.actors);
  return {
    routeId: found.routeId,
    pageId: found.pageId,
    contract: {
      jsdoc: route.jsdoc?.raw ?? '',
      kind: route.kind,
      writes: route.writes ?? '',
      rules: route.rules,
      actors: route.access.actors,
      grants: route.access.grants,
      scope: route.access.scope,
      input: route.input,
      output: route.output,
      interfaces: named,
    },
    actors: inventory.actors.filter(actor => actorIds.has(actor.actorId)),
    grants: inventory.grants.filter(grant => actorIds.has(grant.actorRef)),
    rules: inventory.rules,
    entities: inventory.entities,
    catalog: catalog.map(item => ({ ...item })),
  };
}

/** The text the model receives. Stable, so a test can look for an L4 name. */
export function renderRoutePackage(pack: RoutePackage): string {
  const lines: string[] = [];
  lines.push(`# Route ${pack.routeId}`);
  lines.push(`page: ${pack.pageId}`);
  lines.push(`kind: ${pack.contract.kind}`);
  if (pack.contract.writes) lines.push(`writes: ${pack.contract.writes}`);
  lines.push(`actors: ${pack.contract.actors.join(', ')}`);
  lines.push(`grants: ${pack.contract.grants.join(', ')}`);
  lines.push(`scope: ${pack.contract.scope}`);
  lines.push(`rules: ${pack.contract.rules.join(', ')}`);
  lines.push('jsdoc:');
  lines.push(pack.contract.jsdoc);
  lines.push(`input: ${pack.contract.input}`);
  lines.push(`output: ${pack.contract.output}`);
  for (const item of pack.contract.interfaces) {
    lines.push(`interface ${item.name}`);
    if (item.jsdoc) lines.push(item.jsdoc);
    lines.push(item.body);
  }
  lines.push('# Available use cases');
  lines.push('A route calls one of these when it does the operation; the detail of each is under # Catalog.');
  if (!pack.catalog.length) lines.push('(none)');
  const moduleName = pack.routeId.split('.')[0] ?? '';
  for (const item of pack.catalog) {
    const origin = `l1/${moduleName}/layer_2_application/usecases/${item.id}.defs.ts, written by route ${item.route}`;
    lines.push(`- ${item.id} (${origin}${item.operation ? `; ${item.operation}` : ''}): ${firstSentence(item.purpose)}`);
  }
  lines.push(...renderL4Lines(pack.actors, pack.grants, pack.rules, pack.entities));
  lines.push('# Catalog');
  if (!pack.catalog.length) lines.push('(none)');
  for (const item of pack.catalog) {
    lines.push(`## ${item.id}`);
    lines.push(`purpose: ${item.purpose}`);
    lines.push(`input: ${item.input}`);
    lines.push(`required input: ${item.required.join(', ')}`);
    if (item.operation) lines.push(`operation: ${item.operation}`);
    lines.push(`output: ${item.output}`);
    lines.push(`reads: ${item.reads}`);
    lines.push(`writes: ${item.writes}`);
    lines.push(`rules: ${item.rules.join(', ')}`);
    for (const reading of item.interpretations) lines.push(`interpretation ${reading.cause}: ${reading.reading}`);
  }
  return `${lines.join('\n')}\n`;
}

/** The L4 as the inventory reads it: access, rules and entities (fields with required, derived, min; references; capabilities; events). */
export function renderL4Lines(
  actors: readonly InventoryActor[],
  grants: readonly InventoryGrant[],
  rules: readonly InventoryRule[],
  entities: readonly InventoryEntity[],
): string[] {
  const out: string[] = [];
  out.push('# Access');
  for (const actor of actors) {
    out.push(`actor ${actor.actorId} personEntity ${actor.personEntity}`);
    out.push(actor.description);
  }
  for (const grant of grants) {
    out.push(`grant ${grant.grantId} actor ${grant.actorRef} entities ${grant.entityRefs.join(', ')} scope ${grant.scopeMode}`);
    out.push(grant.description);
    if (grant.disclosureMode) out.push(`disclosure ${grant.disclosureMode}: ${grant.disclosureDescription}`);
  }
  out.push('# Rules');
  for (const rule of rules) out.push(`${rule.ruleId}: ${rule.text}`);
  // What the platform says of the master records the module's roles are kept in, and of login, in the catalog's own words: the module reads it where a value is not the contract's to bring.
  if (entities.some(entity => entity.kind === 'role')) {
    out.push('# Platform invariants');
    for (const line of mdmPlatformCatalog.invariants) out.push(`- ${line}`);
    out.push('# identity.login');
    out.push(JSON.stringify(mdmPlatformCatalog.identity.login, null, 2));
  }
  out.push('# Entities');
  for (const entity of entities) {
    out.push(`## ${entity.entityId}`);
    out.push(`kind: ${entity.kind} class: ${entity.className}${entity.roleTag ? ` roleTag: ${entity.roleTag}` : ''}`);
    out.push(entity.description);
    out.push('capabilities:');
    for (const capability of entity.capabilities) out.push(`- ${capability.name}: ${capability.description}`);
    out.push('fields:');
    for (const field of entity.fields) {
      const flags = [field.required ? 'required' : '', field.derived ? 'derived' : '', field.min !== undefined ? `min ${field.min}` : '', field.default !== undefined ? `default ${JSON.stringify(field.default)}` : ''].filter(Boolean).join(', ');
      out.push(`- ${field.path}: ${field.type}${flags ? ` (${flags})` : ''}${field.description ? ` — ${field.description}` : ''}`);
    }
    out.push(`rules: ${entity.ruleIds.join(', ')}`);
    if (entity.references.length) out.push(`references: ${entity.references.map(item => `${item.field} -> ${item.to}${item.required ? ' (required)' : ''}`).join(', ')}`);
    out.push('events:');
    for (const event of entity.events) out.push(`- ${event.eventId} on ${event.on}: ${event.description}`);
  }
  return out;
}

/** The whole L4 of the module, in the form of the route package (the same text the catalog rounds read). */
export function renderL4Inventory(inventory: ModuleInventory): string {
  return renderL4Lines(inventory.actors, inventory.grants, inventory.rules, inventory.entities).join('\n');
}

/** One sentence of the purpose, at most 200 characters. */
function firstSentence(text: string): string {
  const flat = text.replace(/\s+/gu, ' ').trim();
  const end = /[.!?](\s|$)/u.exec(flat);
  const sentence = end ? flat.slice(0, end.index + 1) : flat;
  return sentence.length > 200 ? `${sentence.slice(0, 197)}...` : sentence;
}

function interfacesNamedBy(input: string, output: string, projections: readonly D2ContractV2Projection[]): RouteContractView['interfaces'] {
  const byName = new Map(projections.map(item => [item.name, item]));
  const wanted = new Set<string>();
  const visit = (text: string) => {
    for (const name of text.match(TYPE_NAME) ?? []) {
      if (!byName.has(name) || wanted.has(name)) continue;
      wanted.add(name);
      visit(byName.get(name)?.body ?? '');
    }
  };
  visit(`${input}\n${output}`);
  return [...wanted].map(name => {
    const item = byName.get(name);
    if (!item) return null;
    return { name, jsdoc: item.jsdoc ?? '', body: item.body };
  }).filter((item): item is { name: string; jsdoc: string; body: string } => !!item);
}
