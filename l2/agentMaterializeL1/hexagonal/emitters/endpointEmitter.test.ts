/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

import { emitAssembly } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/assemblyEmitter.js';
import { emitEndpoint } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/endpointEmitter.js';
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

const usecase = (usecaseId: string, input: Record<string, { type: string; required?: boolean }>, writes: boolean): L1UsecaseDef => ({
  artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId, purpose: usecaseId, input, output: {}, actor: { from: 'input.actor' },
  reads: [], checks: [], computes: [], events: [], authority: [], serves: [],
  writes: writes ? [{ entity: 'Order', store: 'table', operation: 'create', fields: [], port: 'OrderPort', function: 'create' }] : [],
} as unknown as L1UsecaseDef);

const USECASES = new Map<string, L1UsecaseDef>([
  ['GetOrder', usecase('GetOrder', { orderId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, false)],
  ['ListOrders', usecase('ListOrders', { status: { type: 'string' }, page: { type: 'number', required: true }, actor: { type: 'SessionActor', required: true } }, false)],
  ['PlaceOrder', usecase('PlaceOrder', { customerId: { type: 'string', required: true }, actor: { type: 'SessionActor', required: true } }, true)],
  ['AuditOrder', usecase('AuditOrder', { orderId: { type: 'string', required: true }, owner: { type: 'string' }, actor: { type: 'SessionActor', required: true } }, false)],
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
      kind: 'cmd', actors: ['clerk', 'manager'], needs: [need('place', ['input.customerId']), need('audit', ['place.order.id'])],
      calls: [call('place', 'PlaceOrder', { customerId: 'input.customerId', actor: 'session.actor' }), call('audit', 'AuditOrder', { orderId: 'place.order.id', owner: 'session.person.mdmId', actor: 'session.actor' })],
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

const assemblyText = (): string => emitAssembly({ moduleName: MODULE, project: PROJECT, entities: ENTITIES, grants: GRANTS });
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

interface Run { calls: string[]; contexts: unknown[]; endpoint: Record<string, (envelope: unknown) => Promise<{ ok: boolean; data: unknown }>> }
async function build(): Promise<Run> {
  const { AppError } = await import('/_102034_/l1/server/layer_2_controllers/contracts.js');
  const calls: string[] = [];
  const contexts: unknown[] = [];
  const stub = (name: string) => async (input: Record<string, unknown>, ports: { order: { ctx: unknown } }): Promise<unknown> => {
    calls.push(name);
    contexts.push(ports.order.ctx);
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
    [`${base}/layer_1_external/adapters/OrderAdapter.js`]: adapterModule('OrderAdapter'),
    [`${base}/layer_1_external/adapters/CustomerAdapter.js`]: adapterModule('CustomerAdapter'),
    [`${base}/layer_1_external/persistence/OrderTable.js`]: { tableDefinition: { repositoryName: 'order' } },
  };
  const assembly = await load(assemblyText(), platform);
  const modules: Record<string, Mod> = { ...platform, [`${base}/layer_1_external/assembly.js`]: assembly, [`/${FILE.contract.replace('.defs.ts', '.defs.js')}`]: {} };
  for (const name of USECASES.keys()) modules[`${base}/layer_2_application/usecases/${name}.js`] = { [name.charAt(0).toLowerCase() + name.slice(1)]: stub(name) };
  const endpoint = await load(endpointText(), modules);
  const handlers = Object.fromEntries((endpoint.routes as Array<{ key: string; handler: (envelope: unknown) => Promise<{ ok: boolean; data: unknown }> }>).map(item => [item.key.split('.').pop() as string, item.handler]));
  return { calls, contexts, endpoint: handlers };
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
  assert.match(error.message, /This function is not available yet: the module definition still has to say: "A refund is paid back to the card of the order\."/u);
  assert.deepEqual((error.details as { missing: unknown[] }).missing, [{ cause: 'l4Gap.refundRule', what: 'no refund rule', words: 'A refund is paid back to the card of the order.' }]);
  assert.deepEqual(run.calls, []);
});

void test('d1_477 s1: the frame of that message is translated; a language without a frame is English; the words stay the ones of the L4', () => {
  const unavailable = FILE.routes[3]!.unavailable!;
  assert.equal(frameLanguage('pt-BR'), 'pt');
  assert.equal(frameLanguage('es'), 'es');
  assert.equal(frameLanguage('fr-FR'), 'en');
  assert.equal(frameLanguage(undefined), 'en');
  assert.match(unavailableMessage('pt', unavailable), /^Esta função ainda não está disponível: falta definir no módulo: "A refund is paid back/u);
  assert.match(unavailableMessage('es', unavailable), /^Esta función aún no está disponible: falta definir en el módulo: "/u);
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

void test('d1_477 s1: the generated files compile with strict, against the real contracts of the platform', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'l1-endpoint-'));
  try {
    const module = path.join(root, 'l1', MODULE);
    const write = (relative: string, text: string): void => { mkdirSync(path.dirname(path.join(root, relative)), { recursive: true }); writeFileSync(path.join(root, relative), text); };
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
      write(`l1/${MODULE}/layer_2_application/usecases/${name}.ts`, `import type { Ports } from '../../layer_1_external/assembly.js';\nimport type { SessionActor } from '../../layer_1_external/assembly.js';\nexport async function ${fn}(input: { ${Object.keys(def.input).map(key => `${key}${def.input[key]?.required ? '' : '?'}: ${key === 'actor' ? 'SessionActor' : 'unknown'}`).join('; ')} }, ports: Ports): Promise<Record<string, unknown>> { void input; void ports; return {}; }\n`);
    }
    const config = {
      compilerOptions: {
        strict: true, noEmit: true, target: 'ES2022', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, esModuleInterop: true, baseUrl: MLS,
        paths: { '/_102034_/*': ['mls-102034/*'], '/_102029_/*': ['mls-102029/*'], '/_102021_/*': ['mls-102021/*'], [`/_${PROJECT}_/*`]: [`${root}/*`] },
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
