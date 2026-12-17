/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/stagePlan.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { planModules } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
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
  assert.deepEqual(plan.modules.map(item => [item.module, item.layers]), [[STAGE_MODULE, ['ports', 'l1adapters', 'endpoints', 'domain']]]);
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
