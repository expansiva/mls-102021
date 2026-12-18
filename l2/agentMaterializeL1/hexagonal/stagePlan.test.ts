/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/stagePlan.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { planModules } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import { buildM12PlannedSteps } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { loadModuleUnits, storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';

const PROJECT = 102096;
interface FakeFile extends M12FileInfo { status: string; content: string; updatedAt: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files, getKeyToFile: keyOf, server: { loadProjectInfoIfNeeded: async () => undefined } } };
  return files;
}
function put(files: Record<string, FakeFile>, folder: string, shortName: string, extension: string, content: string): void {
  const info = { project: PROJECT, level: 1, folder, shortName, extension };
  const file: FakeFile = { ...info, status: 'changed', content, updatedAt: 'seed', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
  files[keyOf(info)] = file;
}

void test('d1_494 s1: the plan of the stage fixture turns the hexagonal path on and lists domain, ports and adapters', async () => {
  const files = install();
  for (const file of ticketDeskFiles(PROJECT)) put(files, file.folder, file.shortName, '.defs.ts', file.content);
  const loaded = await loadModuleUnits(PROJECT, STAGE_MODULE, storEntries());
  assert.deepEqual(loaded.problems, []);
  assert.deepEqual(loaded.units.map(unit => unit.unitId), ['TicketAdapter', 'TicketTable']);
  assert.deepEqual(loaded.stageLayers, ['domain', 'ports', 'l1adapters']);
  const plan = await planModules(PROJECT, { scope: STAGE_MODULE } as never);
  assert.equal(plan.refusal, '');
  assert.deepEqual(plan.modules.map(item => [item.module, item.layers]), [[STAGE_MODULE, ['domain', 'ports', 'l1adapters', 'endpoints', 'hexSeeds']]]);
});

void test('d1_494 s1: an old module still plans as it does today', async () => {
  const files = install();
  const old: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'externalConnection', artifactId: 'bank', moduleName: 'oldMod', status: 'pending', dependencies: [],
    data: { systemId: 'bank', title: 'Bank', description: 'Where the money is.', settings: [{ id: 'key', title: 'Key', description: 'Reads it.', secret: true }], operations: [{ operationId: 'pay', direction: 'call', description: 'Pays.' }] },
  };
  const rendered = renderDefinition(old, `_${PROJECT}_/l1/oldMod/layer_1_external/connections/bank.defs.ts`);
  assert.ok('source' in rendered);
  put(files, 'oldMod/layer_1_external/connections', 'bank', '.defs.ts', rendered.source);
  const plan = await planModules(PROJECT, { scope: 'oldMod' } as never);
  assert.equal(plan.refusal, '');
  assert.deepEqual(plan.modules.map(item => [item.module, item.layers]), [['oldMod', ['external', 'adapter']]]);
});

void test('d1_495 s4: the stage fixture plans M5 after M4 and the declarations, and M3 beside M4', async () => {
  const files = install();
  for (const file of ticketDeskFiles(PROJECT)) put(files, file.folder, file.shortName, '.defs.ts', file.content);
  put(files, `${STAGE_MODULE}/layer_2_application/usecases`, 'readTicket', '.defs.ts', 'export const definition = {"artifactType":"l1Usecase","name":"readTicket"} as const;\n');
  put(files, `${STAGE_MODULE}/layer_1_external/http_controllers`, 'desk', '.defs.ts', 'export const definition = {"artifactType":"l1Endpoint","page":"desk"} as const;\n');
  const plan = await planModules(PROJECT, { scope: STAGE_MODULE } as never);
  assert.equal(plan.refusal, '');
  assert.deepEqual(plan.modules[0]?.layers, ['domain', 'ports', 'l1adapters', 'endpoints', 'hexSeeds', 'hexUsecases', 'routes']);
  const steps = buildM12PlannedSteps(PROJECT, { scope: STAGE_MODULE } as never, plan.modules);
  const depends = (id: string): string[] => {
    const step = steps.find(item => item.planning?.planId === id);
    assert.ok(step, id);
    return step.planning?.dependsOn ?? [];
  };
  const moduleName = STAGE_MODULE;
  // The ports and the use cases import the entity types of the domain: it runs first.
  assert.deepEqual(depends(`domain10-${moduleName}`), []);
  assert.deepEqual(depends(`ports05-${moduleName}`), [`domain10-${moduleName}`]);
  assert.deepEqual(depends(`l1adapters06-${moduleName}`), depends(`usecases08-${moduleName}`));
  // usecaseDts reads assembly.ts, so it waits for endpoints07 as well as M4. It never runs before that step.
  assert.deepEqual(depends(`usecaseDts-${moduleName}`), [`usecases08-${moduleName}`, `endpoints07-${moduleName}`]);
  const planIds = steps.map(item => item.planning?.planId ?? '');
  assert.ok(planIds.indexOf(`endpoints07-${moduleName}`) >= 0 && planIds.indexOf(`endpoints07-${moduleName}`) < planIds.indexOf(`usecaseDts-${moduleName}`));
  // The routes compile against assembly.ts (endpoints07, on the adapter branch): they wait for the declarations and for that branch.
  assert.deepEqual(depends(`routes10-${moduleName}`), [`usecaseDts-${moduleName}`, `endpoints07-${moduleName}`]);
  assert.equal(depends(`routes10-${moduleName}`).includes(`l1adapters06-${moduleName}`), false);
  assert.deepEqual(depends(`seeds11-${moduleName}`), [`endpoints07-${moduleName}`]);
  assert.equal(depends(`routes10-${moduleName}`).includes(`seeds11-${moduleName}`), false);
});

void test('d1_495 s4: flow.json is valid JSON and records the M5 chain', () => {
  const flow = JSON.parse(readFileSync(fileURLToPath(new URL('../flow.json', import.meta.url)), 'utf8')) as { steps?: Array<{ planId?: string; dependsOn?: string[] }>; phases?: Array<{ planId?: string; dependsOn?: string[] }> };
  const rows = flow.steps ?? flow.phases ?? [];
  const byId = new Map(rows.map(row => [row.planId ?? '', row]));
  assert.deepEqual(byId.get('usecaseDts-<module>')?.dependsOn, ['usecases08-<module>', 'endpoints07-<module>']);
  assert.deepEqual(byId.get('routes10-<module>')?.dependsOn, ['usecaseDts-<module>', 'endpoints07-<module>']);
});
