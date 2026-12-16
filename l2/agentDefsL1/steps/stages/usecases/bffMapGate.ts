/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bffMapGate.ts" enhancement="_blank"/>

import { bareScopeId, type BffMap, type UsecaseCatalog } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

/** Tool the model calls once per module. Read by stage 3 (the map step). */
export const WRITE_BFF_MAP = 'writeBffMap';

const nameList = { type: 'array', items: { type: 'string' } } as const;

/** Strict tool parameters. Every property is required. An empty list is `[]`. Read by stage 3. */
export const WRITE_BFF_MAP_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['routes', 'rules', 'scopes'],
  properties: {
    routes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['routeId', 'usecases'],
        properties: {
          routeId: { type: 'string' },
          usecases: nameList,
        },
      },
    },
    rules: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ruleId', 'usecases'],
        properties: {
          ruleId: { type: 'string' },
          usecases: nameList,
        },
      },
    },
    scopes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['grantId', 'calledBy'],
        properties: {
          grantId: { type: 'string' },
          calledBy: nameList,
        },
      },
    },
  },
} as const;

/** What to fix, plus notes that do not refuse. Empty `errors` means the map is accepted. */
export interface BffMapCheck {
  errors: string[];
  notes: string[];
}

/** Refuses a map the catalog cannot accept. A catalog rule with no use case is a note. Read by stage 3. */
export function checkBffMap(catalog: UsecaseCatalog, answer: BffMap): BffMapCheck {
  const errors: string[] = [];
  const business = new Set([
    ...catalog.journeys.map(item => item.name),
    ...catalog.capacities.map(item => item.name),
  ]);
  const scopes = new Set(catalog.scopes.map(item => item.grantId));
  const rules = new Set(catalog.rules.map(item => item.ruleId));
  const known = new Set([...business, ...scopes, ...rules]);
  const routeById = new Map(catalog.routes.map(route => [route.routeId, route]));
  const preByRoute = new Map(catalog.preMap.map(row => [row.routeId, row.usecase]));

  const seenRoutes = new Set<string>();
  const onMap = new Set<string>();
  for (const row of answer.routes) {
    if (seenRoutes.has(row.routeId)) {
      errors.push(`route ${row.routeId} is listed twice`);
      continue;
    }
    seenRoutes.add(row.routeId);
    if (!routeById.has(row.routeId)) {
      errors.push(`route ${row.routeId} is not in the catalog`);
      continue;
    }
    if (row.usecases.length === 0) errors.push(`route ${row.routeId} calls no use case`);
    for (const name of row.usecases) {
      if (!business.has(name)) {
        errors.push(known.has(name)
          ? `use case ${name} is not a business use case in the catalog`
          : `use case ${name} is not in the catalog`);
        continue;
      }
      onMap.add(name);
    }
  }
  for (const route of catalog.routes) {
    if (!seenRoutes.has(route.routeId)) errors.push(`route ${route.routeId} is missing`);
  }

  const callersOf = new Map<string, string[]>();
  for (const row of answer.scopes) {
    const grantId = bareScopeId(row.grantId);
    if (!scopes.has(grantId)) {
      errors.push(`scope ${row.grantId} is not in the catalog`);
      continue;
    }
    callersOf.set(grantId, row.calledBy);
    for (const name of row.calledBy) {
      if (!onMap.has(name)) errors.push(`scope ${grantId} is called by ${name}, who is not in the map`);
    }
  }

  const applies = new Map<string, Set<string>>();
  const seenRules = new Set<string>();
  for (const row of answer.rules) {
    if (seenRules.has(row.ruleId)) {
      errors.push(`rule ${row.ruleId} is listed twice`);
      continue;
    }
    seenRules.add(row.ruleId);
    if (!rules.has(row.ruleId)) {
      errors.push(`rule ${row.ruleId} is not in the catalog`);
      continue;
    }
    const names = new Set<string>();
    for (const token of row.usecases) {
      const scoped = token.startsWith('scope:');
      const name = scoped ? bareScopeId(token) : token;
      const isScope = scoped ? scopes.has(name) : !business.has(name) && scopes.has(name);
      const isBusiness = !scoped && business.has(name);
      if (!isScope && !isBusiness) {
        errors.push(`rule ${row.ruleId} use case ${token} is not in the catalog`);
        continue;
      }
      if (isBusiness && !onMap.has(name)) {
        errors.push(`rule ${row.ruleId} is applied by ${name}, who is not in the map`);
      }
      names.add(name);
    }
    applies.set(row.ruleId, names);
  }

  for (const row of answer.routes) {
    const route = routeById.get(row.routeId);
    if (!route) continue;
    const listed = [...new Set(row.usecases.filter(name => business.has(name)))];
    const pre = preByRoute.get(row.routeId);
    if (pre && !listed.includes(pre)) errors.push(`route ${row.routeId} pre-map use case ${pre} was changed`);
    const writers = listed.filter(name => writes(catalog, name));
    if (route.kind === 'cmd' && writers.length !== 1) {
      errors.push(`route ${row.routeId} is cmd and calls ${writers.length} write use cases`);
    }
    if (route.kind === 'qry') {
      for (const name of writers) errors.push(`route ${row.routeId} is qry and calls write use case ${name}`);
    }
    const reached = new Set<string>();
    for (const name of listed) {
      for (const [ruleId, names] of applies) {
        if (names.has(name)) reached.add(ruleId);
      }
      for (const [grantId, callers] of callersOf) {
        if (!callers.includes(name)) continue;
        for (const [ruleId, names] of applies) {
          if (names.has(grantId)) reached.add(ruleId);
        }
      }
    }
    for (const ruleId of route.rules) {
      if (!rules.has(ruleId)) continue;
      if (reached.has(ruleId)) continue;
      const custom = route.access.grants.filter(grantId => scopes.has(grantId));
      const hint = custom.length ? `; the route has custom grants: ${custom.map(grantId => `scope:${grantId}`).join(', ')}` : '';
      errors.push(`route ${row.routeId} rule ${ruleId} is not applied by a called use case${hint}`);
    }
    if (route.access.scope === 'custom') {
      const customGrants = route.access.grants.filter(grantId => scopes.has(grantId));
      const called = customGrants.some(grantId => listed.some(name => (callersOf.get(grantId) ?? []).includes(name)));
      if (!called) errors.push(`route ${row.routeId} has scope custom and its use cases call none of its custom grants`);
    }
  }

  const notes: string[] = [];
  for (const rule of catalog.rules) {
    const names = applies.get(rule.ruleId);
    if (!names || names.size === 0) notes.push(`rule ${rule.ruleId} has no use case`);
  }
  return { errors, notes };
}

function writes(catalog: UsecaseCatalog, name: string): boolean {
  const journey = catalog.journeys.find(item => item.name === name);
  if (journey) return journey.kind === 'act' && journey.effect !== '';
  const capacity = catalog.capacities.find(item => item.name === name);
  return capacity?.writes === true;
}
