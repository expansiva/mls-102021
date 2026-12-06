/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/processConsume.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';

setFacadePlatformKeysForTest(readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../mls-102034/l1/mdm/defs/platformDetailKeys.ts'),
  'utf8',
));

import { loadD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import type { D1InputArtifacts } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { buildD1InputSnapshot } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { resolverAnswers } from '/_102021_/l2/agentDefsL1/helpers/d1TestResolver.js';

const MODULE = 'ledgerDesk';

function artifactsOf(): D1InputArtifacts {
  const files = loadD1Fixture('synthetic-v2');
  const parsed = new Map<string, unknown>();
  const contractTexts: Record<string, string> = {};
  for (const [file, text] of Object.entries(files)) {
    const kind = file.endsWith('.defs.ts') ? 'defs' : 'json';
    parsed.set(file, parseD1Source(text, kind));
    const contract = new RegExp(`^l2/${MODULE}/web/contracts/([A-Za-z0-9_]+)\\.defs\\.ts$`).exec(file);
    if (contract) contractTexts[contract[1]] = text;
  }
  const journeys: Record<string, unknown> = {};
  const entities: Record<string, unknown> = {};
  for (const [file, value] of parsed) {
    if (file.includes('/journeys/') && !file.endsWith('/index.defs.ts')) journeys[file.split('/').pop()?.replace(/\.defs\.ts$/, '') || ''] = value;
    if (file.includes('/ontology/') && !file.endsWith('/index.defs.ts') && !file.includes('/_102034_/')) {
      entities[file.split('/').pop()?.replace(/\.defs\.ts$/, '') || ''] = value;
    }
  }
  const root = `l4/${MODULE}`;
  return {
    sources: [...parsed.keys()].sort().map(file => ({
      path: file, sha256: 'fixture', bytes: 1, schemaVersion: '', state: 'present' as const,
    })),
    module: parsed.get(`${root}/module.defs.ts`) ?? null,
    journeyIndex: parsed.get(`${root}/journeys/index.defs.ts`) ?? null,
    journeys,
    ontologyIndex: parsed.get(`${root}/ontology/index.defs.ts`) ?? null,
    entities,
    rules: parsed.get(`${root}/rules.defs.ts`) ?? null,
    workflows: parsed.get(`${root}/workflows.defs.ts`) ?? null,
    access: parsed.get(`${root}/access.defs.ts`) ?? null,
    integration: parsed.get(`${root}/integration.defs.ts`) ?? null,
    menu: parsed.get(`${root}/pool/l2/web/menu.json`) ?? null,
    needs: parsed.get(`${root}/pool/l1/web/needs.json`) ?? null,
    backend: parsed.get(`${root}/pool/l2/web/backend.json`) ?? null,
    effort: parsed.get(`${root}/pool/l2/web/effort.json`) ?? null,
    planner: parsed.get(`${root}/pool/l1/pipeline.json`) ?? null,
    contracts: {},
    contractTexts,
    presentDefs: [],
  };
}

const POOL = [
  { usecaseId: 'closeWhenFilled', entity: 'Job', operation: 'transition', transitionRef: 'closeWhenFilled', status: 'toCreate', existing: '' },
  { usecaseId: 'createJob', entity: 'Job', operation: 'create', status: 'toCreate', existing: '' },
  { usecaseId: 'updateJob', entity: 'Job', operation: 'update', status: 'toCreate', existing: '' },
  { usecaseId: 'spareNote', entity: 'DeskNote', operation: 'custom', status: 'toCreate', existing: '' },
];

function withPool(artifacts: D1InputArtifacts, processes: unknown[] | null): D1InputArtifacts {
  (artifacts.backend as Record<string, unknown>).usecases = POOL;
  (artifacts.effort as Record<string, unknown>).usecases = POOL.map(item => ({ ...item }));
  const workflows = { ...(artifacts.workflows as Record<string, unknown>) };
  if (processes) workflows.processes = processes;
  else delete workflows.processes;
  artifacts.workflows = workflows;
  return artifacts;
}

const TASKS = [
  {
    processId: 'applicationPipeline',
    tasks: [
      { kind: 'mechanical', effect: 'transition', entityRef: 'Job', transitionRef: 'closeWhenFilled' },
      { kind: 'mechanical', effect: 'create', entityRef: 'Job' },
      { kind: 'human', effect: 'update', entityRef: 'Job' },
    ],
  },
  {
    processId: 'fill',
    tasks: [{ kind: 'llm', entityEffects: [{ entityId: 'Job', effects: ['update'] }] }],
  },
];

function build(processes: unknown[] | null) {
  return buildD1InputSnapshot({ project: 102047, moduleName: MODULE }, withPool(artifactsOf(), processes), null, resolverAnswers(artifactsOf()));
}

void test('a process task keeps its usecase with no route', () => {
  const snapshot = build(TASKS);
  const transition = snapshot.selection.usecases.find(item => item.usecaseId === 'closeWhenFilled');
  const created = snapshot.selection.usecases.find(item => item.usecaseId === 'createJob');
  const updated = snapshot.selection.usecases.find(item => item.usecaseId === 'updateJob');
  assert.deepEqual(transition?.processes, ['applicationPipeline']);
  assert.deepEqual(transition?.routes, []);
  assert.deepEqual(created?.processes, ['applicationPipeline']);
  assert.deepEqual(updated?.processes, ['fill']);
  assert.equal(snapshot.problems.some(item => item.code === 'USECASE_WITHOUT_REQUEST' && ['closeWhenFilled', 'createJob', 'updateJob'].includes(item.ownerRef || '')), false);
  assert.equal(snapshot.selection.usecases.some(item => item.usecaseId === 'spareNote'), false);
  assert.equal(snapshot.problems.some(item => item.code === 'USECASE_WITHOUT_REQUEST' && item.ownerRef === 'spareNote' && item.severity === 'review'), true);
  assert.equal(snapshot.files.some(file => file.identity === 'closeWhenFilled'), true);
});

void test('without workflow processes the snapshot has no processes field', () => {
  const cleared = build([]);
  const absent = build(null);
  assert.equal(JSON.stringify(cleared), JSON.stringify(absent));
  assert.equal(cleared.selection.usecases.some(item => item.processes), false);
  assert.equal(cleared.selection.usecases.some(item => item.usecaseId === 'closeWhenFilled'), false);
  assert.equal(cleared.problems.some(item => item.code === 'USECASE_WITHOUT_REQUEST' && item.ownerRef === 'closeWhenFilled'), true);
});
