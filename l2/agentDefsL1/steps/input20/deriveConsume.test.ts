/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/deriveConsume.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { D1InputProblem, D1PendingArrival, D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { consumeLinesOf, deriveConsumeRequests, type D1ConsumeLine } from '/_102021_/l2/agentDefsL1/steps/input20/deriveConsume.js';
import { serveGrants, technicalCaller } from '/_102021_/l2/agentDefsL1/steps/controllers60/serveGrants.js';
import { serveRowsFor } from '/_102021_/l2/agentDefsL1/steps/controllers60/requestService.js';
import { requestServiceIssues } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';

const MODULE = 'stock';

const INBOUND = {
  inbound: [
    { id: 'goodsReceived', kind: 'event', from: 'purchasing', event: 'goodsReceived', writes: ['StockMove'], effect: 'create', description: 'Goods arrived.' },
    { id: 'orderClosed', kind: 'event', from: 'sales', writes: ['Reservation'], effect: 'transition', transitionRef: 'release' },
    { id: 'platformEvent', kind: 'event', from: 'organization', event: 'personAdded', writes: ['Person'], effect: 'create' },
    { id: 'fromSystem', kind: 'external', from: 'purchasing', writes: ['StockMove'], effect: 'create' },
  ],
};

function run(lines: D1ConsumeLine[], usecases: D1SelectedUsecase[] = [], takenPages: string[] = []): { requests: ReturnType<typeof deriveConsumeRequests>; problems: D1InputProblem[]; usecases: D1SelectedUsecase[] } {
  const problems: D1InputProblem[] = [];
  const requests = deriveConsumeRequests({
    moduleName: MODULE,
    lines,
    usecases,
    problems,
    entities: { StockMove: {}, Reservation: {} },
    plannedIds: new Map(usecases.map(item => [item.usecaseId, `${item.entity}.${item.operation}`])),
    removedIds: new Set(),
    takenPages: new Set(takenPages),
  });
  return { requests, problems, usecases };
}

void test('d1_217: an inbound event line is a request; the platform event and the external line are not', () => {
  const lines = consumeLinesOf(INBOUND);
  assert.deepEqual(lines.map(line => [line.from, line.eventId, line.entries.map(entry => `${entry.entityId}:${entry.effects.join('+')}`)]), [['purchasing', 'goodsReceived', ['StockMove:create']], ['sales', 'orderClosed', ['Reservation:transition']]]);
  assert.deepEqual(consumeLinesOf({}), []);
});

void test('d1_217: a create line uses the usecase of the create and a transition line the usecase of the transition, on a page named by the publisher', () => {
  const { requests, problems, usecases } = run(consumeLinesOf(INBOUND));
  const real = problems.filter(item => item.severity === 'error');
  // Neither usecase is planned yet: the transition one is an error (it comes from the plan), the create one is made from the line with a review.
  assert.deepEqual(real.map(item => item.code), ['REQUEST_USECASE_UNPLANNED']);
  const create = requests.find(item => item.consumes === 'purchasing.goodsReceived');
  assert.ok(create);
  assert.deepEqual([create.route, create.pageId, create.kind, create.writes, create.params, create.serves], [`${MODULE}.purchasing.goodsReceived`, 'purchasing', 'cmd', 'StockMove.create', [], undefined]);
  assert.deepEqual(create.uses, ['createStockMove']);
  assert.equal(usecases.some(item => item.usecaseId === 'createStockMove'), true);
});

void test('d1_217: the usecase already in the plan is the one used, for a create and for a transition', () => {
  const planned: D1SelectedUsecase[] = [
    { usecaseId: 'createStockMove', entity: 'StockMove', operation: 'create', status: 'toCreate', existing: '', identity: 'createStockMove', routes: [] },
    { usecaseId: 'Reservation.release', entity: 'Reservation', operation: 'transition', transitionRef: 'release', status: 'toCreate', existing: '', identity: 'Reservation.release', routes: [] },
  ];
  const { requests, problems } = run(consumeLinesOf(INBOUND), planned);
  assert.deepEqual(problems.filter(item => item.severity === 'error'), []);
  assert.deepEqual(requests.map(item => [item.consumes, item.uses]), [['purchasing.goodsReceived', ['createStockMove']], ['sales.orderClosed', ['Reservation.release']]]);
});

void test('d1_217: two lines for one event, a publisher that shares a page id and an effect no usecase can answer are reviews with a name, and the line is left out (d1_396 s5)', () => {
  const line: D1ConsumeLine = { from: 'purchasing', eventId: 'goodsReceived', entries: [{ entityId: 'StockMove', effects: ['create'] }], transitionRef: '' };
  const twice = run([line, line]);
  assert.deepEqual(twice.problems.filter(item => item.code === 'CONSUMES_DUPLICATE').map(item => item.severity), ['review']);
  assert.deepEqual(twice.problems.filter(item => item.severity === 'error'), []);
  const taken = run([line], [], ['purchasing']);
  assert.deepEqual(taken.problems.map(item => [item.code, item.severity]), [['CONSUMES_PAGE_COLLISION', 'review']]);
  assert.deepEqual(taken.requests, []);
  const odd = run([{ ...line, entries: [{ entityId: 'StockMove', effects: ['remove'] }] }]);
  assert.deepEqual(odd.problems.map(item => [item.code, item.severity]), [['CONSUMES_EFFECT_UNKNOWN', 'review']]);
});

void test('d1_217: the technical caller of a consumes route is the publisher module, and of a serve route the connection', () => {
  assert.deepEqual(technicalCaller({ consumes: 'purchasing.goodsReceived' }), { id: 'purchasing', kind: 'module', actorRef: 'module:purchasing', grantId: 'module_purchasing' });
  assert.deepEqual(technicalCaller({ serves: 'repoHost.changePushed' }), { id: 'repoHost', kind: 'connection', actorRef: 'connection:repoHost', grantId: 'connection_repoHost' });
  assert.equal(technicalCaller({}), null);
  const grants = serveGrants([{ consumes: 'purchasing.a' }, { consumes: 'purchasing.b' }, { serves: 'repoHost.x' }, {}]);
  assert.deepEqual(grants.map(grant => [grant.grantId, grant.actorRef, grant.session, grant.scopeMode]), [
    ['connection_repoHost', 'connection:repoHost', 'verified', 'organization'],
    ['module_purchasing', 'module:purchasing', 'verified', 'organization'],
  ]);
});

void test('d1_217: the request service row of a consumes route carries the mark and passes the def check; a row cannot serve and consume', () => {
  const { requests } = run(consumeLinesOf(INBOUND), [], []);
  const source = requests.filter(item => item.pageId === 'purchasing').map(item => ({ route: item.route, pageId: item.pageId, kind: item.kind, uses: item.uses, outputs: item.outputs, params: item.params, ...(item.consumes ? { consumes: item.consumes } : {}) }));
  const rows = serveRowsFor('purchasing', source);
  assert.deepEqual(rows.map(row => [row.route, row.consumes, row.serves, row.transaction]), [[`${MODULE}.purchasing.goodsReceived`, 'purchasing.goodsReceived', undefined, 'single']]);
  assert.deepEqual(requestServiceIssues({ pageId: 'purchasing', requests: rows }), []);
  const both = { ...rows[0], serves: 'repoHost.x' };
  assert.equal(requestServiceIssues({ pageId: 'purchasing', requests: [both] }).some(issue => issue.includes('not both')), true);
  assert.equal(requestServiceIssues({ pageId: 'purchasing', requests: [{ ...rows[0], consumes: 'bad mark' }] }).some(issue => issue.includes('consumes')), true);
});

void test('d1_232: an inbound line says its effects per entity: [create, update] is an upsert; an entity with no key is a review by name (d1_396 s5)', () => {
  const entities = { Product: { record: { fields: { id: {}, details: {} } } }, Blank: { record: { fields: { name: {} } } }, Invoice: {}, Payer: {} };
  const go = (item: Record<string, unknown>) => {
    const problems: D1InputProblem[] = [];
    const requests = deriveConsumeRequests({ moduleName: MODULE, lines: consumeLinesOf({ inbound: [{ id: 'e1', kind: 'event', from: 'other', ...item }] }), usecases: [], problems, entities, plannedIds: new Map(), removedIds: new Set(), takenPages: new Set() });
    return { requests, problems };
  };
  const upsert = go({ entityEffects: [{ entityId: 'Product', effects: ['create', 'update'] }] });
  assert.deepEqual(upsert.requests[0]?.uses, ['createProduct', 'updateProduct']);
  assert.deepEqual(upsert.requests[0]?.upserts, [{ entityId: 'Product', key: ['id'], keyKind: 'id' }]);
  assert.equal(upsert.requests[0]?.writes, '', 'two effects: no single pair');
  const none = go({ entityEffects: [{ entityId: 'Blank', effects: ['create', 'update'] }] });
  assert.deepEqual(none.problems.filter(item => item.code === 'ARRIVAL_UPSERT_WITHOUT_KEY').map(item => item.severity), ['review']);
  assert.deepEqual(none.problems.filter(item => item.severity === 'error'), []);
  assert.equal(none.requests[0]?.upserts, undefined, 'no key: the route is kept without the upsert');
  const two = go({ entityEffects: [{ entityId: 'Invoice', effects: ['create'] }, { entityId: 'Payer', effects: ['create'] }] });
  assert.deepEqual(two.requests[0]?.uses, ['createInvoice', 'createPayer']);
  const old = go({ writes: ['Invoice', 'Payer'], effect: 'create' });
  assert.deepEqual(old.requests[0]?.uses, two.requests[0]?.uses, 'the old line reads as the same effect for each entity');
  const confirm = go({ entityEffects: [] });
  assert.deepEqual([confirm.requests[0]?.uses, confirm.problems.filter(item => item.severity === 'error')], [[], []]);
  const odd = go({ entityEffects: [{ entityId: 'Invoice', effects: ['list'] }] });
  assert.deepEqual(odd.problems.map(item => item.code), ['CONSUMES_EFFECT_UNKNOWN']);
});

const ONTOLOGY = '2026-09-17-ns5-ontology-v3.1';

function entity(entityId: string, field: string): Record<string, unknown> {
  return {
    schemaVersion: ONTOLOGY,
    entityId,
    kind: 'entity',
    record: { fields: { [field]: { type: 'number', required: true, description: 'n' } } },
  };
}

function fitRun(item: Record<string, unknown>, sibling: { integration: unknown; entities: readonly unknown[] } | null): { requests: ReturnType<typeof deriveConsumeRequests>; problems: D1InputProblem[]; usecases: D1SelectedUsecase[]; pending: D1PendingArrival[] } {
  const problems: D1InputProblem[] = [];
  const usecases: D1SelectedUsecase[] = [];
  const pending: D1PendingArrival[] = [];
  const lines = consumeLinesOf({ inbound: [{ id: 'arrived', kind: 'event', from: 'seller', event: 'arrived', ...item }] });
  const requests = deriveConsumeRequests({
    moduleName: MODULE,
    lines,
    usecases,
    problems,
    entities: { Item: entity('Item', 'qty') },
    plannedIds: new Map(),
    removedIds: new Set(),
    takenPages: new Set(),
    arrivalSiblings: { seller: sibling },
    pendingArrivals: pending,
  });
  return { requests, problems, usecases, pending };
}

const SELLER_OK = {
  integration: { outbound: [{ id: 'arrived', kind: 'event', event: 'arrived', on: 'Lot.qty' }] },
  entities: [entity('Lot', 'qty')],
};

void test('d1_415: maps with a noSource need omits the request and keeps the usecase', () => {
  const { requests, problems, usecases, pending } = fitRun(
    { entityEffects: [{ entityId: 'Item', effects: ['create'] }], maps: [{ field: 'Item.qty', from: '' }] },
    SELLER_OK,
  );
  assert.deepEqual(requests, []);
  assert.deepEqual(problems.filter(item => item.code === 'ARRIVAL_PENDING_INTEGRATION').map(item => item.severity), ['review']);
  assert.equal(usecases.some(item => item.usecaseId === 'createItem'), true);
  assert.deepEqual(pending, [{
    route: `${MODULE}.seller.arrived`,
    consumes: 'seller.arrived',
    needs: [{ field: 'Item.qty', from: '', status: 'noSource' }],
    usecases: ['createItem'],
  }]);
});

void test('d1_415: maps all ok puts inboundMaps on the request, only the ok rows, in maps order', () => {
  const { requests, problems, pending } = fitRun(
    {
      entityEffects: [{ entityId: 'Item', effects: ['create'] }],
      maps: [{ field: 'Item.other', from: 'Lot.other' }, { field: 'Item.qty', from: 'Lot.qty' }],
    },
    SELLER_OK,
  );
  assert.deepEqual(problems.filter(item => item.code === 'ARRIVAL_PENDING_INTEGRATION'), []);
  assert.deepEqual(pending, []);
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0]?.inboundMaps, [{ field: 'Item.qty', from: 'Lot.qty' }]);
  assert.deepEqual(requests[0]?.uses, ['createItem']);
});

void test('d1_217: a line without maps is the request of today, with no inboundMaps and no pending arrival', () => {
  const { requests, problems, usecases } = run(consumeLinesOf(INBOUND));
  const create = requests.find(item => item.consumes === 'purchasing.goodsReceived');
  assert.ok(create);
  assert.equal(create.inboundMaps, undefined);
  assert.deepEqual([create.route, create.pageId, create.kind, create.writes, create.uses], [`${MODULE}.purchasing.goodsReceived`, 'purchasing', 'cmd', 'StockMove.create', ['createStockMove']]);
  assert.equal(usecases.some(item => item.usecaseId === 'createStockMove'), true);
  assert.equal(problems.some(item => item.code === 'ARRIVAL_PENDING_INTEGRATION'), false);
});

void test('d1_415: maps present without the required field is notMapped and pending', () => {
  const { requests, pending } = fitRun(
    { entityEffects: [{ entityId: 'Item', effects: ['create'] }], maps: [{ field: 'Item.other', from: 'Lot.qty' }] },
    SELLER_OK,
  );
  assert.deepEqual(requests, []);
  assert.deepEqual(pending[0]?.needs, [{ field: 'Item.qty', from: '', status: 'notMapped' }]);
});

void test('d1_415: a publisher with no L4 is pending noSource and does not throw', () => {
  const { requests, pending, usecases } = fitRun(
    { entityEffects: [{ entityId: 'Item', effects: ['create'] }], maps: [{ field: 'Item.qty', from: 'Lot.qty' }] },
    null,
  );
  assert.deepEqual(requests, []);
  assert.deepEqual(pending[0]?.needs, [{ field: 'Item.qty', from: 'Lot.qty', status: 'noSource' }]);
  assert.equal(usecases.some(item => item.usecaseId === 'createItem'), true);
});

function productRole(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    kind: 'role',
    subtype: 'Product',
    record: { fields: { details: { properties: { compras: { owner: 'module', fields } } } } },
  };
}

function organizationRun(item: Record<string, unknown>, entity: Record<string, unknown> = productRole({})) {
  const problems: D1InputProblem[] = [];
  const usecases: D1SelectedUsecase[] = [];
  const integration = { inbound: [{ id: 'e', kind: 'event', from: 'organization', ...item }] };
  const requests = deriveConsumeRequests({
    moduleName: MODULE,
    lines: consumeLinesOf(integration),
    usecases,
    problems,
    entities: { Produto: entity },
    plannedIds: new Map(),
    removedIds: new Set(),
    takenPages: new Set(),
    integration,
  });
  return { requests, problems, usecases };
}

void test('d1_443: mdmCreated on a role is a route that gets by mdmId, filters by the role subtype and attachRole', () => {
  const { requests, problems, usecases } = organizationRun({ event: 'mdmCreated', entityEffects: [{ entityId: 'Produto', effects: ['create'] }] });
  assert.deepEqual(problems.filter(item => item.severity === 'error'), []);
  const request = requests[0];
  assert.ok(request);
  assert.equal(request.consumes, 'organization.mdmCreated');
  assert.deepEqual(request.uses, ['createProduto']);
  assert.deepEqual(request.upserts, [{ entityId: 'Produto', key: ['id'], keyKind: 'mdmId', keyFrom: 'mdmId' }]);
  assert.equal(usecases.some(item => item.usecaseId === 'createProduto'), true);
});

void test('d1_443: an organization event outside the platform catalog is left out, with the reason', () => {
  const { requests, problems } = organizationRun({ event: 'personAdded', entityEffects: [{ entityId: 'Produto', effects: ['create'] }] });
  assert.deepEqual(requests, []);
  assert.deepEqual(problems.map(item => [item.code, item.severity]), [['ORG_EVENT_NOT_IN_CATALOG', 'review']]);
});

void test('d1_443: a module arrival is the route of today', () => {
  const { requests, problems } = run(consumeLinesOf(INBOUND));
  assert.deepEqual(requests.map(item => item.consumes), ['purchasing.goodsReceived', 'sales.orderClosed']);
  assert.equal(problems.some(item => item.code === 'ORG_EVENT_NOT_IN_CATALOG'), false);
});

void test('d1_443: mdmUpdated on a role with an empty module namespace confirms the receipt and writes nothing', () => {
  const { requests, problems, usecases } = organizationRun({ event: 'mdmUpdated', entityEffects: [{ entityId: 'Produto', effects: ['update'] }] });
  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.consumes, 'organization.mdmUpdated');
  assert.deepEqual(requests[0]?.uses, []);
  assert.equal(requests[0]?.upserts, undefined);
  assert.deepEqual(usecases, []);
  assert.deepEqual(problems.map(item => [item.code, item.severity]), [['ARRIVAL_ORG_NOTHING_TO_WRITE', 'review']]);
  const inactivated = organizationRun({ event: 'mdmInactivated', entityEffects: [{ entityId: 'Produto', effects: ['update'] }] });
  assert.equal(inactivated.requests[0]?.consumes, 'organization.mdmInactivated');
  assert.deepEqual(inactivated.requests[0]?.uses, []);
  const withField = organizationRun(
    { event: 'mdmUpdated', entityEffects: [{ entityId: 'Produto', effects: ['update'] }] },
    productRole({ skuNote: { type: 'string' } }),
  );
  assert.deepEqual(withField.requests, []);
  assert.deepEqual(withField.problems.map(item => item.code), ['ARRIVAL_ORG_MODULE_FIELDS']);
});
