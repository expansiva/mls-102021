/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { EndpointRequest4 } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { readEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { legacyEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/decide/fixtures/legacyEndpointFiles.js';
import { unitsFromDecisions, withoutScopeRules, type DecisionCatalogFacts, type KeptDecision } from '/_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.js';
import { buildUsecaseCatalog, catalogBuildOf, type StageFacts } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

const FACTS: StageFacts = {
  errorsPath: 'l1/shelf/layer_3_domain/errors.defs.ts',
  errors: [],
  portsPath: 'l1/shelf/layer_2_application/ports/Ports.defs.ts',
  sessionActor: [],
  ports: [],
  events: [],
  entities: [],
};

function catalog(derivedRuleIds: readonly string[] = []): DecisionCatalogFacts {
  return {
    moduleName: 'shelf',
    facts: FACTS,
    grants: [
      { grantId: 'seeOwn', actorRef: 'clerk', scopeMode: 'custom' },
      { grantId: 'seeAll', actorRef: 'lead', scopeMode: 'full' },
    ],
    routes: [{
      routeId: 'desk.listItems',
      kind: 'qry',
      writes: '',
      rules: ['keepLabel'],
      access: { actors: ['clerk', 'lead'], grants: ['seeOwn', 'seeAll'], scope: 'custom' },
      input: '{ id: string }',
      output: '{ id: string }',
    }],
    rules: [{ ruleId: 'keepLabel', sentence: 'Keep the label.', entity: 'Item' }],
    scopes: [{
      grantId: 'seeOwn',
      entity: 'Item',
      sentence: 'Rows of the session.',
      path: 'layer_2_application/usecases/scopes/seeOwn.defs.ts',
      title: 'See own',
      description: 'Own rows.',
      entityRefs: ['Item'],
      scopeDescription: 'Rows of the session.',
    }],
    derivedRuleIds,
  };
}

function request(key: string, rules: string[]): EndpointRequest4 {
  return {
    key,
    routeId: 'desk.listItems',
    kind: 'qry',
    entity: 'Item',
    slice: 'list',
    wants: ['id'],
    params: [],
    rules,
    candidateRules: rules,
    computed: [],
    interpretations: [],
    gaps: [],
    mustCall: [],
    purpose: 'list rows',
  };
}

function decision(key: string, usecase: string, calls: string[] = [], kind = 'new', scopeRules: string[] = []): KeptDecision {
  return { key, kind, usecase, calls, reason: `Reason for ${usecase}.`, scopeRules };
}

test('a scope rule stays on the scope of its request and never becomes a rule internal', () => {
  const facts = catalog();
  facts.rules = [
    { ruleId: 'keepLabel', sentence: 'Keep the label.', entity: 'Item' },
    { ruleId: 'keepDesk', sentence: 'Keep the desk.', entity: 'Item' },
  ];
  facts.scopes = [
    ...facts.scopes,
    {
      grantId: 'seeDesk',
      entity: 'Item',
      sentence: 'Desk rows.',
      path: 'layer_2_application/usecases/scopes/seeDesk.defs.ts',
      title: 'See desk',
      description: 'Desk rows.',
      entityRefs: ['Item'],
      scopeDescription: 'Rows of the desk.',
    },
  ];
  const clerk = request('desk.listItems#list:Item', ['keepLabel']);
  clerk.mustCall = ['seeOwn'];
  const lead = request('desk.listItems#list:Item~2', ['keepDesk']);
  lead.mustCall = ['seeDesk'];
  const many = [1, 2, 3, 4].map(index => {
    const row = request(`desk.listItems#list:Item~${index + 2}`, ['keepLabel']);
    row.mustCall = ['seeOwn'];
    return row;
  });
  const units = unitsFromDecisions(facts, [clerk, lead, ...many], [
    decision(clerk.key, 'showClerk', ['seeOwn'], 'new', ['keepLabel']),
    decision(lead.key, 'showLead', ['seeDesk'], 'new', ['keepDesk']),
    ...many.map((row, index) => decision(row.key, `showMore${index}`, ['seeOwn'], 'new', ['keepLabel'])),
  ]);
  const own = units.find(unit => unit.grant === 'seeOwn');
  const desk = units.find(unit => unit.grant === 'seeDesk');
  assert.deepEqual(own?.rules.applies, ['keepLabel']);
  assert.match(own?.package ?? '', /Keep the label\./);
  assert.deepEqual(desk?.rules.applies, ['keepDesk']);
  assert.equal(units.some(unit => unit.artifactType === 'l1RuleUsecase'), false);
  for (const unit of units.filter(unit => unit.artifactType === 'l1Usecase')) {
    assert.deepEqual(unit.rules.applies, []);
    assert.deepEqual(unit.rules.calls, []);
  }
});

test('a rule used by two use cases becomes one internal and is added to both calls', () => {
  const units = unitsFromDecisions(catalog(), [
    request('desk.listItems#list:Item', ['keepLabel']),
    request('desk.listItems#list:Item~2', ['keepLabel']),
  ], [
    decision('desk.listItems#list:Item', 'showItems'),
    decision('desk.listItems#list:Item~2', 'showOther'),
  ]);
  const rule = units.filter(unit => unit.artifactType === 'l1RuleUsecase');
  assert.deepEqual(rule.map(unit => unit.name), ['keepLabel']);
  const business = units.filter(unit => unit.artifactType === 'l1Usecase');
  assert.equal(business.length, 2);
  assert.ok(business.every(unit => unit.rules.calls.includes('keepLabel') && unit.rules.applies.length === 0));
});

test('a rule used by one use case stays in rules.applies', () => {
  const units = unitsFromDecisions(catalog(), [
    request('desk.listItems#list:Item', ['keepLabel']),
  ], [decision('desk.listItems#list:Item', 'showItems')]);
  assert.equal(units.some(unit => unit.artifactType === 'l1RuleUsecase'), false);
  assert.deepEqual(units[0]?.rules.applies, ['keepLabel']);
  assert.deepEqual(units[0]?.rules.calls, []);
});

test('a derived rule asked by one use case is still an internal', () => {
  const units = unitsFromDecisions(catalog(['keepLabel']), [
    request('desk.listItems#list:Item', ['keepLabel']),
  ], [decision('desk.listItems#list:Item', 'showItems')]);
  assert.deepEqual(units.map(unit => unit.name), ['keepLabel', 'showItems']);
  assert.deepEqual(units[1]?.rules.calls, ['keepLabel']);
  assert.deepEqual(units[1]?.rules.applies, []);
});

test('reuse and new with the same name are one unit', () => {
  const units = unitsFromDecisions(catalog(), [
    request('desk.listItems#list:Item', []),
    request('desk.listItems#list:Item~2', []),
  ], [
    decision('desk.listItems#list:Item', 'showItems', [], 'new'),
    decision('desk.listItems#list:Item~2', 'showItems', [], 'reuse'),
  ]);
  assert.equal(units.length, 1);
  assert.equal(units[0]?.name, 'showItems');
  assert.deepEqual(units[0]?.serves, ['desk.listItems#list:Item', 'desk.listItems#list:Item~2']);
  assert.match(units[0]?.package ?? '', /reason: Reason for showItems\./);
});

test('a scope cited in calls becomes a scope unit with the actor in appliesTo', () => {
  const units = unitsFromDecisions(catalog(), [
    request('desk.listItems#list:Item', []),
  ], [decision('desk.listItems#list:Item', 'showItems', ['seeOwn'])]);
  const scope = units.find(unit => unit.artifactType === 'l1ScopeUsecase');
  assert.equal(scope?.name, 'scope:seeOwn');
  assert.deepEqual(scope?.appliesTo, ['clerk']);
  assert.deepEqual(scope?.passThroughFor, ['lead']);
  assert.equal(units[units.length - 1]?.scopes.includes('scope:seeOwn'), true);
  assert.equal(units[0]?.artifactType, 'l1ScopeUsecase');
});

test('a business package lists the served request and a write publishes the route event', () => {
  const facts: StageFacts = {
    ...FACTS,
    events: [
      { name: 'itemSaved', on: 'Item.save', entity: 'Item' },
      { name: 'noteSaved', on: 'Note.save', entity: 'Note' },
    ],
    ports: [{
      path: 'l1/shelf/layer_2_application/ports/ItemPort.defs.ts',
      port: 'ItemPort',
      functions: [{ name: 'save', capability: 'create', params: [], returns: 'Item', sentence: 'Save the item.', writeFields: ['title'] }],
    }, {
      path: 'l1/shelf/layer_2_application/ports/NotePort.defs.ts',
      port: 'NotePort',
      functions: [{ name: 'save', capability: 'create', params: [], returns: 'Note', sentence: 'Save the note.' }],
    }],
    entities: [
      { path: 'l1/shelf/layer_3_domain/entities/Item.defs.ts', entityId: 'Item', fields: [{ path: 'title', type: 'string', required: true, derived: false, indexed: false }] },
      { path: 'l1/shelf/layer_3_domain/entities/Note.defs.ts', entityId: 'Note', fields: [{ path: 'id', type: 'string', required: true, derived: false, indexed: false }] },
    ],
  };
  const base = catalog();
  base.facts = facts;
  base.routes = [
    { ...base.routes[0]!, routeId: 'desk.saveItem', kind: 'cmd', writes: 'Item.save' },
    { ...base.routes[0]!, routeId: 'desk.listItems', kind: 'qry', writes: '' },
  ];
  base.rules = [...base.rules, { ruleId: 'otherRule', sentence: 'Other rule.', entity: 'Item' }];
  const write = request('desk.saveItem#write:Item', ['keepLabel']);
  write.routeId = 'desk.saveItem';
  write.slice = 'write';
  write.purpose = 'save the row';
  write.params = [
    { name: 'title', type: 'string', dest: 'writeField', path: 'title', fields: [], how: '' },
    { name: 'page', type: 'number', dest: 'paging', path: '', fields: [], how: '' },
    { name: 'q', type: 'string', dest: 'filter', path: '', fields: ['title'], how: 'matches the title' },
  ];
  write.mustCall = ['seeOwn'];
  const other = request('desk.listItems#list:Item', ['otherRule']);
  other.purpose = 'list the other';
  const units = unitsFromDecisions(base, [write, other], [
    decision('desk.saveItem#write:Item', 'saveItem', ['seeOwn']),
    decision('desk.listItems#list:Item', 'listItem'),
  ]);
  const save = units.find(unit => unit.name === 'saveItem');
  const list = units.find(unit => unit.name === 'listItem');
  assert.match(save?.package ?? '', /request desk\.saveItem#write:Item/);
  assert.match(save?.package ?? '', /purpose: save the row/);
  assert.match(save?.package ?? '', /param title dest=writeField path=title/);
  assert.match(save?.package ?? '', /param q dest=filter fields=\["title"\] how=matches the title/);
  assert.match(save?.package ?? '', /rule keepLabel\nKeep the label\./);
  assert.match(save?.package ?? '', /mustCall: \["seeOwn"\]/);
  assert.match(save?.package ?? '', /call scope:seeOwn l1ScopeUsecase/);
  assert.match(save?.package ?? '', /"name":"records"/);
  assert.match(save?.package ?? '', /port ItemPort\.save/);
  assert.equal((save?.package ?? '').includes('desk.listItems#list:Item'), false);
  assert.equal((save?.package ?? '').includes('list the other'), false);
  assert.equal((save?.package ?? '').includes('otherRule'), false);
  assert.equal((save?.package ?? '').includes('param page'), false);
  assert.equal((save?.package ?? '').includes('field Note.'), false);
  assert.deepEqual(save?.events, [{ name: 'itemSaved', on: 'Item.save', entity: 'Item' }]);
  assert.deepEqual(list?.events, []);
  assert.match(list?.package ?? '', /request desk\.listItems#list:Item/);
  assert.equal((list?.package ?? '').includes('save the row'), false);
});

function richFacts(): StageFacts {
  return {
    ...FACTS,
    sessionActor: ['mdmId'],
    ports: [{
      path: 'l1/shelf/layer_2_application/ports/ItemPort.defs.ts',
      port: 'ItemPort',
      functions: [{ name: 'list', capability: 'list', params: [], returns: 'ItemRow[]', sentence: 'List the rows.' }],
    }],
    entities: [{
      path: 'l1/shelf/layer_3_domain/entities/Item.defs.ts',
      entityId: 'Item',
      fields: [{ path: 'title', type: 'string', required: true, derived: false, indexed: false }],
    }],
  };
}

test('a scope package carries the grant text, the actor line, a port and the entity', () => {
  const base = catalog();
  base.facts = richFacts();
  const units = unitsFromDecisions(base, [
    request('desk.listItems#list:Item', []),
  ], [decision('desk.listItems#list:Item', 'showItems', ['seeOwn'])]);
  const scope = units.find(unit => unit.artifactType === 'l1ScopeUsecase');
  const pack = scope?.package ?? '';
  assert.match(pack, /scopeDescription: Rows of the session\./);
  assert.match(pack, /appliesTo: clerk/);
  assert.match(pack, /^sessionActor: mdmId$/m);
  assert.match(pack, /^port ItemPort\.list$/m);
  assert.match(pack, /^field Item\.title /m);
  assert.match(pack, /An actor in appliesTo receives the filter\. An actor in passThroughFor receives visible = records\./);
});

test('an internal rule package carries the rule text, the actor line, a port and the entity', () => {
  const base = catalog();
  base.facts = richFacts();
  const units = unitsFromDecisions(base, [
    request('desk.listItems#list:Item', ['keepLabel']),
    request('desk.listItems#list:Item~2', ['keepLabel']),
  ], [
    decision('desk.listItems#list:Item', 'showItems'),
    decision('desk.listItems#list:Item~2', 'showOther'),
  ]);
  const rule = units.find(unit => unit.artifactType === 'l1RuleUsecase');
  const pack = rule?.package ?? '';
  assert.match(pack, /Keep the label\./);
  assert.match(pack, /^sessionActor: mdmId$/m);
  assert.match(pack, /^port ItemPort\.list$/m);
  assert.match(pack, /^field Item\.title /m);
  assert.match(pack, /request desk\.listItems#list:Item/);
});

test('scope and rule packages from the endpoint fixture are longer than a header', () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../endpoints/fixtures/frota');
  const files = readTree(root);
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  const written = legacyEndpointFiles(inventory.moduleName, plan, inventory.grants, stage1, stage2);
  const requests = readEndpointRequests(written.map(file => ({ path: file.path, text: file.content })));
  const catalogBuilt = buildUsecaseCatalog(inventory, stage1, stage2);
  const stored = catalogBuildOf(catalogBuilt);
  const decisions = requests.map((item, index) => ({
    key: item.key,
    kind: 'new',
    usecase: `serve${index}`,
    calls: [...item.mustCall],
    reason: 'One use case for this request.',
  }));
  const units = unitsFromDecisions({
    moduleName: stored.moduleName,
    facts: stored.facts,
    grants: stored.grants,
    routes: catalogBuilt.routes,
    rules: catalogBuilt.rules,
    scopes: catalogBuilt.scopes,
    derivedRuleIds: [],
  }, requests, decisions);
  const scopes = units.filter(unit => unit.artifactType === 'l1ScopeUsecase');
  const rules = units.filter(unit => unit.artifactType === 'l1RuleUsecase');
  assert.ok(scopes.length >= 1);
  assert.ok(rules.length >= 1);
  for (const unit of [...scopes, ...rules]) {
    assert.ok((unit.package?.length ?? 0) > 1500, `${unit.name} package is ${unit.package?.length ?? 0}`);
  }
  const described = catalogBuilt.scopes.find(scope => scope.scopeDescription.length > 0);
  assert.ok(described);
  const packed = scopes.find(unit => unit.grant === described.grantId);
  assert.match(packed?.package ?? '', new RegExp(described.scopeDescription.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')));
});

function readTree(root: string): DefsFile[] {
  const out: DefsFile[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      out.push({ path: path.relative(root, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

test('s9 r2: an internal rule package lists only its own rule, never the other rules of the same requests', () => {
  const base = catalog();
  base.facts = richFacts();
  base.rules = [
    { ruleId: 'keepLabel', sentence: 'Keep the label.', entity: 'Item' },
    { ruleId: 'otherOrder', sentence: 'The other order must hold.', entity: 'Item' },
  ];
  const units = unitsFromDecisions(base, [
    request('desk.listItems#list:Item', ['keepLabel', 'otherOrder']),
    request('desk.listItems#list:Item~2', ['keepLabel', 'otherOrder']),
  ], [
    decision('desk.listItems#list:Item', 'showItems'),
    decision('desk.listItems#list:Item~2', 'showOther'),
  ]);
  const own = units.find(unit => unit.artifactType === 'l1RuleUsecase' && unit.name === 'keepLabel');
  const other = units.find(unit => unit.artifactType === 'l1RuleUsecase' && unit.name === 'otherOrder');
  assert.ok(own && other);
  assert.match(own.package, /Keep the label\./);
  assert.doesNotMatch(own.package, /The other order must hold\./, 'the package of one rule does not carry the sentence of another');
  assert.doesNotMatch(own.package, /"ruleId": "otherOrder"/u);
  assert.doesNotMatch(own.package, /interpretation /);
  assert.match(other.package, /The other order must hold\./);
  assert.doesNotMatch(other.package, /"ruleId": "keepLabel"/u);
});

test('s9 r2: a prompt sentence says that a rule internal applies only its own rule', () => {
  const prompt = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'usecases', 'promptStageUsecase.md'), 'utf8');
  assert.match(prompt, /It applies only the rule its package names\./u);
});

test('s9 r5: the served rules a business body must cite leave out the scope rules of its decision', () => {
  const served = [
    { key: 'desk.listItems#list:Item', rules: ['scopeLabel', 'keepLabel'], computedRules: ['scopeLabel'] },
    { key: 'desk.openItem#record:Item', rules: ['keepLabel'], computedRules: [] as string[] },
  ];
  const out = withoutScopeRules(served, [
    { key: 'desk.listItems#list:Item', scopeRules: ['scopeLabel'] },
    { key: 'desk.openItem#record:Item', scopeRules: [] },
  ]);
  assert.deepEqual(out[0]?.rules, ['keepLabel']);
  assert.deepEqual(out[0]?.computedRules, []);
  assert.deepEqual(out[1]?.rules, ['keepLabel']);
  assert.deepEqual(served[0]?.rules, ['scopeLabel', 'keepLabel'], 'the input is not changed');
  assert.deepEqual(withoutScopeRules(served, [])[0]?.rules, ['scopeLabel', 'keepLabel']);
});
