/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { applyHexCoverage, buildM12Report, hexCoverage, reportScope, summarizeM12Report, writeModuleReport } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { M1_DEFINITION_SCHEMA, renderDefinition } from '/_102021_/l2/helpers/l1Defs/definition.js';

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
