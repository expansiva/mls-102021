/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/registerHexagonal.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { projectLockRef, reconcileL5Backend, roleFromArtifactType, type L5CommitIo } from '/_102021_/l2/agentMaterializeL1/helpers/reconcileL5.js';
import { STAGE_MODULE, ticketDeskFiles } from '/_102021_/l2/agentMaterializeL1/hexagonal/stageFixture.js';
import { MODULE, PROJECT, libraryFiles, memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { registerHexagonal } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/registerHexagonal.js';
import { runEndpoints } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';

const L1 = `_${PROJECT}_/l1`;
const PROJECT_JSON = `_${PROJECT}_/l5/project.json`;

function world(withUsecases: boolean): { io: ReturnType<typeof memoryIo>; l5: Record<string, string>; commit: L5CommitIo; locks: string[] } {
  const io = memoryIo(libraryFiles());
  if (withUsecases) for (const name of ['LendBook', 'ListLoans']) io.files[`${MODULE}/layer_2_application/usecases/${name}.ts`] = `export const ${name} = 1;\n`;
  const l5: Record<string, string> = { [PROJECT_JSON]: `${JSON.stringify({ modules: [] }, null, 2)}\n` };
  const locks: string[] = [];
  const commit: L5CommitIo = {
    claim: async () => { locks.push('claim'); return true; },
    release: async () => { locks.push('release'); },
    read: async ref => l5[ref] ?? null,
    compareAndSwap: async (ref, expected, next) => { if ((l5[ref] ?? null) !== expected) return 'conflict'; l5[ref] = next; return 'ok'; },
  };
  return { io, l5, commit, locks };
}

const deps = (w: ReturnType<typeof world>) => ({
  project: PROJECT, moduleName: MODULE, allowStructureStub: true, reader: w.io,
  read: async (ref: string) => w.io.files[ref.replace(`${L1}/`, '')] ?? null, commit: w.commit,
});

void test('d1_477 s3: the roles of the new defs are learned by the type of the def; the old types keep theirs', () => {
  assert.equal(roleFromArtifactType('l1Endpoint'), 'httpController');
  assert.equal(roleFromArtifactType('httpController'), 'httpController');
  assert.equal(roleFromArtifactType('table'), 'table');
  assert.equal(roleFromArtifactType('l1Table'), 'output', 'the old reading of the l1 table is not changed');
  assert.equal(roleFromArtifactType('usecase'), 'output');
});

void test('d1_477 s3: a module of the hexagonal path is registered in the l5: the folder of its endpoints is the controllers, the folder of its tables the persistence, the assembly the composition root', async () => {
  const w = world(true);
  await runEndpoints(w.io, PROJECT, MODULE);
  const text = await registerHexagonal(deps(w));
  assert.match(text, /^patch:/u);
  const backend = (JSON.parse(w.l5[PROJECT_JSON] as string) as { modules: Array<{ moduleName: string; backend: Record<string, unknown> }> }).modules[0]?.backend as Record<string, unknown>;
  assert.equal(backend.backendControllers, `./${L1}/${MODULE}/layer_2_application/endpoints`);
  assert.deepEqual(backend.routeKeys, [`${MODULE}.loans.fine`, `${MODULE}.loans.history`, `${MODULE}.loans.lend`]);
  assert.deepEqual(backend.persistence, { tableDefsDir: `./${L1}/${MODULE}/layer_1_external/persistence` });
  assert.deepEqual(w.locks, ['claim', 'release']);
  // a second time nothing changes
  assert.match(await registerHexagonal(deps(w)), /^unchanged:/u);
});

void test('d1_477 s3: a page that imports a file that is not there withholds the registration of the whole module, by the name of the file; nothing is written', async () => {
  const w = world(false);
  await runEndpoints(w.io, PROJECT, MODULE);
  const before = w.l5[PROJECT_JSON];
  const text = await registerHexagonal(deps(w));
  assert.match(text, /^pending: a page imports a file that was not generated \(.*LendBook\.ts.*\); the module was not registered\./u);
  assert.equal(w.l5[PROJECT_JSON], before);
  assert.deepEqual(w.locks, [], 'it did not even take the lock');
});

void test('d1_477 s3: a page of only unavailable routes needs no use case and no import; with no table there is no persistence in the registration', async () => {
  const w = world(false);
  const key = `${MODULE}/layer_2_application/endpoints/loans.defs.ts`;
  const file = JSON.parse((w.io.files[key] as string).slice((w.io.files[key] as string).indexOf('= {') + 2, (w.io.files[key] as string).lastIndexOf(' as const'))) as { routes: Array<{ route: string }> };
  file.routes = file.routes.filter(item => item.route.endsWith('.fine'));
  w.io.files[key] = `export const definition = ${JSON.stringify(file)} as const;\n`;
  for (const name of ['BookTable.defs.ts', 'BookTable.ts']) delete w.io.files[`${MODULE}/layer_1_external/persistence/${name}`];
  const run = await runEndpoints(w.io, PROJECT, MODULE);
  assert.equal(run.failed, false, run.lines.join('\n'));
  assert.doesNotMatch(w.io.files[`${MODULE}/layer_2_application/endpoints/loans.ts`] as string, /assembly\.js|usecases\//u);
  assert.match(await registerHexagonal(deps(w)), /^patch:/u);
  const backend = (JSON.parse(w.l5[PROJECT_JSON] as string) as { modules: Array<{ backend: Record<string, unknown> }> }).modules[0]?.backend as Record<string, unknown>;
  assert.deepEqual(backend.routeKeys, [`${MODULE}.loans.fine`]);
  assert.equal('persistence' in backend, false);
});

void test('d1_495 s5: the registration finds the pages in http_controllers', async () => {
  const files: Record<string, string> = {};
  for (const file of ticketDeskFiles(PROJECT)) files[`${file.folder}/${file.shortName}.defs.ts`] = file.content;
  files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.defs.ts`] = 'export const definition = {"artifactType":"l1Endpoint","page":"desk"} as const;\n';
  files[`${STAGE_MODULE}/layer_1_external/http_controllers/desk.ts`] = `export const routes: ControllerRoute[] = [{ key: '${STAGE_MODULE}.desk.read', handler: read }];\n`;
  files[`${STAGE_MODULE}/layer_1_external/persistence/TicketTable.ts`] = 'export const tableDefinition = { repositoryName: "ticket" } as const;\n';
  files[`${STAGE_MODULE}/layer_1_external/assembly.ts`] = 'export const assembly = 1;\n';
  const io = memoryIo(files);
  const l5: Record<string, string> = { [PROJECT_JSON]: `${JSON.stringify({ modules: [] }, null, 2)}\n` };
  const commit: L5CommitIo = {
    claim: async () => true,
    release: async () => undefined,
    read: async ref => l5[ref] ?? null,
    compareAndSwap: async (ref, expected, next) => { if ((l5[ref] ?? null) !== expected) return 'conflict'; l5[ref] = next; return 'ok'; },
  };
  const text = await registerHexagonal({
    project: PROJECT, moduleName: STAGE_MODULE, allowStructureStub: true, reader: io,
    read: async ref => io.files[ref.replace(`${L1}/`, '')] ?? null, commit,
  });
  assert.match(text, /^patch:/u);
  const backend = (JSON.parse(l5[PROJECT_JSON] as string) as { modules: Array<{ backend: Record<string, unknown> }> }).modules[0]?.backend as Record<string, unknown>;
  assert.equal(backend.backendControllers, `./${L1}/${STAGE_MODULE}/layer_1_external/http_controllers`);
  assert.deepEqual(backend.routeKeys, [`${STAGE_MODULE}.desk.read`]);
});

void test('d1_477 s3: the registration of the old path is the same function and is not changed: a module with tables and no registration file is still withheld', () => {
  const files = [
    { ref: `_${PROJECT}_/l1/old/layer_1_external/adapters/http/controllers/page.ts`, source: "export const routes: ControllerRoute[] = [{ key: 'old.page.q', handler: h }];\n", role: 'httpController' as const },
    { ref: `_${PROJECT}_/l1/old/layer_1_external/persistence/Thing.ts`, source: 'export {};\n', role: 'table' as const },
  ];
  const result = reconcileL5Backend({ project: PROJECT, moduleName: 'old', allowStructureStub: true, phase: 'structure', projectJson: '{"modules":[]}', files, catalogRef: null });
  assert.equal(result.action, 'pending');
  assert.match(result.pendings.map(item => item.reason).join(), /COMPOSITION_ROOT_ABSENT/u);
  assert.equal(projectLockRef(PROJECT), `_${PROJECT}_/l5/m1-project-lock.json`);
});
