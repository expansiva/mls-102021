/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/derivedSources.test.ts" enhancement="_blank"/>

// d1_396 s2: the entities a `ddm` read is computed from are an open part of resolve25 (one choice per candidate), not a word the code finds in a description.

import assert from 'node:assert/strict';
import test from 'node:test';

import { loadD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import type { D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { derivedSourcesGaps, derivedSourcesOf, entityDescription } from '/_102021_/l2/agentDefsL1/steps/input20/derivedSources.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { derivedSourcesUnits, isDerivedUnit } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';
import { resolveCallHumanPrompt } from '/_102021_/l2/agentDefsL1/steps/resolve25/worker.js';

function entities(): Record<string, unknown> {
  const files = loadD1Fixture('compras-painel');
  const out: Record<string, unknown> = {};
  for (const name of ['PainelCompras', 'PedidoCompra', 'SolicitacaoCompra']) {
    const file = Object.keys(files).find(item => item.endsWith(`/ontology/${name}.defs.ts`));
    assert.ok(file, name);
    out[name] = parseD1Source(files[file], 'defs');
  }
  return out;
}

function usecase(entity: string, operation: string): D1SelectedUsecase {
  const usecaseId = `${operation}${entity}`;
  return { usecaseId, entity, operation, status: 'toCreate', existing: '', identity: usecaseId, routes: [] };
}

const DESCRIPTION = 'Resumo recalculado: solicitações aguardando autorização, pedidos em aberto, pedidos atrasados e total comprado por fornecedor no mês.';

void test('a ddm whose description cites other entities becomes an open part whose candidates are the other entities with a list', () => {
  const body = entities();
  assert.equal(entityDescription(body.PainelCompras), DESCRIPTION);
  const usecases = [usecase('PainelCompras', 'list'), usecase('PedidoCompra', 'list'), usecase('SolicitacaoCompra', 'get')];
  const gaps = derivedSourcesGaps({ usecases, entities: body });
  // d1_424: the gap also carries the questions of how the panel is computed (`asks`); their own test is derivedAsk.test.ts.
  assert.deepEqual(gaps.map(({ asks: _asks, ...rest }) => rest), [{ entityId: 'PainelCompras', candidates: ['PedidoCompra'], description: DESCRIPTION }]);

  const both = derivedSourcesGaps({ usecases: [...usecases, usecase('SolicitacaoCompra', 'list')], entities: body });
  assert.deepEqual(both.map(gap => [gap.entityId, gap.candidates]), [['PainelCompras', ['PedidoCompra', 'SolicitacaoCompra']]]);

  const [unit] = derivedSourcesUnits(both);
  assert.equal(unit.route, 'derivedRead:PainelCompras');
  assert.deepEqual(unit.gaps.filter(gap => gap.kind === 'derivedSource').map(gap => [gap.path, gap.kind, gap.candidates]), [
    ['source.PedidoCompra', 'derivedSource', ['PedidoCompra', 'none']],
    ['source.SolicitacaoCompra', 'derivedSource', ['SolicitacaoCompra', 'none']],
  ]);
  assert.ok(unit.gaps[0].reason.includes(DESCRIPTION), unit.gaps[0].reason);
  assert.equal(isDerivedUnit(unit), true);
  const prompt = resolveCallHumanPrompt({ unit: { unitId: 'r0', ...unit } });
  assert.match(prompt, /^Read computed from other entities \(PainelCompras\)\./u);
  assert.ok(prompt.includes(DESCRIPTION), 'the model reads the L4 description of the aggregate entity');
  assert.ok(prompt.includes('g1: source.SolicitacaoCompra [derivedSource]'));
});

void test('no open part without a read usecase of the ddm, for an entity that is not a ddm, or with no other list', () => {
  const body = entities();
  const lists = [usecase('PedidoCompra', 'list'), usecase('SolicitacaoCompra', 'list')];
  assert.deepEqual(derivedSourcesGaps({ usecases: lists, entities: body }), [], 'no read usecase of the ddm');
  assert.deepEqual(derivedSourcesGaps({ usecases: [usecase('PainelCompras', 'list')], entities: body }), [], 'no other entity with a list: nothing to choose');
  assert.deepEqual(derivedSourcesGaps({ usecases: [...lists, usecase('PedidoCompra', 'get')], entities: { PedidoCompra: body.PedidoCompra, SolicitacaoCompra: body.SolicitacaoCompra } }), []);
});

void test('the chosen candidates are the sources; none, an unknown answer and a missing answer leave it empty', () => {
  const gaps = derivedSourcesGaps({
    usecases: [usecase('PainelCompras', 'list'), usecase('PedidoCompra', 'list'), usecase('SolicitacaoCompra', 'list')],
    entities: entities(),
  });
  const answers = (...choices: string[]): Map<string, Array<{ path: string; choice: string }>> => new Map([[
    'derivedRead:PainelCompras',
    ['PedidoCompra', 'SolicitacaoCompra'].map((name, index) => ({ path: `source.${name}`, choice: choices[index] ?? 'none' })),
  ]]);
  assert.deepEqual(derivedSourcesOf('PainelCompras', gaps, answers('PedidoCompra', 'SolicitacaoCompra')), ['PedidoCompra', 'SolicitacaoCompra']);
  assert.deepEqual(derivedSourcesOf('PainelCompras', gaps, answers('none', 'SolicitacaoCompra')), ['SolicitacaoCompra']);
  assert.deepEqual(derivedSourcesOf('PainelCompras', gaps, answers('none', 'none')), []);
  assert.deepEqual(derivedSourcesOf('PainelCompras', gaps, answers('SolicitacaoCompra', 'none')), [], 'a choice that is not that gap candidate');
  assert.deepEqual(derivedSourcesOf('PainelCompras', gaps, new Map()), []);
});

void test('an entity anchored by a table, with no list usecase, is a candidate; one with neither a table nor a list is not; one with only a list stays', () => {
  const panel = { capabilities: { 'read.window': 'Resume by window.' }, description: 'Panel by window.' };
  const row = { record: { fields: { id: { type: 'uuid' } } } };
  const gaps = derivedSourcesGaps({
    usecases: [usecase('Panel', 'list')],
    entities: { Panel: panel, Row: row, Other: row },
    anchored: ['Panel', 'Row'],
  });
  assert.deepEqual(gaps, [{ entityId: 'Panel', candidates: ['Row'], description: 'Panel by window.' }]);
  assert.deepEqual(derivedSourcesGaps({
    usecases: [usecase('Panel', 'list')],
    entities: { Panel: panel, Other: row },
    anchored: ['Panel'],
  }), [], 'no table and no list: not a candidate');
  assert.deepEqual(derivedSourcesGaps({
    usecases: [usecase('Panel', 'list'), usecase('Role', 'list')],
    entities: { Panel: panel, Role: row },
    anchored: ['Panel'],
  }), [{ entityId: 'Panel', candidates: ['Role'], description: 'Panel by window.' }], 'a role with a selected list and no table stays a candidate');
});

void test('an entity with only read.window is a window-read ddm; aggregate.byWindow stays one; neither is not', () => {
  const panel = { capabilities: { 'read.window': 'Resume by window.' }, description: 'Panel by window.' };
  const series = { capabilities: { 'aggregate.byWindow': 'Resume by month.' }, description: 'Series by window.' };
  const row = { record: { fields: { id: { type: 'uuid' } } } };
  const list = (entity: string): D1SelectedUsecase => usecase(entity, 'list');
  const windowGaps = derivedSourcesGaps({
    usecases: [list('Panel'), list('Row')],
    entities: { Panel: panel, Row: row },
  });
  assert.deepEqual(windowGaps, [{ entityId: 'Panel', candidates: ['Row'], description: 'Panel by window.' }]);
  const seriesGaps = derivedSourcesGaps({
    usecases: [list('Series'), list('Row')],
    entities: { Series: series, Row: row },
  });
  assert.deepEqual(seriesGaps, [{ entityId: 'Series', candidates: ['Row'], description: 'Series by window.' }]);
  assert.deepEqual(derivedSourcesGaps({ usecases: [list('Row'), list('Task')], entities: { Row: row, Task: row } }), []);
});
