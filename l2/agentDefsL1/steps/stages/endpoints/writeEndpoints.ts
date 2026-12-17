/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.ts" enhancement="_blank"/>

import { endpointFile, renderEndpoint } from '/_102021_/l2/agentDefsL1/steps/fase3/needs.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import type { StageWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { L1EndpointDef, L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import type { EndpointPlan, EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';

/** One controller def per page, plus the module authority map (one entry per grant of the module). No model call. */
export function writeEndpointFiles(
  moduleName: string,
  plan: EndpointPlan,
  grants: ReadonlyArray<{ grantId: string; actorRef: string }>,
  stage1: readonly StageUsecaseSourceFile[],
  stage2: readonly StageUsecaseSourceFile[],
): StageWrittenFile[] {
  const project = projectOf([...stage1, ...stage2]);
  const files: StageWrittenFile[] = [];
  for (const [pageId, routes] of pagesOf(plan)) {
    const relative = `layer_1_external/http_controllers/${pageId}.defs.ts`;
    const contract = `_${project}_/l2/${moduleName}/web/contracts/${pageId}.defs.ts`;
    const file = endpointFile(pageId, contract, routes.map(route => routeDef(route)));
    files.push({ path: relative, content: withHeader(project, moduleName, relative, renderEndpoint(file)) });
  }
  files.push(authorityMapFile(project, moduleName, sortedGrants(grants)));
  return files;
}

function routeDef(route: EndpointRoutePlan): L1EndpointDef {
  return {
    route: route.routeId,
    kind: route.kind,
    status: 'needs',
    actors: [...route.actors],
    needs: route.requests.map(need => orderedNeed(need)),
    calls: [],
    authority: [],
    gaps: [],
  };
}

/**
 * The fase-3 validator requires a non-empty `purpose`. The model writes it in the next step.
 * Until then the code keeps the request id, which is not a sentence.
 */
function orderedNeed(need: L1Need): L1Need {
  const copy: L1Need = { ...need, purpose: need.purpose.trim() ? need.purpose : need.needId, params: need.params.map(param => ({ ...param })), wants: [...need.wants], rules: [...need.rules], interpretations: need.interpretations.map(item => ({ ...item })) };
  if (need.refusals) copy.refusals = { ...need.refusals };
  if (need.mustCall) copy.mustCall = [...need.mustCall];
  if (need.candidateRules) copy.candidateRules = [...need.candidateRules];
  if (need.paging) copy.paging = { ...need.paging, leaves: [...need.paging.leaves] };
  return sortKeys(copy) as L1Need;
}

function pagesOf(plan: EndpointPlan): Map<string, EndpointRoutePlan[]> {
  const pages = new Map<string, EndpointRoutePlan[]>();
  for (const route of plan.routes) {
    const list = pages.get(route.pageId) ?? [];
    list.push(route);
    pages.set(route.pageId, list);
  }
  return pages;
}

function authorityMapFile(project: number, moduleName: string, entries: readonly { grantId: string; actorRef: string }[]): StageWrittenFile {
  const relative = 'layer_1_external/auth/authorityMap.defs.ts';
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'authorityMap',
    artifactId: 'authorityMap',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      mapId: 'authorityMap',
      entries: entries.map(entry => ({ grantId: entry.grantId, actorRef: entry.actorRef })),
    },
  };
  const rendered = renderDefinition(definition, `_${project}_/l1/${moduleName}/${relative}`);
  if ('issues' in rendered) throw new Error(`authorityMap is not valid: ${rendered.issues.join('; ')}`);
  return { path: relative, content: rendered.source };
}

function sortedGrants(grants: ReadonlyArray<{ grantId: string; actorRef: string }>): Array<{ grantId: string; actorRef: string }> {
  return grants
    .map(grant => ({ grantId: grant.grantId, actorRef: grant.actorRef }))
    .sort((a, b) => a.grantId.localeCompare(b.grantId, 'en') || a.actorRef.localeCompare(b.actorRef, 'en'));
}

function projectOf(files: readonly StageUsecaseSourceFile[]): number {
  for (const file of files) {
    const match = /fileReference="_(\d+)_/u.exec(file.text);
    if (match?.[1]) return Number(match[1]);
  }
  throw new Error('writeEndpointFiles: the stage files have no project id');
}

function withHeader(project: number, moduleName: string, relative: string, body: string): string {
  return `/// <mls fileReference="_${project}_/l1/${moduleName}/${relative}" enhancement="_blank"/>\n\n${body}`;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== 'object') return value;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort((a, b) => a.localeCompare(b, 'en'))) {
    sorted[key] = sortKeys((value as Record<string, unknown>)[key]);
  }
  return sorted;
}
