/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/modulePlan.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { planModules } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import { buildM12PlannedSteps } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { loadModuleUnits, storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';

const PROJECT = 102098;
interface FakeFile extends M12FileInfo { status: string; content: string; updatedAt: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files, getKeyToFile: keyOf, server: { loadProjectInfoIfNeeded: async () => undefined } } };
  put(files, 'server/layer_1_external/connections/external', 'types', '.ts', 'export {};', 102034);
  return files;
}
function put(files: Record<string, FakeFile>, folder: string, shortName: string, extension: string, content: string, project = PROJECT): void {
  const info = { project, level: 1, folder, shortName, extension };
  const file: FakeFile = { ...info, status: 'changed', content, updatedAt: 'seed', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
  files[keyOf(info)] = file;
}
const plain = (artifactType: string, extra: Record<string, unknown> = {}): string => `export const definition = ${JSON.stringify({ artifactType, schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', ...extra })} as const;\n`;

// An old def (the declaration of an outside system), in a module of its own.
const OLD: M1Definition = {
  schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'externalConnection', artifactId: 'bank', moduleName: 'oldMod', status: 'pending', dependencies: [],
  data: { systemId: 'bank', title: 'Bank', description: 'Where the money is.', settings: [{ id: 'key', title: 'Key', description: 'Reads it.', secret: true }], operations: [{ operationId: 'pay', direction: 'call', description: 'Pays.' }] },
};
function oldModule(files: Record<string, FakeFile>): void {
  const rendered = renderDefinition(OLD, `_${PROJECT}_/l1/oldMod/layer_1_external/connections/bank.defs.ts`);
  assert.ok('source' in rendered);
  put(files, 'oldMod/layer_1_external/connections', 'bank', '.defs.ts', rendered.source);
}
function newModule(files: Record<string, FakeFile>): void {
  put(files, 'newMod/layer_2_application/endpoints', 'loans', '.defs.ts', plain('l1Endpoint', { page: 'loans', contract: 'x', routes: [] }));
  put(files, 'newMod/layer_2_application/usecases', 'LendBook', '.defs.ts', plain('l1Usecase', { usecaseId: 'LendBook' }));
  put(files, 'newMod/layer_1_external', 'assembly', '.defs.ts', plain('l1Assembly', { moduleName: 'newMod' }));
  put(files, 'newMod/layer_2_application/derived', 'OrderDerived', '.defs.ts', plain('l1Derived', { entityId: 'Order', fields: [] }));
}

void test('d1_477 s3: the reader of the old path does not stumble on the endpoints, the use cases and the assembly of the new one: a module only of new defs has no unit and no problem', async () => {
  const files = install();
  newModule(files);
  const loaded = await loadModuleUnits(PROJECT, 'newMod', storEntries());
  assert.deepEqual(loaded.problems, []);
  assert.deepEqual(loaded.units, []);
});

void test('d1_477 s3: a module only of old defs reads as it always did (no problem, its units)', async () => {
  const files = install();
  oldModule(files);
  const loaded = await loadModuleUnits(PROJECT, 'oldMod', storEntries());
  assert.deepEqual(loaded.problems, []);
  assert.deepEqual(loaded.units.map(unit => unit.layer), ['external', 'adapter']);
});

void test('d1_477 s3: a def that is invalid is still a problem: only the plain types of the new path are left to it', async () => {
  const files = install();
  newModule(files);
  put(files, 'newMod/layer_2_application/endpoints', 'broken', '.defs.ts', 'export const definition = { "artifactType": "other" } as const;\n');
  const loaded = await loadModuleUnits(PROJECT, 'newMod', storEntries());
  assert.deepEqual(loaded.problems.map(item => item.code), ['DEF_INVALID']);
});

void test('d1_477 s3: the plan of a module with the def of an assembly has the step of the endpoints after the adapters and before the rest; the old module has none; a `target` has none', async () => {
  const files = install();
  oldModule(files);
  newModule(files);
  const whole = await planModules(PROJECT, { scope: 'newMod' } as never);
  assert.deepEqual(whole.modules.map(item => [item.module, item.layers]), [['newMod', ['hexDerived', 'endpoints', 'hexUsecases']]]);
  const old = await planModules(PROJECT, { scope: 'oldMod' } as never);
  assert.deepEqual(old.modules.map(item => [item.module, item.layers.includes('endpoints' as never)]), [['oldMod', false]]);
  const steps = buildM12PlannedSteps(PROJECT, { scope: 'newMod' } as never, [{ module: 'newMod', layers: ['endpoints', 'hexUsecases'], register: true }]);
  assert.deepEqual(steps.map(step => step.agentName), ['agentM12Endpoints', 'agentM12HexUsecases', 'agentM12Register', 'agentM12Finalize']);
});
