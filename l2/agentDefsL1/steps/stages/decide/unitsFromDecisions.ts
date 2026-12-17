/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.ts" enhancement="_blank"/>

import type { EndpointRequest4 } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import {
  baseDependencies,
  bareScopeId,
  dependencyList,
  eventsForRouteWrites,
  renderMappedPackage,
  scopeAudience,
  scopeContract,
  scopeUnitKey,
  type CatalogGrant,
  type CatalogRoute,
  type CatalogRule,
  type CatalogScope,
  type MappedUsecaseUnit,
  type PackageRequest,
  type StageFacts,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

/** One accepted decision. `usecase` is the business name for `new`, `reuse` and `extend`. */
export interface KeptDecision {
  key: string;
  kind: string;
  usecase: string;
  calls: readonly string[];
  reason: string;
  /** Rules this request's must-call scope implements. They leave the business use case. */
  scopeRules?: readonly string[];
}

/** What the decision units need from the catalog. Built with no model call. */
export interface DecisionCatalogFacts {
  moduleName: string;
  facts: StageFacts;
  grants: readonly CatalogGrant[];
  routes: readonly CatalogRoute[];
  rules: readonly CatalogRule[];
  scopes: readonly CatalogScope[];
  /** Rule ids a derived def of the module lists. A request that names one gets a rule internal even when it is the only caller. */
  derivedRuleIds: readonly string[];
}

interface BusinessGroup {
  name: string;
  keys: string[];
  reasons: string[];
  calls: string[];
  requests: EndpointRequest4[];
}

/** Units from the accepted decisions. Scopes, then rules (alphabetical), then business. No model call. */
export function unitsFromDecisions(
  catalogFacts: DecisionCatalogFacts,
  requests: readonly EndpointRequest4[],
  decisions: readonly KeptDecision[],
): MappedUsecaseUnit[] {
  const requestByKey = new Map(requests.map(item => [item.key, item]));
  const groups = new Map<string, BusinessGroup>();
  for (const row of decisions) {
    if (row.kind !== 'new' && row.kind !== 'reuse' && row.kind !== 'extend') continue;
    const name = row.usecase.trim();
    const request = requestByKey.get(row.key);
    if (!name || !request) continue;
    const group = groups.get(name) ?? { name, keys: [], reasons: [], calls: [], requests: [] };
    if (!group.keys.includes(request.key)) group.keys.push(request.key);
    if (row.reason && !group.reasons.includes(row.reason)) group.reasons.push(row.reason);
    for (const call of row.calls) if (!group.calls.includes(call)) group.calls.push(call);
    group.requests.push(request);
    groups.set(name, group);
  }
  const business = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const ruleById = new Map(catalogFacts.rules.map(rule => [rule.ruleId, rule]));
  const scopeById = new Map(catalogFacts.scopes.map(scope => [scope.grantId, scope]));
  const grantById = new Map(catalogFacts.grants.map(grant => [grant.grantId, grant]));
  const routeById = new Map(catalogFacts.routes.map(route => [route.routeId, route]));
  const derived = new Set(catalogFacts.derivedRuleIds);
  const scopeRuleIds = new Set<string>();
  const appliesByScope = new Map<string, Set<string>>();
  for (const row of decisions) {
    const request = requestByKey.get(row.key);
    if (!request) continue;
    for (const ruleId of row.scopeRules ?? []) {
      if (!request.rules.includes(ruleId) || !ruleById.has(ruleId)) continue;
      scopeRuleIds.add(ruleId);
      for (const call of row.calls) {
        const grantId = bareScopeId(call);
        if (!scopeById.has(grantId)) continue;
        const applied = appliesByScope.get(grantId) ?? new Set<string>();
        applied.add(ruleId);
        appliesByScope.set(grantId, applied);
      }
    }
  }

  const users = new Map<string, Set<string>>();
  for (const group of business) {
    for (const request of group.requests) {
      for (const ruleId of request.rules) {
        if (!ruleById.has(ruleId) || scopeRuleIds.has(ruleId)) continue;
        const names = users.get(ruleId) ?? new Set<string>();
        names.add(group.name);
        users.set(ruleId, names);
      }
    }
  }
  const internalRules = new Set<string>();
  for (const [ruleId, names] of users) {
    if (scopeRuleIds.has(ruleId)) continue;
    if (names.size >= 2 || derived.has(ruleId)) internalRules.add(ruleId);
  }
  for (const group of business) {
    for (const call of group.calls) {
      const id = bareScopeId(call);
      if (!scopeById.has(id) && ruleById.has(id) && !scopeRuleIds.has(id) && !scopeRuleIds.has(call)) internalRules.add(id);
    }
  }

  const scopeCallers = new Map<string, string[]>();
  for (const group of business) {
    for (const call of group.calls) {
      const grantId = bareScopeId(call);
      if (!scopeById.has(grantId)) continue;
      const callers = scopeCallers.get(grantId) ?? [];
      if (!callers.includes(group.name)) callers.push(group.name);
      scopeCallers.set(grantId, callers);
    }
  }

  const sortIds = (ids: Iterable<string>) => [...ids].sort((a, b) => a.localeCompare(b, 'en'));
  const routesOf = (names: readonly string[]): string[] => {
    const ids: string[] = [];
    for (const name of names) {
      const group = groups.get(name);
      if (!group) continue;
      for (const request of group.requests) {
        if (request.routeId && !ids.includes(request.routeId)) ids.push(request.routeId);
      }
    }
    return ids;
  };
  const keysOf = (names: readonly string[]): string[] => {
    const keys: string[] = [];
    for (const name of names) {
      for (const key of groups.get(name)?.keys ?? []) if (!keys.includes(key)) keys.push(key);
    }
    return keys;
  };
  const requestsOf = (names: readonly string[]): EndpointRequest4[] => {
    const out: EndpointRequest4[] = [];
    const seen = new Set<string>();
    for (const name of names) {
      for (const request of groups.get(name)?.requests ?? []) {
        if (seen.has(request.key)) continue;
        seen.add(request.key);
        out.push(request);
      }
    }
    return out;
  };
  const base = baseDependencies(catalogFacts.moduleName, catalogFacts.facts);
  const units: MappedUsecaseUnit[] = [];

  for (const grantId of sortIds(scopeCallers.keys())) {
    const scope = scopeById.get(grantId);
    const callers = scopeCallers.get(grantId) ?? [];
    const routeIds = routesOf(callers);
    const audience = scopeAudience(grantId, routeIds, routeById, grantById);
    const key = scopeUnitKey(grantId);
    const served = keysOf(callers);
    const entity = scope?.entity ?? '';
    units.push({
      name: key,
      artifactType: 'l1ScopeUsecase',
      grant: grantId,
      entity,
      appliesTo: audience.appliesTo,
      passThroughFor: audience.passThroughFor,
      rules: { applies: sortIds(appliesByScope.get(grantId) ?? []), calls: [] },
      scopes: [],
      events: [],
      routes: routeIds,
      serves: served,
      dependencies: dependencyList(base, [], []),
      package: renderMappedPackage({
        facts: catalogFacts.facts,
        entity,
        header: [
          `scope ${key}`,
          `grant: ${grantId}`,
          `title: ${scope?.title ?? ''}`,
          `description: ${scope?.description ?? ''}`,
          `entityRefs: ${(scope?.entityRefs ?? []).join(', ')}`,
          `scopeDescription: ${scope?.scopeDescription ?? ''}`,
          `entity: ${entity}`,
          `appliesTo: ${audience.appliesTo.join(', ')}`,
          `passThroughFor: ${audience.passThroughFor.join(', ')}`,
          'An actor in appliesTo receives the filter. An actor in passThroughFor receives visible = records.',
        ],
        routeIds,
        routeById,
        applies: sortIds(appliesByScope.get(grantId) ?? []).map(ruleId => ({ ruleId, sentence: ruleById.get(ruleId)?.sentence ?? '' })),
        called: [],
        requests: requestsOf(callers).map(request => requestPack(onlyRules(request, appliesByScope.get(grantId) ?? new Set<string>()), ruleById)),
      }),
    });
  }

  for (const ruleId of sortIds(internalRules)) {
    const callers = business.filter(group => usesRule(group, ruleId, internalRules)).map(group => group.name);
    const routeIds = routesOf(callers);
    const served = keysOf(callers);
    const entity = ruleById.get(ruleId)?.entity ?? '';
    units.push({
      name: ruleId,
      artifactType: 'l1RuleUsecase',
      entity,
      rules: { applies: [ruleId], calls: [] },
      scopes: [],
      events: [],
      routes: routeIds,
      serves: served,
      dependencies: base,
      package: renderMappedPackage({
        facts: catalogFacts.facts,
        entity,
        header: [`rule ${ruleId}`, `entity: ${entity}`],
        routeIds,
        routeById,
        applies: [{ ruleId, sentence: ruleById.get(ruleId)?.sentence ?? '' }],
        called: [],
        requests: requestsOf(callers).map(request => requestPack(onlyRules(request, new Set([ruleId])), ruleById)),
      }),
    });
  }

  for (const group of business) {
    const citedRules = new Set<string>();
    for (const request of group.requests) {
      for (const ruleId of request.rules) if (ruleById.has(ruleId) && !scopeRuleIds.has(ruleId)) citedRules.add(ruleId);
    }
    for (const call of group.calls) {
      const id = bareScopeId(call);
      if (ruleById.has(id) && !scopeRuleIds.has(id) && !scopeRuleIds.has(call)) citedRules.add(id);
    }
    const applies = sortIds([...citedRules].filter(ruleId => !internalRules.has(ruleId)));
    const calls = sortIds([...citedRules].filter(ruleId => internalRules.has(ruleId)));
    const scopes = sortIds(group.calls.map(call => bareScopeId(call)).filter(grantId => scopeById.has(grantId)).map(grantId => scopeUnitKey(grantId)));
    const routeIds = routesOf([group.name]);
    const entity = mainEntity(group.requests);
    const serveRoutes: Record<string, string> = {};
    for (const request of group.requests) serveRoutes[request.key] = request.routeId;
    const writeOns = group.requests
      .filter(request => request.slice === 'write')
      .map(request => routeById.get(request.routeId)?.writes ?? '');
    units.push({
      name: group.name,
      artifactType: 'l1Usecase',
      entity,
      rules: { applies, calls },
      scopes,
      events: eventsForRouteWrites(writeOns, catalogFacts.facts),
      routes: routeIds,
      serves: [...group.keys],
      serveRoutes,
      dependencies: dependencyList(base, calls, scopes),
      package: renderMappedPackage({
        facts: catalogFacts.facts,
        entity,
        header: [
          `usecase ${group.name}`,
          `reason: ${group.reasons.join(' | ')}`,
          `entity: ${entity}`,
          `serves: ${group.keys.join(', ')}`,
        ],
        routeIds: [],
        routeById,
        applies: [],
        called: [
          ...calls.map(name => ({
            name,
            artifactType: 'l1RuleUsecase' as const,
            sentence: ruleById.get(name)?.sentence ?? '',
          })),
          ...scopes.map(name => {
            const scope = scopeById.get(bareScopeId(name));
            const contract = scopeContract(scope?.entity ?? '');
            return {
              name,
              artifactType: 'l1ScopeUsecase' as const,
              sentence: scope?.sentence ?? '',
              input: JSON.stringify(contract.input),
              output: JSON.stringify(contract.output),
            };
          }),
        ],
        requests: group.requests.map(request => requestPack(request, ruleById)),
      }),
    });
  }
  return units;
}

function usesRule(group: BusinessGroup, ruleId: string, internalRules: ReadonlySet<string>): boolean {
  if (!internalRules.has(ruleId)) return false;
  if (group.requests.some(request => request.rules.includes(ruleId))) return true;
  return group.calls.some(call => bareScopeId(call) === ruleId);
}

function mainEntity(requests: readonly EndpointRequest4[]): string {
  const counts = new Map<string, number>();
  for (const request of requests) {
    if (!request.entity) continue;
    counts.set(request.entity, (counts.get(request.entity) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'));
  return ranked[0]?.[0] ?? '';
}

/** An internal use case applies its own rules only. The other rules of the same requests belong to their own use cases, so its package does not list them. */
function onlyRules(request: EndpointRequest4, keep: ReadonlySet<string>): EndpointRequest4 {
  return {
    ...request,
    rules: request.rules.filter(ruleId => keep.has(ruleId)),
    candidateRules: (request.candidateRules ?? []).filter(ruleId => keep.has(ruleId)),
    computed: request.computed.filter(item => item.rules.length === 0 || item.rules.some(ruleId => keep.has(ruleId))),
  };
}

function requestPack(request: EndpointRequest4, ruleById: ReadonlyMap<string, CatalogRule>): PackageRequest {
  return {
    key: request.key,
    entity: request.entity,
    slice: request.slice,
    purpose: request.purpose,
    params: request.params.map(param => ({
      name: param.name,
      dest: param.dest,
      path: param.path,
      fields: param.fields,
      how: param.how,
    })),
    wants: request.wants,
    rules: request.rules.map(ruleId => ({ ruleId, sentence: ruleById.get(ruleId)?.sentence ?? '' })),
    computed: request.computed.map(item => ({ leaf: item.leaf, rules: item.rules, from: item.from, how: item.how })),
    interpretations: request.interpretations.map(item => ({ reading: item.reading, basedOn: item.basedOn })),
    gaps: request.gaps.map(item => ({ what: item.what, basedOn: item.basedOn })),
    mustCall: request.mustCall,
  };
}




/** What the gate of a business body expects to see applied: the rules of the served requests minus the scope rules, which the scope applies. */
export function withoutScopeRules<T extends { key: string; rules: readonly string[]; computedRules?: readonly string[] }>(
  served: readonly T[],
  decisions: readonly { key: string; scopeRules?: readonly string[] }[],
): T[] {
  const byKey = new Map(decisions.map(row => [row.key, new Set(row.scopeRules ?? [])]));
  return served.map(item => {
    const moved = byKey.get(item.key);
    if (!moved || moved.size === 0) return { ...item };
    return {
      ...item,
      rules: item.rules.filter(ruleId => !moved.has(ruleId)),
      computedRules: (item.computedRules ?? []).filter(ruleId => !moved.has(ruleId)),
    };
  });
}
