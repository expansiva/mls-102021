/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/rebuildRecord.ts" enhancement="_blank"/>

import { readInventoryFromStor } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { endpointSignature } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';
import { routeEntityScopes } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/routeScope.js';
import { diffBase, type EndpointReport, type UnitRow as EndpointRow } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js';
import { readStageFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { DEF_FOLDERS, folderFor, type StageNumber } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import { readBodies } from '/_102021_/l2/agentDefsL1/steps/stages/newRelease.js';
import { locate, moduleFiles, readText, sha256Hex, writeText, type StagesDocument, type StageFileRecord, type StageRecord } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import type { CasesReport, UnitRow as CaseRow } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js';

const PIPELINE = 'pipeline/agentDefsL1';
const STAGES: readonly StageNumber[] = [1, 2, 3, 4, 5, 6];

interface DefOnDisk {
  /** Path under `l1/<module>/`. */
  path: string;
  stage: StageNumber;
  stem: string;
  text: string;
  body: Record<string, unknown>;
}

interface PageRoute {
  route: string;
  needs: string[];
  usecases: string[];
}

/**
 * Writes `stage3.json`, `stage4.json` and `stages.json` of a finished module from its own defs, with no model call.
 * `stages.json` is written last: while it is missing, the next command does the whole remount again.
 * A def that cannot be read stops everything before the first write.
 */
export async function rebuildStageRecord(project: number, moduleName: string): Promise<string> {
  const defs = await readDefs(project, moduleName);
  const routes = pageRoutes(moduleName, defs);
  const cases = casesReport(moduleName, defs, routes);
  const endpoints = await endpointsReport(project, moduleName, routes, cases);
  const stages = await stagesDocument(moduleName, defs, routes, cases);
  await writeJson(project, moduleName, 'stage3', endpoints);
  await writeJson(project, moduleName, 'stage4', cases);
  await writeJson(project, moduleName, 'stages', stages);
  return `The stage record of ${moduleName} was written again from its defs: ${defs.length} def(s), ${endpoints.units.length} route(s), ${cases.list?.create.length ?? 0} use case(s).`;
}

/** The defs sitting directly in a folder of `DEF_FOLDERS`. The notebook at the root of the module is in none of them. */
async function readDefs(project: number, moduleName: string): Promise<DefOnDisk[]> {
  const stageOf = new Map(DEF_FOLDERS.map(entry => [`${moduleName}/${entry.folder}`, entry.stage]));
  const defs: DefOnDisk[] = [];
  for (const file of moduleFiles(project, moduleName)) {
    const folder = String(file.folder ?? '');
    const stage = stageOf.get(folder);
    if (stage === undefined || file.extension !== '.defs.ts') continue;
    const path = `${folder.slice(moduleName.length + 1)}/${file.shortName}.defs.ts`;
    const text = await readText(file);
    const body = parseDefObject(text, `l1/${moduleName}/${path}`);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error(`l1/${moduleName}/${path} is not an object.`);
    defs.push({ path, stage, stem: String(file.shortName), text, body: body as Record<string, unknown> });
  }
  return defs.sort((a, b) => a.path.localeCompare(b.path, 'en'));
}

function pageRoutes(moduleName: string, defs: readonly DefOnDisk[]): PageRoute[] {
  const folder = `${folderFor('httpController').folder}/`;
  const routes: PageRoute[] = [];
  for (const def of defs) {
    if (!def.path.startsWith(folder)) continue;
    const where = `l1/${moduleName}/${def.path}`;
    if (!Array.isArray(def.body.routes)) throw new Error(`${where} has no routes list.`);
    for (const item of def.body.routes) {
      const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
      if (typeof row.route !== 'string' || !isStringList(row.needs) || !isStringList(row.usecases)) {
        throw new Error(`${where} has a route without route, needs and usecases.`);
      }
      routes.push({ route: row.route, needs: row.needs, usecases: row.usecases });
    }
  }
  return routes.sort((a, b) => a.route.localeCompare(b.route, 'en'));
}

/** The accepted list: one item per use case def, and the candidates each page def records for its routes. */
function casesReport(moduleName: string, defs: readonly DefOnDisk[], routes: readonly PageRoute[]): CasesReport {
  const folder = `${folderFor('usecase').folder}/`;
  const cases = defs.filter(def => def.path.startsWith(folder)).map(def => {
    const { artifactType, name, description, notGenerated } = def.body;
    if (artifactType !== 'l1Usecase' || name !== def.stem || typeof description !== 'string') {
      throw new Error(`l1/${moduleName}/${def.path} is not the use case def of ${def.stem}.`);
    }
    return { name: def.stem, description, notGenerated: notGenerated === true };
  });
  const row = (name: string, gate: CaseRow['gate']): CaseRow => ({ name, model: '', cost: 0, calls: 0, ms: 0, gate, errors: [], attempts: [] });
  return {
    generatedBy: 'agentDefsL1',
    stage: 'cases',
    module: moduleName,
    units: [row('list', 'accepted'), ...cases.map(item => row(item.name, item.notGenerated ? 'notGenerated' : 'accepted'))],
    list: {
      create: cases.map(item => ({ name: item.name, description: item.description })),
      candidates: routes.map(item => ({ route: item.route, usecases: [...item.usecases] })),
    },
    notGenerated: cases.filter(item => item.notGenerated).map(item => ({ name: item.name, reason: 'the def declares notGenerated' })),
    cost: 0,
    calls: 0,
    notes: [],
    task: '',
    taskCalls: 0,
    taskCost: 0,
    queue: [],
  };
}

/**
 * One accepted row per route with prose. Its signature is of the L4 the prose was written from: with an `l4diff.json`,
 * the copy of the release it starts from; without one, the L4 of now. A route the plan of that L4 does not have gets no row.
 */
async function endpointsReport(project: number, moduleName: string, routes: readonly PageRoute[], cases: CasesReport): Promise<EndpointReport> {
  const inventory = await signatureInventory(project, moduleName);
  const stageFiles = await readStageFiles(project, moduleName);
  const plan = buildEndpointRequests(
    inventory,
    stageFiles.filter(file => file.path.includes('/layer_3_domain/')),
    stageFiles.filter(file => file.path.includes('/layer_2_application/ports/')),
  );
  const scopes = routeEntityScopes(plan.routes, inventory, cases.list?.candidates ?? [], await readBodies(project, moduleName));
  const written = new Set(routes.filter(item => item.needs.length > 0).map(item => item.route));
  const units: EndpointRow[] = [];
  for (const route of plan.routes) {
    if (!written.has(route.routeId)) continue;
    const scope = scopes.get(route.routeId);
    units.push({
      name: route.routeId,
      model: '',
      cost: 0,
      calls: 0,
      ms: 0,
      gate: 'accepted',
      errors: [],
      attempts: [],
      signature: await endpointSignature(route, inventory),
      ...(scope ? { scopeSignature: await endpointSignature(route, inventory, undefined, scope) } : {}),
    });
  }
  return { generatedBy: 'agentDefsL1', stage: 'endpoints', module: moduleName, units, cost: 0, calls: 0, notes: [], task: '', taskCalls: 0, taskCost: 0, queue: [] };
}

async function signatureInventory(project: number, moduleName: string): ReturnType<typeof readInventoryFromStor> {
  const diff = mls.stor.files[mls.stor.getKeyToFile({ project, level: 4, folder: `${moduleName}/pool/l1/web`, shortName: 'l4diff', extension: '.json' })];
  if (!diff || diff.status === 'deleted') return readInventoryFromStor(project, moduleName);
  const before = await diffBase(project, moduleName)();
  if (!before) throw new Error(`${moduleName}/pool/l1/web/l4diff.json is there, but the L4 of the release it starts from cannot be read. The stage record was not written.`);
  return before;
}

async function stagesDocument(moduleName: string, defs: readonly DefOnDisk[], routes: readonly PageRoute[], cases: CasesReport): Promise<StagesDocument> {
  const finishedAt = new Date().toISOString();
  const units = new Map<StageNumber, string[]>([
    [3, routes.filter(item => item.needs.length > 0).map(item => item.route)],
    [4, ['list', ...(cases.list?.create ?? []).map(item => item.name)]],
  ]);
  const stages: StageRecord[] = [];
  for (const n of STAGES) {
    const files: StageFileRecord[] = [];
    for (const def of defs) if (def.stage === n) files.push({ path: def.path, sha256: await sha256Hex(def.text) });
    const done = units.get(n);
    stages.push({ n, files, finishedAt, ...(done ? { unitsDone: done, complete: true } : {}) });
  }
  return { module: moduleName, stages };
}

async function writeJson(project: number, moduleName: string, name: 'stages' | 'stage3' | 'stage4', value: StagesDocument | EndpointReport | CasesReport): Promise<void> {
  await writeText(locate(project, moduleName, `${PIPELINE}/${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}
