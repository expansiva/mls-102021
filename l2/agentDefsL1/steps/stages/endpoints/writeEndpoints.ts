/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.ts" enhancement="_blank"/>

import type { EndpointAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import type { StageWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { L1_DEFS_SCHEMA_VERSION, type L1EndpointProse } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { validateL1Endpoint } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import type { EndpointPlan, EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';

/** One controller def per page, plus the module authority map (one entry per grant of the module). No model call. */
export function writeEndpointFiles(
  moduleName: string,
  plan: EndpointPlan,
  grants: ReadonlyArray<{ grantId: string; actorRef: string }>,
  stage1: readonly StageUsecaseSourceFile[],
  stage2: readonly StageUsecaseSourceFile[],
  answers: ReadonlyMap<string, EndpointAnswer>,
): StageWrittenFile[] {
  const project = projectOf([...stage1, ...stage2]);
  const files: StageWrittenFile[] = [];
  for (const [pageId, routes] of pagesOf(plan)) {
    const relative = `layer_1_external/http_controllers/${pageId}.defs.ts`;
    const contract = `_${project}_/l2/${moduleName}/web/contracts/${pageId}.defs.ts`;
    // A route with no accepted answer yet is left out: the file never carries an empty `needs`. A page with no answered route is not written.
    const written = routes.flatMap(route => {
      const answer = answers.get(route.routeId);
      return answer ? [routeDef(route, contract, answer)] : [];
    });
    if (written.length === 0) continue;
    const file = proseFile(pageId, contract, written);
    files.push({ path: relative, content: withHeader(project, moduleName, relative, renderProse(file)) });
  }
  files.push(authorityMapFile(project, moduleName, sortedGrants(grants)));
  return files;
}

function routeDef(route: EndpointRoutePlan, contract: string, answer: EndpointAnswer): L1EndpointProse {
  if (answer.needs.length === 0) throw new Error(`writeEndpointFiles: route ${route.routeId} has an answer without needs`);
  return {
    route: route.routeId,
    function: route.routeId.replaceAll('.', '_'),
    contract,
    needs: [...answer.needs],
    usecases: [],
  };
}

function proseFile(page: string, contract: string, routes: L1EndpointProse[]) {
  const file = {
    artifactType: 'l1Endpoint' as const,
    schemaVersion: L1_DEFS_SCHEMA_VERSION,
    generatedBy: 'agentDefsL1' as const,
    page,
    contract,
    routes,
  };
  const errors = validateL1Endpoint(file);
  if (errors.length) throw new Error(`l1Endpoint is not valid: ${errors.join('; ')}`);
  return file;
}

export function renderProse(file: { routes: L1EndpointProse[] }): string {
  return `export const definition = ${JSON.stringify(file, null, 2)} as const;\n`;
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

export function withHeader(project: number, moduleName: string, relative: string, body: string): string {
  return `/// <mls fileReference="_${project}_/l1/${moduleName}/${relative}" enhancement="_blank"/>\n\n${body}`;
}


