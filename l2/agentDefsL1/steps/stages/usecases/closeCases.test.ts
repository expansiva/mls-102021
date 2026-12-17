/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/closeCases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { EndpointAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';
import type { EndpointPlan, EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { writeEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.js';
import type { StageRecord, StageWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { closeCases, refreshHashes } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/closeCases.js';

const STAGE: StageUsecaseSourceFile[] = [{
  path: 'l1/shelf/layer_3_domain/entities/Bin.defs.ts',
  text: '/// <mls fileReference="_102099_/l1/shelf/layer_3_domain/entities/Bin.defs.ts" enhancement="_blank"/>\n',
}];

function route(pageId: string, routeId: string): EndpointRoutePlan {
  return {
    pageId,
    routeId,
    kind: 'cmd',
    actors: ['Clerk'],
    access: { actors: ['Clerk'], grants: [], scope: 'owner' },
    requests: [],
    divergences: [],
  } as EndpointRoutePlan;
}

function controllers(): StageUsecaseSourceFile[] {
  const plan: EndpointPlan = {
    routes: [
      route('stock_page', 'stock_page.restock'),
      route('stock_page', 'stock_page.audit'),
      route('audit', 'audit.open'),
    ],
  };
  const answers = new Map<string, EndpointAnswer>([
    ['stock_page.restock', { needs: ['count the bins', 'place the units'], gaps: [] }],
    ['stock_page.audit', { needs: ['read the count'], gaps: [] }],
    ['audit.open', { needs: ['open the page'], gaps: [] }],
  ]);
  return writeEndpointFiles('shelf', plan, [{ grantId: 'clerk.stock', actorRef: 'Clerk' }], STAGE, STAGE, answers)
    .filter(file => file.path.includes('http_controllers/'))
    .map(file => ({ path: `l1/shelf/${file.path}`, text: file.content }));
}

function definition(text: string): { routes: Array<Record<string, unknown>> } {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return JSON.parse(text.slice(start, end + 1)) as { routes: Array<Record<string, unknown>> };
}

function withoutUsecases(text: string): unknown {
  const file = definition(text);
  return {
    ...file,
    routes: file.routes.map(route => {
      const copy = { ...route };
      delete copy.usecases;
      return copy;
    }),
  };
}

const FILES = [
  'layer_2_application/usecases/restock.defs.ts',
  'layer_2_application/usecases/audit.defs.ts',
];

void test('closeCases rewrites only usecases, in candidate order', () => {
  const source = controllers();
  const closed = closeCases(source, [
    { route: 'stock_page.restock', usecases: ['audit', 'restock'] },
    { route: 'stock_page.audit', usecases: ['audit'] },
    { route: 'audit.open', usecases: ['restock'] },
  ], FILES);
  assert.deepEqual(closed.errors, []);
  assert.deepEqual(closed.files.map(file => file.path).sort(), [
    'layer_1_external/http_controllers/audit.defs.ts',
    'layer_1_external/http_controllers/stock_page.defs.ts',
  ]);
  for (const file of closed.files) {
    const before = source.find(item => item.path === `l1/shelf/${file.path}`);
    assert.ok(before);
    assert.deepEqual(withoutUsecases(file.content), withoutUsecases(before.text));
  }
  const stock = definition(closed.files.find(file => file.path.endsWith('stock_page.defs.ts'))!.content);
  assert.deepEqual(stock.routes.map(item => item.usecases), [['audit', 'restock'], ['audit']]);
});

void test('closing with the same usecases returns the same bytes', () => {
  const source = controllers();
  const closed = closeCases(source, [
    { route: 'stock_page.restock', usecases: [] },
    { route: 'stock_page.audit', usecases: [] },
    { route: 'audit.open', usecases: [] },
  ], FILES);
  assert.deepEqual(closed.errors, []);
  for (const file of closed.files) {
    const before = source.find(item => item.path === `l1/shelf/${file.path}`);
    assert.equal(file.content, before?.text);
  }
});

void test('closeCases reports a missing route, an unknown route, and a missing usecase file', () => {
  const source = controllers();
  const closed = closeCases(source, [
    { route: 'stock_page.restock', usecases: ['audit'] },
    { route: 'shelf.missing', usecases: ['restock'] },
  ], ['layer_2_application/usecases/audit.defs.ts']);
  assert.equal(closed.files.length, 0);
  assert.ok(closed.errors.some(line => line.includes('stock_page.audit') && line.includes('no candidates')));
  assert.ok(closed.errors.some(line => line.includes('audit.open') && line.includes('no candidates')));
  assert.ok(closed.errors.some(line => line.includes('shelf.missing') && line.includes('not on any controller')));
  const named = closeCases(source, [
    { route: 'stock_page.restock', usecases: ['restock'] },
    { route: 'stock_page.audit', usecases: ['audit'] },
    { route: 'audit.open', usecases: ['audit'] },
  ], ['layer_2_application/usecases/audit.defs.ts']);
  assert.ok(named.errors.some(line => line.includes('usecase restock') && line.includes('no file')));
  assert.equal(named.files.some(file => file.path.includes('stock_page')), false);
});

void test('a route whose needs is not a list of strings is not returned', () => {
  const [stock] = controllers();
  assert.ok(stock);
  const broken: StageUsecaseSourceFile = {
    path: stock.path,
    text: stock.text.replace('"needs": [\n        "count the bins",\n        "place the units"\n      ]', '"needs": 1'),
  };
  const closed = closeCases([broken], [
    { route: 'stock_page.restock', usecases: ['restock'] },
    { route: 'stock_page.audit', usecases: ['audit'] },
  ], FILES);
  assert.deepEqual(closed.files, []);
  assert.ok(closed.errors.some(line => line.includes('stock_page.restock') && line.includes('other than usecases')));
});

void test('refreshHashes updates one digest and throws for an unknown path', async () => {
  const record: StageRecord = {
    n: 3,
    finishedAt: '2026-12-17T00:00:00.000Z',
    complete: true,
    unitsDone: ['stock_page'],
    files: [
      { path: 'layer_1_external/http_controllers/stock_page.defs.ts', sha256: 'old' },
      { path: 'layer_1_external/http_controllers/audit.defs.ts', sha256: 'keep' },
    ],
  };
  const files: StageWrittenFile[] = [{
    path: 'layer_1_external/http_controllers/stock_page.defs.ts',
    content: 'next',
  }];
  const next = await refreshHashes(record, files);
  assert.equal(next.finishedAt, record.finishedAt);
  assert.equal(next.complete, true);
  assert.deepEqual(next.unitsDone, ['stock_page']);
  assert.equal(next.files[1]?.sha256, 'keep');
  assert.notEqual(next.files[0]?.sha256, 'old');
  assert.equal(next.files[0]?.sha256.length, 64);
  await assert.rejects(() => refreshHashes(record, [{ path: 'layer_1_external/http_controllers/other.defs.ts', content: 'x' }]));
});
