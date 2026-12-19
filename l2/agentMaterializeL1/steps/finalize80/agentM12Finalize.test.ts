/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { memoryIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/libraryFixture.js';
import { applyHexCoverage, buildM12Report, hexCoverage, summarizeM12Report } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';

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
  assert.deepEqual(coverage.usecases, { defs: 3, generated: 1, notGenerated: 1, absent: ['goneRow'] });
  assert.deepEqual(coverage.routes, { defs: 3, generated: 1, notGenerated: 1, absent: ['gone.goneHome'] });
  const report = buildM12Report(1, MODULE, [], [], [], null);
  assert.equal(report.status, 'complete');
  applyHexCoverage(report, coverage);
  assert.equal(report.status, 'partial');
  const text = summarizeM12Report(report);
  assert.match(text, /Coverage: use cases 3 = 1 \+ 1 \+ absent 1/);
  assert.match(text, /Coverage: routes 3 = 1 \+ 1 \+ absent 1/);
  assert.match(text, /- use case goneRow/);
  assert.match(text, /- route gone\.goneHome/);

  const empty = buildM12Report(1, MODULE, [], [], [], null);
  const bare = summarizeM12Report(empty);
  applyHexCoverage(empty, { usecases: { defs: 0, generated: 0, notGenerated: 0, absent: [] }, routes: { defs: 0, generated: 0, notGenerated: 0, absent: [] } });
  assert.equal('coverage' in empty, false);
  assert.equal(summarizeM12Report(empty), bare);
});
