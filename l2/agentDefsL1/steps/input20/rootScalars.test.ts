/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/rootScalars.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseD2ContractV2 } from '/_102020_/l2/helpers/contractV2/render.js';
import type { D2ContractV2Definition } from '/_102020_/l2/helpers/contractV2/types.js';
import { D1_GAP_NONE, D1_REQUEST_VALUE_ROUTE_PREFIX, type D1RequestGapAnswer, type D1SelectedRequest, type D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { applyResolutions, deriveRequest, rootValueScalarKeys } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { applyRequestSourceUses, requestSourcesGaps } from '/_102021_/l2/agentDefsL1/steps/input20/requestSources.js';

function entity(paths: readonly string[]): unknown {
  const fields: Record<string, unknown> = {};
  for (const path of paths) {
    const parts = path.split('.');
    let cursor = fields;
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index];
      if (index === parts.length - 1) cursor[part] = { type: 'string' };
      else {
        if (!cursor[part]) cursor[part] = { type: 'object', fields: {} };
        cursor = (cursor[part] as { fields: Record<string, unknown> }).fields;
      }
    }
  }
  return { record: { fields } };
}

const FLEET = {
  Veiculo: entity(['id', 'details.assetVehicle.plate', 'details.assetVehicle.model', 'details.assetVehicle.year', 'details.manutencaoFrota.quilometragemAtual']),
  PlanoManutencao: entity(['id', 'veiculoId', 'details.periodicidade.tipo', 'details.periodicidade.intervalo']),
  OrdemManutencao: entity(['id', 'veiculoId', 'planoManutencaoId', 'motivo', 'dataEntrada', 'dataSaida', 'details.oficina', 'details.descricao', 'details.custo']),
};

function contract(body: string): D2ContractV2Definition {
  return parseD2ContractV2(`/// <mls fileReference="_102099_/l2/hub/web/contracts/sheet.defs.ts" enhancement="_blank"/>

export type Money = string;

export interface PlanoItem {
  id: string;
  veiculoId: string;
  details: { periodicidade: { tipo: string; intervalo: number } };
}

export interface OrdemItem {
  id: string;
  veiculoId: string;
  details: { oficina: string; descricao: string; custo?: Money };
}

export interface ResumoVeiculo {
  id: string;
  plate: string;
}

export interface SheetContracts {
${body}
}
`);
}

const SHEET_RULES = ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', 'veiculoAlemKmProximaPreventiva'];

function sheet(): D2ContractV2Definition {
  return contract(`
  'hub.sheet.load': {
    kind: 'qry';
    input: { veiculoId: string };
    output: { id: string; plate: string; model: string; year: number; readonly quilometragemAtual?: number; planos: PlanoItem[]; ordens: OrdemItem[]; readonly avisoPreventiva: boolean };
    rules: [${SHEET_RULES.map(rule => `'${rule}'`).join(', ')}];
    access: { actors: ['gestor']; grants: ['gerir']; scope: 'organization' };
  };
  'hub.sheet.open': {
    kind: 'cmd';
    writes: 'OrdemManutencao.create';
    input: { veiculoId: string };
    output: { id: string; veiculoId: string; planoManutencaoId?: string; motivo: string; dataEntrada: string; dataSaida?: string; oficina: string; descricao: string; custo?: Money };
    rules: ['dataSaidaAposDataEntrada', 'motivoCoerenteComPlano'];
    access: { actors: ['gestor']; grants: ['gerir']; scope: 'organization' };
  };
  'hub.sheet.plan': {
    kind: 'cmd';
    writes: 'PlanoManutencao.create';
    input: { veiculoId: string };
    output: { id: string; veiculoId: string; tipo: string; intervalo: number };
    rules: ['planoPreventivaPeriodicidadePorKmOuMeses'];
    access: { actors: ['gestor']; grants: ['gerir']; scope: 'organization' };
  };
  'hub.sheet.summary': {
    kind: 'qry';
    input: {};
    output: { veiculos: ResumoVeiculo[] };
    rules: ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente'];
    access: { actors: ['gestor']; grants: ['gerir']; scope: 'organization' };
  };
`);
}

function mapped(name: string, entityId: string, path: string) {
  return { key: name, entity: entityId, many: false, mapped: [{ field: name, path }] };
}

void test('d1_466: root scalars of one record are value outputs; a readonly that is not a field asks computedRule', () => {
  const definition = sheet();
  const route = definition.routes.find(item => item.route === 'hub.sheet.load');
  assert.ok(route);
  const derived = deriveRequest(route, definition, FLEET);
  const expectPath: Record<string, string> = {
    id: 'id',
    plate: 'details.assetVehicle.plate',
    model: 'details.assetVehicle.model',
    year: 'details.assetVehicle.year',
    quilometragemAtual: 'details.manutencaoFrota.quilometragemAtual',
  };
  for (const [name, path] of Object.entries(expectPath)) {
    assert.deepEqual(derived.outputs.find(item => item.key === name), mapped(name, 'Veiculo', path));
  }
  const aviso = derived.unresolved.find(item => item.path === 'output.avisoPreventiva');
  assert.equal(aviso?.kind, 'computedRule');
  assert.deepEqual(aviso?.candidates.filter(item => item !== D1_GAP_NONE).sort(), [...SHEET_RULES].sort());
  assert.equal(derived.computedBy.some(item => item.path === 'plate'), false);
});

void test('d1_466: a command root maps each scalar onto the record, including a flattened details path', () => {
  const definition = sheet();
  const opened = definition.routes.find(item => item.route === 'hub.sheet.open');
  const planned = definition.routes.find(item => item.route === 'hub.sheet.plan');
  assert.ok(opened && planned);
  const order = deriveRequest(opened, definition, FLEET);
  for (const [name, path] of Object.entries({
    id: 'id',
    veiculoId: 'veiculoId',
    planoManutencaoId: 'planoManutencaoId',
    motivo: 'motivo',
    dataEntrada: 'dataEntrada',
    dataSaida: 'dataSaida',
    oficina: 'details.oficina',
    descricao: 'details.descricao',
    custo: 'details.custo',
  })) {
    assert.deepEqual(order.outputs.find(item => item.key === name), mapped(name, 'OrdemManutencao', path));
  }
  const plan = deriveRequest(planned, definition, FLEET);
  for (const [name, path] of Object.entries({
    id: 'id',
    veiculoId: 'veiculoId',
    tipo: 'details.periodicidade.tipo',
    intervalo: 'details.periodicidade.intervalo',
  })) {
    assert.deepEqual(plan.outputs.find(item => item.key === name), mapped(name, 'PlanoManutencao', path));
  }
});

void test('d1_466: a readonly root scalar with no rule stays an open computedRule; route rules are the candidates', () => {
  const pending = parseD2ContractV2(`/// <mls fileReference="_102099_/l2/hub/web/contracts/day.defs.ts" enhancement="_blank"/>

export interface Header { id: string; }

export interface DayContracts {
  'hub.day.load': {
    kind: 'qry';
    input: { dataAgenda: string };
    output: { cabecalho: Header; readonly quantidadePendentes: number; agenda: { items: Header[]; page: number; pageSize: number; hasMore: boolean } };
    rules: [];
    access: { actors: ['clerk']; grants: ['gerir']; scope: 'organization' };
  };
}
`);
  const derived = deriveRequest(pending.routes[0], pending, { HeaderRow: entity(['id']) });
  const gap = derived.unresolved.find(item => item.path === 'output.quantidadePendentes');
  assert.equal(gap?.kind, 'computedRule');
  assert.deepEqual(gap?.candidates.filter(item => item !== D1_GAP_NONE), []);

  const totals = parseD2ContractV2(`/// <mls fileReference="_102099_/l2/hub/web/contracts/mine.defs.ts" enhancement="_blank"/>

export interface MineContracts {
  'hub.mine.list': {
    kind: 'qry';
    input: { page: number; pageSize: number };
    output: { tarefas: { items: { id: string }[]; page: number; pageSize: number; hasMore: boolean }; readonly quantidadeDependeDeMim: number; readonly quantidadeResponsavel: number };
    rules: ['membroVeResponsavelOuCriador', 'quemAgeAgoraPorSituacao'];
    access: { actors: ['member']; grants: ['gerir']; scope: 'own' };
  };
}
`);
  const listed = deriveRequest(totals.routes[0], totals, {});
  const rules = ['membroVeResponsavelOuCriador', 'quemAgeAgoraPorSituacao'];
  for (const name of ['quantidadeDependeDeMim', 'quantidadeResponsavel']) {
    const item = listed.unresolved.find(gapItem => gapItem.path === `output.${name}`);
    assert.equal(item?.kind, 'computedRule');
    assert.deepEqual(item?.candidates.filter(candidate => candidate !== D1_GAP_NONE).sort(), [...rules].sort());
  }
});

void test('d1_466: a stored none of kind value does not calculate the field; a fieldPath none still does', () => {
  const definition = sheet();
  const route = definition.routes.find(item => item.route === 'hub.sheet.load');
  assert.ok(route);
  const source = { route, definition, entities: FLEET };
  const stale: D1RequestGapAnswer = { path: 'output.plate', choice: D1_GAP_NONE, kind: 'value' };
  const derived = applyResolutions(source, [stale]);
  assert.deepEqual(derived.outputs.find(item => item.key === 'plate'), mapped('plate', 'Veiculo', 'details.assetVehicle.plate'));
  assert.equal(derived.computedBy.some(item => item.path === 'plate'), false);
  assert.equal(derived.unresolved.some(item => item.path === 'output.plate'), false);

  const nested = parseD2ContractV2(`/// <mls fileReference="_102099_/l2/hub/web/contracts/row.defs.ts" enhancement="_blank"/>

export interface Row { id: string; plate: string; }

export interface RowContracts {
  'hub.row.load': {
    kind: 'qry';
    input: {};
    output: { row: Row };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerir']; scope: 'organization' };
  };
}
`);
  const row = nested.routes[0];
  const entities = { Veiculo: FLEET.Veiculo };
  const kept = applyResolutions(
    { route: row, definition: nested, entities },
    [{ path: 'output.row.plate', choice: D1_GAP_NONE, kind: 'fieldPath' }],
  );
  assert.deepEqual(kept.outputs.find(item => item.key === 'row')?.computed, ['plate']);
  const ignored = applyResolutions(
    { route: row, definition: nested, entities },
    [{ path: 'output.row.plate', choice: D1_GAP_NONE, kind: 'value' }],
  );
  assert.equal(ignored.outputs.some(item => item.key === 'row'), false);
});

void test('d1_466: a route with no root scalar is unchanged, and the source question stays for a resolved root scalar', () => {
  const definition = sheet();
  const summary = definition.routes.find(item => item.route === 'hub.sheet.summary');
  const load = definition.routes.find(item => item.route === 'hub.sheet.load');
  assert.ok(summary && load);
  const derived = deriveRequest(summary, definition, FLEET);
  assert.deepEqual(derived.outputs.map(item => item.key), []);
  assert.equal(derived.unresolved.some(item => item.kind === 'value'), false);
  assert.equal(derived.unresolved.some(item => item.kind === 'fieldPath' && item.path === 'output.veiculos.plate'), true);
  assert.deepEqual(rootValueScalarKeys({ route: summary, definition, entities: FLEET }), []);
  const keys = rootValueScalarKeys({ route: load, definition, entities: FLEET });
  assert.deepEqual(keys, ['id', 'plate', 'model', 'year', 'quilometragemAtual', 'avisoPreventiva']);

  const request = {
    route: load.route,
    pageId: 'sheet',
    kind: 'qry' as const,
    writes: '',
    outputs: [],
    params: [],
    uses: [],
    unresolved: [],
  };
  const usecases = [{ usecaseId: 'listFuel', entity: 'Fuel', operation: 'list' }] as D1SelectedUsecase[];
  const valueRoutes = new Set([load.route]);
  const gaps = requestSourcesGaps({
    usecases,
    entities: { Fuel: { title: 'Fuel' } },
    requests: [request],
    processing: new Map([[load.route, 'Reads the sheet.']]),
    valueRoutes,
  });
  assert.equal(gaps.some(item => item.route === load.route), true);
  const answers = new Map<string, D1RequestGapAnswer[]>([[
    `${D1_REQUEST_VALUE_ROUTE_PREFIX}${load.route}`,
    [{ path: 'source.Fuel', choice: 'Fuel' }],
  ]]);
  applyRequestSourceUses([request], usecases, gaps, answers, valueRoutes);
  assert.deepEqual(request.uses, ['listFuel']);
});
