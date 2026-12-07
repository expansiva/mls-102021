/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/derivedReadHow.test.ts" enhancement="_blank"/>

// d1_424 s2: the def of a `ddm` read says how each measure is computed, which date and calendar unit give the window and where each group comes from, from the answers of resolve25 (recorded, no model).
// A part the prose did not say stays as a gap with a name; the def is still written. Without answers the read is what it was.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { derivedFieldSourcesOf, derivedReadAnswersOf } from '/_102021_/l2/agentDefsL1/steps/input20/derivedAsk.js';
import { derivedReadOf as answersOf, derivedSourcesGaps } from '/_102021_/l2/agentDefsL1/steps/input20/derivedSources.js';
import type { D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { derivedReadOf } from '/_102021_/l2/agentDefsL1/steps/usecases50/derivedRead.js';
import { derivedReadIssues } from '/_102021_/l2/helpers/l1Defs/definition.js';

const NAMES = ['PainelRecebiveis', 'Titulo', 'Recebimento', 'Pagador', 'Extrato'];

function bodies(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of NAMES) out[name] = parseD1Source(readFileSync(new URL(`../input20/fixtures/painelFinanceiro/${name}.defs.txt`, import.meta.url), 'utf8'), 'defs');
  return out;
}

const list = (entity: string): D1SelectedUsecase => ({ usecaseId: `list${entity}`, entity, operation: 'list', status: 'toCreate', existing: '', identity: `list${entity}`, routes: [] });

/** The answers a careful reader of the prose of the financeiro would give; the unit of the period is not in the prose. */
const ANSWERS: Record<string, string> = {
  'measure.details.quantidadeTitulos': 'count:Titulo',
  'measure.details.valorTotal': 'sum:Titulo.details.valor',
  'measure.details.valorRecebido': 'sum:Titulo.details.valorRecebido',
  'measure.details.valorAberto': 'sum:Titulo.details.saldo',
  'measure.details.quantidadeVencidos': 'count:Titulo',
  'measure.details.quantidadeVencidos.where': 'Titulo.details.vencido=true',
  'measure.details.valorVencido': 'sum:Titulo.details.saldo',
  'measure.details.valorVencido.where': 'Titulo.details.vencido=true',
  'window.field': 'Titulo.vencimento',
  'group.origem': 'Titulo.origem',
};

function read(answers: Record<string, string>, requestSources: Record<string, string[]> = { Titulo: ['Recebimento'] }) {
  const all = bodies();
  const gaps = derivedSourcesGaps({ usecases: NAMES.map(list), entities: all });
  const given = new Map([['derivedRead:PainelRecebiveis', Object.entries(answers).map(([path, choice]) => ({ path, choice }))]]);
  const parsed = answersOf('PainelRecebiveis', gaps, given)!;
  const result = derivedReadOf(all.PainelRecebiveis, ['Titulo'], { answers: parsed, derivedFieldSources: derivedFieldSourcesOf(parsed, entityId => all[entityId] ?? null, requestSources) });
  assert.ok(result);
  return result;
}

void test('the six measures, the window and the group come out as the table of the prose says', () => {
  const { derivedRead, problems } = read(ANSWERS);
  assert.deepEqual(problems, []);
  assert.deepEqual(derivedRead.measuresOf, [
    { measure: 'details.quantidadeTitulos', op: 'count', source: 'Titulo' },
    { measure: 'details.valorTotal', op: 'sum', source: 'Titulo', field: 'details.valor' },
    { measure: 'details.valorRecebido', op: 'sum', source: 'Titulo', field: 'details.valorRecebido' },
    { measure: 'details.valorAberto', op: 'sum', source: 'Titulo', field: 'details.saldo' },
    { measure: 'details.quantidadeVencidos', op: 'count', source: 'Titulo', where: { source: 'Titulo', field: 'details.vencido', value: 'true' } },
    { measure: 'details.valorVencido', op: 'sum', source: 'Titulo', field: 'details.saldo', where: { source: 'Titulo', field: 'details.vencido', value: 'true' } },
  ]);
  assert.deepEqual(derivedRead.window, { source: 'Titulo', field: 'vencimento' });
  assert.deepEqual(derivedRead.groups, [{ field: 'origem', source: 'Titulo', sourceField: 'origem' }]);
  assert.equal(derivedRead.windowField, 'periodo', 'the old fields stay');
  assert.deepEqual(derivedRead.groupBy, ['origem']);
  assert.equal(derivedRead.measures.length, 6);
  const issues: string[] = [];
  derivedReadIssues(derivedRead, issues);
  assert.deepEqual(issues, []);
});

void test('none on the unit of the window names DDM_GRAIN_UNSTATED and the def is still written; a unit that the prose gives is kept', () => {
  assert.deepEqual(read(ANSWERS).derivedRead.gaps, ['DDM_GRAIN_UNSTATED']);
  const month = read({ ...ANSWERS, 'window.grain': 'month' }).derivedRead;
  assert.deepEqual(month.gaps, []);
  assert.deepEqual(month.window, { source: 'Titulo', field: 'vencimento', grain: 'month' });
});

void test('none on a measure, the window or a group is a gap with its name', () => {
  const { derivedRead } = read({ 'measure.details.valorTotal': 'sum:Titulo.details.valor' });
  assert.deepEqual(derivedRead.gaps, [
    'DDM_MEASURE_UNSTATED:details.quantidadeTitulos',
    'DDM_MEASURE_UNSTATED:details.valorRecebido',
    'DDM_MEASURE_UNSTATED:details.valorAberto',
    'DDM_MEASURE_UNSTATED:details.quantidadeVencidos',
    'DDM_MEASURE_UNSTATED:details.valorVencido',
    'DDM_WINDOW_UNSTATED',
    'DDM_GRAIN_UNSTATED',
    'DDM_GROUP_UNSTATED:origem',
  ]);
  assert.equal(derivedRead.window, undefined);
  assert.deepEqual(derivedRead.groups, []);
});

void test('the sources include the entity that computes a derived field a measure uses', () => {
  assert.deepEqual(read(ANSWERS).derivedRead.sources, ['Recebimento', 'Titulo']);
  const stored = read({ 'measure.details.valorTotal': 'sum:Titulo.details.valor', 'measure.details.quantidadeTitulos': 'count:Titulo' }).derivedRead;
  assert.deepEqual(stored.sources, ['Titulo'], 'a stored field (valor) adds none');
  assert.deepEqual(read(ANSWERS, {}).derivedRead.sources, ['Titulo'], 'no answer of requestSources: none added');
  const only = read({ 'measure.details.valorRecebido': 'sum:Titulo.details.valorRecebido' }).derivedRead;
  assert.deepEqual(only.sources, ['Recebimento', 'Titulo']);
});

void test('without answers the read is what it was', () => {
  const plain = derivedReadOf(bodies().PainelRecebiveis, ['Titulo'])!.derivedRead;
  assert.deepEqual(Object.keys(plain), ['mode', 'sources', 'windowField', 'groupBy', 'measures']);
  const fromEmpty = derivedReadAnswersOf([], () => 'none');
  assert.deepEqual(fromEmpty, { measures: [], groups: [], unstated: [] });
});

void test('a def with a malformed how is refused by name', () => {
  const issues: string[] = [];
  derivedReadIssues({ mode: 'onRead', sources: ['A'], windowField: 'w', groupBy: [], measures: [], measuresOf: [{ measure: 'm', op: 'avg', source: 'A' }], window: { grain: '' }, groups: [{ field: 'f' }], gaps: [''], extra: 1 }, issues);
  assert.ok(issues.some(item => /Unknown field data\.derivedRead\.extra/u.test(item)));
  assert.ok(issues.some(item => /measuresOf\.0\.op is invalid/u.test(item)));
  assert.ok(issues.some(item => /window\.grain/u.test(item)));
  assert.ok(issues.some(item => /groups\.0\.source/u.test(item)));
  assert.ok(issues.some(item => /gaps\.0/u.test(item)));
});
