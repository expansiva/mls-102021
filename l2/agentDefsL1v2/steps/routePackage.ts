/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/routePackage.ts" enhancement="_blank"/>

import type { D2ContractV2Projection } from '/_102020_/l2/helpers/contractV2/types.js';
import {
  findRoute,
  type InventoryActor,
  type InventoryEntity,
  type InventoryGrant,
  type InventoryRule,
  type ModuleInventory,
} from '/_102021_/l2/agentDefsL1v2/steps/inventory.js';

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
  lines.push('# Access');
  for (const actor of pack.actors) {
    lines.push(`actor ${actor.actorId} personEntity ${actor.personEntity}`);
    lines.push(actor.description);
  }
  for (const grant of pack.grants) {
    lines.push(`grant ${grant.grantId} actor ${grant.actorRef} entities ${grant.entityRefs.join(', ')} scope ${grant.scopeMode}`);
    lines.push(grant.description);
  }
  lines.push('# Rules');
  for (const rule of pack.rules) lines.push(`${rule.ruleId}: ${rule.text}`);
  lines.push('# Entities');
  for (const entity of pack.entities) {
    lines.push(`## ${entity.entityId}`);
    lines.push(`kind: ${entity.kind} class: ${entity.className}`);
    lines.push(entity.description);
    lines.push('capabilities:');
    for (const capability of entity.capabilities) lines.push(`- ${capability.name}: ${capability.description}`);
    lines.push('fields:');
    for (const field of entity.fields) {
      const flags = [field.required ? 'required' : '', field.derived ? 'derived' : '', field.min !== undefined ? `min ${field.min}` : ''].filter(Boolean).join(', ');
      lines.push(`- ${field.path}: ${field.type}${flags ? ` (${flags})` : ''}${field.description ? ` — ${field.description}` : ''}`);
    }
    lines.push(`rules: ${entity.ruleIds.join(', ')}`);
    if (entity.references.length) lines.push(`references: ${entity.references.map(item => `${item.field} -> ${item.to}${item.required ? ' (required)' : ''}`).join(', ')}`);
    lines.push('events:');
    for (const event of entity.events) lines.push(`- ${event.eventId} on ${event.on}: ${event.description}`);
  }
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
