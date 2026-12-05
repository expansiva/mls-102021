/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { runUsesFromCode } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/agentM12UsesFromCode.js';
import { calledUsecaseImports, usesFromCodeReport } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.js';

const PROJECT = 900001;
const MOD = 'mod';
const PAGE = 'page';
const ROUTE_A = `${MOD}.${PAGE}.load`;
const ROUTE_B = `${MOD}.${PAGE}.save`;

const usecase = (id: string, entity: string) => ({
  path: `l1/${MOD}/layer_2_application/usecases/${id}.defs.ts`,
  text: `export const definition = ${JSON.stringify({
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'usecase',
    artifactId: id,
    moduleName: MOD,
    status: 'pending',
    dependencies: [],
    data: { usecaseId: id, entityId: entity, operation: 'read', rulesApplied: [], effects: [] },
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
  usecaseDefs: [usecase('readEntA', 'EntA'), usecase('readEntB', 'EntB')],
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
    usecaseDefs: [usecase('readEntA', 'EntA'), usecase('readEntA2', 'EntA'), usecase('readEntB', 'EntB')],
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

void test('a thrown report still completes and records the error', async () => {
  const written: string[] = [];
  const done = await runUsesFromCode({
    report: async () => { throw new Error('stor read exploded'); },
    write: async text => { written.push(text); },
  });
  assert.equal(done.status, 'completed');
  assert.match(done.trace, /usesFromCode: report failed \(report only, nothing else is blocked\): stor read exploded/);
  assert.deepEqual(JSON.parse(written[0]), { error: 'stor read exploded' });
});
