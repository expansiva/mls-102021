/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import { buildEndpointRequests, REFUSALS } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { CATEGORIES } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FROTA = path.join(HERE, 'fixtures', 'frota');

function readTree(root: string): DefsFile[] {
  const out: DefsFile[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      const rel = path.relative(root, full).split(path.sep).join('/');
      out.push({ path: rel, text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

const DRIVER_SCOPES: Record<string, string> = {
  'inicio_motorista.listarVeiculosAtribuidos': 'consultarVeiculosAtribuidos',
  'meus_veiculos_selecao.listarVeiculosAtribuidos': 'consultarVeiculosAtribuidos',
  'veiculo_atribuido.listVeiculo': 'consultarVeiculosAtribuidos',
  'veiculo_atribuido.carregarVeiculoAtribuido': 'consultarVeiculosAtribuidos',
  'veiculo_atribuido.salvarAbastecimento': 'registrarAbastecimento',
};

void test('frota fixture: 18 routes, every input leaf has a destination, driver scopes match the table', () => {
  const files = readTree(FROTA);
  const inventory = inventoryFromFiles(files);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  assert.equal(plan.routes.length, 18);
  const missing: string[] = [];
  for (const route of plan.routes) {
    for (const request of route.requests) {
      for (const param of request.params) {
        if (!param.dest) missing.push(`${route.routeId} ${param.name}`);
      }
    }
  }
  assert.deepEqual(missing, []);
  for (const [key, scope] of Object.entries(DRIVER_SCOPES)) {
    const route = plan.routes.find(item => item.requests.some(request => request.needId.startsWith(`${key}#`)));
    assert.ok(route, key);
    for (const request of route.requests) {
      assert.deepEqual(request.mustCall, [scope], request.needId);
    }
  }
  for (const route of plan.routes) {
    if (!route.pageId.includes('gestor')) continue;
    for (const request of route.requests) assert.deepEqual(request.mustCall, [], request.needId);
  }
  const search = plan.routes.find(route => route.requests.some(request => request.needId.startsWith('veiculos_da_frota_selecao.listarVeiculosFrota#')));
  assert.equal(search?.requests[0]?.params.find(param => param.name === 'plate')?.dest, 'filter', 'a query input is a filter even when a port write has a field of the same name');
  for (const route of plan.routes) {
    for (const request of route.requests) {
      assert.equal((request.candidateRules ?? []).some(id => id.startsWith('rule-')), false, `${request.needId}: ontology ids without a sentence are not candidates`);
    }
  }
  const candidatesOf = (key: string): string[] => plan.routes.flatMap(route => route.requests).find(request => request.needId === key)?.candidateRules ?? [];
  assert.ok(candidatesOf('manutencao_veiculo.abrirOrdem#write:OrdemManutencao').includes('veiculoAlemKmProximaPreventiva'), 'a slice gains the rule of the entity it points to by a foreign key');
  const motorista = inventory.entities.find(entity => entity.entityId === 'Motorista');
  assert.deepEqual(motorista?.references ?? [], [], 'the entity of this slice has no foreign key');
  const ownRules = inventory.rules.filter(rule => rule.text !== '' && rule.entities.includes('Motorista')).map(rule => rule.ruleId).sort();
  assert.deepEqual(candidatesOf('motoristas.consultarMotorista#record:Motorista'), ownRules, 'a slice with no foreign key gains nothing from another entity');
  const divergences = plan.routes.filter(route => route.divergences.length > 0).map(route => route.divergences.join(' | '));
  console.log(`rule divergences (${divergences.length})`);
  for (const line of divergences) console.log(line);
});

const defs = (value: unknown): string => `export const definition = ${JSON.stringify(value, null, 2)} as const;\n`;

void test('paged query: page and pageSize are paging and the list request carries them', () => {
  const moduleName = 'shelf';
  const routeId = `${moduleName}.bins.listBins`;
  const contract = `/// <mls fileReference="_1_/l2/${moduleName}/web/contracts/bins.defs.ts" enhancement="_blank"/>

export interface BinRow { id: string; code: string }

export interface BinsContracts {
  /**
   * Purpose: List bins.
   * Input: The page and the code.
   * Processing: Pages the rows.
   * Output: The page of bins.
   */
  '${routeId}': {
    kind: 'qry';
    input: { page: number; pageSize: number; code: string };
    output: { items: BinRow[]; page: number; pageSize: number; hasMore: boolean };
    rules: [];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
}
`;
  const files: DefsFile[] = [
    { path: `l2/${moduleName}/web/contracts/bins.defs.ts`, text: contract },
    { path: `l4/${moduleName}/ontology/Bin.defs.ts`, text: defs({ entityId: 'Bin', title: 'Bin', description: 'A bin', kind: 'record', class: 'Bin', roleTag: `${moduleName}.Bin`, rules: ['codeUnique'], record: { fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' } } }, capabilities: {} }) },
    { path: `l4/${moduleName}/rules.defs.ts`, text: defs({ rules: { codeUnique: 'The code is unique.' } }) },
    { path: `l4/${moduleName}/access.defs.ts`, text: defs({ actors: [{ actorId: 'clerk', title: 'Clerk', description: 'A clerk', personEntity: '' }], grants: [{ grantId: 'see', actorRef: 'clerk', title: 'See', description: 'See', entityRefs: ['Bin'], dataScope: { mode: 'organization', description: 'All' }, disclosure: { mode: 'fullRecord', description: 'All' } }] }) },
    { path: `l4/${moduleName}/integration.defs.ts`, text: defs({ outbound: [] }) },
  ];
  const plan = buildEndpointRequests(inventoryFromFiles(files), [], []);
  const request = plan.routes[0]?.requests.find(item => item.slice === 'list');
  assert.ok(request);
  assert.equal(request.params.find(param => param.name === 'page')?.dest, 'paging');
  assert.equal(request.params.find(param => param.name === 'pageSize')?.dest, 'paging');
  assert.equal(request.params.find(param => param.name === 'code')?.dest, 'filter');
  assert.deepEqual(request.paging, { page: 'input.page', pageSize: 'input.pageSize', leaves: ['page', 'pageSize', 'hasMore'] });
  assert.ok(plan.routes[0]?.divergences.some(line => line.includes('codeUnique')));
});

void test('command: a write field of the port is writeField and the write slice writes', () => {
  const moduleName = 'shelf';
  const routeId = `${moduleName}.bins.saveBin`;
  const contract = `/// <mls fileReference="_1_/l2/${moduleName}/web/contracts/bins.defs.ts" enhancement="_blank"/>

export interface BinRow { id: string; code: string }

export interface BinsContracts {
  /**
   * Purpose: Save a bin.
   * Input: The code and the note.
   * Processing: Refuses a repeated code.
   * Output: The bin.
   */
  '${routeId}': {
    kind: 'cmd';
    writes: 'Bin.create';
    input: { code: string; note: string };
    output: { bin: BinRow };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['keep']; scope: 'organization' };
  };
}
`;
  const files: DefsFile[] = [
    { path: `l2/${moduleName}/web/contracts/bins.defs.ts`, text: contract },
    { path: `l4/${moduleName}/ontology/Bin.defs.ts`, text: defs({ entityId: 'Bin', title: 'Bin', description: 'A bin', kind: 'record', class: 'Bin', roleTag: `${moduleName}.Bin`, rules: ['codeUnique'], record: { fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' }, note: { type: 'string' } } }, capabilities: {} }) },
    { path: `l4/${moduleName}/rules.defs.ts`, text: defs({ rules: { codeUnique: 'The code is unique.' } }) },
    { path: `l4/${moduleName}/access.defs.ts`, text: defs({ actors: [{ actorId: 'clerk', title: 'Clerk', description: 'A clerk', personEntity: '' }], grants: [{ grantId: 'keep', actorRef: 'clerk', title: 'Keep', description: 'Keep', entityRefs: ['Bin'], dataScope: { mode: 'organization', description: 'All' }, disclosure: { mode: 'fullRecord', description: 'All' } }] }) },
    { path: `l4/${moduleName}/integration.defs.ts`, text: defs({ outbound: [] }) },
  ];
  const stage2: StageUsecaseSourceFile[] = [{
    path: `l1/${moduleName}/layer_2_application/ports/BinPort.defs.ts`,
    text: defs({ artifactType: 'l1Port', artifactId: 'BinPort', data: { functions: [{ name: 'create', returns: 'Bin', sentence: 'Creates a bin.', writeFields: ['code'] }] } }),
  }];
  const plan = buildEndpointRequests(inventoryFromFiles(files), [], stage2);
  const write = plan.routes[0]?.requests.find(item => item.slice === 'write');
  const record = plan.routes[0]?.requests.find(item => item.slice === 'record');
  assert.ok(write);
  assert.ok(record);
  assert.equal(write.writes, true);
  assert.equal(write.entity, 'Bin');
  assert.equal(write.params.find(param => param.name === 'code')?.dest, 'writeField');
  assert.equal(write.params.find(param => param.name === 'code')?.path, 'code');
  assert.equal(write.params.find(param => param.name === 'note')?.dest, 'filter');
  assert.equal(record.params.some(param => param.dest === 'writeField'), false);
  assert.equal(record.params.find(param => param.name === 'id')?.dest, 'identity');
  assert.equal(record.params.find(param => param.name === 'id')?.from, 'write.id');
  assert.equal(record.params.find(param => param.name === 'note')?.dest, 'filter');
  assert.equal(plan.routes[0]?.divergences.length, 0);
});

void test('frota fixture: a command record slice reads the written record back and keeps no write field', () => {
  const files = readTree(FROTA);
  const plan = buildEndpointRequests(inventoryFromFiles(files), files.filter(file => file.path.includes('/layer_3_domain/')), files.filter(file => file.path.includes('/ports/')));
  const keys = [
    'cadastro_veiculos.cadastrarVeiculo',
    'cadastro_veiculos.atualizarVeiculo',
    'veiculo_atribuido.salvarAbastecimento',
  ];
  for (const key of keys) {
    const route = plan.routes.find(item => item.requests.some(request => request.needId.startsWith(`${key}#`)));
    assert.ok(route, key);
    const record = route.requests.find(request => request.needId.startsWith(`${key}#record:`));
    const write = route.requests.find(request => request.needId.startsWith(`${key}#write:`));
    assert.ok(record, `${key} record`);
    assert.ok(write, `${key} write`);
    assert.equal(record.params.some(param => param.dest === 'writeField'), false, key);
    const identity = record.params.filter(param => param.dest === 'identity');
    assert.ok(identity.some(param => param.name === 'id' && param.from === 'write.id'), key);
    for (const param of identity) assert.equal(param.from, `write.${param.name}`, key);
    const written = write.params.filter(param => param.dest === 'writeField').map(param => param.name);
    assert.ok(written.length > 0, key);
  }
});

function moduleFiles(moduleName: string, contract: string, entities: Array<{ id: string; fields: Record<string, unknown> }>): DefsFile[] {
  return [
    { path: `l2/${moduleName}/web/contracts/pages.defs.ts`, text: contract },
    ...entities.map(entity => ({
      path: `l4/${moduleName}/ontology/${entity.id}.defs.ts`,
      text: defs({ entityId: entity.id, title: entity.id, description: `A ${entity.id}`, kind: 'record', class: entity.id, roleTag: `${moduleName}.${entity.id}`, rules: [], record: { fields: entity.fields }, capabilities: {} }),
    })),
    { path: `l4/${moduleName}/rules.defs.ts`, text: defs({ rules: {} }) },
    { path: `l4/${moduleName}/access.defs.ts`, text: defs({ actors: [{ actorId: 'clerk', title: 'Clerk', description: 'A clerk', personEntity: '' }], grants: [] }) },
    { path: `l4/${moduleName}/integration.defs.ts`, text: defs({ outbound: [] }) },
  ];
}

void test('two lists with the same leaf names keep each leaf on its own path', () => {
  const moduleName = 'shelf';
  const routeId = `${moduleName}.page.listBoth`;
  const contract = `/// <mls fileReference="_1_/l2/${moduleName}/web/contracts/pages.defs.ts" enhancement="_blank"/>

export interface BinRow {
  id: string;
  nome: string;
}

export interface NoteRow {
  id: string;
  nome: string;
}

export interface PagesContracts {
  /**
   * Purpose: List both.
   * Input: None.
   * Processing: Reads both lists.
   * Output: The two lists.
   */
  '${routeId}': {
    kind: 'qry';
    input: {};
    output: { bins: BinRow[]; notes: NoteRow[] };
    rules: [];
    access: { actors: ['clerk']; grants: []; scope: 'organization' };
  };
}
`;
  const plan = buildEndpointRequests(inventoryFromFiles(moduleFiles(moduleName, contract, [
    { id: 'Bin', fields: { id: { type: 'uuid', derived: true }, nome: { type: 'string' } } },
    { id: 'Note', fields: { id: { type: 'uuid', derived: true }, nome: { type: 'string' } } },
  ])), [], []);
  const wants = (entity: string): string[] => plan.routes[0]?.requests.find(item => item.slice === 'list' && item.entity === entity)?.wants ?? [];
  assert.deepEqual(wants('Bin'), ['bins[].id', 'bins[].nome']);
  assert.deepEqual(wants('Note'), ['notes[].id', 'notes[].nome']);
  assert.deepEqual(plan.routes[0]?.divergences.filter(line => line.startsWith('output leaf')), []);
});

void test('a loose record and two lists that repeat id and ownerId keep each leaf on its own path', () => {
  const moduleName = 'shelf';
  const routeId = `${moduleName}.page.loadCard`;
  const contract = `/// <mls fileReference="_1_/l2/${moduleName}/web/contracts/pages.defs.ts" enhancement="_blank"/>

export interface PlanRow {
  id: string;
  ownerId: string;
}

export interface OrderRow {
  id: string;
  ownerId: string;
}

export interface PagesContracts {
  /**
   * Purpose: Load one card.
   * Input: The owner.
   * Processing: Reads the card, its plans and its orders.
   * Output: The card plus the two lists.
   */
  '${routeId}': {
    kind: 'qry';
    input: { ownerId: string };
    output: { id: string; code: string; plans: PlanRow[]; orders: OrderRow[] };
    rules: [];
    access: { actors: ['clerk']; grants: []; scope: 'organization' };
  };
}
`;
  const plan = buildEndpointRequests(inventoryFromFiles(moduleFiles(moduleName, contract, [
    { id: 'Bin', fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' } } },
    { id: 'Plan', fields: { id: { type: 'uuid', derived: true }, ownerId: { type: 'uuid' } } },
    { id: 'Order', fields: { id: { type: 'uuid', derived: true }, ownerId: { type: 'uuid' } } },
  ])), [], []);
  const wants = (slice: string, entity: string): string[] => plan.routes[0]?.requests.find(item => item.slice === slice && item.entity === entity)?.wants ?? [];
  assert.deepEqual(wants('loose', 'Bin'), ['id', 'code']);
  assert.deepEqual(wants('list', 'Plan'), ['plans[].id', 'plans[].ownerId']);
  assert.deepEqual(wants('list', 'Order'), ['orders[].id', 'orders[].ownerId']);
  assert.deepEqual(plan.routes[0]?.divergences.filter(line => line.startsWith('output leaf')), []);
});

void test('frota fixture: no output leaf is in two slices, and the two mixed routes split wants by path', () => {
  const files = readTree(FROTA);
  const plan = buildEndpointRequests(inventoryFromFiles(files), files.filter(file => file.path.includes('/layer_3_domain/')), files.filter(file => file.path.includes('/ports/')));
  assert.equal(plan.routes.length, 18);
  assert.equal(plan.routes.reduce((sum, route) => sum + route.requests.length, 0), 24);
  for (const route of plan.routes) {
    const seen = new Map<string, number>();
    for (const request of route.requests) {
      for (const leaf of request.wants) seen.set(leaf, (seen.get(leaf) ?? 0) + 1);
    }
    const shared = [...seen.entries()].filter(([, count]) => count > 1).map(([leaf]) => leaf);
    assert.deepEqual(shared, [], route.routeId);
  }
  const of = (key: string): string[] => {
    const request = plan.routes.flatMap(route => route.requests).find(item => item.needId === key);
    assert.ok(request, key);
    return request.wants;
  };
  assert.deepEqual(of('inicio_gestor.resumoFrota#list:Veiculo'), [
    'veiculos[].id',
    'veiculos[].details.manutencaoFrota.quilometragemAtual',
    'veiculos[].details.identification.name',
  ]);
  assert.deepEqual(of('inicio_gestor.resumoFrota#list:Motorista'), [
    'motoristas[].id',
    'motoristas[].details.manutencaoFrota.loginEmail',
    'motoristas[].details.identification.name',
  ]);
  assert.deepEqual(of('manutencao_veiculo.getManutencaoVeiculo#loose:Veiculo'), [
    'id', 'plate', 'model', 'year', 'quilometragemAtual', 'avisoPreventiva',
  ]);
  assert.deepEqual(of('manutencao_veiculo.getManutencaoVeiculo#list:PlanoManutencao'), [
    'planos[].id',
    'planos[].veiculoId',
    'planos[].details.periodicidade.tipo',
    'planos[].details.periodicidade.intervalo',
    'planos[].details.kmProximaPreventiva',
  ]);
  assert.deepEqual(of('manutencao_veiculo.getManutencaoVeiculo#list:OrdemManutencao'), [
    'ordens[].id',
    'ordens[].veiculoId',
    'ordens[].planoManutencaoId',
    'ordens[].motivo',
    'ordens[].dataEntrada',
    'ordens[].dataSaida',
    'ordens[].details.oficina',
    'ordens[].details.descricao',
    'ordens[].details.custo',
  ]);
});

void test('every refusal category the use case gate accepts has a status in the table, and the table has no other category', () => {
  assert.deepEqual([...CATEGORIES].sort(), Object.keys(REFUSALS).sort());
  assert.equal(REFUSALS.ruleViolation, 422);
});
