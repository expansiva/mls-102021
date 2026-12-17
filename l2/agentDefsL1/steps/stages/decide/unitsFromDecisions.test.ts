/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { EndpointRequest4 } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { unitsFromDecisions, type DecisionCatalogFacts, type KeptDecision } from '/_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.js';
import type { StageFacts } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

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

function decision(key: string, usecase: string, calls: string[] = [], kind = 'new'): KeptDecision {
  return { key, kind, usecase, calls, reason: `Reason for ${usecase}.` };
}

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
