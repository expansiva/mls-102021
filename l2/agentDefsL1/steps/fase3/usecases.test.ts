/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/usecases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { DecisionNeed } from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';
import { checkUsecase, renderUsecasePackage, reviewUsecase, type UsecaseFacts } from '/_102021_/l2/agentDefsL1/steps/fase3/usecases.js';
import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';

const need: DecisionNeed = {
  endpoint: 'rows.save',
  needId: 'save',
  purpose: 'Save the code',
  params: [{ name: 'code', type: 'string', from: 'input.code' }],
  wants: ['widget'],
  writes: true,
  rules: ['keep'],
};

function facts(prior: UsecaseFacts['priorServes'] = []): UsecaseFacts {
  return {
    ports: [{ port: 'WidgetPort', function: 'loadById' }],
    derived: ['total'],
    rules: ['keep'],
    needs: [need],
    priorServes: prior,
  };
}

function withoutTransaction(): Record<string, unknown> {
  const raw = body();
  delete raw.transaction;
  return raw;
}

function body(patch: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    usecaseId: 'saveWidget',
    purpose: 'Save the code',
    input: { code: { type: 'string', required: true }, actor: { type: 'string', required: true } },
    output: { widget: { type: 'object' } },
    actor: { id: 'string' },
    reads: [{ as: 'row', entity: 'Widget', store: 'table', capability: 'load', port: 'WidgetPort', function: 'loadById' }],
    checks: [{ rule: 'keep', when: 'the record is not visible to the actor argument', error: 404 }],
    computes: [],
    writes: [{ entity: 'Widget', store: 'table', operation: 'create', port: 'WidgetPort', function: 'loadById' }],
    events: [],
    transaction: 'one',
    authority: [],
    serves: [{ endpoint: 'rows.save', needId: 'save', args: { code: 'code' } }],
    ...patch,
  };
}

void test('fase3 use case accepts a closed def and refuses each rule', () => {
  const accepted = reviewUsecase('saveWidget', facts(), body());
  assert.deepEqual(accepted.errors, []);
  assert.equal(accepted.def?.artifactType, 'l1Usecase');
  assert.equal(accepted.def?.generatedBy, 'agentDefsL1');

  const broken: Array<[Record<string, unknown>, RegExp]> = [
    [body({ reads: [{ as: 'row', entity: 'Widget', store: 'table', capability: 'load', port: 'WidgetPort', function: 'missing' }] }), /read WidgetPort.missing/],
    [body({ writes: [{ entity: 'Widget', store: 'table', operation: 'total', port: 'WidgetPort', function: 'loadById' }] }), /derived total/],
    [body({ checks: [{ rule: 'missing', when: 'now', error: 403 }] }), /rule missing/],
    [body({ serves: [{ endpoint: 'rows.save', needId: 'save', args: {} }] }), /param code/],
    [body({ output: { other: { type: 'object' } } }), /want widget/],
    [withoutTransaction(), /transaction/],
    [body({ input: { code: { type: 'string' } }, checks: [{ rule: 'keep', when: 'hidden', error: 404 }] }), /actor as an input/],
    [body({ checks: [{ rule: 'keep', when: 'session.actor is missing', error: 403 }] }), /session/],
  ];
  for (const [raw, pattern] of broken) {
    assert.match(reviewUsecase('saveWidget', facts(), raw).errors.join('\n'), pattern);
  }
  const prior = [{ endpoint: 'rows.load', needId: 'list', args: { actor: 'actor' } }];
  assert.match(checkUsecase(facts(prior), reviewUsecase('saveWidget', facts(), body()).def as L1UsecaseDef).join('\n'), /dropped serves rows.load list/);
});

void test('fase3 use case package groups the needs and includes the current def on extend', () => {
  const text = renderUsecasePackage('saveWidget', [need, { ...need, endpoint: 'rows.load', needId: 'list', params: [], wants: ['widgets'], writes: false }], 'entity total derived', [{ port: 'WidgetPort', name: 'loadById', input: 'id', output: 'Widget', description: 'load one' }], '## Use cases in the hexagonal architecture', null);
  assert.match(text, /rows.save/);
  assert.match(text, /rows.load/);
  assert.match(text, /total derived/);
  assert.match(text, /loadById/);
  assert.doesNotMatch(text, /Current def/);
  const current = reviewUsecase('saveWidget', facts(), body()).def as L1UsecaseDef;
  assert.match(renderUsecasePackage('saveWidget', [need], 'l4', [], 'hexagonal architecture', current), /Current def/);
});
