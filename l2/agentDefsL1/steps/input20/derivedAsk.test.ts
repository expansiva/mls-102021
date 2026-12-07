/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/derivedAsk.test.ts" enhancement="_blank"/>

// d1_424 s1: the defs of a `ddm` read asks, with closed lists the code builds from the ontologies, how each measure is computed, which date is the window, how long a window is and which field is each group.
// The fixture is the ledger panel of the `financeiro` module (the panel and its four lists), copied as text.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import type { D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { derivedReadAnswersOf, derivedReadAsks, derivedReadSourcesOf, GRAINS, leavesOf } from '/_102021_/l2/agentDefsL1/steps/input20/derivedAsk.js';
import { derivedReadOf, derivedSourcesGaps, derivedSourcesOf } from '/_102021_/l2/agentDefsL1/steps/input20/derivedSources.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { derivedSourcesUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { resolveCallHumanPrompt } from '/_102021_/l2/agentDefsL1/steps/resolve25/worker.js';

const NAMES = ['PainelRecebiveis', 'Titulo', 'Recebimento', 'Pagador', 'Extrato'];

function bodies(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of NAMES) out[name] = parseD1Source(readFileSync(new URL(`./fixtures/painelFinanceiro/${name}.defs.txt`, import.meta.url), 'utf8'), 'defs');
  return out;
}

function list(entity: string): D1SelectedUsecase {
  const usecaseId = `list${entity}`;
  return { usecaseId, entity, operation: 'list', status: 'toCreate', existing: '', identity: usecaseId, routes: [] };
}

function gap() {
  const [found] = derivedSourcesGaps({ usecases: NAMES.map(list), entities: bodies() });
  assert.ok(found, 'the panel opens a gap');
  return found;
}

const ASKED = (kind: string) => gap().asks!.filter(ask => ask.kind === kind);

void test('the panel asks one operation and one filter per measure, the window, the grain and one group', () => {
  assert.deepEqual(gap().candidates, ['Extrato', 'Pagador', 'Recebimento', 'Titulo']);
  assert.deepEqual(ASKED('derivedMeasure').map(ask => ask.path), ['measure.details.quantidadeTitulos', 'measure.details.valorTotal', 'measure.details.valorRecebido', 'measure.details.valorAberto', 'measure.details.quantidadeVencidos', 'measure.details.valorVencido']);
  assert.deepEqual(ASKED('derivedWhere').map(ask => ask.path), ASKED('derivedMeasure').map(ask => `${ask.path}.where`));
  assert.deepEqual(ASKED('derivedWindow').map(ask => ask.path), ['window.field']);
  assert.deepEqual(ASKED('derivedGrain').map(ask => ask.path), ['window.grain']);
  assert.deepEqual(ASKED('derivedGroup').map(ask => ask.path), ['group.origem']);
});

void test('the list of the window has the due date of the title and its prose goes in the question', () => {
  const [window] = ASKED('derivedWindow');
  assert.ok(window.candidates.includes('Titulo.vencimento'), window.candidates.join(','));
  assert.deepEqual(window.candidates, ['Recebimento.dataRecebimento', 'Titulo.vencimento']);
  const due = leavesOf(bodies().Titulo).find(leaf => leaf.path === 'vencimento')!;
  assert.ok(due.description.length > 0);
  assert.ok(window.reason.includes(due.description), 'the prose of the due date is in the question');
  assert.ok(window.reason.includes('Início da janela que a linha resume'), 'and the prose of the window of the panel');
});

void test('the lists have no invented field: every candidate is a leaf of the entity it names, of the type the list asks', () => {
  const all = bodies();
  const leaf = (source: string, path: string) => leavesOf(all[source]).find(item => item.path === path);
  for (const ask of gap().asks!) {
    if (ask.kind === 'derivedGrain') continue;
    assert.ok(ask.candidates.length > 0 && ask.candidates.length <= 40, `${ask.path}: ${ask.candidates.length}`);
    for (const candidate of ask.candidates) {
      if (ask.kind === 'derivedMeasure') {
        const count = /^count:(\w+)$/u.exec(candidate);
        if (count) { assert.ok(NAMES.includes(count[1]), candidate); continue; }
        const sum = /^sum:(\w+)\.(.+)$/u.exec(candidate);
        assert.ok(sum && ['money', 'integer', 'decimal', 'number'].includes(leaf(sum[1], sum[2])?.type ?? ''), candidate);
      } else if (ask.kind === 'derivedWhere') {
        const match = /^(\w+)\.(.+)=([^=]+)$/u.exec(candidate)!;
        const field = leaf(match[1], match[2]);
        assert.ok(field && (field.type === 'boolean' ? match[3] === 'true' : field.values.includes(match[3])), candidate);
      } else {
        const match = /^(\w+)\.(.+)$/u.exec(candidate)!;
        const field = leaf(match[1], match[2]);
        assert.ok(field, candidate);
        assert.ok(ask.kind === 'derivedWindow' ? ['date', 'timestamp'].includes(field.type) : ['string', 'enum', 'record'].includes(field.type), candidate);
      }
    }
  }
  assert.ok(!gap().asks!.some(ask => ask.candidates.some(candidate => /\bversion\b|\.id$/u.test(candidate))), 'id and version are not fields to compute from');
});

void test('the sizes of the lists of the ledger panel', () => {
  assert.equal(ASKED('derivedMeasure')[0].candidates.length, 15);
  assert.equal(ASKED('derivedWhere')[0].candidates.length, 24);
  assert.equal(ASKED('derivedGroup')[0].candidates.length, 17);
  assert.ok(ASKED('derivedWhere')[0].candidates.includes('Titulo.details.vencido=true'));
  assert.ok(ASKED('derivedMeasure')[0].candidates.includes('sum:Titulo.details.saldo'), 'a derived field of the source is a candidate');
});

void test('the grain is a constant list, and the question carries the prose of the window and of the panel', () => {
  const [grain] = ASKED('derivedGrain');
  assert.deepEqual(grain.candidates, ['day', 'week', 'month', 'quarter', 'year']);
  assert.deepEqual([...GRAINS], grain.candidates);
  assert.ok(grain.reason.includes('Início da janela que a linha resume'), 'the prose of the window');
  assert.ok(grain.reason.includes('Consolidação recalculada dos títulos a receber por período e por origem'), 'the prose of the panel');
});

void test('a panel with no measure does not open the question of the measure', () => {
  const all = bodies();
  const painel = JSON.parse(JSON.stringify(all.PainelRecebiveis)) as { record: { fields: Record<string, unknown> } };
  delete painel.record.fields.details;
  const asks = derivedReadAsks({ entityId: 'PainelRecebiveis', body: painel, candidates: ['Titulo'], entities: all });
  assert.deepEqual(asks.map(ask => ask.kind), ['derivedWindow', 'derivedGrain', 'derivedGroup']);
});

void test('a panel with no candidate asks nothing', () => {
  assert.deepEqual(derivedReadAsks({ entityId: 'PainelRecebiveis', body: bodies().PainelRecebiveis, candidates: [], entities: bodies() }), []);
});

void test('the unit of resolve25 asks the sources first and then the questions, with distinct ids and the reading of the prose in the prompt', () => {
  const [unit] = derivedSourcesUnits([gap()]);
  assert.equal(new Set(unit.gaps.map(item => item.gapId)).size, unit.gaps.length);
  assert.deepEqual(unit.gaps.slice(0, 4).map(item => item.kind), ['derivedSource', 'derivedSource', 'derivedSource', 'derivedSource']);
  assert.equal(unit.gaps.length, 4 + 6 + 6 + 1 + 1 + 1);
  assert.ok(unit.gaps.every(item => item.candidates[item.candidates.length - 1] === 'none'), 'every list ends with none');
  const prompt = resolveCallHumanPrompt({ unit: { unitId: 'r0', ...unit } });
  assert.match(prompt, /g4: measure\.details\.quantidadeTitulos \[derivedMeasure\]/u);
});

void test('recorded answers become the operation, the filter, the date, the unit of the window and the group; none is named', () => {
  const asks = gap().asks!;
  const answers: Record<string, string> = {
    'measure.details.quantidadeTitulos': 'count:Titulo',
    'measure.details.valorTotal': 'sum:Titulo.details.valor',
    'measure.details.valorRecebido': 'sum:Titulo.details.valorRecebido',
    'measure.details.valorAberto': 'sum:Titulo.details.saldo',
    'measure.details.quantidadeVencidos': 'count:Titulo',
    'measure.details.quantidadeVencidos.where': 'Titulo.details.vencido=true',
    'measure.details.valorVencido': 'sum:Titulo.details.saldo',
    'measure.details.valorVencido.where': 'Titulo.details.vencido=true',
    'window.field': 'Titulo.vencimento',
    'window.grain': 'none',
    'group.origem': 'Titulo.origem',
  };
  const read = derivedReadAnswersOf(asks, path => answers[path] ?? 'none');
  assert.deepEqual(read.measures.map(item => [item.measure, item.op, item.source, item.field ?? null, item.where?.field ?? null]), [
    ['details.quantidadeTitulos', 'count', 'Titulo', null, null],
    ['details.valorTotal', 'sum', 'Titulo', 'details.valor', null],
    ['details.valorRecebido', 'sum', 'Titulo', 'details.valorRecebido', null],
    ['details.valorAberto', 'sum', 'Titulo', 'details.saldo', null],
    ['details.quantidadeVencidos', 'count', 'Titulo', null, 'details.vencido'],
    ['details.valorVencido', 'sum', 'Titulo', 'details.saldo', 'details.vencido'],
  ]);
  assert.deepEqual(read.measures[4].where, { source: 'Titulo', field: 'details.vencido', value: 'true' });
  assert.deepEqual(read.window, { source: 'Titulo', field: 'vencimento' });
  assert.deepEqual(read.groups, [{ field: 'origem', source: 'Titulo', sourceField: 'origem' }]);
  assert.equal(read.grain, undefined);
  assert.deepEqual(read.unstated, ['grain'], 'the prose does not say the unit: none, named');
  assert.deepEqual(derivedReadSourcesOf(read), ['Titulo']);

  const none = derivedReadAnswersOf(asks, () => 'none');
  assert.equal(none.measures.length, 0);
  assert.deepEqual(none.unstated, ['measure:details.quantidadeTitulos', 'measure:details.valorTotal', 'measure:details.valorRecebido', 'measure:details.valorAberto', 'measure:details.quantidadeVencidos', 'measure:details.valorVencido', 'window', 'grain', 'group:origem']);
  assert.equal(derivedReadAnswersOf(asks, path => (path === 'window.grain' ? 'month' : 'none')).grain, 'month');
  assert.equal(derivedReadAnswersOf(asks, path => (path === 'window.grain' ? 'minute' : 'none')).grain, undefined, 'a choice outside the list is not an answer');
});

void test('the sources of the panel are the ones its answers name, with or without the question of the source', () => {
  const gaps = [gap()];
  const answers = new Map([['derivedRead:PainelRecebiveis', [
    { path: 'source.Recebimento', choice: 'Recebimento' },
    { path: 'measure.details.valorTotal', choice: 'sum:Titulo.details.valor' },
    { path: 'window.field', choice: 'Titulo.vencimento' },
  ]]]);
  assert.deepEqual(derivedSourcesOf('PainelRecebiveis', gaps, answers), ['Recebimento', 'Titulo']);
  assert.deepEqual(derivedReadOf('PainelRecebiveis', gaps, answers)?.window, { source: 'Titulo', field: 'vencimento' });
  assert.deepEqual(derivedSourcesOf('PainelRecebiveis', gaps, new Map()), []);
});
