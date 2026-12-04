/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/derivedRead.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';
import { loadD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { derivedReadOf } from '/_102021_/l2/agentDefsL1/steps/usecases50/derivedRead.js';

const SOURCES = ['SolicitacaoCompra', 'PedidoCompra'];
const MEASURES = [
  'details.solicitacoesAguardandoAutorizacao',
  'details.pedidosEmAberto',
  'details.pedidosAtrasados',
  'details.totalComprado',
  'details.quantidadePedidos',
];

function ontology(name: string): Record<string, unknown> {
  const text = loadD1Fixture('compras-painel')[`l4/compras/ontology/${name}.defs.ts`];
  assert.equal(typeof text, 'string');
  const body = parseD1Source(text, 'defs');
  assert.ok(body && typeof body === 'object' && !Array.isArray(body));
  return structuredClone(body) as Record<string, unknown>;
}

void test('PainelCompras read shape comes from the ontology', () => {
  const read = derivedReadOf(ontology('PainelCompras'), SOURCES);
  assert.ok(read);
  assert.deepEqual(read.problems, []);
  assert.deepEqual(read.derivedRead, {
    mode: 'onRead',
    sources: ['SolicitacaoCompra', 'PedidoCompra'],
    windowField: 'periodo',
    groupBy: ['fornecedorId'],
    measures: MEASURES,
  });
});

function windowPanel(capability: string): Record<string, unknown> {
  return {
    description: 'Resume of the rows.',
    capabilities: { [capability]: 'Resume by window.' },
    record: {
      fields: {
        id: { type: 'uuid' },
        period: { type: 'timestamp', derived: true, indexed: true },
        bucket: { type: 'string', derived: true, indexed: true },
        details: { fields: { total: { type: 'number', derived: true } } },
      },
    },
  };
}

void test('an entity with only read.window has a calculated read; aggregate.byWindow stays one; neither has none', () => {
  const expected = {
    mode: 'onRead',
    sources: ['Row'],
    windowField: 'period',
    groupBy: ['bucket'],
    measures: ['details.total'],
  };
  const byRead = derivedReadOf(windowPanel('read.window'), ['Row']);
  assert.ok(byRead);
  assert.deepEqual(byRead.problems, []);
  assert.deepEqual(byRead.derivedRead, expected);
  const byAggregate = derivedReadOf(windowPanel('aggregate.byWindow'), ['Row']);
  assert.ok(byAggregate);
  assert.deepEqual(byAggregate.derivedRead, expected);
  const plain = windowPanel('read.window');
  delete (plain.capabilities as Record<string, unknown>)['read.window'];
  assert.equal(derivedReadOf(plain, ['Row']), null);
});

void test('a tdm ontology has no derived read', () => {
  assert.equal(derivedReadOf(ontology('PedidoCompra'), SOURCES), null);
});

void test('a panel with no chosen source is a refusal that carries its description', () => {
  const body = ontology('PainelCompras');
  const read = derivedReadOf(body, []);
  assert.ok(read);
  assert.deepEqual(read.derivedRead.sources, []);
  assert.equal(read.problems.length, 1);
  assert.match(read.problems[0], /^DDM_SOURCE_NONE: /);
  assert.ok(read.problems[0].includes(String(body.description)), read.problems[0]);
});

void test('a panel without one window field is unreadable', () => {
  const body = ontology('PainelCompras');
  const record = body.record as { fields: Record<string, unknown> };
  delete record.fields.periodo;
  const read = derivedReadOf(body, SOURCES);
  assert.ok(read);
  assert.equal(read.derivedRead.windowField, '');
  assert.equal(read.problems.length, 1);
  assert.match(read.problems[0], /DDM_WINDOW_UNREADABLE/);
});
