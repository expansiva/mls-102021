/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/pluginLinks.test.ts" enhancement="_blank"/>

// d1_426 s1: a plugin of the L4 leads, by structure, to the usecase of the step that uses it; a plugin the platform does not implement marks that usecase and is listed in the report; a ref that leads to no usecase stays a
// gap of the pool; the defs of a module with no plugin are what they were. The fixture is the financeiro (the stripe plugin, two journeys, the create of the receipt).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { installStudio, seed } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { artifactFile } from '/_102021_/l2/agentDefsL1/helpers/d1Write.js';
import { qualifyDefPath } from '/_102021_/l2/agentDefsL1/helpers/d1Refs.js';
import type { D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { usecasesOfJourneySteps } from '/_102021_/l2/agentDefsL1/steps/input20/externalCalls.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { pluginGapsOf, pluginLinksOf, pluginMarksOf } from '/_102021_/l2/agentDefsL1/steps/input20/pluginLinks.js';
import { effectsOf } from '/_102021_/l2/agentDefsL1/steps/support70/io.js';

const read = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const journeys = (): Record<string, unknown> => ({
  receberTitulo: parseD1Source(read('pluginLinks/receberTitulo.defs.txt'), 'defs'),
  pagarTitulo: parseD1Source(read('pluginLinks/pagarTitulo.defs.txt'), 'defs'),
});
const integration = (): Record<string, unknown> => parseD1Source(read('arrivalValue/financeiro.integration.defs.txt'), 'defs') as Record<string, unknown>;
const usecase = (entity: string, operation: string, extra: Partial<D1SelectedUsecase> = {}): D1SelectedUsecase => {
  const usecaseId = `${operation}${entity}`;
  return { usecaseId, entity, operation, status: 'toCreate', existing: '', identity: usecaseId, routes: [], ...extra };
};
const USECASES = [usecase('Recebimento', 'create'), usecase('Recebimento', 'list'), usecase('Recebimento', 'transition', { usecaseId: 'estornar', identity: 'estornar', transitionRef: 'estornar' }), usecase('Titulo', 'update')];

void test('the steps of the plugin are act/create on the receipt and lead to its create, by structure', () => {
  assert.deepEqual(usecasesOfJourneySteps(['receberTitulo.registrarRecebimento', 'pagarTitulo.pagarComCartao'], journeys(), USECASES), [
    { ref: 'pagarTitulo.pagarComCartao', usecaseId: 'createRecebimento' },
    { ref: 'receberTitulo.registrarRecebimento', usecaseId: 'createRecebimento' },
  ]);
  assert.deepEqual(usecasesOfJourneySteps(['receberTitulo.registrarRecebimento'], journeys(), []), [], 'no usecase of the entity: no link');
  assert.deepEqual(usecasesOfJourneySteps(['receberTitulo.nenhumPasso', 'outra.coisa', 'semPonto'], journeys(), USECASES), [], 'a ref that is not a step leads nowhere');
});

void test('the stripe plugin, which the platform lacks, marks createRecebimento with both steps and is listed in the report', () => {
  const links = pluginLinksOf({ plugins: integration().plugins, journeys: journeys(), usecases: USECASES });
  assert.deepEqual(links.map(link => [link.pluginId, link.implemented, link.unlinked]), [['stripe', false, []]]);
  assert.deepEqual([...pluginMarksOf(links)], [['createRecebimento', [{ pluginId: 'stripe', steps: ['pagarTitulo.pagarComCartao', 'receberTitulo.registrarRecebimento'] }]]]);
  assert.deepEqual(pluginGapsOf(links), [{ pluginId: 'stripe', code: 'PLUGIN_UNAVAILABLE', usedBy: ['receberTitulo.registrarRecebimento', 'pagarTitulo.pagarComCartao'] }]);
});

void test('a plugin the platform implements marks nothing and is not a gap', () => {
  const links = pluginLinksOf({ plugins: integration().plugins, journeys: journeys(), usecases: USECASES, isImplemented: () => true });
  assert.equal(pluginMarksOf(links).size, 0);
  assert.deepEqual(pluginGapsOf(links), []);
});

void test('a usedBy that leads to no usecase stays unlinked, and a module with no plugin has no mark and no gap', () => {
  const links = pluginLinksOf({ plugins: [{ pluginId: 'stripe', usedBy: ['receberTitulo.registrarRecebimento', 'receberTitulo.nenhumPasso'] }], journeys: journeys(), usecases: USECASES });
  assert.deepEqual(links[0].unlinked, ['receberTitulo.nenhumPasso']);
  assert.deepEqual(pluginLinksOf({ plugins: undefined, journeys: journeys(), usecases: USECASES }), []);
  assert.deepEqual(pluginLinksOf({ plugins: [], journeys: {}, usecases: [] }), []);
  assert.equal(pluginMarksOf([]).size, 0);
  assert.deepEqual(pluginGapsOf([]), []);
});

void test('support70: the plugin is now led to the usecase of its steps (no POOL_ABSENT for it), and a plugin with no step that leads keeps its refs', async () => {
  const PROJECT = 102097;
  const host = installStudio(PROJECT);
  const put = (logical: string, text: string): void => { seed(host, artifactFile(PROJECT, qualifyDefPath(PROJECT, logical))!, text, 'm'); };
  put('l4/financeiro/integration.defs.ts', read('arrivalValue/financeiro.integration.defs.txt'));
  put('l4/financeiro/journeys/receberTitulo.defs.ts', read('pluginLinks/receberTitulo.defs.txt'));
  put('l4/financeiro/journeys/pagarTitulo.defs.ts', read('pluginLinks/pagarTitulo.defs.txt'));
  const { operations } = await effectsOf(PROJECT, 'financeiro', USECASES, new Map());
  const stripe = operations.find(item => item.kind === 'plugin')!;
  assert.deepEqual([stripe.id, stripe.consumer, stripe.operations], ['stripe', 'createRecebimento', ['createRecebimento', 'createRecebimento']]);
  const lonely = await effectsOf(PROJECT, 'financeiro', [usecase('Titulo', 'update')], new Map());
  const noLink = lonely.operations.find(item => item.kind === 'plugin')!;
  assert.deepEqual([noLink.consumer, noLink.operations], ['stripe', ['receberTitulo.registrarRecebimento', 'pagarTitulo.pagarComCartao']], 'no usecase of the step: as it was');
});
