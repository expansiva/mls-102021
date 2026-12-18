/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

import { emitAssembly, type AssemblyDerived } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { emitEndpoint, endpointTypeReport } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.js';
import { checkUsecaseAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/checkUsecase.js';
import { emitUsecaseFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.js';
import { frameLanguage, unavailableMessage } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/unavailableMessage.js';
import type { L1EndpointDef, L1EndpointFile, L1Need, L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

// A shop with orders and customers: another domain than the one the generator was first used on.
const MLS = fileURLToPath(new URL('../../../../../', import.meta.url));
const PROJECT = 9001;
const MODULE = 'shop';

const need = (needId: string, from: string[]): L1Need => ({
  needId, purpose: needId, params: from.map(item => ({ name: item.split('.').pop() ?? item, type: 'string', from: item })), wants: [], writes: false, rules: [], interpretations: [], paging: null,
});

const route = (name: string, patch: Partial<L1EndpointDef>): L1EndpointDef => ({
  route: `${MODULE}.orders.${name}`, kind: 'qry', status: 'ready', actors: ['clerk'], needs: [], calls: [], authority: [], gaps: [], ...patch,
});

const usecase = (usecaseId: string, input: Record<string, { type: string; required?: boolean }>, writes: boolean, output: Record<string, { type: string; required?: boolean }> = {}): L1UsecaseDef => ({
  artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId, purpose: usecaseId, input, output, actor: { from: 'input.actor' },
  reads: [], checks: [], computes: [], events: [], authority: [], serves: [],
  writes: writes ? [{ entity: 'Order', store: 'table', operation: 'create', fields: [], port: 'OrderPort', function: 'create' }] : [],
} as unknown as L1UsecaseDef);

const USECASES = new Map<string, L1UsecaseDef>([
  ['GetOrder', usecase('GetOrder', { orderId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, false, { 'order.id': { type: 'string', required: true }, 'order.total': { type: 'number', required: true } })],
  ['ListOrders', usecase('ListOrders', { status: { type: "'open' | 'closed'" }, page: { type: 'integer', required: true }, actor: { type: 'SessionActor', required: true } }, false, { 'rows[].id': { type: 'string', required: true }, 'rows[].total': { type: 'number', required: true }, page: { type: 'integer', required: true } })],
  ['PlaceOrder', usecase('PlaceOrder', { customerId: { type: 'string', required: true }, tags: { type: 'string[]' }, note: { type: 'string | null' }, price: { type: 'Money' }, actor: { type: 'SessionActor', required: true } }, true, { 'order.id': { type: 'string', required: true } })],
  ['AuditOrder', usecase('AuditOrder', { orderId: { type: 'string', required: true }, owner: { type: 'string' }, country: { type: 'string' }, extra: { type: 'Currency' }, actor: { type: 'SessionActor', required: true } }, false, { ok: { type: 'boolean', required: true } })],
]);

const call = (as: string, name: string, args: Record<string, string>, want: string[] = []) => ({ as, needId: as, usecase: { name, file: `${MODULE}/layer_2_application/usecases/${name}.defs.ts` }, args, want });

const FILE: L1EndpointFile = {
  artifactType: 'l1Endpoint', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', page: 'orders', contract: `_${PROJECT}_/l2/${MODULE}/web/contracts/orders.defs.ts`,
  routes: [
    // one use case, a record
    route('getOrder', {
      needs: [need('one', ['input.orderId'])], calls: [call('one', 'GetOrder', { orderId: 'input.orderId', actor: 'session.actor' })],
      output: { 'order.id': 'one.order.id', 'order.total': 'one.order.total' }, authority: [{ actor: 'clerk', grant: 'readOrders', entity: 'Order', access: 'read', disclosure: 'fullRecord', for: 'order' }],
    }),
    // one use case, a collection and the page
    route('listOrders', {
      needs: [need('list', ['input.status', 'input.page'])], calls: [call('list', 'ListOrders', { status: 'input.status', page: 'input.page', actor: 'session.actor' })],
      output: { 'orders.items[].id': 'list.rows[].id', 'orders.items[].total': 'list.rows[].total', 'orders.page': 'list.page' }, authority: [{ actor: 'clerk', grant: 'readOrders', entity: 'Order', access: 'read', disclosure: 'fullRecord', for: 'orders' }],
    }),
    // two use cases: the second reads a field of the first; the first writes
    route('placeOrder', {
      kind: 'cmd', actors: ['clerk', 'manager'], needs: [need('place', ['input.customerId', 'input.tags', 'input.note', 'input.price']), need('audit', ['place.order.id'])],
      calls: [call('place', 'PlaceOrder', { customerId: 'input.customerId', tags: 'input.tags', note: 'input.note', price: 'input.price', actor: 'session.actor' }), call('audit', 'AuditOrder', { orderId: 'place.order.id', owner: 'session.person.mdmId', country: 'session.organization.countryCode', actor: 'session.actor' })],
      output: { 'order.id': 'place.order.id', 'audit.ok': 'audit.ok' }, authority: [{ actor: 'manager', grant: 'placeOrders', entity: 'Order', access: 'write', disclosure: 'fullRecord', for: 'order' }],
    }),
    route('refundOrder', {
      status: 'unavailable', actors: ['clerk'],
      unavailable: { code: 'MODULE_DEFINITION_MISSING', status: 501, message: 'internal', details: { missing: [{ cause: 'l4Gap.refundRule', what: 'no refund rule', words: 'A refund is paid back to the card of the order.' }] }, improve: 'l4Gap.refundRule', convention: '37' },
    }),
  ],
};

const GRANTS = [
  { grantId: 'readOrders', actorRef: 'clerk', scopeMode: 'organization' },
  { grantId: 'placeOrders', actorRef: 'manager', scopeMode: 'own' },
];
const ENTITIES = [{ entityId: 'Order', family: 'tdm' as const }, { entityId: 'Customer', family: 'mdm' as const }];

const assemblyText = (): string => emitAssembly({ moduleName: MODULE, project: PROJECT, entities: ENTITIES, grants: GRANTS, events: [{ eventId: 'orderPlaced', entityId: 'Order' }] });
const endpointText = (language: string | undefined = 'en'): string => emitEndpoint({ file: FILE, moduleName: MODULE, project: PROJECT, usecases: USECASES, language });

// ---- a running copy of the generated text: the files are transpiled and run against stubs of what the platform gives
type Mod = Record<string, unknown>;
async function load(source: string, modules: Record<string, Mod>): Promise<Mod> {
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Mod = {};
  const require = (id: string): Mod => { const found = modules[id]; if (!found) throw new Error(`no stub for ${id}`); return found; };
  new Function('exports', 'require', js)(exports, require);
  return exports;
}

const published: string[] = [];
const refuse = { value: false };
interface Run { calls: string[]; contexts: unknown[]; actors: unknown[]; inputs: Array<Record<string, unknown>>; endpoint: Record<string, (envelope: unknown) => Promise<{ ok: boolean; data: unknown }>> }
async function build(): Promise<Run> {
  const { AppError } = await import('/_102034_/l1/server/layer_2_controllers/contracts.js');
  const calls: string[] = [];
  const contexts: unknown[] = [];
  const actors: unknown[] = [];
  const inputs: Array<Record<string, unknown>> = [];
  const stub = (name: string) => async (input: Record<string, unknown>, ports: { order: { ctx: unknown } }): Promise<unknown> => {
    calls.push(name);
    inputs.push(input);
    contexts.push(ports.order.ctx);
    actors.push(input.actor);
    if (name === 'PlaceOrder') await (ports as unknown as { events: { orderPlaced(payload: unknown): Promise<unknown> } }).events.orderPlaced({ id: 'new-1' });
    if (name === 'GetOrder') return { order: { id: String(input.orderId), total: 12 } };
    if (name === 'ListOrders') return { rows: [{ id: 'a', total: 1 }, { id: 'b', total: 2 }], page: Number(input.page) };
    if (name === 'PlaceOrder') return { order: { id: 'new-1' } };
    return { ok: true, saw: input };
  };
  const adapterModule = (cls: string): Mod => ({ [cls]: class { constructor(public repo: unknown, public ctx?: unknown) { if (ctx === undefined) { this.ctx = repo; this.repo = undefined; } } } });
  const base = `/_${PROJECT}_/l1/${MODULE}`;
  const platform: Record<string, Mod> = {
    '/_102034_/l1/server/layer_2_controllers/contracts.js': { AppError },
    '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js': { createMdmFacade: () => ({ marker: 'tx-mdm' }) },
    '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js': { CacheRuntimeMemory: class {} },
    '/_102034_/l1/server/layer_1_external/events/publishModuleEvent.js': { publishModuleEvent: async (ref: { eventId: string }, payload: unknown) => { published.push(`${ref.eventId}:${JSON.stringify(payload)}`); return refuse.value ? { ok: false, code: 'EVENT_REFUSED', message: 'no' } : { ok: true, output: { eventId: 'e-1' } }; } },
    [`${base}/layer_1_external/adapters/OrderAdapter.js`]: adapterModule('OrderAdapter'),
    [`${base}/layer_1_external/adapters/CustomerAdapter.js`]: adapterModule('CustomerAdapter'),
    [`${base}/layer_1_external/persistence/OrderTable.js`]: { tableDefinition: { repositoryName: 'order' } },
  };
  const assembly = await load(assemblyText(), platform);
  const modules: Record<string, Mod> = { ...platform, [`${base}/layer_1_external/assembly.js`]: assembly, [`/${FILE.contract.replace('.defs.ts', '.defs.js')}`]: {} };
  for (const name of USECASES.keys()) modules[`${base}/layer_2_application/usecases/${name}.js`] = { [name.charAt(0).toLowerCase() + name.slice(1)]: stub(name) };
  const endpoint = await load(endpointText(), modules);
  const handlers = Object.fromEntries((endpoint.routes as Array<{ key: string; handler: (envelope: unknown) => Promise<{ ok: boolean; data: unknown }> }>).map(item => [item.key.split('.').pop() as string, item.handler]));
  return { calls, contexts, actors, inputs, endpoint: handlers };
}

const sessionOf = (patch: Record<string, unknown> = {}) => ({ actorScope: [], businessContext: {}, ...patch });
const envelope = (params: unknown, meta: Record<string, unknown> = {}, session: Record<string, unknown> = {}, data?: unknown) => ({
  request: { routine: 'x', params, meta: { source: 'http', verifiedAuthorities: [`${MODULE}:clerk`], ...meta } },
  ctx: {
    sessionContext: sessionOf({ person: { mdmId: 'p-1', email: 'a@b', name: 'A' }, activeCompanyId: 'c-1', ...session }),
    data: data ?? { moduleData: { getTable: async () => ({ marker: 'repo' }) }, runInTransaction: async (callback: (runtime: unknown) => Promise<unknown>) => callback({ moduleData: { getTable: async () => ({ marker: 'tx-repo' }) } }) },
    mdm: { marker: 'outer-mdm' },
  },
});

const refused = async (run: () => Promise<unknown>): Promise<{ code: string; status: number }> => {
  try { await run(); } catch (error) { const item = error as { code?: string; statusCode?: number }; return { code: String(item.code), status: Number(item.statusCode) }; }
  throw new Error('it was not refused');
};

void test('d1_477 s1: the routes of a page are the ones of the def, and a ready route with one use case answers a record', async () => {
  const run = await build();
  assert.deepEqual(Object.keys(run.endpoint).sort(), ['getOrder', 'listOrders', 'placeOrder', 'refundOrder']);
  const answer = await run.endpoint.getOrder!(envelope({ orderId: 'o-7' }));
  assert.deepEqual(answer, { ok: true, data: { order: { id: 'o-7', total: 12 } }, error: null });
  assert.deepEqual(run.calls, ['GetOrder']);
});

void test('d1_477 s1: the output of a collection and of the page is built from the items of the result', async () => {
  const run = await build();
  const answer = await run.endpoint.listOrders!(envelope({ status: 'open', page: 1 }));
  assert.deepEqual(answer.data, { orders: { items: [{ id: 'a', total: 1 }, { id: 'b', total: 2 }], page: 1 } });
});

void test('d1_477 s1: two use cases: the second gets a field of the first, the person of the session and the actor; the one that writes runs in a transaction', async () => {
  const run = await build();
  const outer = envelope({ customerId: 'k-1' }, { verifiedAuthorities: [`${MODULE}:manager`] });
  const answer = await run.endpoint.placeOrder!(outer);
  assert.deepEqual(answer.data, { order: { id: 'new-1' }, audit: { ok: true } });
  assert.deepEqual(run.calls, ['PlaceOrder', 'AuditOrder']);
  const contexts = run.contexts as Array<{ marker?: string; sessionContext?: unknown; data?: unknown; mdm?: { marker?: string } }>;
  // the write got a context made again over the transaction (its data, its MDM facade); the read of the second got the one of the request
  assert.equal(contexts[0]?.mdm?.marker, 'tx-mdm');
  assert.equal(contexts[1]?.mdm?.marker, 'outer-mdm');
});

void test('d1_477 s1: everything a use case that writes receives comes from the transaction: the table is read from the data of the transaction, not from the request', async () => {
  const run = await build();
  const seen: string[] = [];
  const data = {
    moduleData: { getTable: async () => { seen.push('outer'); return { marker: 'repo' }; } },
    runInTransaction: async (callback: (runtime: unknown) => Promise<unknown>) => callback({ moduleData: { getTable: async () => { seen.push('tx'); return { marker: 'tx-repo' }; } } }),
  };
  await run.endpoint.placeOrder!(envelope({ customerId: 'k-1' }, { verifiedAuthorities: [`${MODULE}:manager`] }, {}, data));
  // PlaceOrder (write) opens its ports from the transaction; AuditOrder (read) from the request
  assert.deepEqual(seen, ['tx', 'outer']);
});

void test('d1_477 s1: a route that cannot answer says so in the language of the module, with the code and the details of the def, and calls nothing', async () => {
  const run = await build();
  const error = await run.endpoint.refundOrder!(envelope({})).then(() => null, (item: { code: string; statusCode: number; message: string; details: unknown }) => item);
  assert.ok(error);
  assert.equal(error.code, 'MODULE_DEFINITION_MISSING');
  assert.equal(error.statusCode, 501);
  assert.match(error.message, /This function is not available yet\. A definition is missing in the module for: "A refund is paid back to the card of the order\."/u);
  assert.deepEqual((error.details as { missing: unknown[] }).missing, [{ cause: 'l4Gap.refundRule', what: 'no refund rule', words: 'A refund is paid back to the card of the order.' }]);
  assert.deepEqual(run.calls, []);
});

void test('d1_477 s1: the frame of that message is translated; a language without a frame is English; the words stay the ones of the L4', () => {
  const unavailable = FILE.routes[3]!.unavailable!;
  assert.equal(frameLanguage('pt-BR'), 'pt');
  assert.equal(frameLanguage('es'), 'es');
  assert.equal(frameLanguage('fr-FR'), 'en');
  assert.equal(frameLanguage(undefined), 'en');
  assert.match(unavailableMessage('pt', unavailable), /^Esta função ainda não está disponível\. Falta uma definição no módulo para: "A refund is paid back/u);
  assert.match(unavailableMessage('es', unavailable), /^Esta función aún no está disponible\. Falta una definición en el módulo para: "/u);
  const unfinished = { code: 'ROUTE_UNAVAILABLE' as const, details: { missing: [] } };
  assert.match(unavailableMessage('en', unfinished), /could not be generated/u);
  assert.match(endpointText('pt-BR'), /Esta função ainda não está disponível/u);
});

void test('d1_477 s1: an actor that the route does not allow is refused with 403 before any use case is called, and each cause has its own code', async () => {
  const run = await build();
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 'o' }, { verifiedAuthorities: [`${MODULE}:manager`] }))), { code: 'ACTOR_NOT_ALLOWED', status: 403 });
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 'o' }, { verifiedAuthorities: [] }, { actorScope: [] }))), { code: 'NO_AUTHORITIES', status: 403 });
  assert.deepEqual(run.calls, []);
  // with the role, it goes through
  await run.endpoint.getOrder!(envelope({ orderId: 'o' }));
  assert.deepEqual(run.calls, ['GetOrder']);
});

void test('d1_477 s1: a grant of the scope of the person needs a person in the session; a grant of the organization does not', async () => {
  const run = await build();
  const manager = { verifiedAuthorities: [`${MODULE}:manager`] };
  assert.deepEqual(await refused(() => run.endpoint.placeOrder!(envelope({ customerId: 'k' }, manager, { person: undefined }))), { code: 'PERSON_REQUIRED', status: 403 });
  assert.deepEqual(run.calls, []);
  // the grant of the organization (readOrders) answers with no person
  const answer = await run.endpoint.getOrder!(envelope({ orderId: 'o' }, {}, { person: undefined }));
  assert.equal(answer.ok, true);
});

void test('d1_477 s1c: an origin that is not http (message, test) with no authority and no scope in the session is refused with 403 before any use case is called', async () => {
  const run = await build();
  for (const source of ['message', 'test']) {
    assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 'o' }, { source, verifiedAuthorities: [] }, { actorScope: [] }))), { code: 'ACTOR_NOT_ALLOWED', status: 403 }, source);
    assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 'o' }, { source, verifiedAuthorities: undefined }, { actorScope: undefined }))), { code: 'ACTOR_NOT_ALLOWED', status: 403 }, source);
  }
  assert.deepEqual(run.calls, []);
});

void test('d1_477 s1: the authorities of a session with no verified ones (a test runner) come from the scope of the session', async () => {
  const run = await build();
  const answer = await run.endpoint.getOrder!(envelope({ orderId: 'o' }, { source: 'test', verifiedAuthorities: [] }, { actorScope: [`${MODULE}:clerk`] }));
  assert.equal(answer.ok, true);
});

void test('d1_477 s1: an input outside the shape is refused with 400: not an object, a member the route does not accept, a required member that is absent', async () => {
  const run = await build();
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope('text'))), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 'o', extra: 1 }))), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({}))), { code: 'VALIDATION_ERROR', status: 400 });
  // an optional member may be absent (status of ListOrders), a required one may not (page)
  assert.equal((await run.endpoint.listOrders!(envelope({ page: 2 }))).ok, true);
  assert.deepEqual(await refused(() => run.endpoint.listOrders!(envelope({ status: 'open' }))), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(run.calls, ['ListOrders']);
});

void test('d1_477 s1b: an authority of another module is not an authority here, and over http only what the transport verified counts', async () => {
  const run = await build();
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 'o' }, { verifiedAuthorities: ['other:clerk'] }))), { code: 'ACTOR_NOT_ALLOWED', status: 403 });
  // the scope of the session is filled with a default of the server: over http it is not an authority
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 'o' }, { verifiedAuthorities: [] }, { actorScope: [`${MODULE}:clerk`] }))), { code: 'NO_AUTHORITIES', status: 403 });
  assert.deepEqual(run.calls, []);
});

void test('d1_477 s1b: a session with no person gives the use case a null mdmId, never an empty text', async () => {
  const run = await build();
  await run.endpoint.getOrder!(envelope({ orderId: 'o' }, {}, { person: undefined }));
  await run.endpoint.getOrder!(envelope({ orderId: 'o' }));
  assert.deepEqual((run.actors as Array<{ mdmId: unknown; organization: unknown; roles: unknown }>).map(item => item.mdmId), [null, 'p-1']);
});

void test('d1_477 s1b: the type of the input is shape too: a number as text, a text as number, a literal out of the union, a list of the wrong item, null where the type has no null', async () => {
  const run = await build();
  const place = (params: unknown) => refused(() => run.endpoint.placeOrder!(envelope(params, { verifiedAuthorities: [`${MODULE}:manager`] })));
  assert.deepEqual(await refused(() => run.endpoint.getOrder!(envelope({ orderId: 12 }))), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await refused(() => run.endpoint.listOrders!(envelope({ page: '1' }))), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await refused(() => run.endpoint.listOrders!(envelope({ page: 1.5 }))), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await refused(() => run.endpoint.listOrders!(envelope({ page: 1, status: 'lost' }))), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await place({ customerId: 'k', tags: ['a', 3] }), { code: 'VALIDATION_ERROR', status: 400 });
  // null: refused where the type has none (tags), accepted where it has (note); null in a required member is absent
  assert.deepEqual(await place({ customerId: 'k', tags: null }), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await place({ customerId: null }), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(run.calls, []);
  assert.equal((await run.endpoint.placeOrder!(envelope({ customerId: 'k', tags: ['a'], note: null }, { verifiedAuthorities: [`${MODULE}:manager`] }))).ok, true);
  assert.equal((await run.endpoint.listOrders!(envelope({ page: 1, status: 'open' }))).ok, true);
});

void test('d1_477 s1b: a leaf the contract declares as a whole object accepts its members; a type the code does not know is checked for presence and the report says which', async () => {
  const withObject = emitEndpoint({
    file: { ...FILE, routes: [route('getOrder', { needs: [need('one', ['input.filter'])], calls: [call('one', 'GetOrder', { orderId: 'input.filter', actor: 'session.actor' })], output: { 'order.id': 'one.order.id' } })] },
    moduleName: MODULE, project: PROJECT, language: 'en',
    usecases: new Map([['GetOrder', usecase('GetOrder', { orderId: { type: 'object', required: true }, actor: { type: 'SessionActor', required: true } }, false)]]),
  });
  assert.match(withObject, /types: \{"filter":"object"\}/u);
  const report = endpointTypeReport({ file: FILE, moduleName: MODULE, project: PROJECT, usecases: USECASES, language: 'en' });
  assert.ok(report.includes('AuditOrder: input extra has the type "Currency", emitted as unknown'), report.join('\n'));
});

void test('d1_477 s1b: the publisher of an event is a port of the use case, and it publishes inside the transaction; a refusal of the platform is thrown', async () => {
  const run = await build();
  published.length = 0;
  await run.endpoint.placeOrder!(envelope({ customerId: 'k' }, { verifiedAuthorities: [`${MODULE}:manager`] }));
  assert.deepEqual(published, ['orderPlaced:{"id":"new-1"}']);
  refuse.value = true;
  try {
    const error = await run.endpoint.placeOrder!(envelope({ customerId: 'k' }, { verifiedAuthorities: [`${MODULE}:manager`] })).then(() => null, (item: { code: string }) => item);
    assert.equal(error?.code, 'EVENT_REFUSED');
  } finally { refuse.value = false; }
});

void test('d1_477 s1c: the file of a use case is joined by code: the head (imports, the two types, the signature) is the code\'s, the body and the helpers are the model\'s', () => {
  const file = emitUsecaseFile(USECASES.get('ListOrders')!, { body: "const rows = [];\nreturn { rows, page: input.page };", helpers: 'function unused(): void {}' }, PROJECT, MODULE);
  assert.match(file, /^\/\/\/ <mls fileReference="_9001_\/l1\/shop\/layer_2_application\/usecases\/ListOrders\.ts"/u);
  assert.match(file, /export interface ListOrdersInput \{\n  status\?: 'open' \| 'closed';\n  page: number;\n  actor: SessionActor;\n\}/u);
  assert.match(file, /export type ListOrdersOutput = \{ rows: Array<\{ id: string; total: number \}>; page: number \};/u);
  assert.match(file, /export async function listOrders\(input: ListOrdersInput, ports: Ports\): Promise<ListOrdersOutput> \{\n  const rows = \[\];\n  return \{ rows, page: input\.page \};\n\}\n\nfunction unused\(\): void \{\}\n$/u);
  const placed = emitUsecaseFile(USECASES.get('PlaceOrder')!, { body: 'return { order: { id: "x" } };', helpers: '' }, PROJECT, MODULE);
  assert.match(placed, /tags\?: Array<string>;/u);
  assert.match(placed, /note\?: string \| null;/u);
  assert.match(placed, /price\?: string;/u, 'the money of the platform is a decimal text');
  assert.match(emitUsecaseFile(USECASES.get('AuditOrder')!, { body: 'return { ok: true };', helpers: '' }, PROJECT, MODULE), /extra\?: unknown;/u);
});

void test('d1_477 s1kfb: a check that cites an L4 field throws the description of the field, and the code is the path', () => {
  const def = USECASES.get('PlaceOrder')!;
  const withField = { ...def, checks: [...def.checks, { rule: 'Order.note', when: 'the note is empty', error: 422 as const }] };
  const file = emitUsecaseFile(withField, { body: 'return { order: { id: "x" } };', helpers: '' }, PROJECT, MODULE, {
    rules: {},
    language: 'pt',
    fields: { 'Order.note': 'A nota diz o que falta no pedido.' },
  });
  assert.match(file, /function refuseOrderNote\(\): never \{\n  throw new AppError\("Order\.note", "A nota diz o que falta no pedido\.", 422\);/u);
});

void test('d1_477 s1c: an amount is the decimal text of the platform: a number, or a text that is not a decimal, is refused with 400', async () => {
  const run = await build();
  const place = (price: unknown) => refused(() => run.endpoint.placeOrder!(envelope({ customerId: 'k', price }, { verifiedAuthorities: [`${MODULE}:manager`] })));
  assert.deepEqual(await place(12.5), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await place('12,50'), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(await place('abc'), { code: 'VALIDATION_ERROR', status: 400 });
  assert.deepEqual(run.calls, []);
  for (const price of ['12.50', '0', '-3.1']) assert.equal((await run.endpoint.placeOrder!(envelope({ customerId: 'k', price }, { verifiedAuthorities: [`${MODULE}:manager`] }))).ok, true);
});

void test('d1_477 s1c: the payload of an event is the record of the entity of its `on`', () => {
  const text = assemblyText();
  assert.match(text, /orderPlaced\(payload: OrderRecord\): Promise<\{ eventId: string \}>;/u);
  assert.match(text, /import type \{ CustomerPort, CustomerRecord \}/u);
});

void test('d1_477 s1: the generated files compile with strict, against the real contracts of the platform', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'l1-endpoint-'));
  try {
    const module = path.join(root, 'l1', MODULE);
    const write = (relative: string, text: string): void => { mkdirSync(path.dirname(path.join(root, relative)), { recursive: true }); writeFileSync(path.join(root, relative), text); };
    write(`l1/${MODULE}/layer_2_application/ports/Ports.ts`, "import type { OrderPort, OrderRecord } from './OrderPort.js';\nimport type { CustomerPort } from './CustomerPort.js';\nexport interface SessionActor { mdmId: string | null; organization: string; roles: string[] }\nexport interface Ports { order: OrderPort; customer: CustomerPort; events: { orderPlaced(payload: OrderRecord): Promise<{ eventId: string }> }; readonly sessionActor: SessionActor; transaction<T>(cb: (ports: Ports) => Promise<T>): Promise<T>; }\n");
    write(`l1/${MODULE}/layer_1_external/assembly.ts`, assemblyText());
    write(`l1/${MODULE}/layer_2_application/endpoints/orders.ts`, endpointText());
    write(`l2/${MODULE}/web/contracts/orders.defs.ts`, [
      'export interface OrdersContracts {',
      `  '${MODULE}.orders.getOrder': { kind: 'qry'; input: { orderId: string }; output: { order: { id: string; total: number } } };`,
      `  '${MODULE}.orders.listOrders': { kind: 'qry'; input: { status?: string; page: number }; output: { orders: { items: Array<{ id: string; total: number }>; page: number } } };`,
      `  '${MODULE}.orders.placeOrder': { kind: 'cmd'; input: { customerId: string }; output: { order: { id: string }; audit: { ok: boolean } } };`,
      `  '${MODULE}.orders.refundOrder': { kind: 'cmd'; input: { orderId: string }; output: { done: boolean } };`,
      '}',
    ].join('\n'));
    for (const entity of ENTITIES) {
      write(`l1/${MODULE}/layer_2_application/ports/${entity.entityId}Port.ts`, `export interface ${entity.entityId}Record { id: string; version: number }\nexport interface ${entity.entityId}Port { read_byId(id: string): Promise<${entity.entityId}Record | null> }\n`);
      write(`l1/${MODULE}/layer_1_external/adapters/${entity.entityId}Adapter.ts`, entity.family === 'tdm'
        ? `import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\nimport type { ITableRepository } from '/_102034_/l1/server/layer_1_external/data/moduleDataRuntime.js';\nimport type { ${entity.entityId}Port, ${entity.entityId}Record } from '../../layer_2_application/ports/${entity.entityId}Port.js';\nexport class ${entity.entityId}Adapter implements ${entity.entityId}Port { constructor(private readonly repo: ITableRepository<${entity.entityId}Record>, private readonly ctx: RequestContext) {} async read_byId(id: string) { void this.ctx; return this.repo.findOne({ where: { id } } as never) as never; } }\n`
        : `import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\nimport type { ${entity.entityId}Port } from '../../layer_2_application/ports/${entity.entityId}Port.js';\nexport class ${entity.entityId}Adapter implements ${entity.entityId}Port { constructor(private readonly ctx: RequestContext) {} async read_byId() { void this.ctx; return null; } }\n`);
    }
    write(`l1/${MODULE}/layer_1_external/persistence/OrderTable.ts`, "export const tableDefinition = { repositoryName: 'order' } as const;\n");
    for (const [name, def] of USECASES) {
      const fn = name.charAt(0).toLowerCase() + name.slice(1);
      const body = name === 'AuditOrder' ? 'return { ok: true };' : name === 'PlaceOrder' ? "await ports.events.orderPlaced({ id: 'x', version: 1 });\nreturn { order: { id: 'x' } };" : name === 'GetOrder' ? 'return { order: { id: input.orderId, total: 1 } };' : 'return { rows: [], page: input.page };';
      write(`l1/${MODULE}/layer_2_application/usecases/${name}.ts`, emitUsecaseFile(def, { body, helpers: '' }, PROJECT, MODULE));
      void fn;
    }
    const config = {
      compilerOptions: {
        strict: true, noEmit: true, target: 'ES2022', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, esModuleInterop: true, baseUrl: MLS,
        paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'], '/_102036_/*': ['mls-102036/*'], '/_102027_/*': ['mls-102027/*'], [`/_${PROJECT}_/*`]: [`${root}/*`] },
        typeRoots: [path.join(MLS, 'node_modules/@types')], types: ['node'],
      },
      include: [`${module}/**/*.ts`, `${root}/l2/**/*.ts`],
    };
    writeFileSync(path.join(root, 'tsconfig.json'), JSON.stringify(config));
    let errors = '';
    try { execFileSync(process.execPath, [path.join(MLS, 'node_modules/typescript/bin/tsc'), '-p', path.join(root, 'tsconfig.json'), '--pretty', 'false'], { stdio: 'pipe' }); } catch (error) {
      const failed = error as { stdout?: Buffer; stderr?: Buffer };
      errors = `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
    }
    assert.equal(errors, '', errors.slice(0, 3000));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

void test('d1_477 s3b: the assembly exports `entries` ({ grantId, actorRef }), the shape the platform reads to give the actors of the module to who is logged in; GRANTS is made from the same list, and importing the assembly runs nothing', async () => {
  const { AppError } = await import('/_102034_/l1/server/layer_2_controllers/contracts.js');
  const base = `/_${PROJECT}_/l1/${MODULE}`;
  const modules: Record<string, Mod> = {
    '/_102034_/l1/server/layer_2_controllers/contracts.js': { AppError },
    '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js': { createMdmFacade: () => { throw new Error('ran'); } },
    '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js': { CacheRuntimeMemory: class { constructor() { throw new Error('ran'); } } },
    '/_102034_/l1/server/layer_1_external/events/publishModuleEvent.js': { publishModuleEvent: () => { throw new Error('ran'); } },
    [`${base}/layer_1_external/adapters/OrderAdapter.js`]: { OrderAdapter: class { constructor() { throw new Error('ran'); } } },
    [`${base}/layer_1_external/adapters/CustomerAdapter.js`]: { CustomerAdapter: class { constructor() { throw new Error('ran'); } } },
    [`${base}/layer_1_external/persistence/OrderTable.js`]: { tableDefinition: { repositoryName: 'order' } },
  };
  const assembly = await load(assemblyText(), modules);
  assert.deepEqual(assembly.entries, [{ grantId: 'placeOrders', actorRef: 'manager', scope: 'own' }, { grantId: 'readOrders', actorRef: 'clerk', scope: 'organization' }]);
  assert.deepEqual(assembly.GRANTS, { placeOrders: { actor: 'manager', scope: 'own' }, readOrders: { actor: 'clerk', scope: 'organization' } });
  assert.equal(assemblyText().match(/grantId: "readOrders"/gu)?.length, 1, 'the grants are written once');
});

void test('d1_477 s1f: a path under session.organization is read from the organization of the request context, not from the session', async () => {
  const run = await build();
  const outer = envelope({ customerId: 'k-1' }, { verifiedAuthorities: [`${MODULE}:manager`] }, { organization: 'not the one' });
  (outer.ctx as Record<string, unknown>).organization = { countryCode: 'BR', currency: 'BRL', timezone: 'America/Sao_Paulo' };
  await run.endpoint.placeOrder!(outer);
  const audit = run.inputs.find(item => 'country' in item);
  assert.equal(audit?.country, 'BR', 'the country is the one of ctx.organization');
  assert.equal(audit?.owner, 'p-1', 'a path of the person is still read from the session');
});

void test('d1_477 s2ccb: a route that cites a derived field is filled; a body that uses one the def does not cite is refused', async () => {
  const diner = 'diner';
  const project = 9002;
  const derived = [{ entityId: 'Bill', field: 'details.total' }];
  const sum = usecase('SumBill', { actor: { type: 'SessionActor', required: true } }, false, { 'bill.details.total': { type: 'number', required: true } });
  sum.reads = [{ as: 'bill', entity: 'Bill', store: 'table', capability: 'read.byId', port: 'BillPort', function: 'read_byId' }];
  const count = usecase('CountOpen', { actor: { type: 'SessionActor', required: true } }, false, { open: { type: 'integer', required: true } });
  count.reads = [{ as: 'open', entity: 'Bill', store: 'table', capability: 'count', port: 'BillPort', function: 'countOpen' }];
  const quiet = { body: 'const n = await ports.bill.countOpen();\nreturn { open: n };', helpers: '', unexplained: [] };
  const leaking = { body: 'const rows = await ports.bill.listOpen();\nreturn { open: rows[0].details.total };', helpers: '', unexplained: [] };
  assert.deepEqual(checkUsecaseAnswer(sum, { body: 'const row = await ports.bill.read_byId("b1");\nreturn { bill: { details: { total: row.details.total } } };', helpers: '', unexplained: [] }, derived), []);
  assert.match(checkUsecaseAnswer(count, leaking, derived).join('\n'), /details\.total of Bill is a derived field/u);
  assert.deepEqual(checkUsecaseAnswer(count, quiet, derived), []);

  const file: L1EndpointFile = {
    artifactType: 'l1Endpoint', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', page: 'bills', contract: `_${project}_/l2/${diner}/web/contracts/bills.defs.ts`,
    routes: [
      route('sumBill', { route: `${diner}.bills.sumBill`, needs: [], calls: [call('one', 'SumBill', { actor: 'session.actor' })], output: { 'bill.details.total': 'one.bill.details.total' }, authority: [] }),
      route('countOpen', { route: `${diner}.bills.countOpen`, needs: [], calls: [call('one', 'CountOpen', { actor: 'session.actor' })], output: { open: 'one.open' }, authority: [] }),
    ],
  };
  const usecases = new Map<string, L1UsecaseDef>([['SumBill', sum], ['CountOpen', count]]);
  const endpoint = emitEndpoint({ file, moduleName: diner, project, usecases, language: 'en', derived });
  assert.match(endpoint, /await callRead\(input\.ctx, sumBill, \{ "actor": actor \} as Parameters<typeof sumBill>\[0\], \["Bill"\]\);/u);
  assert.match(endpoint, /await callRead\(input\.ctx, countOpen, \{ "actor": actor \} as Parameters<typeof countOpen>\[0\]\);/u);
  assert.doesNotMatch(endpoint, /countOpen, \{ "actor": actor \} as Parameters<typeof countOpen>\[0\], \["Bill"\]/u);

  const billFns: AssemblyDerived = {
    entityId: 'Bill', fields: ['details.total'], portEntities: ['BillItem'],
    functions: [
      { name: 'read_byId', params: [{ name: 'id', type: 'string' }], returns: 'Row | null', shape: 'one', nullable: true },
      { name: 'listOpen', params: [], returns: 'Row[]', shape: 'list', nullable: false },
      { name: 'countOpen', params: [], returns: 'number', shape: 'none', nullable: false },
    ],
  };
  const assembly = emitAssembly({
    moduleName: diner, project, grants: [{ grantId: 'seeBills', actorRef: 'server', scopeMode: 'organization' }],
    entities: [{ entityId: 'Bill', family: 'tdm' }, { entityId: 'BillItem', family: 'tdm' }], derived: [billFns],
  });
  const base = `/_${project}_/l1/${diner}`;
  const root = mkdtempSync(path.join(tmpdir(), 'l1-s2ccb-'));
  const itemReads: string[] = [];
  try {
    const write = (relative: string, body: string): void => { mkdirSync(path.dirname(path.join(root, relative)), { recursive: true }); writeFileSync(path.join(root, relative), body); };
    write(`l1/${diner}/layer_2_application/ports/Ports.ts`, "import type { BillPort } from './BillPort.js';\nimport type { BillItemPort } from './BillItemPort.js';\nexport interface SessionActor { mdmId: string | null; organization: string; roles: string[] }\nexport interface Ports { bill: BillPort; billItem: BillItemPort; events: Record<string, never>; readonly sessionActor: SessionActor; transaction<T>(cb: (ports: Ports) => Promise<T>): Promise<T>; }\n");
    write(`l1/${diner}/layer_1_external/assembly.ts`, assembly);
    write(`l1/${diner}/layer_2_application/endpoints/bills.ts`, endpoint);
    write(`l2/${diner}/web/contracts/bills.defs.ts`, [
      'export interface BillsContracts {',
      `  '${diner}.bills.sumBill': { kind: 'qry'; input: Record<string, never>; output: { bill: { details: { total: number } } } };`,
      `  '${diner}.bills.countOpen': { kind: 'qry'; input: Record<string, never>; output: { open: number } };`,
      '}',
    ].join('\n'));
    write(`l1/${diner}/layer_2_application/ports/BillPort.ts`, 'export interface BillRecord { id: string; details: { total?: number } }\nexport interface BillPort { read_byId(id: string): Promise<BillRecord | null>; listOpen(): Promise<BillRecord[]>; countOpen(): Promise<number>; }\n');
    write(`l1/${diner}/layer_2_application/ports/BillItemPort.ts`, 'export interface BillItemRecord { id: string; amount: number }\nexport interface BillItemPort { listByBill(ids: string): Promise<BillItemRecord[]>; }\n');
    write(`l1/${diner}/layer_2_application/derived/BillDerived.ts`, "import type { BillRecord } from '../ports/BillPort.js';\nimport type { BillItemPort } from '../ports/BillItemPort.js';\nexport async function fillBillDerived(records: readonly BillRecord[], ports: { billItem: BillItemPort }): Promise<BillRecord[]> { const items = await ports.billItem.listByBill(records.map(record => record.id).join(',')); const total = items.reduce((sum, row) => sum + row.amount, 0); return records.map(record => ({ ...record, details: { total } })); }\n");
    write(`l1/${diner}/layer_2_application/usecases/SumBill.ts`, "import type { Ports } from '../../layer_1_external/assembly.js';\nexport async function sumBill(_input: { actor: unknown }, ports: Ports): Promise<{ bill: { details: { total?: number } } }> { const row = await ports.bill.read_byId('b1'); return { bill: { details: { total: row?.details.total } } }; }\n");
    write(`l1/${diner}/layer_2_application/usecases/CountOpen.ts`, "import type { Ports } from '../../layer_1_external/assembly.js';\nexport async function countOpen(_input: { actor: unknown }, ports: Ports): Promise<{ open: number }> { return { open: await ports.bill.countOpen() }; }\n");
    write(`l1/${diner}/layer_1_external/adapters/BillAdapter.ts`, "import type { BillPort, BillRecord } from '../../layer_2_application/ports/BillPort.js';\nexport class BillAdapter implements BillPort { constructor(private readonly repo: unknown, private readonly ctx: unknown) {} async read_byId(id: string): Promise<BillRecord | null> { void this.repo; void this.ctx; return { id, details: {} }; } async listOpen(): Promise<BillRecord[]> { return []; } async countOpen(): Promise<number> { void this.repo; void this.ctx; return 2; } }\n");
    write(`l1/${diner}/layer_1_external/adapters/BillItemAdapter.ts`, "import type { BillItemPort, BillItemRecord } from '../../layer_2_application/ports/BillItemPort.js';\nexport class BillItemAdapter implements BillItemPort { constructor(private readonly repo: unknown, private readonly ctx: unknown) {} async listByBill(ids: string): Promise<BillItemRecord[]> { void this.repo; void this.ctx; void ids; return [{ id: 'i1', amount: 4 }]; } }\n");
    write(`l1/${diner}/layer_1_external/persistence/BillTable.ts`, "export const tableDefinition = { repositoryName: 'bill' } as const;\n");
    write(`l1/${diner}/layer_1_external/persistence/BillItemTable.ts`, "export const tableDefinition = { repositoryName: 'billItem' } as const;\n");
    const config = {
      compilerOptions: {
        strict: true, noEmit: true, target: 'ES2022', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, esModuleInterop: true, baseUrl: MLS,
        paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'], '/_102036_/*': ['mls-102036/*'], '/_102027_/*': ['mls-102027/*'], [`/_${project}_/*`]: [`${root}/*`] },
        typeRoots: [path.join(MLS, 'node_modules/@types')], types: ['node'],
      },
      include: [path.join(root, 'l1', diner, '**/*.ts'), path.join(root, 'l2', '**/*.ts')],
    };
    writeFileSync(path.join(root, 'tsconfig.json'), JSON.stringify(config));
    let errors = '';
    try { execFileSync(process.execPath, [path.join(MLS, 'node_modules/typescript/bin/tsc'), '-p', path.join(root, 'tsconfig.json'), '--pretty', 'false'], { stdio: 'pipe' }); } catch (error) {
      const failed = error as { stdout?: Buffer; stderr?: Buffer };
      errors = `${failed.stdout?.toString() ?? ''}${failed.stderr?.toString() ?? ''}`;
    }
    assert.equal(errors, '', errors.slice(0, 3000));

    const { AppError } = await import('/_102034_/l1/server/layer_2_controllers/contracts.js');
    const modules: Record<string, Mod> = {
      '/_102034_/l1/server/layer_2_controllers/contracts.js': { AppError },
      '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js': { createMdmFacade: () => ({}) },
      '/_102034_/l1/server/layer_1_external/cache/CacheRuntimeMemory.js': { CacheRuntimeMemory: class {} },
      [`${base}/layer_1_external/persistence/BillTable.js`]: { tableDefinition: { repositoryName: 'bill' } },
      [`${base}/layer_1_external/persistence/BillItemTable.js`]: { tableDefinition: { repositoryName: 'billItem' } },
      [`${base}/layer_1_external/adapters/BillAdapter.js`]: { BillAdapter: class { constructor(public repo: unknown, public ctx: unknown) {} async read_byId(id: string) { return { id, details: {} }; } async listOpen() { return []; } async countOpen() { return 2; } } },
      [`${base}/layer_1_external/adapters/BillItemAdapter.js`]: { BillItemAdapter: class { constructor(public repo: unknown, public ctx: unknown) {} async listByBill(ids: string) { itemReads.push(ids); return [{ id: 'i1', amount: 4 }]; } } },
      [`${base}/layer_2_application/derived/BillDerived.js`]: { fillBillDerived: async (records: Array<{ id: string; details: { total?: number } }>, ports: { billItem: { listByBill(ids: string): Promise<Array<{ amount: number }>> } }) => { const items = await ports.billItem.listByBill(records.map(record => record.id).join(',')); const total = items.reduce((sum, row) => sum + row.amount, 0); return records.map(record => ({ ...record, details: { total } })); } },
    };
    const assemblyMod = await load(assembly, modules);
    const usecaseMod = async (name: string, source: string): Promise<Mod> => load(source, { [`${base}/layer_1_external/assembly.js`]: assemblyMod });
    modules[`${base}/layer_1_external/assembly.js`] = assemblyMod;
    modules[`${base}/layer_2_application/usecases/SumBill.js`] = await usecaseMod('sum', "exports.sumBill = async (_input, ports) => { const row = await ports.bill.read_byId('b1'); return { bill: { details: { total: row && row.details.total } } }; };\n");
    modules[`${base}/layer_2_application/usecases/CountOpen.js`] = await usecaseMod('count', 'exports.countOpen = async (_input, ports) => ({ open: await ports.bill.countOpen() });\n');
    modules[`/_${project}_/l2/${diner}/web/contracts/bills.defs.js`] = {};
    const endpointMod = await load(endpoint, modules);
    const handlers = Object.fromEntries((endpointMod.routes as Array<{ key: string; handler: (envelope: unknown) => Promise<{ data: { bill?: { details: { total?: number } }; open?: number } }> }>).map(item => [item.key.split('.').pop() as string, item.handler]));
    const ctx = { sessionContext: sessionOf({ person: { mdmId: 'p-1' }, activeCompanyId: 'c-1' }), data: { moduleData: { getTable: async () => ({}) }, runInTransaction: async (callback: (runtime: unknown) => Promise<unknown>) => callback({}) }, mdm: {} };
    const request = { request: { routine: 'x', params: {}, meta: { source: 'http', verifiedAuthorities: [`${diner}:clerk`] } }, ctx };
    const summed = await handlers.sumBill!(request);
    assert.equal(summed.data.bill?.details.total, 4);
    assert.deepEqual(itemReads, ['b1']);
    itemReads.length = 0;
    const counted = await handlers.countOpen!(request);
    assert.equal(counted.data.open, 2);
    assert.deepEqual(itemReads, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
