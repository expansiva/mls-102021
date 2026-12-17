/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';

import { buildUsecaseCatalog, catalogFactsOf, dependenciesForAnswer, usecaseRel, type MappedUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

const MODULE = 'shelf';
const ORPHAN = 'ORPHAN_RULE_SENTENCE_NOT_CITED';
const UNUSED_GRANT = 'ZETA_GRANT_DESCRIPTION_NOT_CITED';
const L4_FILE = 'UNCITED_L4_FILE_BODY';
const SHARED = 'Two routes share this limit.';
const LOCAL = 'One route checks the title.';
const ALPHA = 'Two routes share the alpha check.';

function route(routeId: string, patch: Partial<D2ContractV2Route> & Pick<D2ContractV2Route, 'rules' | 'access'>): ModuleInventory['routes'][number] {
  const pageId = routeId.split('.')[1] ?? 'desk';
  const body: D2ContractV2Route = {
    route: routeId,
    kind: 'qry',
    input: 'export interface In { id: string }',
    output: 'export interface Out { id: string }',
    meta: { output: {}, lists: {}, params: {} },
    rules: patch.rules,
    access: patch.access,
    ...patch,
  };
  return { pageId, routeId, route: body, projections: [] };
}

function inventory(): ModuleInventory {
  return {
    moduleName: MODULE,
    actors: [],
    grants: [
      {
        grantId: 'seeOwn',
        actorRef: 'clerk',
        title: 'See own',
        description: 'The clerk sees the rows of the session.',
        entityRefs: ['Item'],
        scopeMode: 'custom',
        scopeDescription: 'Rows of the session actor.',
        disclosureMode: 'fullRecord',
        disclosureDescription: '',
      },
      {
        grantId: 'zetaScope',
        actorRef: 'clerk',
        title: 'Zeta',
        description: UNUSED_GRANT,
        entityRefs: ['Note'],
        scopeMode: 'custom',
        scopeDescription: 'Zeta rows.',
        disclosureMode: 'fullRecord',
        disclosureDescription: '',
      },
      {
        grantId: 'seeAll',
        actorRef: 'clerk',
        title: 'See all',
        description: 'Every row.',
        entityRefs: ['Item'],
        scopeMode: 'full',
        scopeDescription: '',
        disclosureMode: 'fullRecord',
        disclosureDescription: '',
      },
    ],
    rules: [
      { ruleId: 'alphaRule', text: ALPHA, entities: [] },
      { ruleId: 'localTitle', text: LOCAL, entities: [] },
      { ruleId: 'orphanRule', text: ORPHAN, entities: [] },
      { ruleId: 'sharedLimit', text: SHARED, entities: [] },
    ],
    entities: [],
    routes: [
      route('shelf.desk.listItem', {
        rules: ['sharedLimit', 'localTitle'],
        access: { actors: ['clerk'], grants: ['seeAll'], scope: 'full' },
        jsdoc: { raw: '', purpose: 'List the rows.', input: 'An id.', processing: 'Read the port.', output: 'The rows.' },
      }),
      route('shelf.yard.listItem', {
        rules: ['sharedLimit'],
        access: { actors: ['clerk'], grants: ['seeAll'], scope: 'full' },
      }),
      route('shelf.desk.readItem', {
        rules: [],
        access: { actors: ['clerk'], grants: ['seeOwn', 'seeAll'], scope: 'custom' },
        output: 'export interface Out { id: string; stamp: string }',
      }),
      route('shelf.desk.saveItem', {
        kind: 'cmd',
        writes: 'Item.create',
        rules: ['alphaRule'],
        access: { actors: ['clerk'], grants: [], scope: 'full' },
        output: 'export interface Out { id: string }',
      }),
      route('shelf.yard.saveItem', {
        kind: 'cmd',
        writes: 'Item.create',
        rules: ['alphaRule'],
        access: { actors: ['clerk'], grants: [], scope: 'full' },
      }),
    ],
  };
}

function wrap(object: string): string {
  return `export const definition = ${object} as const;\n`;
}

function stageFiles() {
  return [
    {
      path: `l1/${MODULE}/layer_3_domain/entities/Item.defs.ts`,
      text: wrap(`{
        "artifactType": "l1DomainEntity",
        "artifactId": "Item",
        "data": { "fields": [
          { "path": "title", "type": "string", "required": true, "writtenBy": "module" },
          { "path": "stamp", "type": "string", "required": false, "derived": true, "description": "STAMP_FIELD_PROSE" }
        ] }
      }`),
    },
    {
      path: `l1/${MODULE}/layer_3_domain/errors.defs.ts`,
      text: wrap(`{
        "artifactType": "l1DomainErrors",
        "artifactId": "errors",
        "data": { "errors": [ { "code": "NOT_FOUND", "category": "notFound", "defaultTextEn": "Not found." } ] }
      }`),
    },
    {
      path: `l1/${MODULE}/layer_2_application/ports/ItemPort.defs.ts`,
      text: wrap(`{
        "artifactType": "l1Port",
        "artifactId": "ItemPort",
        "data": { "functions": [
          { "name": "locate_byColumn", "capability": "locate.byColumn", "params": [], "returns": "Item[]", "sentence": "Locate rows.", "writeFields": ["title"], "nullable": ["title"] }
        ] }
      }`),
    },
    {
      path: `l1/${MODULE}/layer_2_application/ports/Ports.defs.ts`,
      text: wrap(`{
        "artifactType": "l1Ports",
        "artifactId": "Ports",
        "data": { "events": [ { "name": "itemCreated", "on": "Item.create", "entity": "Item" } ] }
      }`),
    },
    { path: `l4/${MODULE}/aside.defs.ts`, text: `export const aside = { "body": "${L4_FILE}" } as const;\n` },
  ];
}

void test('catalog keeps scopes, rules and routes, and dependencies follow the answer', () => {
  const catalog = buildUsecaseCatalog(inventory(), stageFiles().filter(file => file.path.includes('layer_3_domain')), stageFiles().filter(file => file.path.includes('/ports/')));
  assert.deepEqual(catalog.scopes.map(item => item.grantId), ['seeOwn', 'zetaScope']);
  assert.deepEqual(catalog.rules.map(item => item.ruleId), ['alphaRule', 'localTitle', 'orphanRule', 'sharedLimit']);
  assert.equal(catalog.routes.some(item => item.routeId === 'shelf.desk.saveItem' && item.writes === 'Item.create'), true);
  assert.equal(usecaseRel('scope:seeOwn'), 'layer_2_application/usecases/scopes/seeOwn.defs.ts');
  assert.equal(usecaseRel('saveItem'), 'layer_2_application/usecases/saveItem.defs.ts');
  const facts = catalogFactsOf(catalog);
  assert.deepEqual(facts?.ports.find(port => port.port === 'ItemPort')?.functions.find(fn => fn.name === 'locate_byColumn')?.writeFields, ['title']);
  assert.equal(facts?.errorCodes.includes('NOT_FOUND'), true);
  const unit: MappedUsecaseUnit = {
    name: 'saveItem', artifactType: 'l1Usecase', rules: { applies: [], calls: [] }, scopes: [], events: [], dependencies: [], package: '', routes: [], entity: 'Item',
  };
  assert.deepEqual(dependenciesForAnswer(catalog, unit, {
    reads: [{ port: 'ItemPort' }], writes: [], calls: [], checks: [], transaction: false,
  }), [
    'l1/shelf/layer_2_application/ports/ItemPort.defs.ts',
    'l1/shelf/layer_3_domain/entities/Item.defs.ts',
  ]);
});
