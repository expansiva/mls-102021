/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/decide.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { checkDecision, renderDecisionPackage, type CatalogUsecase, type DecisionNeed, type DecisionRow, type PurposePair } from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';

const needs: DecisionNeed[] = [
  { endpoint: 'alpha.rows.load', needId: 'list', purpose: 'List widgets', params: [], wants: ['widgets'], writes: false, rules: [], held: [], heldLeaves: [], paging: null },
  { endpoint: 'alpha.rows.save', needId: 'save', purpose: 'Save the code', params: [], wants: ['widget'], writes: true, rules: [], held: [], heldLeaves: [], paging: null },
];

const catalog: CatalogUsecase[] = [
  { name: 'loadWidgets', file: 'alpha/layer_2_application/usecases/loadWidgets.defs.ts', purpose: 'List widgets', input: { actor: { type: 'string' } }, output: { widgets: { type: 'array' } } },
  { name: 'saveWidget', file: 'alpha/layer_2_application/usecases/saveWidget.defs.ts', purpose: 'Save a widget', input: { code: { type: 'string' } }, output: { widget: { type: 'object' } } },
];

function rows(extra?: Partial<DecisionRow>): DecisionRow[] {
  return [
    { endpoint: 'alpha.rows.load', needId: 'list', kind: 'reuse', usecase: 'loadWidgets' },
    { endpoint: 'alpha.rows.save', needId: 'save', kind: 'extend', usecase: 'saveWidget', ...extra },
  ];
}

void test('fase3 decision accepts reuse and extend, and a shared new key', () => {
  assert.deepEqual(checkDecision(needs, catalog, rows(), []), []);
  const created: DecisionRow[] = [
    { endpoint: 'alpha.rows.load', needId: 'list', kind: 'new', usecase: 'listWidgets' },
    { endpoint: 'alpha.rows.save', needId: 'save', kind: 'new', usecase: 'listWidgets' },
  ];
  assert.deepEqual(checkDecision(needs, [], created, []), []);
  const pair: PurposePair[] = [{ a: 'loadWidgets', b: 'saveWidget', decision: 'two', reason: 'The save takes a code the list does not.' }];
  assert.deepEqual(checkDecision(needs, catalog, rows(), pair), []);
});

void test('fase3 decision refuses a missing, repeated, unknown or colliding answer', () => {
  assert.match(checkDecision(needs, catalog, [rows()[0]], []).join('\n'), /alpha.rows.save save is missing/);
  const repeated = [...rows(), rows()[1]];
  assert.match(checkDecision(needs, catalog, repeated, []).join('\n'), /alpha.rows.save save is repeated/);
  const unknown = rows();
  unknown[0] = { ...unknown[0], kind: 'reuse', usecase: 'missingCase' };
  assert.match(checkDecision(needs, catalog, unknown, []).join('\n'), /reuse missingCase is not in the catalog/);
  const extended = rows();
  extended[1] = { ...extended[1], kind: 'extend', usecase: 'missingSave' };
  assert.match(checkDecision(needs, catalog, extended, []).join('\n'), /extend missingSave is not in the catalog/);
  const colliding: DecisionRow[] = [
    { endpoint: 'alpha.rows.load', needId: 'list', kind: 'new', usecase: 'loadWidgets' },
    { endpoint: 'alpha.rows.save', needId: 'save', kind: 'extend', usecase: 'saveWidget' },
  ];
  assert.match(checkDecision(needs, catalog, colliding, []).join('\n'), /new loadWidgets already exists/);
  const quiet: PurposePair[] = [{ a: 'loadWidgets', b: 'notACase', decision: 'one', reason: 'same list' }];
  assert.match(checkDecision(needs, catalog, rows(), quiet).join('\n'), /pair cites unknown name notACase/);
});

void test('d1_474 s6f: the held gaps of a route go to its needs and to no other', () => {
  const held = [{ what: 'The next preventive km is not in the L4.', basedOn: ['widgets.nextKm'] }];
  const text = renderDecisionPackage([{ ...needs[0], held }, needs[1]], [], [], 'hexagonal', []);
  const lines = text.split('\n').filter(line => line.startsWith('{"endpoint"'));
  assert.equal(lines.length, 2);
  assert.deepEqual(JSON.parse(lines[0]).held, held);
  assert.deepEqual(JSON.parse(lines[1]).held, []);
});
