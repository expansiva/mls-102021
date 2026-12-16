/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bffMapGate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { BffMap, UsecaseCatalog } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import { WRITE_BFF_MAP, WRITE_BFF_MAP_PARAMETERS, checkBffMap } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bffMapGate.js';

const PROMPT = readFileSync(fileURLToPath(new URL('./promptBffMap.md', import.meta.url)), 'utf8');

function catalog(): UsecaseCatalog {
  return {
    journeys: [
      { name: 'keepBin', kind: 'act', entity: 'Item', effect: 'create', phrases: [] },
      { name: 'peekNote', kind: 'inspect', entity: 'Note', effect: '', phrases: [] },
    ],
    capacities: [
      { name: 'itemRegisterCreateOrAttach', entity: 'Item', capability: 'register.createOrAttach', sentence: 'Register a row.', writes: true },
      { name: 'itemLocateByColumn', entity: 'Item', capability: 'locate.byColumn', sentence: 'Locate rows.', writes: false },
    ],
    scopes: [
      {
        grantId: 'seeOwn',
        entity: 'Item',
        sentence: 'Rows of the session.',
        path: 'layer_2_application/usecases/scopes/seeOwn.defs.ts',
        title: 'See own',
        description: 'Rows of the session.',
        entityRefs: ['Item'],
        scopeDescription: 'Rows of the session actor.',
      },
    ],
    rules: [
      { ruleId: 'sharedLimit', sentence: 'Two routes share this limit.', entity: 'Item' },
      { ruleId: 'actorBound', sentence: 'The session decides the rows.', entity: 'Item' },
      { ruleId: 'orphanRule', sentence: 'No route cites this.', entity: '' },
    ],
    routes: [
      {
        routeId: 'shelf.desk.saveItem',
        kind: 'cmd',
        writes: 'Item.create',
        rules: ['sharedLimit'],
        access: { actors: ['clerk'], grants: [], scope: 'full' },
        preUsecase: 'keepBin',
      },
      {
        routeId: 'shelf.desk.listItem',
        kind: 'qry',
        writes: '',
        rules: ['sharedLimit'],
        access: { actors: ['clerk'], grants: ['seeOwn'], scope: 'custom' },
      },
      {
        routeId: 'shelf.desk.readItem',
        kind: 'qry',
        writes: '',
        rules: ['actorBound'],
        access: { actors: ['clerk'], grants: ['seeOwn'], scope: 'custom' },
      },
    ],
    preMap: [{ routeId: 'shelf.desk.saveItem', usecase: 'keepBin' }],
  };
}

function good(): BffMap {
  return {
    routes: [
      { routeId: 'shelf.desk.saveItem', usecases: ['keepBin', 'itemLocateByColumn'] },
      { routeId: 'shelf.desk.listItem', usecases: ['peekNote', 'itemLocateByColumn'] },
      { routeId: 'shelf.desk.readItem', usecases: ['peekNote'] },
    ],
    rules: [
      { ruleId: 'sharedLimit', usecases: ['keepBin', 'peekNote'] },
      { ruleId: 'actorBound', usecases: ['seeOwn'] },
    ],
    scopes: [{ grantId: 'seeOwn', calledBy: ['peekNote', 'itemLocateByColumn'] }],
  };
}

void test('d1_484 s2: a complete map passes, and an unused rule is a note', () => {
  const check = checkBffMap(catalog(), good());
  assert.deepEqual(check.errors, []);
  assert.deepEqual(check.notes, ['rule orphanRule has no use case']);
});

void test('d1_484 s2: each refusal has its own case', () => {
  const base = catalog();
  const cases: Array<{ label: string; answer: BffMap; match: RegExp }> = [
    {
      label: 'name outside the catalog',
      answer: map(good(), { routeId: 'shelf.desk.listItem', usecases: ['invented'] }),
      match: /use case invented is not in the catalog/,
    },
    {
      label: 'route with no use case',
      answer: map(good(), { routeId: 'shelf.desk.listItem', usecases: [] }),
      match: /route shelf\.desk\.listItem calls no use case/,
    },
    {
      label: 'missing contract route',
      answer: { ...good(), routes: good().routes.filter(row => row.routeId !== 'shelf.desk.readItem') },
      match: /route shelf\.desk\.readItem is missing/,
    },
    {
      label: 'pre-map changed',
      answer: map(good(), { routeId: 'shelf.desk.saveItem', usecases: ['itemRegisterCreateOrAttach'] }),
      match: /route shelf\.desk\.saveItem pre-map use case keepBin was changed/,
    },
    {
      label: 'cmd with no write',
      answer: map(good(), { routeId: 'shelf.desk.saveItem', usecases: ['itemLocateByColumn'] }),
      match: /route shelf\.desk\.saveItem is cmd and calls 0 write use cases/,
    },
    {
      label: 'cmd with two writes',
      answer: map(good(), { routeId: 'shelf.desk.saveItem', usecases: ['keepBin', 'itemRegisterCreateOrAttach'] }),
      match: /route shelf\.desk\.saveItem is cmd and calls 2 write use cases/,
    },
    {
      label: 'qry calls a write',
      answer: map(good(), { routeId: 'shelf.desk.listItem', usecases: ['itemRegisterCreateOrAttach'] }),
      match: /route shelf\.desk\.listItem is qry and calls write use case itemRegisterCreateOrAttach/,
    },
    {
      label: 'route rule reached by nobody',
      answer: {
        ...good(),
        rules: [
          { ruleId: 'sharedLimit', usecases: ['keepBin'] },
          { ruleId: 'actorBound', usecases: ['seeOwn'] },
        ],
      },
      match: /route shelf\.desk\.listItem rule sharedLimit is not applied by a called use case/,
    },
    {
      label: 'custom scope not called',
      answer: { ...good(), scopes: [{ grantId: 'seeOwn', calledBy: ['keepBin'] }] },
      match: /route shelf\.desk\.listItem has scope custom and its use cases call none of its custom grants/,
    },
    {
      label: 'scope called from outside the map',
      answer: { ...good(), scopes: [{ grantId: 'seeOwn', calledBy: ['peekNote', 'itemRegisterCreateOrAttach'] }] },
      match: /scope seeOwn is called by itemRegisterCreateOrAttach, who is not in the map/,
    },
  ];
  const noPre = catalog();
  noPre.routes = noPre.routes.map(route => route.routeId === 'shelf.desk.saveItem' ? { ...route, preUsecase: undefined } : route);
  noPre.preMap = [];
  cases[4] = {
    label: 'cmd with no write',
    answer: map(good(), { routeId: 'shelf.desk.saveItem', usecases: ['itemLocateByColumn'] }),
    match: /route shelf\.desk\.saveItem is cmd and calls 0 write use cases/,
  };

  for (const item of cases) {
    const source = item.label === 'cmd with no write' ? noPre : base;
    const check = checkBffMap(source, item.answer);
    assert.equal(check.errors.some(error => item.match.test(error)), true, item.label);
  }
});

void test('d1_484 s2: a rule applied only by the called scope counts', () => {
  const answer = good();
  answer.rules = [
    { ruleId: 'sharedLimit', usecases: ['keepBin', 'peekNote'] },
    { ruleId: 'actorBound', usecases: ['seeOwn'] },
  ];
  const check = checkBffMap(catalog(), answer);
  assert.equal(check.errors.some(error => error.includes('actorBound')), false);
});

void test('d1_484 s6: scope:<grantId> does not collide with a business use case of the same name', () => {
  const source = catalog();
  source.journeys = [...source.journeys, { name: 'seeOwn', kind: 'inspect', entity: 'Item', effect: '', phrases: [] }];
  const answer = good();
  answer.routes = answer.routes.map(row => row.routeId === 'shelf.desk.readItem' ? { ...row, usecases: ['seeOwn'] } : row);
  answer.rules = [
    { ruleId: 'sharedLimit', usecases: ['keepBin', 'peekNote'] },
    { ruleId: 'actorBound', usecases: ['scope:seeOwn'] },
  ];
  answer.scopes = [{ grantId: 'scope:seeOwn', calledBy: ['peekNote', 'itemLocateByColumn', 'seeOwn'] }];
  const check = checkBffMap(source, answer);
  assert.deepEqual(check.errors, []);
});

void test('d1_484 s6: a missing rule on a custom route names the grants', () => {
  const answer = good();
  answer.rules = [
    { ruleId: 'sharedLimit', usecases: ['keepBin'] },
    { ruleId: 'actorBound', usecases: ['scope:seeOwn'] },
  ];
  const check = checkBffMap(catalog(), answer);
  assert.equal(
    check.errors.some(error => error === 'route shelf.desk.listItem rule sharedLimit is not applied by a called use case; the route has custom grants: scope:seeOwn'),
    true,
  );
});

void test('d1_484 s2: the prompt is reasoning high and names only the tool', () => {
  assert.match(PROMPT, /<!-- modelType: reasoning -->/);
  assert.match(PROMPT, /<!-- reasoningEffort: high -->/);
  assert.match(PROMPT, /writeBffMap/);
  assert.match(PROMPT, /list `scope:<grantId>` in that rule's `usecases`/);
  assert.match(PROMPT, /do not add a list use case to compute it/);
  assert.equal(/vehicle|fleet|frota|todo\//i.test(PROMPT), false);
  assert.equal(WRITE_BFF_MAP, 'writeBffMap');
  assert.equal(WRITE_BFF_MAP_PARAMETERS.additionalProperties, false);
  assert.deepEqual(WRITE_BFF_MAP_PARAMETERS.required, ['routes', 'rules', 'scopes']);
});

function map(answer: BffMap, row: { routeId: string; usecases: string[] }): BffMap {
  return {
    ...answer,
    routes: answer.routes.map(item => item.routeId === row.routeId ? row : item),
  };
}
