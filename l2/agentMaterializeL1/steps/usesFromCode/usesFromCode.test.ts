/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { applyUsesFromCodeHolds, buildM12Report } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { applyUsesFromCode, mergeReceipts, resolveDefReceipt } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/applyUsesFromCode.js';
import { runUsesFromCode } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/agentM12UsesFromCode.js';
import { calledUsecaseImports, usesFromCodeReport, type UsesFromCodeReport } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.js';

const PROJECT = 900001;
const MOD = 'mod';
const PAGE = 'page';
const ROUTE_A = `${MOD}.${PAGE}.load`;
const ROUTE_B = `${MOD}.${PAGE}.save`;

const usecase = (id: string, entity: string, operation = 'read') => ({
  path: `l1/${MOD}/layer_2_application/usecases/${id}.defs.ts`,
  text: `export const definition = ${JSON.stringify({
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'usecase',
    artifactId: id,
    moduleName: MOD,
    status: 'pending',
    dependencies: [],
    data: { usecaseId: id, entityId: entity, operation, rulesApplied: [], effects: [] },
  })} as const;\n`,
});

const requestDef = (uses: string[]) => ({
  path: `l1/${MOD}/layer_2_application/requests/${PAGE}.defs.ts`,
  text: `export const definition = ${JSON.stringify({
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'requestService',
    artifactId: PAGE,
    moduleName: MOD,
    status: 'pending',
    dependencies: uses.map(id => `_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/${id}.defs.ts`),
    data: {
      pageId: PAGE,
      requests: [
        { route: ROUTE_A, kind: 'qry', uses, output: [{ kind: 'entity', path: 'row', entity: 'EntA' }] },
        { route: ROUTE_B, kind: 'cmd', uses: [], output: [] },
      ],
    },
  })} as const;\n`,
});

const access = (entities: string[]) => `export const access = ${JSON.stringify({
  grants: entities.map(entity => ({
    grantId: `read${entity}`,
    actorRef: 'actorA',
    entityRefs: [entity],
    disclosure: { mode: 'fullRecord' },
    dataScope: { mode: 'organization' },
  })),
})} as const;\n`;

const contract = `export interface PageContracts { '${ROUTE_A}': { access: { actors: ['actorA']; grants: ['readEnt'] } }; '${ROUTE_B}': { access: { actors: ['actorA']; grants: ['readEnt'] } }; }\n`;

const source = (body: string) => ({
  path: `l1/${MOD}/layer_2_application/requests/${PAGE}.ts`,
  text: body,
});

const base = {
  moduleName: MOD,
  project: PROJECT,
  // d1_422: the route that calls readEntB writes EntB, so the grants of EntB are asked for (a read only would ask for none).
  usecaseDefs: [usecase('readEntA', 'EntA'), usecase('readEntB', 'EntB', 'update')],
  contracts: [{ path: `l2/${MOD}/web/contracts/${PAGE}.defs.ts`, text: contract }],
  accessText: access(['EntA', 'EntB']),
};

void test('a called usecase missing from uses is an addition', () => {
  const report = usesFromCodeReport({
    ...base,
    requestDefs: [requestDef(['readEntA'])],
    requestSources: [source([
      `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
      'export const requests = {',
      `  '${ROUTE_A}': async function () { return readEntB({}); },`,
      `  '${ROUTE_B}': async function () { return {}; },`,
      '};',
    ].join('\n'))],
  });
  assert.deepEqual(report.additions, [{
    pageId: PAGE,
    route: ROUTE_A,
    uses: ['readEntB'],
    dependencies: [`_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.defs.ts`],
    newGrants: { readEntB: ['readEntB'] },
  }]);
  assert.deepEqual(report.refusals, []);
  assert.deepEqual(report.handlerGrants, [{ pageId: PAGE, route: ROUTE_A, grantIds: ['readEntB'] }]);
});

void test('an entity the actor cannot read is listed as AUTHORITY_REQUIRED_BY_CODE', () => {
  const report = usesFromCodeReport({
    ...base,
    accessText: access(['EntA']),
    requestDefs: [requestDef([])],
    requestSources: [source([
      `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
      'export const requests = {',
      `  '${ROUTE_A}': async function () { return readEntB({}); },`,
      `  '${ROUTE_B}': async function () { return {}; },`,
      '};',
    ].join('\n'))],
  });
  assert.deepEqual(report.refusals, [{ code: 'AUTHORITY_REQUIRED_BY_CODE', route: ROUTE_A, usecase: 'readEntB', entity: 'EntB' }]);
});

void test('a call that no route function names is charged to every route', () => {
  const report = usesFromCodeReport({
    ...base,
    requestDefs: [requestDef([])],
    requestSources: [source([
      `import { readEntA } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntA.js';`,
      'async function load() { return readEntA({}); }',
      'export const requests = {',
      `  '${ROUTE_A}': async function () { return load(); },`,
      `  '${ROUTE_B}': async function () { return load(); },`,
      '};',
    ].join('\n'))],
  });
  assert.deepEqual(report.additions.map(item => item.route), [ROUTE_A, ROUTE_B]);
  assert.deepEqual(report.additions.map(item => item.uses), [['readEntA'], ['readEntA']]);
});

void test('an access file whose import type precedes the object still yields grants', () => {
  const report = usesFromCodeReport({
    ...base,
    accessText: `import type { X } from './shapes';\n${access(['EntA', 'EntB'])}`,
    requestDefs: [requestDef([])],
    requestSources: [source([
      `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
      'export const requests = {',
      `  '${ROUTE_A}': async function () { return readEntB({}); },`,
      `  '${ROUTE_B}': async function () { return {}; },`,
      '};',
    ].join('\n'))],
  });
  assert.deepEqual(report.refusals, []);
  assert.deepEqual(report.additions.map(item => item.route), [ROUTE_A]);
});

void test('a mapped request type attributes a call to the route that names it', () => {
  const report = usesFromCodeReport({
    ...base,
    requestDefs: [requestDef([])],
    requestSources: [source([
      `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
      `export const requests: { [K in keyof C]: (input: C[K]['input']) => Promise<C[K]['output']> } = {`,
      `  '${ROUTE_A}': async function (input, ctx) { return {}; },`,
      `  '${ROUTE_B}': async function (input, ctx) { return readEntB({}); },`,
      '};',
    ].join('\n'))],
  });
  assert.deepEqual(report.refusals, []);
  assert.deepEqual(report.additions.map(item => item.route), [ROUTE_B]);
  assert.deepEqual(report.additions.map(item => item.uses), [['readEntB']]);
});

void test('import type and an import that is never called are ignored', () => {
  const text = [
    `import type { ReadEntAOutput } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntA.js';`,
    `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
    'export const requests = {',
    `  '${ROUTE_A}': async function () { const row: ReadEntAOutput = { id: '1' }; return row; },`,
    '};',
  ].join('\n');
  assert.deepEqual(calledUsecaseImports(text, MOD), []);
  const report = usesFromCodeReport({
    ...base,
    requestDefs: [requestDef([])],
    requestSources: [source(text)],
  });
  assert.deepEqual(report.additions, []);
  assert.deepEqual(report.refusals, []);
});

const fieldsOnly = `export const access = ${JSON.stringify({
  grants: [{
    grantId: 'readEntB',
    actorRef: 'actorA',
    entityRefs: ['EntB'],
    disclosure: { mode: 'fieldsOnly', allowedFields: ['EntB'], deniedFields: ['EntB.secret'] },
    dataScope: { mode: 'organization' },
  }],
})} as const;\n`;

const entBOntology = {
  EntB: { data: { record: { fields: { name: { type: 'string' }, secret: { type: 'string' } } } } },
};

const fieldsCall = () => source([
  `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
  'export const requests = {',
  `  '${ROUTE_A}': async function () { return readEntB({}); },`,
  `  '${ROUTE_B}': async function () { return {}; },`,
  '};',
].join('\n'));

void test('a fieldsOnly denial resolves when the ontology names the entity fields', () => {
  const report = usesFromCodeReport({
    ...base,
    accessText: fieldsOnly,
    ontology: entBOntology,
    requestDefs: [requestDef([])],
    requestSources: [fieldsCall()],
  });
  assert.equal(report.unresolved, undefined);
  assert.deepEqual(report.refusals, []);
  assert.deepEqual(report.handlerGrants, [{ pageId: PAGE, route: ROUTE_A, grantIds: ['readEntB'] }]);
});

void test('a grant the ontology cannot resolve is unresolved on the report', () => {
  const report = usesFromCodeReport({
    ...base,
    accessText: fieldsOnly,
    requestDefs: [requestDef([])],
    requestSources: [fieldsCall()],
  });
  assert.equal(report.additions.length, 0);
  assert.equal(report.refusals.length, 0);
  assert.match(report.unresolved || '', /^D1_GRANT_DENIED_UNRESOLVED: readEntB EntB/);
});

void test('a page with no l2 contract lists the use and skips the grant', () => {
  const report = usesFromCodeReport({
    ...base,
    contracts: [],
    requestDefs: [requestDef([])],
    requestSources: [source([
      `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
      'export const requests = {',
      `  '${ROUTE_A}': async function () { return readEntB({}); },`,
      `  '${ROUTE_B}': async function () { return {}; },`,
      '};',
    ].join('\n'))],
  });
  assert.equal(report.refusals.length, 0);
  assert.deepEqual(report.handlerGrants, []);
  assert.deepEqual(report.skipped, [{ pageId: PAGE, reason: 'connection page, no l2 contract' }]);
  assert.deepEqual(report.additions, [{
    pageId: PAGE,
    route: ROUTE_A,
    uses: ['readEntB'],
    dependencies: [`_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.defs.ts`],
    newGrants: { readEntB: [] },
  }]);
});

void test('newGrants names only the usecase whose entity is not already granted', () => {
  const report = usesFromCodeReport({
    ...base,
    usecaseDefs: [usecase('readEntA', 'EntA'), usecase('readEntA2', 'EntA'), usecase('readEntB', 'EntB', 'update')],
    requestDefs: [requestDef(['readEntA'])],
    requestSources: [source([
      `import { readEntA2 } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntA2.js';`,
      `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
      'export const requests = {',
      `  '${ROUTE_A}': async function () { return readEntA2(readEntB({})); },`,
      `  '${ROUTE_B}': async function () { return {}; },`,
      '};',
    ].join('\n'))],
  });
  assert.equal(report.refusals.length, 0);
  assert.deepEqual(report.additions.map(item => item.newGrants), [{ readEntA2: [], readEntB: ['readEntB'] }]);
  assert.deepEqual(report.handlerGrants, [{ pageId: PAGE, route: ROUTE_A, grantIds: ['readEntB'] }]);
});

void test('a thrown report fails the step and records the error', async () => {
  const written: string[] = [];
  const done = await runUsesFromCode({
    report: async () => { throw new Error('stor read exploded'); },
    write: async text => { written.push(text); },
  });
  assert.equal(done.status, 'failed');
  assert.match(done.trace, /usesFromCode: page stopped: stor read exploded/);
  assert.deepEqual(JSON.parse(written[0]), { error: 'stor read exploded' });
});

const SCHEMA = '2026-09-24-d1-definition-v2';
const requestPath = `_${PROJECT}_/l1/${MOD}/layer_2_application/requests/${PAGE}.defs.ts`;
const controllerPath = `_${PROJECT}_/l1/${MOD}/layer_1_external/adapters/http/controllers/${PAGE}.defs.ts`;

const writableRequest = (uses: string[]) => ({
  path: requestPath,
  text: `export const definition = ${JSON.stringify({
    schemaVersion: SCHEMA,
    artifactType: 'requestService',
    artifactId: PAGE,
    moduleName: MOD,
    status: 'pending',
    dependencies: uses.map(id => `_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/${id}.defs.ts`),
    data: {
      pageId: PAGE,
      requests: [
        {
          route: ROUTE_A, kind: 'qry', uses, transaction: 'single', params: [], rules: [],
          output: [{ kind: 'entity', path: 'row', entity: 'EntA', fields: [] }],
        },
        {
          route: ROUTE_B, kind: 'cmd', uses: [], transaction: 'single', params: [], rules: [],
          output: [{ kind: 'entity', path: 'row', entity: 'EntA', fields: [] }],
        },
      ],
    },
  })} as const;\n`,
});

const writableController = (grantIds: string[]) => ({
  path: controllerPath,
  text: `export const definition = ${JSON.stringify({
    schemaVersion: SCHEMA,
    artifactType: 'httpController',
    artifactId: PAGE,
    moduleName: MOD,
    status: 'pending',
    dependencies: [],
    data: {
      pageId: PAGE,
      handlers: [
        { route: ROUTE_A, kind: 'query', grantIds, serviceFunction: 'load' },
        { route: ROUTE_B, kind: 'command', grantIds: ['readEntA'], serviceFunction: 'save' },
      ],
    },
  })} as const;\n`,
});

const additionReport = (refusals: UsesFromCodeReport['refusals'] = []): UsesFromCodeReport => ({
  additions: [{
    pageId: PAGE,
    route: ROUTE_A,
    uses: ['readEntB'],
    dependencies: [`_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.defs.ts`],
    newGrants: { readEntB: ['readEntB'] },
  }],
  handlerGrants: refusals.length ? [] : [{ pageId: PAGE, route: ROUTE_A, grantIds: ['readEntB'] }],
  refusals,
  skipped: [],
});

void test('an addition with no refusal is written through the commit', async () => {
  const commits: Array<{ pageId: string; parts: readonly { defPath: string; source: string }[] }> = [];
  const applied = await applyUsesFromCode({
    project: PROJECT,
    report: additionReport(),
    requestDefs: [writableRequest(['readEntA'])],
    controllerDefs: [writableController(['readEntA'])],
    commit: async (pageId, parts) => { commits.push({ pageId, parts }); return { issues: [] }; },
  });
  assert.deepEqual(applied, { kind: 'written', pages: [PAGE] });
  assert.equal(commits.length, 1);
  const request = commits[0].parts.find(part => part.defPath === requestPath)!;
  const controller = commits[0].parts.find(part => part.defPath === controllerPath)!;
  assert.match(request.source, /readEntB/);
  assert.match(request.source, /usecases\/readEntB\.defs\.ts/);
  assert.match(controller.source, /readEntB/);
});

void test('a refusal writes nothing', async () => {
  let called = false;
  const applied = await applyUsesFromCode({
    project: PROJECT,
    report: additionReport([{ code: 'AUTHORITY_REQUIRED_BY_CODE', route: ROUTE_A, usecase: 'readEntB', entity: 'EntB' }]),
    requestDefs: [writableRequest([])],
    controllerDefs: [writableController(['readEntA'])],
    commit: async () => { called = true; return { issues: [] }; },
  });
  assert.equal(called, false);
  assert.deepEqual(applied, { kind: 'refused', messages: [`route ${ROUTE_A} cannot use readEntB: the actor has no grant on EntB`] });
});

void test('a failed commit stops the page and writes nothing further', async () => {
  const applied = await applyUsesFromCode({
    project: PROJECT,
    report: additionReport(),
    requestDefs: [writableRequest(['readEntA'])],
    controllerDefs: [writableController(['readEntA'])],
    commit: async () => { throw new Error('receipt refused'); },
  });
  assert.deepEqual(applied, { kind: 'failed', pageId: PAGE, message: 'receipt refused', writtenPages: [] });
});

void test('a connection page is not written', async () => {
  let called = false;
  const applied = await applyUsesFromCode({
    project: PROJECT,
    report: {
      additions: [{
        pageId: PAGE,
        route: ROUTE_A,
        uses: ['readEntB'],
        dependencies: [`_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.defs.ts`],
        newGrants: { readEntB: [] },
      }],
      handlerGrants: [],
      refusals: [],
      skipped: [{ pageId: PAGE, reason: 'connection page, no l2 contract' }],
    },
    requestDefs: [writableRequest([])],
    controllerDefs: [writableController(['readEntA'])],
    commit: async () => { called = true; return { issues: [] }; },
  });
  assert.equal(called, false);
  assert.equal(applied.kind, 'idle');
});

void test('a failed commit fails the step and does not emit the controller', async () => {
  const emitted: string[][] = [];
  const done = await runUsesFromCode({
    report: async () => additionReport(),
    write: async () => {},
    apply: async () => ({ kind: 'failed', pageId: PAGE, message: 'receipt refused', writtenPages: [] }),
    emit: async pages => { emitted.push([...pages]); },
  });
  assert.equal(done.status, 'failed');
  assert.match(done.trace, /page page stopped: receipt refused/);
  assert.deepEqual(emitted, []);
});

void test('a def with no progress receipt uses the adopted receipt', () => {
  const resolved = resolveDefReceipt({ adopted: 'sha256:adopted', progress: '' }, () => true);
  assert.deepEqual(resolved, { hash: 'sha256:adopted' });
});

void test('a def with no receipt in any source is absent', () => {
  const resolved = resolveDefReceipt({ adopted: '', progress: '', snapshot: '', writer: '' }, () => true);
  assert.deepEqual(resolved, { absent: true });
});

void test('a progress hash that does not match the disk is not a receipt', () => {
  const resolved = resolveDefReceipt({ progress: 'sha256:stale' }, () => false);
  assert.deepEqual(resolved, { absent: true });
});

void test('an adopted hash that does not match the disk stops the page', () => {
  const resolved = resolveDefReceipt({ adopted: 'sha256:adopted', progress: 'sha256:stale' }, () => false);
  assert.deepEqual(resolved, { mismatch: true });
});

void test('a page with no receipt is not written and the step completes', async () => {
  const written: string[] = [];
  const done = await runUsesFromCode({
    report: async () => additionReport(),
    write: async text => { written.push(text); },
    apply: async () => ({ kind: 'idle', notes: [`page ${PAGE} was not written: no D1 receipt for l1/${MOD}/layer_2_application/requests/${PAGE}.defs.ts`] }),
  });
  assert.equal(done.status, 'completed');
  assert.match(done.trace, /no D1 receipt/);
  assert.match(written.at(-1) || '', /notWritten/);
});

void test('a commit keeps the receipts of the defs it does not rewrite', () => {
  const prior = new Map([
    [`l1/${MOD}/layer_1_external/adapters/http/controllers/other.defs.ts`, 'sha256:other'],
    [`l1/${MOD}/layer_1_external/adapters/http/controllers/${PAGE}.defs.ts`, 'sha256:old'],
  ]);
  const next = mergeReceipts(prior, [{ defPath: `_${PROJECT}_/l1/${MOD}/layer_1_external/adapters/http/controllers/${PAGE}.defs.ts`, hash: 'sha256:new' }]);
  assert.equal(next.get(`l1/${MOD}/layer_1_external/adapters/http/controllers/other.defs.ts`), 'sha256:other');
  assert.equal(next.get(`l1/${MOD}/layer_1_external/adapters/http/controllers/${PAGE}.defs.ts`), 'sha256:new');
  assert.equal(prior.get(`l1/${MOD}/layer_1_external/adapters/http/controllers/${PAGE}.defs.ts`), 'sha256:old');
});

void test('a report with no usesFromCode hold stays complete', () => {
  const absent = buildM12Report(PROJECT, MOD, [], [], [], null);
  applyUsesFromCodeHolds(absent, null);
  assert.equal(absent.status, 'complete');
  const empty = buildM12Report(PROJECT, MOD, [], [], [], null);
  applyUsesFromCodeHolds(empty, { refusals: [], notWritten: [] });
  assert.equal(empty.status, 'complete');
  assert.deepEqual(empty.open, []);
});

void test('notWritten, a refusal, unresolved and an error make the report partial', () => {
  const report = buildM12Report(PROJECT, MOD, [], [], [], null);
  applyUsesFromCodeHolds(report, {
    notWritten: [`page ${PAGE} was not written: no D1 receipt for the request def`],
    refusals: [{ route: ROUTE_A, usecase: 'readEntB', entity: 'EntB' }],
    unresolved: 'grants missing',
    error: 'write failed',
  });
  assert.equal(report.status, 'partial');
  assert.equal(report.open[0]?.unitId, PAGE);
  assert.equal(report.open[0]?.status, 'blocked');
  assert.equal(report.open[1]?.unitId, ROUTE_A);
  assert.match(report.open[1]?.diagnostic || '', /no grant on EntB/);
  assert.deepEqual(report.open.map(item => item.code), [
    'USES_FROM_CODE_NOT_WRITTEN',
    'AUTHORITY_REQUIRED_BY_CODE',
    'USES_FROM_CODE_UNRESOLVED',
    'USES_FROM_CODE_UNRESOLVED',
  ]);
});

void test('d1_422: a usecase the code adds that only reads an entity the route does not show asks for no grant and is not refused', () => {
  const report = usesFromCodeReport({
    ...base,
    usecaseDefs: [usecase('readEntA', 'EntA'), usecase('readEntB', 'EntB', 'list')],
    requestDefs: [requestDef(['readEntA'])],
    requestSources: [source([
      `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
      'export const requests = {',
      `  '${ROUTE_A}': async function () { return readEntB({}); },`,
      `  '${ROUTE_B}': async function () { return {}; },`,
      '};',
    ].join('\n'))],
  });
  assert.equal(report.refusals.length, 0);
  assert.deepEqual(report.handlerGrants, []);
});

// d1_428: the usecases the code calls beyond the PLAN stay in `accumulated` after the def has them (round two finds no addition, and the record must not be lost).
const CODE_B = [
  `import { readEntB } from '/_${PROJECT}_/l1/${MOD}/layer_2_application/usecases/readEntB.js';`,
  'export const requests = {',
  `  '${ROUTE_A}': async function () { return readEntB({}); },`,
  `  '${ROUTE_B}': async function () { return {}; },`,
  '};',
].join('\n');

void test('d1_428: round one adds readEntB; round two (the def already has it) has no addition and still accumulates it against the plan', () => {
  const plan = new Map([[ROUTE_A, ['readEntA']], [ROUTE_B, []]]);
  const one = usesFromCodeReport({ ...base, plan, requestDefs: [requestDef(['readEntA'])], requestSources: [source(CODE_B)] });
  assert.deepEqual(one.accumulated, [{ pageId: PAGE, route: ROUTE_A, uses: ['readEntB'] }]);
  assert.equal(one.additions.length, 1);
  const two = usesFromCodeReport({ ...base, plan, requestDefs: [requestDef(['readEntA', 'readEntB'])], requestSources: [source(CODE_B)] });
  assert.deepEqual(two.additions, [], 'the def has it: nothing to add (as before)');
  assert.deepEqual(two.accumulated, [{ pageId: PAGE, route: ROUTE_A, uses: ['readEntB'] }], 'the plan still does not name it');
});

void test('d1_428: a use the plan names is not accumulated; without a plan the def stands for it; no call beyond the plan leaves the field out', () => {
  const named = usesFromCodeReport({ ...base, plan: new Map([[ROUTE_A, ['readEntA', 'readEntB']]]), requestDefs: [requestDef(['readEntA', 'readEntB'])], requestSources: [source(CODE_B)] });
  assert.equal(named.accumulated, undefined);
  const noPlan = usesFromCodeReport({ ...base, requestDefs: [requestDef(['readEntA', 'readEntB'])], requestSources: [source(CODE_B)] });
  assert.equal(noPlan.accumulated, undefined, 'the def has readEntB and no plan says otherwise: as before');
  const noPlanRoute = usesFromCodeReport({ ...base, requestDefs: [requestDef(['readEntA'])], requestSources: [source(CODE_B)] });
  assert.deepEqual(noPlanRoute.accumulated, [{ pageId: PAGE, route: ROUTE_A, uses: ['readEntB'] }]);
});
