/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/requests50/consumeRequest.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { emitController } from '/_102021_/l2/agentMaterializeL1/emitters/emit.js';
import { consumeMessageTypeName } from '/_102021_/l2/agentMaterializeL1/emitters/connectionCatalog.js';
import { M1_DEFINITION_SCHEMA, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { loadRequestContext, normalizeRequestsTyping, readsPayloadPath, requestGate } from '/_102021_/l2/agentMaterializeL1/steps/requests50/context.js';
import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { requestServiceServes } from '/_102021_/l2/agentMaterializeL1/steps/tests60/context.js';
import { scratchDir, scratchTsconfigExtends } from '/_102021_/l2/agentMaterializeL1/testing/scratchDir.js';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const PROJECT = 102099;
const MODULE = 'stock';
const ROUTE = `${MODULE}.purchasing.goodsReceived`;
const RECORDED = readFileSync(path.join(HERE, 'fixtures/purchasingConsumeRoute.recorded.txt'), 'utf8');
const norm = (ref: string) => ref.replace(/^\//u, '');

// The receiver: it writes a stock move when the goods arrive. The publisher: it declares the event on the receipt it confirms.
const RECEIVER_L4 = `export const stockIntegration = ${JSON.stringify({
  inbound: [{ id: 'goodsReceived', kind: 'event', from: 'purchasing', event: 'goodsReceived', writes: ['StockMove'], effect: 'create', description: 'Goods arrived: stock moves in.' }],
})} as const;`;
const PUBLISHER_L4 = `export const purchasingIntegration = ${JSON.stringify({
  outbound: [{ id: 'goodsReceived', kind: 'event', on: 'Receipt.confirm', to: 'any', description: 'The receipt of goods was confirmed.' }],
})} as const;`;
const RECEIPT = `export const receipt = ${JSON.stringify({ entityId: 'Receipt', fields: [{ id: 'receiptId', type: 'string' }, { id: 'lines', type: 'list' }] })} as const;`;

function envelope(artifactType: string, artifactId: string, data: Record<string, unknown>): M1Definition {
  return { schemaVersion: M1_DEFINITION_SCHEMA, artifactType: artifactType as M1Definition['artifactType'], artifactId, moduleName: MODULE, status: 'pending', dependencies: [], data };
}

function unit(): M12Unit {
  const definition = envelope('requestService', 'purchasing', {
    pageId: 'purchasing',
    requests: [{ route: ROUTE, kind: 'cmd', uses: ['createStockMove'], transaction: 'single', output: [], params: [], rules: [], consumes: 'purchasing.goodsReceived' }],
  });
  return { definition, declared: definition, outputRef: `_${PROJECT}_/l1/${MODULE}/layer_2_application/requests/purchasing.ts`, defRef: `_${PROJECT}_/l1/${MODULE}/layer_2_application/requests/purchasing.defs.ts`, unitId: 'purchasing', layer: 'requests', text: '' } as unknown as M12Unit;
}

function files(overrides: Record<string, string | null> = {}): (ref: string) => Promise<string | null> {
  const base: Record<string, string> = {
    [`_${PROJECT}_/l4/${MODULE}/integration.defs.ts`]: RECEIVER_L4,
    [`_${PROJECT}_/l4/purchasing/integration.defs.ts`]: PUBLISHER_L4,
    [`_${PROJECT}_/l4/purchasing/ontology/Receipt.defs.ts`]: RECEIPT,
  };
  return async ref => {
    const key = norm(ref);
    return key in overrides ? overrides[key] : base[key] ?? null;
  };
}

const ctxOf = (read: (ref: string) => Promise<string | null>) => ({ run: { project: PROJECT, module: MODULE }, units: [unit()], read }) as never;

void test('d1_217 s2: the prompt of a route that receives an event shows the inbound line, the publisher line and the entity it writes', async () => {
  const loaded = await loadRequestContext(ctxOf(files()), unit());
  assert.equal(consumeMessageTypeName('purchasing.goodsReceived'), 'PurchasingGoodsReceivedMessage');
  assert.equal(loaded.contractsInterface, `{ '${ROUTE}': (input: PurchasingGoodsReceivedMessage, ctx: RequestContext) => Promise<{ received: true }> }`);
  assert.match(loaded.human, /## Event purchasing\.goodsReceived \(l4, source\)/u);
  assert.match(loaded.human, /Goods arrived: stock moves in\./u);
  assert.match(loaded.human, /The receipt of goods was confirmed\./u);
  assert.match(loaded.human, /The entity Receipt the publisher writes/u);
  assert.match(loaded.human, /"receiptId"|receiptId/u);
  assert.match(loaded.human, /checks every field of `input\.payload` it uses \(present and of the right type\) and throws a distinct error naming the field when one is missing or wrong, never filling a default value/u);
  assert.match(loaded.human, /the ENVELOPE the runtime passes to the route: `\{ eventId: string; ref: \{ module: string; eventId: string \}; publishedAt: string; payload: \{ … \}/u);
  assert.match(loaded.human, /stock\.purchasing\.goodsReceived → createStockMove/u);
  assert.deepEqual(loaded.serveUses, [{ route: ROUTE, uses: ['createStockMove'] }]);
  assert.deepEqual(loaded.routes.map(route => [route.route, route.kind]), [[ROUTE, 'cmd']]);
  assert.equal(loaded.contractSpecifier, '', 'the message types are declared in the file: nothing to import');
});

void test('d1_217 s2: a publisher with no L4, an event it does not declare and an entity it does not have are distinct errors naming the module', async () => {
  const rejects = (overrides: Record<string, string | null>, pattern: RegExp) => assert.rejects(() => loadRequestContext(ctxOf(files(overrides)), unit()), pattern);
  await rejects({ [`_${PROJECT}_/l4/purchasing/integration.defs.ts`]: null }, /PUBLISHER_NOT_DECLARED: module purchasing has no readable/u);
  await rejects({ [`_${PROJECT}_/l4/purchasing/integration.defs.ts`]: 'export const x = {"outbound":[]} as const;' }, /PUBLISHER_EVENT_NOT_DECLARED: module purchasing does not declare the event goodsReceived/u);
  await rejects({ [`_${PROJECT}_/l4/purchasing/ontology/Receipt.defs.ts`]: null }, /PUBLISHER_ENTITY_UNREAD: .*Receipt\.defs\.ts/u);
});

void test('d1_217 s2: the recorded route passes the gate and calls the usecase in the transaction; one that does not is refused', async () => {
  const loaded = await loadRequestContext(ctxOf(files()), unit());
  const gate = { header: RECORDED.split('\n')[0], contractsInterface: loaded.contractsInterface, routes: loaded.routes, project: PROJECT, moduleName: MODULE, pageId: 'purchasing', serveUses: loaded.serveUses };
  assert.deepEqual(requestGate(RECORDED, gate), []);
  const idle = RECORDED.replace('await createStockMove({ productId: line.productId, quantity: line.quantity }, ctx);', 'void line;');
  assert.ok(requestGate(idle, gate).some(item => item.includes('createStockMove')), 'the route must call its usecase');
  const noTransaction = RECORDED.replace('ctx.data.moduleData.runInTransaction(async () => {', '(async () => {').replace('    });\n    return', '    })();\n    return');
  assert.ok(requestGate(noTransaction, gate).some(item => item.includes('runInTransaction')));
  assert.ok(requestGate(RECORDED.replace('Promise<{ received: true }>', 'Promise<void>'), gate).some(item => item.includes('must be typed')));
  assert.ok(requestGate(`${RECORDED}\nconst gone = await fetch('https://example.test');\n`, gate).some(item => item.includes('fetch')));
});

void test('d1_347 s1: a served route needs no runInTransaction when the platform opens the transaction (serveCm), and still needs it when it does not', async () => {
  const loaded = await loadRequestContext(ctxOf(files()), unit());
  const gate = { header: RECORDED.split('\n')[0], contractsInterface: loaded.contractsInterface, routes: loaded.routes, project: PROJECT, moduleName: MODULE, pageId: 'purchasing', serveUses: loaded.serveUses };
  const noTransaction = RECORDED.replace('ctx.data.moduleData.runInTransaction(async () => {', '(async () => {').replace('    });\n    return', '    })();\n    return');
  assert.ok(requestGate(noTransaction, gate).some(item => item.includes('runInTransaction')), 'the model opens it: as before');
  assert.ok(!requestGate(noTransaction, { ...gate, platformTransaction: true }).some(item => item.includes('runInTransaction')), 'the platform opens it');
  assert.ok(requestGate(noTransaction, { ...gate, platformTransaction: true, serveUses: [] }).some(item => item.includes('runInTransaction')), 'only a served route is exempt');
  // d1_347 s7: a route served to the cm (no `uses`, a process behind it) runs in the transaction serveCm opens too.
  assert.ok(!requestGate(noTransaction, { ...gate, platformTransaction: true, serveUses: [], cmServeRoutes: [gate.routes[0].route] }).some(item => item.includes('runInTransaction')), 'the platform opens it for a cm route');
});

void test('d1_217 s2: the typing of the answer is set by code and imports nothing for a type the file declares', async () => {
  const loaded = await loadRequestContext(ctxOf(files()), unit());
  const loose = RECORDED.replace(/export const requests: [\s\S]*? = \{/u, 'export const requests = {').replace("import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\n", '');
  const typed = normalizeRequestsTyping(loose, loaded.contractsInterface, loaded.contractSpecifier);
  assert.match(typed, /export const requests: \{ 'stock\.purchasing\.goodsReceived': \(input: PurchasingGoodsReceivedMessage, ctx: RequestContext\) => Promise<\{ received: true \}> \} = \{/u);
  assert.match(typed, /import type \{ RequestContext \} from '\/_102034_\/l1\/server\/layer_2_controllers\/contracts\.js';/u);
  assert.equal(/import type \{ PurchasingGoodsReceivedMessage \}/u.test(typed), false, 'no import of a type the file declares');
  assert.equal(/from ''/u.test(typed), false);
});

void test('d1_217 s2: the controller of the route reads the message type the request service exports and validates its fields', async () => {
  const folder = `_${PROJECT}_/l1/${MODULE}/layer_2_application`;
  const service = `export const definition = ${JSON.stringify(unit().definition)} as const;\n`;
  const scope = 'export const definition = {"dependencies":[],"data":{}} as const;\n';
  const read = async (ref: string): Promise<string | null> => {
    const key = norm(ref);
    if (key === `${folder}/requests/purchasing.defs.ts`) return service;
    if (key === `${folder}/requests/purchasing.ts`) return RECORDED;
    if (key.endsWith('/accessScope.defs.ts') || key.endsWith('/authorityMap.defs.ts')) return scope;
    return null;
  };
  // The controller needs the dependencies of the def: scope, authority and the request service.
  const withDeps = async (requestsSource: string | null) => {
    const definition = envelope('httpController', 'purchasing', { pageId: 'purchasing', handlers: [{ route: ROUTE, serviceFunction: ROUTE, grantIds: ['module_purchasing'] }] });
    definition.dependencies = [`${folder}/access/accessScope.defs.ts`, `${folder}/access/authorityMap.defs.ts`, `${folder}/requests/purchasing.defs.ts`];
    return emitController(definition, 'purchasing.ts', async ref => (norm(ref) === `${folder}/requests/purchasing.ts` ? requestsSource : read(ref)));
  };
  const emitted = await withDeps(RECORDED);
  assert.equal('code' in emitted, false, JSON.stringify(emitted));
  if ('code' in emitted) return;
  assert.match(emitted.source, /import type \{ PurchasingGoodsReceivedMessage \} from '\/_102099_\/l1\/stock\/layer_2_application\/requests\/purchasing\.js';/u);
  assert.match(emitted.source, /Promise<BffResponse<\{ received: true \}>>/u);
  assert.match(emitted.source, /'payload\.receiptId', 'payload\.lines', 'payload\.lines\.productId', 'payload\.lines\.quantity'/u, 'the required fields come from the message type, under the payload');
  assert.match(emitted.source, /validateInput\(scoped, \[[^\]]*\], \[[^\]]*\], \[[^\]]*\], \{[^}]*\}, \['payload'\]\)/u, 'a key the type does not list is accepted under the payload only');
  assert.match(emitted.source, /module_purchasing/u);
  // A request service that does not export its message type is a distinct problem, and so is an alias that is not an object.
  const missing = await withDeps(RECORDED.replace('export interface PurchasingGoodsReceivedMessage', 'interface Other'));
  assert.equal('code' in missing ? missing.code : '', 'CONSUMES_MESSAGE_UNREAD');
  const union = await withDeps(RECORDED.replace(/export interface PurchasingGoodsReceivedMessage \{[\s\S]*?\n\}/u, 'export type PurchasingGoodsReceivedMessage = { a: string } | { b: string };'));
  assert.equal('code' in union ? union.code : '', 'CATALOG_INPUT_NOT_OBJECT');
  const unread = await withDeps(null);
  assert.equal('code' in unread ? unread.code : '', 'CONSUMES_REQUESTS_UNREAD');
});

void test('d1_443 s1c: a request that consumes an organization catalogue event shows the catalog line and the thin payload', async () => {
  const receiver = readFileSync(path.join(HERE, 'fixtures/organizationInbound.defs.ts'), 'utf8');
  const route = `${MODULE}.organization.mdmCreated`;
  const definition = envelope('requestService', 'organization', {
    pageId: 'organization',
    requests: [{ route, kind: 'cmd', uses: ['createProduto'], transaction: 'single', output: [], params: [], rules: [], consumes: 'organization.mdmCreated' }],
  });
  const orgUnit = { definition, declared: definition, outputRef: `_${PROJECT}_/l1/${MODULE}/layer_2_application/requests/organization.ts`, defRef: `_${PROJECT}_/l1/${MODULE}/layer_2_application/requests/organization.defs.ts`, unitId: 'organization', layer: 'requests', text: '' } as unknown as M12Unit;
  const read = async (ref: string) => (norm(ref) === `_${PROJECT}_/l4/${MODULE}/integration.defs.ts` ? receiver : null);
  const loaded = await loadRequestContext({ run: { project: PROJECT, module: MODULE }, units: [orgUnit], read } as never, orgUnit);
  assert.match(loaded.human, /"eventId": "mdmCreated"/u);
  assert.match(loaded.human, /"on": "MdmEntity.create"/u);
  assert.match(loaded.human, /\{ mdmId: string; version: number; status: string; tags: string\[\] \}/u);
  assert.equal(/PUBLISHER_NOT_DECLARED/u.test(loaded.human), false);
  const outside = envelope('requestService', 'organization', {
    pageId: 'organization',
    requests: [{ route: `${MODULE}.organization.notAPlatformEvent`, kind: 'cmd', uses: [], transaction: 'single', output: [], params: [], rules: [], consumes: 'organization.notAPlatformEvent' }],
  });
  const outsideUnit = { ...orgUnit, definition: outside, declared: outside } as M12Unit;
  await assert.rejects(() => loadRequestContext({ run: { project: PROJECT, module: MODULE }, units: [outsideUnit], read } as never, outsideUnit), /PLATFORM_EVENT_NOT_IN_CATALOG: event notAPlatformEvent/u);
});

void test('d1_217: a page that receives events has no page test, as a connection page has none', () => {
  assert.equal(requestServiceServes(unit().definition.data), true);
  assert.equal(requestServiceServes({ requests: [{ route: 'x', kind: 'qry' }] }), false);
});

// d1_219 s2: the answer that declares `RequestContext` itself (the route of `conteudo`, T1) got an import beside it and failed with TS2440 three times.
void test('d1_219 s2: a file that declares RequestContext keeps one declaration, and the normalized route compiles', () => {
  const root = path.resolve(HERE, '../../../../..');
  const recorded = readFileSync(path.join(HERE, 'fixtures/localContextConsumeRoute.recorded.txt'), 'utf8');
  const contract = "{ 'conteudo.repoHost.repositorioAlterado': (input: RepoHostRepositorioAlteradoMessage, ctx: RequestContext) => Promise<{ received: true }> }";
  const typed = normalizeRequestsTyping(recorded, contract, '');
  assert.equal(/import type \{ RequestContext \}/u.test(typed), false, 'no import beside the local declaration');
  assert.equal((typed.match(/\btype RequestContext\s*=/gu) ?? []).length, 1);
  // A file that declares nothing still gets the import.
  const plain = normalizeRequestsTyping(RECORDED.replace("import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\n", ''), "{ 'stock.purchasing.goodsReceived': (input: PurchasingGoodsReceivedMessage, ctx: RequestContext) => Promise<{ received: true }> }", '');
  assert.match(plain, /import type \{ RequestContext \} from '\/_102034_\/l1\/server\/layer_2_controllers\/contracts\.js';/u);

  const dir = scratchDir('consume-proof-');
  const tsc = (source: string): string => {
    writeFileSync(path.join(dir, 'route.ts'), source.replace('/_102047_/l1/conteudo/layer_2_application/usecases/updateContentFile.js', './updateContentFile.js'));
    try {
      execFileSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['--pretty', 'false', '-p', path.join(dir, 'tsconfig.json')], { cwd: root, encoding: 'utf8' });
      return '';
    } catch (error) {
      const failed = error as { stdout?: string; stderr?: string };
      return `${failed.stdout ?? ''}${failed.stderr ?? ''}`;
    }
  };
  try {
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ extends: scratchTsconfigExtends, compilerOptions: { noEmit: true, skipLibCheck: true }, files: ['route.ts'] }));
    writeFileSync(path.join(dir, 'updateContentFile.ts'), "import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\nexport async function updateContentFile(input: Record<string, unknown>, ctx: RequestContext): Promise<void> { void input; void ctx; }\n");
    assert.equal(tsc(typed), '');
    const doubled = typed.replace('\n', "\nimport type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';\n");
    assert.match(tsc(doubled), /TS2440/u, 'the old normalization produced exactly this');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

void test('d1_415 s2: the gate refuses an unread from and a literal on a mapped field, and the repair returns that message', async () => {
  const loaded = await loadRequestContext(ctxOf(files()), unit());
  const maps = [
    { route: ROUTE, field: 'StockMove.productId', from: 'Receipt.lines' },
    { route: ROUTE, field: 'StockMove.quantity', from: 'Receipt.qty' },
  ];
  const gate = { header: RECORDED.split('\n')[0], contractsInterface: loaded.contractsInterface, routes: loaded.routes, project: PROJECT, moduleName: MODULE, pageId: 'purchasing', serveUses: loaded.serveUses, inboundMaps: maps };
  const reading = RECORDED.replace(
    'for (const line of input.payload.lines) await createStockMove({ productId: line.productId, quantity: line.quantity }, ctx);',
    'const { lines } = input.payload;\n      const qty = input.payload?.qty ?? input.payload["qty"];\n      for (const line of lines) await createStockMove({ productId: line.productId, quantity: qty }, ctx);',
  );
  assert.equal(readsPayloadPath(reading, ['lines']), true);
  assert.equal(readsPayloadPath(reading, ['qty']), true);
  assert.deepEqual(requestGate(reading, gate).filter(item => item.startsWith('INBOUND_MAP_')), []);
  const unread = reading.replace('const { lines } = input.payload;', 'const lines = input.payload.other;');
  const unreadProblems = requestGate(unread, gate);
  assert.ok(unreadProblems.some(item => item.startsWith('INBOUND_MAP_UNREAD') && item.includes('input.payload.lines') && item.includes('StockMove.productId')));
  const literal = reading.replace('quantity: qty', 'quantity: 3');
  const literalProblems = requestGate(literal, gate);
  assert.ok(literalProblems.some(item => item.startsWith('INBOUND_MAP_LITERAL') && item.includes('StockMove.quantity')));
  assert.deepEqual(requestGate(RECORDED, { header: RECORDED.split('\n')[0], contractsInterface: loaded.contractsInterface, routes: loaded.routes, project: PROJECT, moduleName: MODULE, pageId: 'purchasing', serveUses: loaded.serveUses }), [], 'a route without inboundMaps is gated as today');
  const repaired = await loadRequestContext(ctxOf(files()), unit(), { problems: unreadProblems, previous: unread });
  assert.match(repaired.human, /INBOUND_MAP_UNREAD: route stock\.purchasing\.goodsReceived must read `input\.payload\.lines`/u);
});

void test('d1_415 s2: inboundMaps adds one line per field and a route without it keeps the prompt of today', async () => {
  const plain = await loadRequestContext(ctxOf(files()), unit());
  assert.equal(plain.human.includes('a field of this module'), false);
  assert.equal(plain.human.includes('inboundMaps'), false);
  const mapped = unit();
  const row = (mapped.definition.data.requests as Record<string, unknown>[])[0];
  row.inboundMaps = [
    { field: 'StockMove.productId', from: 'Receipt.lines' },
    { field: 'StockMove.quantity', from: 'Receipt.qty' },
  ];
  const loaded = await loadRequestContext(ctxOf(files()), mapped);
  const eventAt = loaded.human.indexOf('## Event purchasing.goodsReceived (l4, source)');
  const mappedAt = loaded.human.indexOf('## Mapped fields of stock.purchasing.goodsReceived (inboundMaps)');
  assert.ok(eventAt >= 0 && mappedAt > eventAt, 'the mapped section follows the event section of that route');
  assert.match(loaded.human, /`StockMove\.productId` \(a field of this module\) comes from `input\.payload\.lines`/u);
  assert.match(loaded.human, /`StockMove\.quantity` \(a field of this module\) comes from `input\.payload\.qty`/u);
  assert.match(loaded.human, /only from the named path of `input\.payload`/u);
  const stripped = loaded.human.replace(/\n## Mapped fields of stock\.purchasing\.goodsReceived \(inboundMaps\)[\s\S]*?(?=\n## |\n$)/u, '');
  assert.equal(stripped, plain.human, 'without the new section the prompt is the one of a route that has no inboundMaps');
});

void test('d1_425 s3: a fixed value of the def is the literal the call of the usecase carries, exactly; another literal or none is refused; a copy row still refuses a literal', async () => {
  const loaded = await loadRequestContext(ctxOf(files()), unit());
  const maps = [
    { route: ROUTE, field: 'StockMove.productId', from: 'Receipt.lines' },
    { route: ROUTE, field: 'StockMove.kind', value: 'entry' },
  ];
  const gate = { header: RECORDED.split('\n')[0], contractsInterface: loaded.contractsInterface, routes: loaded.routes, project: PROJECT, moduleName: MODULE, pageId: 'purchasing', serveUses: loaded.serveUses, inboundMaps: maps };
  const reading = RECORDED.replace(
    'for (const line of input.payload.lines) await createStockMove({ productId: line.productId, quantity: line.quantity }, ctx);',
    "const { lines } = input.payload;\n      for (const line of lines) await createStockMove({ productId: line.productId, quantity: line.quantity, kind: 'entry' }, ctx);",
  );
  const mine = (code: string) => requestGate(code, gate).filter(item => item.startsWith('INBOUND_'));
  assert.deepEqual(mine(reading), [], 'the exact literal passes');
  assert.deepEqual(mine(reading.replace("kind: 'entry'", 'kind: "entry"')), [], 'the quotes do not matter');
  assert.ok(mine(reading.replace("kind: 'entry'", "kind: 'exit'")).some(item => item.startsWith('INBOUND_VALUE_WRONG') && item.includes('StockMove.kind') && item.includes('"entry"')), 'another literal');
  assert.ok(mine(reading.replace(", kind: 'entry'", '')).some(item => item.startsWith('INBOUND_VALUE_MISSING') && item.includes('StockMove.kind')), 'no literal');
  assert.ok(mine(reading.replace("kind: 'entry'", 'kind: line.kind')).some(item => item.startsWith('INBOUND_VALUE_MISSING')), 'a value read from the message is not the literal');
  assert.ok(mine(reading.replace('productId: line.productId', 'productId: 3')).some(item => item.startsWith('INBOUND_MAP_LITERAL') && item.includes('StockMove.productId')), 'a copy row still refuses a literal');
  assert.ok(mine(reading.replace('const { lines } = input.payload;', 'const lines = input.payload.other;')).some(item => item.startsWith('INBOUND_MAP_UNREAD')), 'and a copy row still must be read');
});

void test('d1_425 s3: the prompt shows a fixed value as the literal to write, and a route with only copy rows keeps the prompt it had', async () => {
  const copy = unit();
  (copy.definition.data.requests as Record<string, unknown>[])[0].inboundMaps = [{ field: 'StockMove.productId', from: 'Receipt.lines' }];
  const before = await loadRequestContext(ctxOf(files()), copy);
  assert.equal(before.human.includes('fixed value'), false);
  const mixed = unit();
  (mixed.definition.data.requests as Record<string, unknown>[])[0].inboundMaps = [{ field: 'StockMove.productId', from: 'Receipt.lines' }, { field: 'StockMove.kind', value: 'entry' }];
  const loaded = await loadRequestContext(ctxOf(files()), mixed);
  assert.match(loaded.human, /- `StockMove\.kind` \(a field of this module\) is the fixed value "entry"\./u);
  assert.match(loaded.human, /A field listed as a fixed value is the exception/u);
  assert.match(loaded.human, /`StockMove\.productId` \(a field of this module\) comes from `input\.payload\.lines`/u);
});
