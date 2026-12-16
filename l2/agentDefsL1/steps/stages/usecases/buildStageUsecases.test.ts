/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';

import { applyBffMap, bffMapCatalogText, buildStageUsecases, buildUsecaseCatalog, type StageRouteUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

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

void test('d1_482 s1: names, serves, calls, scope, order, notes and package', () => {
  const built = buildStageUsecases(inventory(), stageFiles());
  assert.deepEqual(built.units.map(unit => `${unit.artifactType}:${unit.name}`), [
    'l1ScopeUsecase:seeOwn',
    'l1ScopeUsecase:zetaScope',
    'l1RuleUsecase:alphaRule',
    'l1RuleUsecase:sharedLimit',
    'l1Usecase:listItem',
    'l1Usecase:readItem',
    'l1Usecase:saveItem',
  ]);

  const list = built.units.find(unit => unit.name === 'listItem') as StageRouteUsecaseUnit;
  assert.deepEqual(list.serves, ['shelf.desk.listItem', 'shelf.yard.listItem']);
  assert.deepEqual(list.rules.applies, ['localTitle']);
  assert.deepEqual(list.rules.calls, ['sharedLimit']);
  assert.equal(list.package.includes(LOCAL), true);
  assert.equal(list.package.includes(SHARED), true);
  assert.equal(list.package.includes('call sharedLimit l1RuleUsecase'), true);
  assert.equal(list.package.includes(ORPHAN), false);
  assert.equal(list.package.includes(UNUSED_GRANT), false);
  assert.equal(list.package.includes(L4_FILE), false);
  assert.equal(list.package.includes('STAMP_FIELD_PROSE'), false);
  assert.equal(list.package.includes('field Item.stamp string required=false derived'), true);
  assert.equal(list.package.includes('port ItemPort.locate_byColumn'), true);
  assert.equal(list.package.includes('writeFields: ["title"]'), true);
  assert.equal(list.package.includes('error NOT_FOUND notFound'), true);
  assert.equal(list.package.includes('jsdoc.purpose: List the rows.'), true);

  const read = built.units.find(unit => unit.name === 'readItem') as StageRouteUsecaseUnit;
  assert.deepEqual(read.scopes, ['seeOwn']);
  assert.equal(read.package.includes('call seeOwn l1ScopeUsecase'), true);
  assert.equal(read.package.includes(UNUSED_GRANT), false);

  const scope = built.units.find(unit => unit.name === 'seeOwn');
  assert.equal(scope?.artifactType, 'l1ScopeUsecase');
  if (scope?.artifactType === 'l1ScopeUsecase') {
    assert.equal(scope.grant, 'seeOwn');
    assert.equal(scope.entity, 'Item');
    assert.equal('serves' in scope, false);
  }
  assert.equal(scope?.package.includes(UNUSED_GRANT), false);
  assert.equal(scope?.package.includes('title: See own'), true);

  const zeta = built.units.find(unit => unit.name === 'zetaScope');
  assert.equal(zeta?.package.includes(UNUSED_GRANT), true);
  assert.equal(zeta?.package.includes(L4_FILE), false);

  const save = built.units.find(unit => unit.name === 'saveItem') as StageRouteUsecaseUnit;
  assert.deepEqual(save.events, [{ name: 'itemCreated', on: 'Item.create', entity: 'Item' }]);
  assert.deepEqual(save.rules.calls, ['alphaRule']);
  assert.deepEqual(save.rules.applies, []);
  assert.equal(save.dependencies.includes('layer_2_application/usecases/alphaRule.defs.ts'), true);
  assert.equal(save.dependencies.includes(`l4/${MODULE}/rules.defs.ts`), true);
  assert.equal(save.dependencies.includes(`l4/${MODULE}/access.defs.ts`), true);

  assert.deepEqual(built.notes, [
    'route shelf.desk.readItem has scope custom and rules []',
    'rule orphanRule has no route',
    'derived Item.stamp is in the output of shelf.desk.readItem and no rule of that route calculates it',
  ]);
});

void test('d1_484 s1: catalog names, cmd pre-map, shared rule, scope path, unused name', () => {
  const source = inventory();
  source.entities = [{
    entityId: 'Item',
    title: 'Item',
    description: '',
    kind: 'record',
    className: 'Item',
    roleTag: '',
    fields: [],
    capabilities: [
      { name: 'register.createOrAttach', description: 'Register a row.' },
      { name: 'locate.byColumn', description: 'Locate rows.' },
    ],
    ruleIds: ['sharedLimit'],
    events: [],
    references: [],
  }];
  source.rules = source.rules.map(rule => rule.ruleId === 'sharedLimit' ? { ...rule, entities: ['Item'] } : rule);
  const catalog = buildUsecaseCatalog(source, [
    journey('stockBin', [
      { stepId: 'keepBin', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep', description: 'Keep the bin.' },
      { stepId: 'openBin', kind: 'act', entity: 'Note', effect: 'create', title: 'Open', description: 'Open the note.' },
    ]),
    journey('restockBin', [
      { stepId: 'keepBin', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep again', description: 'Keep another bin.' },
    ]),
    journey('dropOnce', [
      { stepId: 'dropBin', kind: 'act', entity: 'Item', effect: 'create', title: 'Drop', description: 'Drop the bin.' },
    ]),
    journey('shutOnce', [
      { stepId: 'shutBin', kind: 'act', entity: 'Note', effect: 'create', title: 'Shut', description: 'Shut the note.' },
    ]),
    journey('peekOnce', [
      { stepId: 'peekNote', kind: 'inspect', entity: 'Note', title: 'Peek', description: 'Peek at the note.' },
    ]),
  ], stageFiles().filter(file => file.path.includes('layer_3_domain')), [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
    {
      path: `l1/${MODULE}/layer_2_application/ports/ItemPort.defs.ts`,
      text: wrap(`{
        "artifactType": "l1Port",
        "artifactId": "ItemPort",
        "data": { "functions": [
          { "name": "register_createOrAttach", "capability": "register.createOrAttach", "params": [], "returns": "Item", "sentence": "Register a row.", "writeFields": ["title"] },
          { "name": "locate_byColumn", "capability": "locate.byColumn", "params": [], "returns": "Item[]", "sentence": "Locate rows." }
        ] }
      }`),
    },
  ]);

  const keep = catalog.journeys.find(item => item.entity === 'Item' && item.effect === 'create');
  assert.equal(keep?.name, 'keepBin');
  assert.equal(catalog.journeys.filter(item => item.entity === 'Item' && item.kind === 'act').length, 1);
  assert.deepEqual(keep?.phrases.map(phrase => phrase.journeyId), ['stockBin', 'restockBin', 'dropOnce']);
  const note = catalog.journeys.find(item => item.entity === 'Note' && item.effect === 'create');
  assert.equal(note?.name, 'openBin');

  assert.deepEqual(catalog.capacities.map(item => `${item.name}:${item.writes}`), [
    'itemLocateByColumn:false',
    'itemRegisterCreateOrAttach:true',
  ]);
  assert.equal(catalog.capacities.find(item => item.name === 'itemRegisterCreateOrAttach')?.sentence, 'Register a row.');
  assert.equal(catalog.rules.find(rule => rule.ruleId === 'sharedLimit')?.entity, 'Item');
  assert.deepEqual(catalog.preMap, [{ routeId: 'shelf.desk.saveItem', usecase: 'keepBin' }, { routeId: 'shelf.yard.saveItem', usecase: 'keepBin' }]);

  const scope = catalog.scopes.find(item => item.grantId === 'seeOwn');
  assert.equal(scope?.path, 'layer_2_application/usecases/scopes/seeOwn.defs.ts');

  const mapped = applyBffMap(catalog, {
    routes: [
      { routeId: 'shelf.desk.saveItem', usecases: ['keepBin'] },
      { routeId: 'shelf.yard.saveItem', usecases: ['openBin'] },
      { routeId: 'shelf.desk.listItem', usecases: ['keepBin'] },
    ],
    rules: [
      { ruleId: 'sharedLimit', usecases: ['keepBin', 'openBin'] },
      { ruleId: 'localTitle', usecases: ['keepBin'] },
    ],
    scopes: [{ grantId: 'seeOwn', calledBy: ['keepBin'] }],
  });
  assert.deepEqual(mapped.units.map(unit => `${unit.artifactType}:${unit.name}`), [
    'l1ScopeUsecase:seeOwn',
    'l1RuleUsecase:sharedLimit',
    'l1Usecase:keepBin',
    'l1Usecase:openBin',
  ]);
  assert.equal(mapped.units.some(unit => unit.name === 'peekNote' || unit.name === 'zetaScope'), false);
  const keepUnit = mapped.units.find(unit => unit.name === 'keepBin');
  assert.equal(keepUnit && 'serves' in keepUnit, false);
  assert.deepEqual(keepUnit?.routes, ['shelf.desk.saveItem', 'shelf.desk.listItem']);
  assert.deepEqual(keepUnit?.rules.calls, ['sharedLimit']);
  assert.deepEqual(keepUnit?.rules.applies, ['localTitle']);
  assert.deepEqual(keepUnit?.scopes, ['seeOwn']);
  assert.equal(keepUnit?.dependencies.includes('layer_2_application/usecases/scopes/seeOwn.defs.ts'), true);
  assert.equal(keepUnit?.dependencies.includes('layer_2_application/usecases/sharedLimit.defs.ts'), true);
  assert.deepEqual(keepUnit?.events, [{ name: 'itemCreated', on: 'Item.create', entity: 'Item' }]);
  const openUnit = mapped.units.find(unit => unit.name === 'openBin');
  assert.deepEqual(openUnit?.rules.calls, ['sharedLimit']);
  assert.deepEqual(openUnit?.events, [{ name: 'itemCreated', on: 'Item.create', entity: 'Item' }]);
});

void test('d1_484 s6: the map package quotes the rule sentence and the scope, and drops an ontology rule', () => {
  const source = inventory();
  source.rules = [
    ...source.rules.map(rule => rule.ruleId === 'sharedLimit' ? { ...rule, entities: ['Item'] } : rule),
    { ruleId: 'rule-platform-refused', text: '', entities: ['Item'] },
  ];
  source.routes = source.routes.map(item => item.routeId === 'shelf.desk.listItem'
    ? { ...item, route: { ...item.route, rules: [...item.route.rules, 'rule-platform-refused'] } }
    : item);
  const catalog = buildUsecaseCatalog(source, [
    journey('stockBin', [
      { stepId: 'keepBin', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep', description: 'Keep the bin.' },
    ]),
  ], stageFiles().filter(file => file.path.includes('layer_3_domain')), [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
  ]);
  assert.equal(catalog.rules.some(rule => rule.ruleId === 'rule-platform-refused'), false);
  const seeOwn = catalog.scopes.find(scope => scope.grantId === 'seeOwn');
  assert.equal(seeOwn?.scopeDescription, 'Rows of the session actor.');
  assert.equal(seeOwn?.title, 'See own');
  const text = bffMapCatalogText(catalog);
  assert.equal(text.includes(`- sharedLimit entity Item sentence ${SHARED}`), true);
  assert.equal(text.includes('- scope:seeOwn title See own description The clerk sees the rows of the session. entityRefs Item scopeDescription Rows of the session actor.'), true);
  assert.equal(text.includes('rule-platform-refused'), false);

  const mapped = applyBffMap(catalog, {
    routes: [{ routeId: 'shelf.desk.saveItem', usecases: ['keepBin'] }],
    rules: [{ ruleId: 'sharedLimit', usecases: ['scope:seeOwn', 'keepBin'] }],
    scopes: [{ grantId: 'scope:seeOwn', calledBy: ['keepBin'] }],
  });
  assert.equal(mapped.units.some(unit => unit.artifactType === 'l1ScopeUsecase' && unit.name === 'seeOwn'), true);
  assert.equal(mapped.units.some(unit => unit.name.startsWith('scope:')), false);
});

function journey(journeyId: string, steps: Array<Record<string, string>>): { path: string; text: string } {
  return {
    path: `l4/${MODULE}/journeys/${journeyId}.defs.ts`,
    text: wrap(JSON.stringify({ journeyId, business: { steps } })),
  };
}
