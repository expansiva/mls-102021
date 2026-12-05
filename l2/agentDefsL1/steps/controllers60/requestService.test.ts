/// <mls fileReference="_102021_/l2/agentDefsL1/steps/controllers60/requestService.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { seedControllerRequest, seedSnapshot } from '/_102021_/l2/agentDefsL1/steps/controllers60/fixtures/cases.js';
import type { D1ServiceRow } from '/_102021_/l2/agentDefsL1/steps/controllers60/contracts.js';
import { buildD1Controllers } from '/_102021_/l2/agentDefsL1/steps/controllers60/gate.js';
import { fieldsByEntity, readContractV2, requestServiceProblems, serveRowsFor, serviceRowsFor, serviceSourceOf } from '/_102021_/l2/agentDefsL1/steps/controllers60/requestService.js';
import { outputViews } from '/_102021_/l2/helpers/l1Defs/requestTree.js';

void test('d1_415: the request service row carries inboundMaps when the request does, and omits it when the request does not', () => {
  const base = {
    route: 'mod.purchasing.goodsReceived',
    pageId: 'purchasing',
    kind: 'cmd' as const,
    writes: 'Item.create',
    outputs: [],
    params: [],
    uses: ['createItem'],
    consumes: 'purchasing.goodsReceived',
  };
  const withMaps = serviceSourceOf({ ...base, inboundMaps: [{ field: 'Item.qty', from: 'Lot.qty' }] });
  const rows = serveRowsFor('purchasing', [withMaps]);
  assert.deepEqual(rows.map(row => row.inboundMaps), [[{ field: 'Item.qty', from: 'Lot.qty' }]]);
  const plain = serveRowsFor('purchasing', [serviceSourceOf(base)]);
  assert.equal(plain[0]?.inboundMaps, undefined);
  assert.equal('inboundMaps' in (plain[0] ?? {}), false);
});

void test('a contract v2 page controller is an adapter over one request service function', () => {
  for (const [id, moduleName] of [['controleEstoque-39a5166', 'controleEstoque'], ['ledgerBin-39a5166', 'ledgerBin']] as const) {
    const { snapshot } = seedSnapshot(id, moduleName);
    const request = seedControllerRequest(id, moduleName);
    const build = buildD1Controllers(request);
    const pages = [...new Set(snapshot.selection.requests.map(item => item.pageId))].sort();
    const errors = build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ');
    assert.equal(build.ok, true, `${id} ${errors}`);
    assert.deepEqual(build.services.map(item => item.pageId), pages, id);
    assert.equal(build.services.every(item => item.definition?.artifactType === 'requestService'), true, id);
    for (const service of build.services) {
      const selected = snapshot.selection.requests.filter(item => item.pageId === service.pageId);
      assert.deepEqual([...service.requests.map(item => item.route)].sort(), selected.map(item => item.route).sort(), id);
      // A pseudo-page (the publisher of a consumed event, d1_217) has no L2 contract and no output tree: its own test is deriveConsume.
      if (selected.some(item => item.consumes)) continue;
      for (const row of service.requests) {
        const source = selected.find(item => item.route === row.route);
        assert.deepEqual(row.uses, source?.uses, `${id} ${row.route}`);
        assert.equal(row.transaction, row.kind === 'cmd' ? 'single' : 'none');
        assert.equal(outputViews(row.output).every(output => output.fields.length > 0), true, row.route);
      }
      const dependencies = service.definition?.dependencies || [];
      assert.equal(dependencies.every(path => path.includes('/usecases/')), true, dependencies.join(','));
      assert.equal(dependencies.some(path => path.includes('/scope/') || path.includes('/l2/')), false);
      assert.deepEqual(dependencies, [...dependencies].sort());
      const controller = build.controllers.find(item => item.pageId === service.pageId);
      const data = controller?.definition?.data as { handlers?: Array<Record<string, unknown>> } | undefined;
      const handlers = data?.handlers || [];
      assert.deepEqual(handlers.map(item => item.route).sort(), service.requests.map(item => item.route).sort(), id);
      const contract = request.contracts.find(item => item.pageId === service.pageId);
      for (const handler of handlers) {
        assert.deepEqual(Object.keys(handler).sort(), ['contractInterface', 'contractPath', 'grantIds', 'kind', 'route', 'serviceFunction']);
        assert.equal(handler.serviceFunction, handler.route, `${id} ${handler.route}`);
        assert.equal(handler.contractPath, contract?.path);
        assert.equal(typeof handler.contractInterface, 'string');
        assert.match(String(handler.contractInterface), /Contracts$/);
        assert.equal(contract?.source.includes(`export interface ${handler.contractInterface}`), true);
        assert.equal(/Input$|Output$/.test(String(handler.contractInterface)), false);
        assert.equal(JSON.stringify(handler).includes('usecaseId'), false);
      }
      const deps = controller?.definition?.dependencies || [];
      assert.equal(deps.some(path => path.includes(`/requests/${service.pageId}.defs.ts`)), true, deps.join(','));
      assert.equal(deps.some(path => path.includes('/scope/accessScope.defs.ts')), true, deps.join(','));
      assert.equal(deps.some(path => path.includes('/auth/authorityMap.defs.ts')), true, deps.join(','));
      assert.equal(deps.some(path => path.includes('/usecases/') || path.includes('/l2/')), false, deps.join(','));
    }
    assert.equal(build.problems.some(item => item.code === 'CONTRACT_UNBOUND'), false, id);
  }
});

void test('projection outside the ontology, a missing usecase, and two handlers fail the gate', () => {
  const request = seedControllerRequest('controleEstoque-39a5166', 'controleEstoque');
  const load = request.contracts.find(item => item.pageId === 'movimentacoes');
  assert.ok(load);
  load.source = load.source.replace('id: string;', 'id: string;\n  ghost: string;');
  const projected = buildD1Controllers(request);
  const unknown = projected.problems.filter(item => item.code === 'PROJECTION_FIELD_UNKNOWN');
  assert.equal(unknown.some(item => item.severity === 'review' && item.message.includes('ghost')), true, unknown.map(item => item.message).join('; '));
  const movimentacoes = projected.services.find(item => item.pageId === 'movimentacoes');
  assert.equal(movimentacoes?.definition?.artifactType, 'requestService');
  const ghostRow = movimentacoes?.requests.find(item => item.output.some(node => node.kind === 'unresolved' && node.reason.includes('ghost')));
  assert.ok(ghostRow, 'ghost is an unresolved field, not a projected one');
  assert.equal(JSON.stringify(ghostRow.output).includes('"field":"ghost"'), false);
  assert.equal(projected.services.find(item => item.pageId === 'produtos')?.definition?.artifactType, 'requestService');

  const missing = seedControllerRequest('controleEstoque-39a5166', 'controleEstoque');
  const row = missing.serviceRequests?.find(item => item.uses.length > 0);
  assert.ok(row);
  row.uses = ['missingUsecase'];
  const unbound = buildD1Controllers(missing);
  assert.equal(unbound.problems.some(item => item.code === 'INVALID_REF' && item.message.includes('missingUsecase')), true);
  assert.equal(unbound.services.find(item => item.pageId === row.pageId)?.definition, null);

  const duplicated = seedControllerRequest('controleEstoque-39a5166', 'controleEstoque');
  const first = duplicated.serviceRequests?.[0];
  assert.ok(first && duplicated.serviceRequests);
  duplicated.serviceRequests = [...duplicated.serviceRequests, { ...first, uses: [...first.uses] }];
  const twice = buildD1Controllers(duplicated);
  assert.equal(twice.problems.some(item => item.code === 'REQUEST_HANDLER' && item.message.includes('has 2 request handlers')), true);
});

void test('a command whose transaction is not single fails the gate', () => {
  const row: D1ServiceRow = {
    route: 'desk.cards.save',
    kind: 'cmd',
    uses: ['writeItem'],
    transaction: 'none',
    output: [{ kind: 'entity', path: 'card', entity: 'ItemCard', fields: [{ field: 'id', path: 'id' }] }],
    params: [],
    rules: [],
  };
  const problems = requestServiceProblems({
    pageId: 'cards',
    contractRoutes: [row.route],
    requests: [row],
    usecaseIds: new Set(['writeItem']),
    fieldsByEntity: fieldsByEntity({ ItemCard: { record: { fields: { id: { type: 'uuid' } } } } }),
  });
  assert.equal(problems.some(item => item.code === 'TRANSACTION_REQUIRED' && item.message.includes('single')), true, problems.map(item => item.message).join('; '));
  const kept = requestServiceProblems({
    pageId: 'cards',
    contractRoutes: [row.route],
    requests: [{ ...row, transaction: 'single' }],
    usecaseIds: new Set(['writeItem']),
    fieldsByEntity: fieldsByEntity({ ItemCard: { record: { fields: { id: { type: 'uuid' } } } } }),
  });
  assert.equal(kept.some(item => item.severity === 'error'), false, kept.map(item => item.message).join('; '));
});

void test('an optional param with no field enters the request def; a required one stays unresolved', () => {
  const source = `/// <mls fileReference="_102099_/l2/tarefas/web/contracts/minhas_tarefas.defs.ts" enhancement="_blank"/>

export interface TaskRow {
  id: string;
  title: string;
}

export interface MinhasTarefasContracts {
  'tarefas.minhasTarefas.list': {
    kind: 'qry';
    input: { filtro?: 'a' | 'b'; termo: string };
    output: { items: TaskRow[] };
    rules: [];
    access: { actors: ['member']; grants: ['memberTasks']; scope: 'organization' };
  };
}
`;
  const definition = readContractV2(source);
  assert.ok(definition);
  const built = serviceRowsFor('minhasTarefas', definition, [{
    route: 'tarefas.minhasTarefas.list',
    pageId: 'minhasTarefas',
    kind: 'qry',
    uses: [],
    outputs: [{ key: 'items', entity: 'Task', many: true }],
    params: [
      { name: 'filtro', target: '', optional: true },
      { name: 'termo', target: '' },
    ],
  }]);
  const row = built.rows.find(item => item.route === 'tarefas.minhasTarefas.list');
  assert.ok(row);
  assert.deepEqual(row.params, [{ name: 'filtro', target: '', optional: true }]);
  assert.equal(built.problems.some(item => item.code === 'FILTER_UNRESOLVED' && item.message.includes('input filtro')), false);
  assert.equal(built.problems.some(item => item.code === 'FILTER_UNRESOLVED' && item.message.includes('input termo')), true);
});

void test('d1_384: an output that is one onRequest field of an entity is a whole-member node of that entity, with the field path, and no unparsed gap', () => {
  const contract = `/// <mls fileReference="_102099_/l2/hub/web/contracts/vault.defs.ts" enhancement="_blank"/>

export interface VaultContracts {
  'hub.vault.reveal': {
    kind: 'qry';
    input: { id: string };
    output: { apiKey: string };
    rules: [];
    access: { actors: ['dev']; grants: ['devGrant']; scope: 'organization' };
  };
}
`;
  const definition = readContractV2(contract);
  assert.ok(definition);
  const source = {
    route: 'hub.vault.reveal',
    pageId: 'vault',
    kind: 'qry' as const,
    uses: ['getAccount'],
    outputs: [{ key: 'apiKey', entity: 'Account', many: false, mapped: [{ field: 'apiKey', path: 'details.apiKey' }] }],
    params: [{ name: 'id', target: 'apiKey', field: 'id' }],
  };
  const { rows, problems } = serviceRowsFor('vault', definition, [source]);
  assert.deepEqual(problems, []);
  assert.deepEqual(rows[0].output, [{ kind: 'entity', path: 'apiKey', entity: 'Account', fields: [{ field: 'apiKey', path: 'details.apiKey' }] }]);
  assert.deepEqual(outputViews(rows[0].output).map(view => [view.key, view.entity, view.fields]), [['apiKey', 'Account', ['apiKey']]]);
});
