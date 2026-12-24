/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { applyHexCoverage, buildM12Report, closeRun, hexCoverage, reportScope, summarizeM12Report, writeModuleReport } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { loadRun, runDeterministicLayer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { createAgent as rootAgent } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import { isFinishedModule } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { refreshPages } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';
import { M12_SMOKE_VERSION, smokeInputsHash } from '/_102021_/l2/agentMaterializeL1/helpers/m12Smoke.js';
import { M1_DEFINITION_SCHEMA, renderDefinition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('l1adapters06', readFileSync(fileURLToPath(new URL('../../hexagonal/steps/l1adapters06/prompt.md', import.meta.url)), 'utf8'));

const MODULE = 'desk';

const stage = (name: string, declared: boolean): string => `export const definition = ${JSON.stringify({
  schemaVersion: '2026-12-17-l1-usecase-v2', artifactType: 'l1Usecase', name, ...(declared ? { notGenerated: true } : {}),
})} as const;\n`;

const legacy = (usecaseId: string): string => `export const definition = ${JSON.stringify({ artifactType: 'l1Usecase', usecaseId })} as const;\n`;

const pageDef = (page: string, fn: string): string => `export const definition = ${JSON.stringify({
  page, routes: [{ route: `${page}.${fn}`, function: fn, contract: 'contract.ts', needs: [], usecases: [] }],
})} as const;\n`;

void test('d1_506 s1: coverage counts a body, a stub and a missing file, and an absent name makes the report partial', async () => {
  const io = memoryIo({
    [`${MODULE}/layer_2_application/usecases/openRow.defs.ts`]: legacy('openRow'),
    [`${MODULE}/layer_2_application/usecases/openRow.ts`]: 'export async function openRow(): Promise<void> { return; }\n',
    [`${MODULE}/layer_2_application/usecases/holdRow.defs.ts`]: stage('holdRow', true),
    [`${MODULE}/layer_2_application/usecases/holdRow.ts`]: 'export async function holdRow(): Promise<void> { throw new Error("notGenerated"); }\n',
    [`${MODULE}/pipeline/agentMaterializeL1/usecases/holdRow.json`]: `${JSON.stringify({ reportNote: 'notGenerated: holdRow: refused' })}\n`,
    [`${MODULE}/layer_2_application/usecases/goneRow.defs.ts`]: stage('goneRow', false),
    [`${MODULE}/layer_1_external/http_controllers/home.defs.ts`]: pageDef('home', 'openHome'),
    [`${MODULE}/layer_1_external/http_controllers/hold.defs.ts`]: pageDef('hold', 'holdHome'),
    [`${MODULE}/layer_1_external/http_controllers/gone.defs.ts`]: pageDef('gone', 'goneHome'),
    [`${MODULE}/layer_1_external/http_controllers/home.ts`]: 'export async function openHome(): Promise<void> { return; }\n',
    [`${MODULE}/layer_1_external/http_controllers/hold.ts`]: 'export async function holdHome(): Promise<void> { throw new Error("notGenerated"); }\n',
    [`${MODULE}/pipeline/agentMaterializeL1/routes/hold--holdHome.json`]: `${JSON.stringify({ reportNote: 'notGenerated: hold.holdHome: declared' })}\n`,
  });
  const coverage = await hexCoverage(io, MODULE);
  assert.deepEqual(coverage.usecases, { defs: 3, generated: 1, declaredByModel: 0, notGenerated: 1, absent: ['goneRow'] });
  assert.deepEqual(coverage.routes, { defs: 3, generated: 1, declaredByModel: 0, notGenerated: 1, absent: ['gone.goneHome'] });
  const report = buildM12Report(1, MODULE, [], [], [], null);
  assert.equal(report.status, 'complete');
  applyHexCoverage(report, coverage);
  assert.equal(report.status, 'partial');
  const text = summarizeM12Report(report);
  assert.match(text, /Coverage: use cases 3 = 1 \+ 1 \+ absent 1/);
  assert.match(text, /Coverage: routes 3 = 1 \+ 0 \+ 1 \+ absent 1/);
  assert.match(text, /- use case goneRow/);
  assert.match(text, /- route gone\.goneHome/);

  const empty = buildM12Report(1, MODULE, [], [], [], null);
  const bare = summarizeM12Report(empty);
  applyHexCoverage(empty, { usecases: { defs: 0, generated: 0, declaredByModel: 0, notGenerated: 0, absent: [] }, routes: { defs: 0, generated: 0, declaredByModel: 0, notGenerated: 0, absent: [] } });
  assert.equal('coverage' in empty, false);
  assert.equal(summarizeM12Report(empty), bare);
});

void test('d1_508 s3: a route is generated, declared by the model, notGenerated, or absent', async () => {
  const page = (fn: string, body: string): string => `export async function ${fn}(input: Input): Promise<void> {\n${body}\n}\n`;
  const io = memoryIo({
    [`${MODULE}/layer_1_external/http_controllers/home.defs.ts`]: pageDef('home', 'openHome'),
    [`${MODULE}/layer_1_external/http_controllers/said.defs.ts`]: pageDef('said', 'saidHome'),
    [`${MODULE}/layer_1_external/http_controllers/hold.defs.ts`]: pageDef('hold', 'holdHome'),
    [`${MODULE}/layer_1_external/http_controllers/gone.defs.ts`]: pageDef('gone', 'goneHome'),
    [`${MODULE}/layer_1_external/http_controllers/home.ts`]: page('openHome', '  const roles = authorizeRoute(input, { actors: ["clerk"], grants: ["read"] });\n  const actor = actorOf(input.ctx, roles);\n  return { ok: true };'),
    [`${MODULE}/layer_1_external/http_controllers/said.ts`]: page('saidHome', '  const roles = authorizeRoute(input, { actors: ["clerk"], grants: ["read"] });\n  const actor = actorOf(input.ctx, roles);\n  throw new Error("The model left this route.");'),
    [`${MODULE}/pipeline/agentMaterializeL1/routes/said--saidHome.json`]: `${JSON.stringify({ reportNote: 'The model left the route.' })}\n`,
    [`${MODULE}/layer_1_external/http_controllers/hold.ts`]: page('holdHome', '  const roles = authorizeRoute(input, { actors: ["clerk"], grants: ["read"] });\n  const actor = actorOf(input.ctx, roles);\n  throw new Error("notGenerated");'),
    [`${MODULE}/pipeline/agentMaterializeL1/routes/hold--holdHome.json`]: `${JSON.stringify({ reportNote: 'notGenerated: hold.holdHome: declared' })}\n`,
  });
  const coverage = await hexCoverage(io, MODULE);
  assert.deepEqual(coverage.routes, { defs: 4, generated: 1, declaredByModel: 1, notGenerated: 1, absent: ['gone.goneHome'] });
  const report = buildM12Report(1, MODULE, [], [], [], null);
  applyHexCoverage(report, coverage);
  assert.match(summarizeM12Report(report), /Coverage: routes 4 = 1 \+ 1 \+ 1 \+ absent 1/);
});

const PROJECT = 1;
const PORTS = `${MODULE}/layer_2_application/ports`;
const RECEIPTS = `${MODULE}/pipeline/agentMaterializeL1/ports`;

interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function add(files: Record<string, FakeFile>, folder: string, shortName: string, extension: string, content: string): void {
  const stored: FakeFile = { project: PROJECT, level: 1, folder, shortName, extension, status: 'changed', content, getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
  files[keyOf(stored)] = stored;
}

function portDef(artifactId: string): string {
  const rendered = renderDefinition({
    schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'l1Port', artifactId, moduleName: MODULE, status: 'pending', dependencies: [],
    data: {
      generatedBy: 'agentDefsL1', entityId: artifactId.replace(/Port$/u, ''), family: 'tdm', entityType: 'tdm', source: `l4/${MODULE}/ontology/Row.defs.ts`,
      record: { fields: [{ name: 'id', type: 'string', required: true }] }, functions: [], notImplemented: [],
    },
  } as never, `_${PROJECT}_/l1/${PORTS}/${artifactId}.defs.ts`);
  assert.ok('source' in rendered, JSON.stringify(rendered));
  return rendered.source;
}

/** A module of two ports, in an in-memory stor. */
function install(): Record<string, FakeFile> {
  // The bytes the agent wrote in an earlier test stay in the session map, under the same stor keys.
  (globalThis as { __agentMaterializeL1Memory?: Map<string, string> }).__agentMaterializeL1Memory?.clear();
  const files: Record<string, FakeFile> = {};
  for (const id of ['OnePort', 'TwoPort']) add(files, PORTS, id, '.defs.ts', portDef(id));
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo) => { if (!files[keyOf(info)]) add(files, info.folder, info.shortName, info.extension, ''); return files[keyOf(info)]; },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

const receipt = (unitId: string): string => JSON.stringify({
  schemaVersion: '2026-10-05-m12-unit-v1', layer: 'ports', unitId, defRef: `_${PROJECT}_/l1/${PORTS}/${unitId}.defs.ts`, status: 'done',
  code: '', attempt: 1, diagnostic: '', inputHash: 'x', outputs: {}, updatedAt: 't',
});

const RUN = { project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false };
const reportOf = async () => (await writeModuleReport(RUN, (await loadRun(RUN)).selected, [])).report;

void test('d1_555 s1: a unit with no receipt and its .ts in place is reused; without the .ts it is missing; a receipt decides', async () => {
  const files = install();
  add(files, PORTS, 'OnePort', '.ts', 'export interface OnePort {}\n');
  const report = await reportOf();
  assert.equal(report.counts.reused, 1);
  assert.deepEqual(report.byLayer.ports, { reused: 1 });
  assert.deepEqual(report.missing, ['ports/TwoPort']);

  add(files, RECEIPTS, 'OnePort', '.json', receipt('OnePort'));
  add(files, RECEIPTS, 'TwoPort', '.json', receipt('TwoPort'));
  const withReceipts = await reportOf();
  assert.equal(withReceipts.counts.done, 2);
  assert.equal(withReceipts.counts.reused, 0);
  assert.deepEqual(withReceipts.missing, []);
});

void test('d1_555 s1: report on a finished module says nothing to do and writes nothing', async () => {
  const files = install();
  add(files, PORTS, 'OnePort', '.ts', 'export interface OnePort {}\n');
  add(files, PORTS, 'TwoPort', '.ts', 'export interface TwoPort {}\n');
  const before = Object.keys(files).sort();
  assert.match(await reportScope(PROJECT, MODULE), new RegExp(`nothing to do: ${MODULE} is finished`, 'u'));
  assert.deepEqual(Object.keys(files).sort(), before);

  delete files[keyOf({ project: PROJECT, level: 1, folder: PORTS, shortName: 'TwoPort', extension: '.ts' })];
  assert.match(await reportScope(PROJECT, MODULE), /No status for: ports\/TwoPort/u);
  assert.ok(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1`, shortName: 'report', extension: '.json' })]);
});

const AGENT_FOLDER = `${MODULE}/pipeline/agentMaterializeL1`;

interface Host { files: Record<string, FakeFile>; deleted: string[]; folders: string[]; failAfter: number }

/** The module of two ports, both materialized, with the host that deletes files and removes empty folders. */
function installFinished(): Host {
  const files = install();
  add(files, PORTS, 'OnePort', '.ts', 'export interface OnePort {}\n');
  add(files, PORTS, 'TwoPort', '.ts', 'export interface TwoPort {}\n');
  const host: Host = { files, deleted: [], folders: [], failAfter: Number.POSITIVE_INFINITY };
  const localStor = (globalThis as unknown as { mls: { stor: { localStor: Record<string, unknown> } } }).mls.stor.localStor;
  localStor.deleteFile = async (file: FakeFile) => {
    if (host.deleted.length >= host.failAfter) throw new Error('the run was cut');
    host.deleted.push(`${file.shortName}${file.extension}`);
    delete files[keyOf(file)];
  };
  localStor.removeDir = async (_project: number, _level: number, folder: string): Promise<string[]> => {
    const held = Object.values(files).filter(file => file.folder === folder || file.folder.startsWith(`${folder}/`));
    if (!held.length) host.folders.push(folder);
    return held.map(file => `l1/${file.folder}/${file.shortName}${file.extension}`);
  };
  return host;
}

/** A smoke that ran on the port receipts now in the stor, with nothing that blocks. */
async function smoke(files: Record<string, FakeFile>): Promise<void> {
  const receipts = Object.values(files).filter(file => file.folder === RECEIPTS)
    .map(file => ({ key: `ports/${file.shortName}`, outputs: (JSON.parse(file.content) as { outputs: Record<string, string> }).outputs }));
  const inputsHash = await smokeInputsHash(receipts, []);
  add(files, AGENT_FOLDER, 'smoke', '.json', JSON.stringify({ schemaVersion: M12_SMOKE_VERSION, module: MODULE, createdAt: 't', against: null, inputsHash, counts: { executed: 0 }, blocks: [], plannedRoutes: 0 }));
}

/** The receipts of the two ports and their smoke: the report is `complete`. */
async function smoked(files: Record<string, FakeFile>): Promise<void> {
  for (const id of ['OnePort', 'TwoPort']) add(files, RECEIPTS, id, '.json', receipt(id));
  await smoke(files);
}

const agentFiles = (files: Record<string, FakeFile>): string[] => Object.values(files).filter(file => file.folder.startsWith(AGENT_FOLDER)).map(file => file.shortName).sort();
const snapshot = (files: Record<string, FakeFile>): string[] => Object.entries(files).map(([key, file]) => `${key} ${file.content}`).sort();

async function ask(command: string): Promise<mls.msg.AgentIntent[]> {
  const agent = rootAgent();
  return agent.beforePromptImplicit!(agent, { message: { orderAt: 'm1', threadId: 'th', content: command }, task: undefined } as unknown as mls.msg.ExecutionContext, command);
}

void test('d1_555 s2: a module that finished whole loses the run folder, report last, and keeps the notebook', async () => {
  const host = installFinished();
  await smoked(host.files);
  add(host.files, MODULE, 'improve', '.defs.ts', 'notebook');
  const text = await reportScope(PROJECT, MODULE);
  assert.match(text, /## desk: complete\nRun folder removed: 4 file\(s\)\./u);
  assert.match(text, /done 2, reused 0/u);
  assert.deepEqual(agentFiles(host.files), []);
  assert.equal(host.deleted.at(-1), 'report.json');
  assert.deepEqual(host.folders, [AGENT_FOLDER, `${MODULE}/pipeline`]);
  assert.ok(Object.values(host.files).some(file => file.shortName === 'improve'));

  const before = snapshot(host.files);
  assert.match(await reportScope(PROJECT, MODULE), /nothing to do: desk is finished/u);
  const again = await ask(`@@agentMaterializeL1 {"scope":"${MODULE}"}`);
  assert.match(JSON.stringify(again), /nothing to do: desk is finished/u);
  assert.equal(again.length, 2);
  assert.deepEqual(snapshot(host.files), before);
  for (const reopen of ['"force":true', '"refresh":true']) {
    assert.doesNotMatch(JSON.stringify(await ask(`@@agentMaterializeL1 {"scope":"${MODULE}",${reopen}}`)), /nothing to do/u);
  }
});

void test('d1_555 s2: a report that is not complete deletes nothing and says why', async () => {
  const host = installFinished();
  for (const id of ['OnePort', 'TwoPort']) add(host.files, RECEIPTS, id, '.json', receipt(id));
  const text = await reportScope(PROJECT, MODULE);
  assert.match(text, /Run folder kept: the report is partial\./u);
  assert.deepEqual(agentFiles(host.files), ['OnePort', 'TwoPort', 'report']);
  assert.deepEqual(host.deleted, []);
});

void test('d1_555 s2: a use case or route not generated, or a run over part of the module, keeps the folder of a complete report', async () => {
  const host = installFinished();
  await smoked(host.files);
  const report = buildM12Report(PROJECT, MODULE, [], [], [], null);
  const bucket = (notGenerated: number) => ({ defs: notGenerated, generated: 0, declaredByModel: 0, notGenerated, absent: [] });
  applyHexCoverage(report, { usecases: bucket(1), routes: bucket(2) });
  assert.equal(report.status, 'complete');
  assert.equal(await closeRun(RUN, report), 'Run folder kept: 1 use case(s) not generated; 2 route(s) not generated.');
  assert.equal(await closeRun({ ...RUN, scope: '', target: 'x' }, buildM12Report(PROJECT, MODULE, [], [], [], null)), 'Run folder kept: the run did not cover the whole module.');
  assert.deepEqual(host.deleted, []);
});

void test('d1_555 s2: a changed def redoes its .ts only, and the module finishes clean again', async () => {
  const host = installFinished();
  const tsOf = (id: string): string => keyOf({ project: PROJECT, level: 1, folder: PORTS, shortName: id, extension: '.ts' });
  // What the defs agent does when a def changes: the `.ts` of that def goes.
  delete host.files[tsOf('TwoPort')];
  const one = host.files[tsOf('OnePort')]!.content;
  assert.equal(await isFinishedModule(PROJECT, MODULE), false);
  assert.doesNotMatch(JSON.stringify(await ask(`@@agentMaterializeL1 {"scope":"${MODULE}"}`)), /nothing to do/u);
  await runDeterministicLayer(RUN, 'ports');
  assert.equal(host.files[tsOf('OnePort')]!.content, one);
  assert.ok(host.files[tsOf('TwoPort')]);
  await smoke(host.files);
  assert.match(await reportScope(PROJECT, MODULE), /complete\nRun folder removed/u);
  assert.deepEqual(agentFiles(host.files), []);
  assert.equal(await isFinishedModule(PROJECT, MODULE), true);
});

void test('d1_555 s2: a cut in the middle of the removal keeps the report, and the next run finishes it', async () => {
  const host = installFinished();
  await smoked(host.files);
  host.failAfter = 1;
  await assert.rejects(reportScope(PROJECT, MODULE), /the run was cut/u);
  assert.ok(agentFiles(host.files).includes('report'));
  assert.equal(await isFinishedModule(PROJECT, MODULE), false);

  host.failAfter = Number.POSITIVE_INFINITY;
  const resumed = await reportScope(PROJECT, MODULE);
  // A receipt is gone, so the smoke ran on something else: it is run again, as after any change.
  assert.match(resumed, /Run folder kept: the report is partial\./u);
  assert.match(resumed, /SMOKE_STALE/u);
  await smoke(host.files);
  assert.match(await reportScope(PROJECT, MODULE), /Run folder removed/u);
  assert.deepEqual(agentFiles(host.files), []);
});

void test('d1_555 s2: a module with a table is not finished without its seeds.ts', async () => {
  const host = installFinished();
  const persistence = `${MODULE}/layer_1_external/persistence`;
  add(host.files, persistence, 'RowTable', '.defs.ts', 'export const definition = {} as const;\n');
  add(host.files, persistence, 'RowTable', '.ts', 'export const row = 1;\n');
  add(host.files, `${MODULE}/layer_1_external/integration`, 'outbound', '.defs.ts', 'export const definition = {} as const;\n');
  assert.equal(await isFinishedModule(PROJECT, MODULE), false);
  add(host.files, persistence, 'seeds', '.ts', 'export const seeds = [];\n');
  assert.equal(await isFinishedModule(PROJECT, MODULE), true);
});

void test('d1_555 s2: refresh on a finished module does not touch a page with no stored body', async () => {
  const page = 'export async function openHome(): Promise<void> { return; }\n';
  const io = memoryIo({
    [`${MODULE}/layer_1_external/http_controllers/home.defs.ts`]: pageDef('home', 'openHome'),
    [`${MODULE}/layer_1_external/http_controllers/home.ts`]: page,
  });
  const before = { ...io.files };
  const lines = await refreshPages(io, PROJECT, MODULE);
  assert.deepEqual(lines, [`${MODULE}/layer_1_external/http_controllers/home.ts: not touched: no stored body for home.openHome`]);
  assert.deepEqual(io.files, before);
});
