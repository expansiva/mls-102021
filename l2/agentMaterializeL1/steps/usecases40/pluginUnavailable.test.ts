/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/pluginUnavailable.test.ts" enhancement="_blank"/>

// d1_426 s2: the gate of a usecase whose def says the platform lacks a plugin: the file must refuse with `PLUGIN_UNAVAILABLE` and a 4xx, and must not answer that case with a 5xx code of field origin. A usecase with no plugin is not asked anything.

import assert from 'node:assert/strict';
import test from 'node:test';

import { pluginUnavailableProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { pluginsUnavailableOf, pluginsUnavailableSection } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';

const OK = `export async function createPagamento(input: Input, ctx: RequestContext) {
  if (input.metodo === 'card') {
    throw new AppError('PLUGIN_UNAVAILABLE', 'Card payment needs the gatewayX plugin, which the platform does not have.', 422);
  }
  return repository.create(input);
}`;

void test('a usecase that refuses with PLUGIN_UNAVAILABLE and a 4xx passes; with no plugin nothing is asked', () => {
  assert.deepEqual(pluginUnavailableProblems(OK, ['gatewayX']), []);
  assert.deepEqual(pluginUnavailableProblems('anything', []), []);
  assert.deepEqual(pluginUnavailableProblems(OK.replace('422', '409'), ['gatewayX']), []);
});

void test('no refusal, a 5xx refusal, or a 5xx code of field origin is a problem by name', () => {
  const none = pluginUnavailableProblems('export async function createPagamento() { return 1; }', ['gatewayX']);
  assert.ok(none.some(item => item.startsWith('PLUGIN_UNAVAILABLE_MISSING') && item.includes('gatewayX')), none.join('\n'));
  const five = pluginUnavailableProblems(OK.replace('422', '503'), ['gatewayX']);
  assert.ok(five.some(item => item.startsWith('PLUGIN_UNAVAILABLE_STATUS') && item.includes('503')), five.join('\n'));
  const origin = pluginUnavailableProblems(`${OK}\nthrow new AppError('MISSING_FIELD_ORIGIN', 'no origin for the card', 500);`, ['gatewayX']);
  assert.ok(origin.some(item => item.startsWith('PLUGIN_UNAVAILABLE_AS_ORIGIN')), origin.join('\n'));
  const originOnly = pluginUnavailableProblems("throw new AppError('MISSING_FIELD_ORIGIN', 'no origin', 500);", ['gatewayX']);
  assert.ok(originOnly.some(item => item.startsWith('PLUGIN_UNAVAILABLE_MISSING')) && originOnly.some(item => item.startsWith('PLUGIN_UNAVAILABLE_AS_ORIGIN')));
});

void test('the section is generated from the def and fixes no name', () => {
  const text = pluginsUnavailableSection([{ pluginId: 'zebraPlugin', steps: ['a.b'] }]);
  assert.match(text, /^## Plugin the platform does not have\n/u);
  assert.match(text, /- `zebraPlugin`, used by the steps `a\.b`\./u);
  assert.doesNotMatch(text.replace('zebraPlugin', '').replace('a.b', ''), /stripe|Recebimento|financeiro|cartão|card/iu);
  assert.deepEqual(pluginsUnavailableOf({ pluginsUnavailable: [{ pluginId: 'p', steps: ['a.b', 3] }, { pluginId: '' }, 'x'] }), [{ pluginId: 'p', steps: ['a.b'] }]);
  assert.deepEqual(pluginsUnavailableOf({}), []);
  assert.deepEqual(pluginsUnavailableOf(null), []);
});
