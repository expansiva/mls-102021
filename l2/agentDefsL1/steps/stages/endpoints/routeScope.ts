/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/routeScope.ts" enhancement="_blank"/>

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';

/** Entities a rule belongs to: the ones the inventory lists for it, plus the ones that carry its id. */
export function entitiesOfRule(inventory: ModuleInventory, ruleId: string): string[] {
  const found = new Set<string>(inventory.rules.find(rule => rule.ruleId === ruleId)?.entities ?? []);
  for (const entity of inventory.entities) {
    if (entity.ruleIds.includes(ruleId)) found.add(entity.entityId);
  }
  return [...found];
}

/** One route and the use cases the accepted stage 4 list gives it. */
export interface RouteCandidates {
  route?: string;
  usecases?: readonly string[];
}

function records(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item));
}

/** Entities one use case body reaches: the ports it reads or writes (`<Entity>Port`) and the owners of its rules. */
function entitiesOfBody(body: Record<string, unknown>, inventory: ModuleInventory): string[] {
  const ids = new Set(inventory.entities.map(entity => entity.entityId));
  const found = new Set<string>();
  for (const row of [...records(body.reads), ...records(body.writes)]) {
    const match = typeof row.port === 'string' ? /^(.+)Port$/u.exec(row.port) : null;
    if (match?.[1] && ids.has(match[1])) found.add(match[1]);
  }
  for (const row of records(body.rules)) {
    if (typeof row.rule === 'string') for (const entity of entitiesOfRule(inventory, row.rule)) found.add(entity);
  }
  return [...found];
}

/**
 * Entities each route uses, from the use cases the accepted stage 4 list gives it.
 * A route with no candidates entry, or with a candidate whose body is not on disk, has no scope: it keeps every entity.
 */
export function routeEntityScopes(
  routes: readonly EndpointRoutePlan[],
  inventory: ModuleInventory,
  candidates: readonly RouteCandidates[],
  bodies: ReadonlyMap<string, Record<string, unknown>>,
): Map<string, string[]> {
  const scopes = new Map<string, string[]>();
  for (const route of routes) {
    const entry = candidates.find(item => item.route === route.routeId);
    if (!entry || !Array.isArray(entry.usecases)) continue;
    const found = new Set<string>();
    let known = true;
    for (const name of entry.usecases) {
      const body = bodies.get(name);
      if (!body) { known = false; break; }
      for (const entity of entitiesOfBody(body, inventory)) found.add(entity);
    }
    if (known) scopes.set(route.routeId, [...found].sort((a, b) => a.localeCompare(b, 'en')));
  }
  return scopes;
}
