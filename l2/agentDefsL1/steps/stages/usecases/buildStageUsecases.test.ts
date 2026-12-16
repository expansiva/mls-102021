/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';

import { applyBffMap, assembleCodeMap, bffMapCatalogText, buildBffMap, buildStageUsecases, buildUsecaseCatalog, catalogFactsOf, checkActorRules, checkCodeBffMap, dependenciesForAnswer, usecaseRel, type BffMap, type StageRouteUsecaseUnit, type UsecaseCatalog } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import { checkStageUsecase } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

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
    'l1ScopeUsecase:scope:seeOwn',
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
  assert.deepEqual(keepUnit?.scopes, ['scope:seeOwn']);
  assert.equal(keepUnit?.dependencies.includes('layer_2_application/usecases/scopes/seeOwn.defs.ts'), true);
  assert.equal(keepUnit?.dependencies.includes('layer_2_application/usecases/sharedLimit.defs.ts'), true);
  assert.deepEqual(keepUnit?.events, [{ name: 'itemCreated', on: 'Item.create', entity: 'Item' }]);
  const openUnit = mapped.units.find(unit => unit.name === 'openBin');
  assert.deepEqual(openUnit?.rules.calls, ['sharedLimit']);
  assert.deepEqual(openUnit?.events, []);
  const ruleUnit = mapped.units.find(unit => unit.name === 'sharedLimit');
  assert.deepEqual(ruleUnit?.rules.applies, ['sharedLimit']);
  assert.equal(keepUnit?.package.includes('l1RuleUsecase sharedLimit'), true);
  assert.equal(keepUnit?.package.includes(`sentence: ${SHARED}`), true);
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
  assert.equal(mapped.units.some(unit => unit.artifactType === 'l1ScopeUsecase' && unit.name === 'scope:seeOwn'), true);
  const scopeUnit = mapped.units.find(unit => unit.name === 'scope:seeOwn');
  assert.equal(scopeUnit?.grant, 'seeOwn');
});

void test('d1_484 s8: code map, leftover route, rule links, actor-rule gate', () => {
  const domain = [
    entityDef('Crate', [{ path: 'id', derived: false }, { path: 'title', derived: false }, { path: 'stamp', derived: true }]),
    entityDef('Dock', [{ path: 'id', derived: false }, { path: 'title', derived: false }]),
    entityDef('Note', [{ path: 'crateId', derived: false }]),
    entityDef('Bin', [{ path: 'title', derived: false }]),
  ];
  const catalog = s8Catalog();
  const contract = pageContract(
    [
      iface('CrateRow', '  id: string;\n  title: string;\n  readonly stamp: string;'),
      iface('DockCard', '  id: string;\n  title: string;'),
      iface('DockOption', '  id: string;\n  title: string;'),
      iface('NoteItem', '  crateId: string;\n  title: string;'),
      iface('CrateDock', '  id: string;\n  title: string;'),
      iface('BinOption', '  id: string;\n  title: string;'),
    ].join('\n\n'),
    [
      endpoint('shelf.desk.saveCrate', 'cmd', '{ title: string }', '{ row: CrateRow }', [], [], 'full', 'Crate.create'),
      endpoint('shelf.desk.editDock', 'cmd', '{ id: string; title: string }', '{ row: DockCard }', ['sharedDock'], [], 'full', 'Dock.update'),
      endpoint('shelf.desk.listNotes', 'qry', '{ crateId: string }', '{ rows: NoteItem[] }', [], [], 'full'),
      endpoint('shelf.desk.listDocks', 'qry', '{}', '{ rows: DockOption[] }', [], [], 'full'),
      endpoint('shelf.desk.readDock', 'qry', '{ id: string }', '{ row: DockCard }', ['dockTitle', 'sharedDock'], ['seeOwn'], 'custom'),
      endpoint('shelf.desk.listCrate', 'qry', '{}', '{ page: { items: CrateRow[]; page: number } }', [], [], 'full'),
      endpoint('shelf.desk.mixed', 'qry', '{ id: string }', '{ row: CrateDock }', [], [], 'full'),
      endpoint('shelf.desk.twoLocate', 'qry', '{}', '{ rows: BinOption[] }', [], [], 'full'),
    ].join('\n'),
  );
  const built = buildBffMap(catalog, [contract], domain);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.saveCrate')?.usecases, ['crateRegisterCreateOrAttach', 'seeCrate']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.editDock')?.usecases, ['dockUpdate']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.listNotes')?.usecases, ['noteListByForeignKey']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.listDocks')?.usecases, ['pickDock']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.readDock')?.usecases, ['seeDock']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.listCrate')?.usecases, ['pickCrate']);
  assert.deepEqual(built.leftover, ['shelf.desk.mixed', 'shelf.desk.twoLocate']);

  const linked = assembleCodeMap(catalog, {
    routes: [
      { routeId: 'shelf.desk.saveCrate', usecases: ['crateRegisterCreateOrAttach'] },
      { routeId: 'shelf.desk.editDock', usecases: ['dockUpdate'] },
      { routeId: 'shelf.desk.readDock', usecases: ['seeDock'] },
    ],
    leftover: [],
  }, []);
  assert.deepEqual(linked.rules.find(row => row.ruleId === 'sharedDock')?.usecases.slice().sort(), ['dockUpdate', 'seeDock']);
  assert.deepEqual(linked.rules.find(row => row.ruleId === 'dockTitle')?.usecases, ['seeDock']);
  const units = applyBffMap(catalog, linked);
  assert.equal(units.units.some(unit => unit.artifactType === 'l1RuleUsecase' && unit.name === 'sharedDock'), true);
  assert.deepEqual(units.units.find(unit => unit.name === 'seeDock')?.rules.applies, ['dockTitle']);
  assert.deepEqual(checkCodeBffMap(catalog, linked), []);
  const withRoutes = (routes: BffMap['routes']): BffMap => ({ ...linked, routes });
  const twoWrites = checkCodeBffMap(catalog, withRoutes([
    { routeId: 'shelf.desk.saveCrate', usecases: ['crateRegisterCreateOrAttach', 'dockUpdate'] },
    { routeId: 'shelf.desk.editDock', usecases: ['dockUpdate'] },
    { routeId: 'shelf.desk.readDock', usecases: ['seeDock'] },
  ]));
  assert.equal(twoWrites.some(error => error.includes('shelf.desk.saveCrate') && error.includes('2 write use cases')), true);
  const noWrite = checkCodeBffMap(catalog, withRoutes([
    { routeId: 'shelf.desk.saveCrate', usecases: ['seeCrate'] },
    { routeId: 'shelf.desk.editDock', usecases: ['dockUpdate'] },
    { routeId: 'shelf.desk.readDock', usecases: ['seeDock'] },
  ]));
  assert.equal(noWrite.some(error => error.includes('shelf.desk.saveCrate') && error.includes('0 write use cases')), true);
  const writeOnQry = checkCodeBffMap(catalog, withRoutes([
    { routeId: 'shelf.desk.saveCrate', usecases: ['crateRegisterCreateOrAttach'] },
    { routeId: 'shelf.desk.editDock', usecases: ['dockUpdate'] },
    { routeId: 'shelf.desk.readDock', usecases: ['seeDock', 'dockUpdate'] },
  ]));
  assert.equal(writeOnQry.some(error => error.includes('shelf.desk.readDock') && error.includes('calls a write use case')), true);

  const otherGrant = checkActorRules(catalog, [{ grantId: 'seeOwn', rules: ['noteValue'] }]);
  assert.equal(otherGrant.some(error => error.includes('noteValue') && error.includes('entityRefs')), true);
  const missingGrant = checkActorRules(catalog, [{ grantId: 'seeOwn', rules: ['sharedDock'] }]);
  assert.equal(missingGrant.some(error => error.includes('shelf.desk.editDock') && error.includes('does not have grant seeOwn')), true);
});

void test('d1_484 s8 r1: union leaves, cmd write before the type, scope only of the grant entity', () => {
  const domain = [
    entityDef('Crate', [{ path: 'title', derived: false }, { path: 'stamp', derived: true }]),
    entityDef('Note', [{ path: 'crateId', derived: false }, { path: 'title', derived: false }]),
    entityDef('Dock', [{ path: 'title', derived: false }]),
  ];
  const catalog = s8Catalog();
  catalog.routes.push(
    { routeId: 'shelf.desk.listDeep', kind: 'qry', writes: '', rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } },
    { routeId: 'shelf.desk.saveMarked', kind: 'cmd', writes: 'Crate.create', rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } },
    { routeId: 'shelf.desk.saveOwnCrate', kind: 'cmd', writes: 'Crate.create', rules: [], access: { actors: ['clerk'], grants: ['seeOwn'], scope: 'custom' } },
  );
  const contract = pageContract(
    '',
    [
      endpoint('shelf.desk.listDeep', 'qry', '{ crateId: string }', "{ page: { items: { tag: 'a' | 'b'; box: { crateId: string; title: string } }[]; page: number } }", [], [], 'full'),
      endpoint('shelf.desk.saveMarked', 'cmd', "{ title: string; tag: 'a' | 'b'; box: { note: string } }", "{ id: string; tag: 'a' | 'b'; box: { readonly stamp: string } }", [], [], 'full', 'Crate.create'),
    ].join('\n'),
  );
  const built = buildBffMap(catalog, [contract], domain);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.listDeep')?.usecases, ['noteListByForeignKey']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.saveMarked')?.usecases, ['crateRegisterCreateOrAttach', 'seeCrate']);
  assert.equal(built.leftover.includes('shelf.desk.listDeep'), false);
  assert.equal(built.leftover.includes('shelf.desk.saveMarked'), false);

  const linked = assembleCodeMap(catalog, {
    routes: [{ routeId: 'shelf.desk.saveOwnCrate', usecases: ['crateRegisterCreateOrAttach', 'seeCrate'] }],
    leftover: [],
  }, []);
  assert.equal(linked.scopes.some(scope => scope.calledBy.includes('seeCrate') || scope.calledBy.includes('crateRegisterCreateOrAttach')), false);
  assert.equal(checkCodeBffMap(catalog, linked).some(error => error.includes('shelf.desk.saveOwnCrate') && error.includes('calls no scope')), true);
});

void test('d1_484 s8 r2: cmd keeps the write entity when the output type name matches and a leaf is not a stage-1 field', () => {
  const domain = [
    entityDef('Item', [{ path: 'id', derived: false }, { path: 'label', derived: false }]),
    entityDef('Dock', [{ path: 'title', derived: false }, { path: 'flag', derived: false }]),
  ];
  const catalog = s8Catalog();
  catalog.journeys.push({ name: 'seeItem', kind: 'inspect', entity: 'Item', effect: '', phrases: [] });
  catalog.capacities.push({ name: 'itemRegisterCreateOrAttach', entity: 'Item', capability: 'register.createOrAttach', sentence: 'Register.', writes: true });
  const access = { actors: ['clerk'], grants: [], scope: 'full' };
  catalog.routes.push(
    { routeId: 'shelf.desk.createItem', kind: 'cmd', writes: 'Item.create', rules: [], access },
    { routeId: 'shelf.desk.createNested', kind: 'cmd', writes: 'Item.create', rules: [], access },
    { routeId: 'shelf.desk.createPlain', kind: 'cmd', writes: 'Item.create', rules: [], access },
    { routeId: 'shelf.desk.createOther', kind: 'cmd', writes: 'Item.create', rules: [], access },
    { routeId: 'shelf.desk.listItemView', kind: 'qry', writes: '', rules: [], access },
    { routeId: 'shelf.desk.readItemView', kind: 'qry', writes: '', rules: [], access },
  );
  const contract = pageContract(
    [
      iface('ItemView', '  id: string;\n  label: string;\n  readonly flag: boolean;'),
      iface('DockMark', '  readonly flag: boolean;'),
      iface('ItemNest', '  id: string;\n  label: string;\n  mark: DockMark;'),
      iface('ItemPlain', '  id: string;\n  label: string;'),
      iface('DockCard', '  id: string;\n  title: string;'),
    ].join('\n\n'),
    [
      endpoint('shelf.desk.createItem', 'cmd', '{ label: string }', '{ item: ItemView }', [], [], 'full', 'Item.create'),
      endpoint('shelf.desk.createNested', 'cmd', '{ label: string }', '{ item: ItemNest }', [], [], 'full', 'Item.create'),
      endpoint('shelf.desk.createPlain', 'cmd', '{ label: string }', '{ item: ItemPlain }', [], [], 'full', 'Item.create'),
      endpoint('shelf.desk.createOther', 'cmd', '{ label: string }', '{ row: DockCard }', [], [], 'full', 'Item.create'),
      endpoint('shelf.desk.listItemView', 'qry', '{}', '{ rows: ItemView[] }', [], [], 'full'),
      endpoint('shelf.desk.readItemView', 'qry', '{ id: string }', '{ row: ItemView }', [], [], 'full'),
    ].join('\n'),
  );
  const built = buildBffMap(catalog, [contract], domain);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.createItem')?.usecases, ['itemRegisterCreateOrAttach', 'seeItem']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.createNested')?.usecases, ['itemRegisterCreateOrAttach', 'seeItem']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.createPlain')?.usecases, ['itemRegisterCreateOrAttach']);
  assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.createOther')?.usecases, ['itemRegisterCreateOrAttach']);
  assert.equal(built.leftover.includes('shelf.desk.listItemView'), true);
  assert.equal(built.leftover.includes('shelf.desk.readItemView'), true);
});

void test('d1_484 s8 r3: the same type name in two contract files stays in its own file', () => {
  const domain = [
    entityDef('Item', [{ path: 'id', derived: false }, { path: 'label', derived: false }]),
    entityDef('Dock', [{ path: 'flag', derived: false }]),
  ];
  const catalog = s8Catalog();
  catalog.journeys.push({ name: 'seeItem', kind: 'inspect', entity: 'Item', effect: '', phrases: [] });
  catalog.capacities.push({ name: 'itemRegisterCreateOrAttach', entity: 'Item', capability: 'register.createOrAttach', sentence: 'Register.', writes: true });
  const access = { actors: ['clerk'], grants: [], scope: 'full' };
  catalog.routes.push(
    { routeId: 'shelf.desk.createItem', kind: 'cmd', writes: 'Item.create', rules: [], access },
    { routeId: 'shelf.desk.readItem', kind: 'qry', writes: '', rules: [], access },
  );
  const withReadonly = pageContract(
    iface('ItemView', '  id: string;\n  label: string;\n  readonly flag: boolean;'),
    endpoint('shelf.desk.createItem', 'cmd', '{ label: string }', '{ item: ItemView }', [], [], 'full', 'Item.create'),
    'createItem',
  );
  const clean = pageContract(
    iface('ItemView', '  id: string;\n  label: string;'),
    endpoint('shelf.desk.readItem', 'qry', '{ id: string }', '{ row: ItemView }', [], [], 'full'),
    'readItem',
  );
  const expectMap = (files: Array<{ path: string; text: string }>) => {
    const built = buildBffMap(catalog, files, domain);
    assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.createItem')?.usecases, ['itemRegisterCreateOrAttach', 'seeItem']);
    assert.deepEqual(built.routes.find(row => row.routeId === 'shelf.desk.readItem')?.usecases, ['seeItem']);
    assert.equal(built.leftover.includes('shelf.desk.createItem'), false);
    assert.equal(built.leftover.includes('shelf.desk.readItem'), false);
  };
  expectMap([withReadonly, clean]);
  expectMap([clean, withReadonly]);
});

function entityDef(entityId: string, fields: Array<{ path: string; derived: boolean }>): { path: string; text: string } {
  return {
    path: `l1/${MODULE}/layer_3_domain/entities/${entityId}.defs.ts`,
    text: wrap(JSON.stringify({
      artifactType: 'l1DomainEntity',
      artifactId: entityId,
      data: { fields: fields.map(field => ({ path: field.path, type: 'string', required: false, derived: field.derived })) },
    })),
  };
}

function iface(name: string, body: string): string {
  return `export interface ${name} {\n${body}\n}`;
}

function endpoint(routeId: string, kind: 'qry' | 'cmd', input: string, output: string, rules: string[], grants: string[], scope: string, writes?: string): string {
  const writeLine = writes ? `\n    writes: '${writes}';` : '';
  const ruleList = rules.map(rule => `'${rule}'`).join(', ');
  const grantList = grants.map(grant => `'${grant}'`).join(', ');
  return `  '${routeId}': {\n    kind: '${kind}';${writeLine}\n    input: ${input};\n    output: ${output};\n    rules: [${ruleList}];\n    access: { actors: ['clerk']; grants: [${grantList}]; scope: '${scope}' };\n  };`;
}

function pageContract(interfaces: string, routes: string, file = 'desk'): { path: string; text: string } {
  return {
    path: `l2/${MODULE}/web/contracts/${file}.defs.ts`,
    text: `/// <mls fileReference="_102099_/l2/${MODULE}/web/contracts/${file}.defs.ts" enhancement="_blank"/>\n\n${interfaces}\nexport interface DeskContracts {\n${routes}\n}\n`,
  };
}

function portFile(entityId: string, functions: unknown[]): { path: string; text: string } {
  return {
    path: `l1/${MODULE}/layer_2_application/ports/${entityId}Port.defs.ts`,
    text: wrap(JSON.stringify({ artifactType: 'l1Port', artifactId: `${entityId}Port`, data: { functions } })),
  };
}

function s8Catalog(): UsecaseCatalog {
  const source = inventory();
  source.entities = [
    { entityId: 'Crate', title: '', description: '', kind: 'record', className: 'Crate', roleTag: '', fields: [], capabilities: [{ name: 'register.createOrAttach', description: '' }, { name: 'locate.rows', description: '' }], ruleIds: [], events: [], references: [] },
    { entityId: 'Dock', title: '', description: '', kind: 'record', className: 'Dock', roleTag: '', fields: [], capabilities: [{ name: 'update', description: '' }, { name: 'locate.one', description: '' }, { name: 'locate.two', description: '' }], ruleIds: ['sharedDock', 'dockTitle'], events: [], references: [] },
    { entityId: 'Note', title: '', description: '', kind: 'record', className: 'Note', roleTag: '', fields: [], capabilities: [{ name: 'listByForeignKey', description: '' }], ruleIds: ['noteValue'], events: [], references: [] },
    { entityId: 'Bin', title: '', description: '', kind: 'record', className: 'Bin', roleTag: '', fields: [], capabilities: [{ name: 'locate.one', description: '' }, { name: 'locate.two', description: '' }], ruleIds: [], events: [], references: [] },
  ];
  source.rules = [
    { ruleId: 'sharedDock', text: 'Shared dock rule.', entities: ['Dock'] },
    { ruleId: 'dockTitle', text: 'Dock title rule.', entities: ['Dock'] },
    { ruleId: 'noteValue', text: 'Note value rule.', entities: ['Note'] },
  ];
  source.grants = source.grants.filter(grant => grant.grantId === 'seeOwn').map(grant => ({ ...grant, entityRefs: ['Dock'] }));
  source.routes = [
    route('shelf.desk.saveCrate', { kind: 'cmd', writes: 'Crate.create', rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } }),
    route('shelf.desk.editDock', { kind: 'cmd', writes: 'Dock.update', rules: ['sharedDock'], access: { actors: ['clerk'], grants: [], scope: 'full' } }),
    route('shelf.desk.listNotes', { rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } }),
    route('shelf.desk.listDocks', { rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } }),
    route('shelf.desk.readDock', { rules: ['dockTitle', 'sharedDock'], access: { actors: ['clerk'], grants: ['seeOwn'], scope: 'custom' } }),
    route('shelf.desk.listCrate', { rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } }),
    route('shelf.desk.mixed', { rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } }),
    route('shelf.desk.twoLocate', { rules: [], access: { actors: ['clerk'], grants: [], scope: 'full' } }),
  ];
  return buildUsecaseCatalog(source, [
    journey('see', [
      { stepId: 'seeCrate', kind: 'inspect', entity: 'Crate', title: 'See', description: 'See the crate.' },
      { stepId: 'seeDock', kind: 'inspect', entity: 'Dock', title: 'See', description: 'See the dock.' },
      { stepId: 'pickDock', kind: 'locate', entity: 'Dock', title: 'Pick', description: 'Pick a dock.' },
      { stepId: 'pickCrate', kind: 'locate', entity: 'Crate', title: 'Pick', description: 'Pick a crate.' },
    ]),
  ], [stageFiles().find(file => file.path.endsWith('/errors.defs.ts'))!, ...[]], [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
    portFile('Crate', [
      { name: 'register', capability: 'register.createOrAttach', params: [], returns: 'Crate', sentence: 'Register.', writeFields: ['title'] },
      { name: 'locate', capability: 'locate.rows', params: [], returns: 'Crate[]', sentence: 'Locate.' },
    ]),
    portFile('Dock', [
      { name: 'update', capability: 'update', params: [], returns: 'Dock', sentence: 'Update.', writeFields: ['title'] },
      { name: 'locateOne', capability: 'locate.one', params: [], returns: 'Dock[]', sentence: 'One.' },
      { name: 'locateTwo', capability: 'locate.two', params: [], returns: 'Dock[]', sentence: 'Two.' },
    ]),
    portFile('Note', [
      { name: 'list', capability: 'listByForeignKey', params: [], returns: 'Note[]', sentence: 'List.' },
    ]),
    portFile('Bin', [
      { name: 'locateOne', capability: 'locate.one', params: [], returns: 'Bin[]', sentence: 'One.' },
      { name: 'locateTwo', capability: 'locate.two', params: [], returns: 'Bin[]', sentence: 'Two.' },
    ]),
  ]);
}

void test('d1_484 s9: scope key, fixed contract facts, and one-port dependencies', () => {
  const source = inventory();
  source.routes = source.routes.map(item => item.routeId === 'shelf.desk.saveItem'
    ? { ...item, route: { ...item.route, input: '{ title: string }', output: '{ item: ItemView }' } }
    : item);
  const catalog = buildUsecaseCatalog(source, [
    journey('stockBin', [
      { stepId: 'seeOwn', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep', description: 'Keep the bin.' },
    ]),
  ], stageFiles().filter(file => file.path.includes('layer_3_domain')), [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
    stageFiles().find(file => file.path.includes('ItemPort'))!,
  ]);
  const mapped = applyBffMap(catalog, {
    routes: [{ routeId: 'shelf.desk.saveItem', usecases: ['seeOwn'] }],
    rules: [],
    scopes: [{ grantId: 'seeOwn', calledBy: ['seeOwn'] }],
  });
  const names = mapped.units.map(unit => `${unit.artifactType}:${unit.name}`);
  assert.equal(names.includes('l1ScopeUsecase:scope:seeOwn'), true);
  assert.equal(names.includes('l1Usecase:seeOwn'), true);
  assert.equal(usecaseRel('scope:seeOwn'), 'layer_2_application/usecases/scopes/seeOwn.defs.ts');
  assert.equal(usecaseRel('seeOwn'), 'layer_2_application/usecases/seeOwn.defs.ts');
  const business = mapped.units.find(unit => unit.name === 'seeOwn');
  assert.equal(business?.package.includes('writeFields: ["title"]'), true);
  assert.equal(business?.package.includes('error NOT_FOUND notFound'), true);
  assert.equal(business?.package.includes('sessionActor: mdmId, organization, roles'), true);
  assert.equal(business?.package.includes('input:\n{ title: string }'), true);
  const facts = catalogFactsOf(catalog);
  assert.deepEqual(facts?.ports.find(port => port.port === 'ItemPort')?.functions.find(fn => fn.name === 'locate_byColumn')?.writeFields, ['title']);
  assert.equal(facts?.errorCodes.includes('NOT_FOUND'), true);
  const onePort = dependenciesForAnswer(catalog, business!, {
    reads: [{ port: 'ItemPort' }],
    writes: [],
    calls: [],
    checks: [],
    transaction: false,
  });
  assert.deepEqual(onePort, [
    'l1/shelf/layer_2_application/ports/ItemPort.defs.ts',
    'l1/shelf/layer_3_domain/entities/Item.defs.ts',
  ]);
});

void test('d1_484 s9 r2: the package lists the entity port and foreign-key ports, and a scope read stays on that set', () => {
  const entityFile = (entityId: string, fields: unknown[]) => ({
    path: `l1/${MODULE}/layer_3_domain/entities/${entityId}.defs.ts`,
    text: wrap(JSON.stringify({ artifactType: 'l1DomainEntity', artifactId: entityId, data: { fields } })),
  });
  const catalog = buildUsecaseCatalog(inventory(), [
    journey('stockBin', [
      { stepId: 'seeOwn', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep', description: 'Keep the bin.' },
    ]),
  ], [
    entityFile('Item', [{ path: 'title', type: 'string', required: true, writtenBy: 'module' }, { path: 'noteId', type: 'record', required: true, to: ['Note'] }]),
    entityFile('Note', [{ path: 'id', type: 'string', required: true }]),
    entityFile('Dock', [{ path: 'itemId', type: 'record', required: true, to: ['Item'] }]),
    entityFile('Bin', [{ path: 'id', type: 'string', required: true }]),
    stageFiles().find(file => file.path.endsWith('/errors.defs.ts'))!,
  ], [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
    portFile('Item', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Item', sentence: 'Read the item.' }]),
    portFile('Note', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Note', sentence: 'Read the note.' }]),
    portFile('Dock', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Dock', sentence: 'Read the dock.' }]),
    portFile('Bin', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Bin', sentence: 'Read the bin.' }]),
  ]);
  const mapped = applyBffMap(catalog, {
    routes: [{ routeId: 'shelf.desk.saveItem', usecases: ['seeOwn'] }],
    rules: [],
    scopes: [{ grantId: 'seeOwn', calledBy: ['seeOwn'] }],
  });
  const business = mapped.units.find(unit => unit.name === 'seeOwn');
  const scope = mapped.units.find(unit => unit.name === 'scope:seeOwn');
  for (const unit of [business, scope]) {
    assert.equal(unit?.package.includes('port ItemPort.read_byId'), true);
    assert.equal(unit?.package.includes('port NotePort.read_byId'), true);
    assert.equal(unit?.package.includes('port DockPort.read_byId'), true);
    assert.equal(unit?.package.includes('port BinPort.read_byId'), false);
  }
  const facts = catalogFactsOf(catalog);
  const gatePorts = (facts?.ports ?? []).flatMap(port => port.functions.map(fn => ({ port: port.port, function: fn.name })));
  const unitPorts = ['DockPort', 'ItemPort', 'NotePort'];
  const scopeAnswer = {
    input: [{ name: 'records', type: 'ItemRow[]', required: true }],
    output: [{ name: 'visible', type: 'ItemRow[]', required: true }],
    reads: [{ port: 'NotePort', function: 'read_byId', args: ['noteId'] }],
    writes: [],
    calls: [],
    checks: [],
    computes: [{ field: 'visible', from: 'default:visible', formula: 'rows whose note matches records' }],
    errors: [],
    transaction: false,
  };
  const passed = checkStageUsecase(scope as StageRouteUsecaseUnit, {
    ports: gatePorts,
    fixedCodes: facts?.errorCodes ?? [],
    moduleRuleIds: [],
    applies: [],
    unitPorts,
  }, scopeAnswer);
  assert.deepEqual(passed, [], passed.join('; '));
  const refused = checkStageUsecase(scope as StageRouteUsecaseUnit, {
    ports: gatePorts,
    fixedCodes: facts?.errorCodes ?? [],
    moduleRuleIds: [],
    applies: [],
    unitPorts,
  }, { ...scopeAnswer, reads: [{ port: 'BinPort', function: 'read_byId', args: ['id'] }] });
  assert.equal(refused.some(line => /BinPort is not a port of this unit/.test(line)), true);
  const checks = checkStageUsecase(scope as StageRouteUsecaseUnit, {
    ports: gatePorts,
    fixedCodes: facts?.errorCodes ?? [],
    moduleRuleIds: [],
    applies: [],
    unitPorts,
  }, { ...scopeAnswer, reads: [], checks: [{ code: 'NOT_FOUND', category: 'notFound', when: 'the row is absent' }] });
  assert.equal(checks.some(line => /writes and checks stay empty/.test(line)), true);
});

void test('d1_484 s9 r3: a scope package names the filter, and field lines cover the linked ports', () => {
  const entityFile = (entityId: string, fields: unknown[]) => ({
    path: `l1/${MODULE}/layer_3_domain/entities/${entityId}.defs.ts`,
    text: wrap(JSON.stringify({ artifactType: 'l1DomainEntity', artifactId: entityId, data: { fields } })),
  });
  const catalog = buildUsecaseCatalog(inventory(), [
    journey('stockBin', [
      { stepId: 'seeOwn', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep', description: 'Keep the bin.' },
    ]),
  ], [
    entityFile('Item', [{ path: 'title', type: 'string', required: true, writtenBy: 'module' }, { path: 'noteId', type: 'record', required: true, to: ['Note'] }]),
    entityFile('Note', [{ path: 'body', type: 'string', required: false }]),
    entityFile('Dock', [{ path: 'itemId', type: 'record', required: true, to: ['Item'], writtenBy: 'platform' }]),
    entityFile('Bin', [{ path: 'label', type: 'string', required: true }]),
    stageFiles().find(file => file.path.endsWith('/errors.defs.ts'))!,
  ], [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
    portFile('Item', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Item', sentence: 'Read the item.' }]),
    portFile('Note', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Note', sentence: 'Read the note.' }]),
    portFile('Dock', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Dock', sentence: 'Read the dock.' }]),
    portFile('Bin', [{ name: 'read_byId', capability: 'read.byId', params: [], returns: 'Bin', sentence: 'Read the bin.' }]),
  ]);
  const mapped = applyBffMap(catalog, {
    routes: [{ routeId: 'shelf.desk.saveItem', usecases: ['seeOwn'] }],
    rules: [],
    scopes: [{ grantId: 'seeOwn', calledBy: ['seeOwn'] }],
  });
  const scope = mapped.units.find(unit => unit.name === 'scope:seeOwn');
  const business = mapped.units.find(unit => unit.name === 'seeOwn');
  assert.equal(scope?.package.includes('title: See own'), true);
  assert.equal(scope?.package.includes('scopeDescription: Rows of the session actor.'), true);
  assert.equal(scope?.package.includes('entityRefs: Item'), true);
  assert.equal(scope?.package.includes('sessionActor:'), true);
  for (const unit of [business, scope]) {
    assert.equal(unit?.package.includes('field Item.title string required=true writtenBy=module'), true);
    assert.equal(unit?.package.includes('field Note.body string required=false writtenBy='), true);
    assert.equal(unit?.package.includes('field Dock.itemId record required=true writtenBy=platform'), true);
    assert.equal(unit?.package.includes('field Bin.label'), false);
  }
});

void test('d1_484 s10: scope audience from the routes, and events only on the writer', () => {
  const source = inventory();
  source.grants = source.grants.map(grant => grant.grantId === 'seeOwn' ? { ...grant, actorRef: 'driver' } : grant);
  source.grants.push({
    grantId: 'seeOrg',
    actorRef: 'manager',
    title: 'See org',
    description: 'The manager sees every row.',
    entityRefs: ['Item'],
    scopeMode: 'organization',
    scopeDescription: '',
    disclosureMode: 'fullRecord',
    disclosureDescription: '',
  });
  source.routes = [
    route('shelf.desk.saveItem', {
      kind: 'cmd',
      writes: 'Item.create',
      rules: [],
      access: { actors: ['driver'], grants: ['seeOwn'], scope: 'custom' },
    }),
    route('shelf.desk.listItem', {
      rules: [],
      access: { actors: ['manager'], grants: ['seeOrg'], scope: 'organization' },
    }),
  ];
  const catalog = buildUsecaseCatalog(source, [
    journey('stockBin', [
      { stepId: 'keepBin', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep', description: 'Keep the bin.' },
    ]),
    journey('peekOnce', [
      { stepId: 'peekNote', kind: 'inspect', entity: 'Note', title: 'Peek', description: 'Peek at the note.' },
    ]),
  ], stageFiles().filter(file => file.path.includes('layer_3_domain')), [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
  ]);
  const mapped = applyBffMap(catalog, {
    routes: [
      { routeId: 'shelf.desk.saveItem', usecases: ['keepBin', 'peekNote'] },
      { routeId: 'shelf.desk.listItem', usecases: ['keepBin'] },
    ],
    rules: [],
    scopes: [{ grantId: 'seeOwn', calledBy: ['keepBin'] }],
  });
  const scope = mapped.units.find(unit => unit.name === 'scope:seeOwn');
  assert.deepEqual(scope?.appliesTo, ['driver']);
  assert.deepEqual(scope?.passThroughFor, ['manager']);
  assert.deepEqual(scope?.events, []);
  assert.equal(scope?.package.includes('appliesTo: driver'), true);
  assert.equal(scope?.package.includes('passThroughFor: manager'), true);
  assert.deepEqual(mapped.units.find(unit => unit.name === 'keepBin')?.events, [{ name: 'itemCreated', on: 'Item.create', entity: 'Item' }]);
  assert.deepEqual(mapped.units.find(unit => unit.name === 'peekNote')?.events, []);
});

void test('d1_484 s9 r1: a custom grant notes an in-memory filter, or indexed fields with a filter function', () => {
  const domain = stageFiles().filter(file => file.path.includes('layer_3_domain')).map(file => file.path.endsWith('/Item.defs.ts')
    ? {
      path: file.path,
      text: wrap(`{
        "artifactType": "l1DomainEntity",
        "artifactId": "Item",
        "data": { "fields": [
          { "path": "id", "type": "string", "required": true, "indexed": true },
          { "path": "version", "type": "number", "required": true, "indexed": true },
          { "path": "sku", "type": "string", "required": true, "indexed": true },
          { "path": "title", "type": "string", "required": true }
        ] }
      }`),
    }
    : file);
  const catalog = buildUsecaseCatalog(inventory(), [
    journey('stockBin', [
      { stepId: 'keepBin', kind: 'act', entity: 'Item', effect: 'create', title: 'Keep', description: 'Keep the bin.' },
    ]),
  ], domain, [
    stageFiles().find(file => file.path.endsWith('/Ports.defs.ts'))!,
    stageFiles().find(file => file.path.includes('ItemPort'))!,
  ]);
  const mapped = applyBffMap(catalog, { routes: [], rules: [], scopes: [] });
  assert.equal(
    mapped.notes.includes('scope:seeOwn: Item has indexed fields [sku] and filter functions [locate_byColumn]; the criterion may go to the read'),
    true,
  );
  assert.equal(
    mapped.notes.includes('scope:zetaScope: no indexed field of Note with a filter function on the port; the filter runs in memory over what the caller reads'),
    true,
  );
});

function journey(journeyId: string, steps: Array<Record<string, string>>): { path: string; text: string } {
  return {
    path: `l4/${MODULE}/journeys/${journeyId}.defs.ts`,
    text: wrap(JSON.stringify({ journeyId, business: { steps } })),
  };
}
