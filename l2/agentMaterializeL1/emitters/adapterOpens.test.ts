/// <mls fileReference="_102021_/l2/agentMaterializeL1/emitters/adapterOpens.test.ts" enhancement="_blank"/>

// d1_418 s4: the port of an entity opens, in `transition`, the process its defs say that transition opens (`opens`). By code, from the defs; no other transition calls anything.

import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';

import type { M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { adapterOpeners, renderAdapter } from '/_102021_/l2/agentMaterializeL1/emitters/emitPersistence.js';

const ENTITY_REF = '_7_/l1/shop/layer_3_domain/entities/order.defs.ts';

function process(processId: string, opens: unknown, moduleName = 'shop'): M1Definition {
  return { schemaVersion: 'x', artifactType: 'workflowProcess', artifactId: processId, moduleName, status: 'pending', dependencies: [], data: { processId, functions: ['openIt'], ...(opens ? { opens } : {}) } } as unknown as M1Definition;
}

const OPENS = { event: 'Order.submit', function: 'openOrderReview', input: { id: 'Order.id', from: 'Order.stage' } };

void test('only a process opened by a transition of this entity, with an input, is an opener, sorted', () => {
  const defs = [
    process('orderReview', OPENS),
    process('otherEntity', { event: 'Parcel.send', function: 'openParcel', input: { id: 'Parcel.id', from: 'Parcel.stage' } }),
    process('noInput', { event: 'Order.cancel', function: 'openCancel' }),
    process('noOpens', null),
    process('another', { event: 'Order.approve', function: 'openApproval', input: { id: 'Order.id', from: 'Order.stage' } }),
  ];
  assert.deepEqual(adapterOpeners('Order', ENTITY_REF, defs), [
    { transitionId: 'approve', function: 'openApproval', specifier: '/_7_/l1/shop/layer_2_application/workflows/another.js', idKey: 'id', idPath: 'id', fromKey: 'from', fromPath: 'stage' },
    { transitionId: 'submit', function: 'openOrderReview', specifier: '/_7_/l1/shop/layer_2_application/workflows/orderReview.js', idKey: 'id', idPath: 'id', fromKey: 'from', fromPath: 'stage' },
  ]);
  assert.deepEqual(adapterOpeners('Parcel', ENTITY_REF, defs).map(item => item.function), ['openParcel']);
  assert.deepEqual(adapterOpeners('Order', '', defs), [], 'no entity file, no import');
  assert.deepEqual(adapterOpeners('Nothing', ENTITY_REF, defs), []);
});

function port(): M1Definition {
  return {
    schemaVersion: 'x', artifactType: 'repositoryPort', artifactId: 'orderRepository', moduleName: 'shop', status: 'pending',
    dependencies: ['_7_/l1/shop/layer_3_domain/entities/order.defs.ts'],
    data: { entityId: 'Order', interfaceName: 'OrderRepository', methods: [{ name: 'create', params: ['Order'], returns: 'Order' }, { name: 'update', params: ['Order'], returns: 'Order' }, { name: 'transition', params: ['Order', 'transitionId'], returns: 'Order' }] },
  } as unknown as M1Definition;
}

const BUILT = {
  definition: { repositoryName: 'shopOrder', primaryKey: ['id'], columns: [] },
  bindings: [{ field: 'id', column: 'id', placement: 'column' }, { field: 'version', column: 'version', placement: 'column' }],
} as never;

function render(openers: Parameters<typeof renderAdapter>[6]): string {
  const out = renderAdapter('_7_/l1/shop/layer_1_external/adapters/persistence/orderRepositoryAdapter.ts', '_7_/l1/shop/layer_2_application/ports/orderRepository.defs.ts', port(), BUILT, [], { objects: [], collections: [] }, openers);
  assert.ok('source' in out, 'code' in out ? `${out.code}: ${out.detail}` : '');
  return out.source;
}

function syntaxErrors(source: string): string[] {
  return (ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).diagnostics ?? []).map(item => ts.flattenDiagnosticMessageText(item.messageText, '\n'));
}

void test('the transition of a port that opens a process calls the function after writing, once, only for the trigger', () => {
  const opener = adapterOpeners('Order', ENTITY_REF, [process('orderReview', OPENS)]);
  const source = render(opener);
  assert.deepEqual(syntaxErrors(source), []);
  assert.match(source, /import \{ openOrderReview \} from '\/_7_\/l1\/shop\/layer_2_application\/workflows\/orderReview\.js';/u);
  assert.match(source, /export function bind\(runtime: IModuleDataRuntime, ctx\?: RequestContext\): OrderRepository/u);
  assert.match(source, /return bind\(ctx\.data\.moduleData, ctx\);/u);
  assert.equal(source.match(/openOrderReview\(/gu)?.length, 1);
  const transition = source.slice(source.indexOf('async transition('), source.indexOf('\n    },', source.indexOf('async transition(')));
  assert.match(transition, /const before = readPath\(fromRow\(stored\), "stage"\);/u);
  assert.match(transition, /if \(transitionId === "submit"\) \{/u);
  assert.match(transition, /await openOrderReview\(\{ id: readPath\(record as unknown as Row, "id"\) as Order\["id"\], from: before as Order\["stage"\] \}, ctx\);/u);
  assert.ok(transition.indexOf('table.update(') < transition.indexOf('openOrderReview('), 'the process opens after the row is written, in the same transaction the port was given');
  assert.match(transition, /PORT_CONTEXT_MISSING/u, 'a port bound without a context says so, never skips');
  assert.equal(source.includes('async create(record: Order): Promise<Order> {\n      const body = withVersion(record as unknown as Row, undefined);\n      const table = await runtime.getTable<Row>(REPOSITORY);\n      rejectDuplicate(await table.findMany(), body);\n      const row = toRow(body);\n      await table.insert({ record: row });\n      return fromRow(row) as unknown as Order;'), true, 'the other methods are untouched');
});

void test('a port with nothing to open is byte for byte what it was: no ctx, no import, no call', () => {
  const plain = render([]);
  assert.equal(plain, render(undefined));
  assert.equal(plain.includes('ctx?: RequestContext'), false);
  assert.match(plain, /return bind\(ctx\.data\.moduleData\);/u);
  assert.equal(plain.includes('workflows/'), false);
  assert.deepEqual(syntaxErrors(plain), []);
  assert.equal(render(adapterOpeners('Order', ENTITY_REF, [process('noInput', { event: 'Order.cancel', function: 'openCancel' })])), plain);
});
