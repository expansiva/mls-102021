/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/plan20/contracts.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { resolveFixtureFile } from '/_102021_/l2/helpers/l1Fixtures/fixtureDisk.js';
import { parseDefsSource } from '/_102021_/l2/agentPlannerL1/helpers/defsSource.js';
import { lintToolSchema } from '/_102025_/l2/toolSchemaLint.js';
import { readL1Inventory, type L1Inventory } from '/_102021_/l2/agentPlannerL1/helpers/l1Inventory.js';
import {
  P1_BACKEND_SCHEMA_VERSION,
  buildP1BackendMessage,
  buildP1BackendTool,
  buildP1ResolutionSchema,
  parseP1Entity,
  parseP1L4Diff,
  parseP1Needs,
  planP1Backend,
  p1BackendSubject,
  p1Route,
  p1UsecaseId,
  type P1EntityView,
} from '/_102021_/l2/agentPlannerL1/steps/plan20/contracts.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NEEDS_ACADEMIA = JSON.parse(readFileSync(
  path.join(HERE, '../entry10/fixtures/needs-mensalidadesAcademia.json'),
  'utf8',
)) as unknown;
const NEEDS_CHAMADOS = JSON.parse(readFileSync(
  path.join(HERE, 'fixtures/needs-controleChamados.json'),
  'utf8',
)) as unknown;
const L1_FIXTURE = path.join(HERE, '../entry10/fixtures/controleChamados-l1');
const AT = new Date(Date.UTC(2026, 8, 20, 10, 30, 0));

const EMPTY_INVENTORY: L1Inventory = {
  routes: [],
  usecases: [],
  ports: [],
  tables: [],
  present: false,
};

const ACADEMIA_ONTOLOGY: P1EntityView[] = [
  { entityId: 'Mensalidade', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
  { entityId: 'Pagamento', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
];

const CHAMADOS_ONTOLOGY: P1EntityView[] = [
  { entityId: 'Chamado', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
  { entityId: 'Comentario', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
  { entityId: 'Atendente', family: 'mdm', storageKind: '', storageTarget: 'mdm', transitions: [], rules: [] },
];

function ontologyFromRealL4Fixture(): P1EntityView[] {
  return ['Mensalidade', 'Pagamento'].map(name => {
    const parsed = parseDefsSource(readFileSync(resolveFixtureFile(path.join(HERE, 'fixtures/ontology', `${name}.defs.ts`)), 'utf8'));
    const view = parseP1Entity(parsed);
    assert.ok(view, name);
    return view;
  });
}

function inventoryCiting(usecaseId: string, ruleId: string): L1Inventory {
  return {
    routes: [],
    usecases: [{
      usecaseId,
      file: `l1/mensalidadesAcademia/layer_2_application/usecases/${usecaseId}.defs.ts`,
      functions: [],
      ports: [],
      rulesApplied: [ruleId],
      statusBackend: 'done',
    }],
    ports: [],
    tables: [],
    present: true,
  };
}

type Stored = {
  project: number; level: number; folder: string; shortName: string; extension: string;
  status: string; versionRef: string; content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
};
type Host = { files: Record<string, Stored> };

function keyOf(info: { project: number | string; level: number | string; folder: string; shortName: string; extension: string }): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function seed(
  host: Host,
  project: number,
  level: number,
  folder: string,
  shortName: string,
  extension: string,
  content: string,
): Stored {
  const file: Stored = {
    project, level, folder, shortName, extension,
    status: 'changed', versionRef: '1', content,
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  host.files[keyOf(file)] = file;
  return file;
}

function installHost(project: number): Host {
  const host: Host = { files: {} };
  (globalThis as unknown as Record<string, unknown>).mls = {
    actualProject: project,
    events: { addEventListener() {}, removeEventListener() {}, dispatch() {} },
    stor: {
      files: host.files,
      getKeyToFile: keyOf,
      localStor: {
        setContent: async (file: Stored, value: { content: string }) => { file.content = value.content; },
        listFolder: () => [],
      },
    },
  };
  return host;
}

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function seedControleChamados(host: Host): void {
  const project = 102039;
  const moduleName = 'controleChamados';
  const l1Root = path.join(L1_FIXTURE, 'l1');
  for (const full of walkFiles(l1Root)) {
    const rel = path.relative(l1Root, full).replace(/\\/g, '/');
    const parsed = path.parse(rel);
    const ext = parsed.ext === '.ts' && parsed.name.endsWith('.defs') ? '.defs.ts' : parsed.ext;
    const shortName = ext === '.defs.ts' ? parsed.name.replace(/\.defs$/, '') : parsed.name;
    const folder = parsed.dir ? `${moduleName}/${parsed.dir}` : moduleName;
    seed(host, project, 1, folder, shortName, ext, readFileSync(full, 'utf8'));
  }
  seed(host, project, 5, moduleName, 'todoBackend', '.defs.ts', readFileSync(resolveFixtureFile(path.join(L1_FIXTURE, 'l5/todoBackend.defs.ts')), 'utf8'));
  const backend = JSON.parse(readFileSync(path.join(L1_FIXTURE, 'l5/backend.json'), 'utf8')) as Record<string, unknown>;
  seed(host, project, 5, '', 'project', '.json', `${JSON.stringify({ modules: [{ moduleName, backend }] }, null, 2)}\n`);
}

function requiredIncludesAllProperties(schema: unknown, pathName = '$'): string[] {
  const issues: string[] = [];
  const walk = (node: unknown, at: string) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    const record = node as Record<string, unknown>;
    if (record.type === 'object' && record.properties && typeof record.properties === 'object') {
      const required = Array.isArray(record.required) ? record.required.map(String) : [];
      for (const key of Object.keys(record.properties as object)) {
        const prop = (record.properties as Record<string, unknown>)[key];
        const unique = prop && typeof prop === 'object' && !Array.isArray(prop)
          && ((prop as { const?: unknown }).const !== undefined
            || (Array.isArray((prop as { enum?: unknown }).enum) && ((prop as { enum: unknown[] }).enum.length === 1)));
        if (unique && !required.includes(key)) issues.push(`${at}.${key} is optional with a single allowed value`);
        walk(prop, `${at}.${key}`);
      }
    }
    if (record.$defs && typeof record.$defs === 'object') {
      for (const [key, def] of Object.entries(record.$defs as object)) walk(def, `${at}.$defs.${key}`);
    }
    if (record.items) walk(record.items, `${at}.items`);
  };
  walk(schema, pathName);
  return issues;
}

void test('102047 mensalidadesAcademia with no l1: every candidate is toCreate and llm is not needed', () => {
  const needs = parseP1Needs(NEEDS_ACADEMIA);
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: ACADEMIA_ONTOLOGY,
    now: AT,
  });
  assert.equal(planned.unresolved.length, 0);
  assert.equal(planned.file.schemaVersion, P1_BACKEND_SCHEMA_VERSION);
  assert.equal(planned.file.inventoryPresent, false);
  assert.equal(planned.file.meta.llmCalled, false);
  assert.deepEqual(planned.file.endpoints.map(item => item.route), [
    'mensalidadesAcademia.mensalidades_pagamentos.cmdCreatePagamento',
    'mensalidadesAcademia.mensalidades_pagamentos.qryGetPagamento',
    'mensalidadesAcademia.mensalidades_pagamentos.qryListMensalidade',
  ]);
  assert.ok(planned.file.endpoints.every(item => item.status === 'toCreate'));
  assert.ok(planned.file.usecases.every(item => item.status === 'toCreate' && item.existing === ''));
  assert.deepEqual(planned.file.usecases.map(item => item.usecaseId), ['createPagamento', 'getPagamento', 'listMensalidade']);
  assert.deepEqual(planned.file.ports.map(item => item.portId), ['MensalidadeRepository', 'PagamentoRepository']);
  assert.deepEqual(planned.file.tables.map(item => item.tableId), ['mensalidade', 'pagamento']);
  assert.deepEqual(planned.file.removed, []);
  assert.deepEqual(planned.file.changes, []);
  assert.deepEqual(planned.file.meta.unmappedChanges, []);
  const list = planned.file.usecases.find(item => item.usecaseId === 'listMensalidade');
  assert.equal(list?.reason, 'no l1 usecase for Mensalidade.list');
  assert.deepEqual(list?.tableRefs, ['mensalidade']);
  assert.equal(list?.noTable, 'ok');
  assert.ok(planned.file.tables.every(item => item.noTable === 'ok' && item.tableRefs.length === 1 && item.tableRefs[0] === item.tableId));
  assert.ok(planned.file.endpoints.every(item => item.noTable === 'ok' && item.tableRefs.length > 0));
});

void test('fixture 102039 with invented needs: a usecase without a signature is done, and toRemove still appears', async () => {
  const host = installHost(102039);
  seedControleChamados(host);
  const inventory = await readL1Inventory(102039, 'controleChamados');
  assert.equal(inventory.present, true);
  const planned = planP1Backend({
    needs: parseP1Needs(NEEDS_CHAMADOS),
    inventory,
    ontology: CHAMADOS_ONTOLOGY,
    now: AT,
  });
  assert.equal(planned.unresolved.length, 0);
  assert.equal(planned.file.meta.llmCalled, false);
  const byId = new Map(planned.file.usecases.map(item => [item.usecaseId, item]));
  const list = byId.get('listChamado');
  const get = byId.get('getChamado');
  const create = byId.get('createChamado');
  assert.equal(list?.status, 'done', JSON.stringify(list));
  assert.ok(list?.existing.endsWith('/listChamado.defs.ts'));
  assert.equal(get?.status, 'done', JSON.stringify(get));
  assert.equal(create?.status, 'done');
  assert.ok(planned.file.removed.some(item => item.kind === 'usecase' && item.status === 'toRemove'));
  assert.ok(planned.file.removed.some(item => item.id === 'createAtendente'));
  assert.ok(planned.file.endpoints.some(item => item.route === 'controleChamados.chamadoCatalogue.cmdCreateChamado' && item.status === 'done'));
  assert.ok(planned.file.endpoints.some(item => item.route === 'controleChamados.chamadoCatalogue.qryGetChamado' && item.status === 'done'));
  assert.ok(planned.file.ports.some(item => item.portId === 'ChamadoRepository' && item.status === 'done'));
  assert.ok(planned.file.tables.some(item => item.entity === 'Chamado' && item.status === 'done'));
  assert.ok(planned.file.removed.some(item => item.kind === 'table' && item.id === 'Comentario'));
});

/** d1_259: an inventory with defs that no page of the needs asks for, and what the L4 integration says about them. */
function removedWith(integration: unknown[] | undefined): string[] {
  const def = (usecaseId: string, entityId: string, operation: string) => ({ usecaseId, file: `l1/x/layer_2_application/usecases/${usecaseId}.defs.ts`, entityId, operation, functions: [], ports: [], rulesApplied: [], statusBackend: '' as const });
  const inventory: L1Inventory = {
    routes: [],
    usecases: [def('getAgent', 'Agent', 'get'), def('undoAgentChange', 'AgentBehavior', 'update'), def('createTool', 'Tool', 'create'), def('getAgentDraft', 'AgentDraft', 'get'), def('deleteThing', 'Thing', 'delete')],
    ports: [],
    tables: [],
    present: true,
  };
  const planned = planP1Backend({ needs: parseP1Needs(NEEDS_CHAMADOS), inventory, ontology: CHAMADOS_ONTOLOGY, now: AT, ...(integration ? { integration } : {}) });
  return planned.file.removed.filter(item => item.kind === 'usecase').map(item => item.id).filter(id => ['getAgent', 'undoAgentChange', 'createTool', 'getAgentDraft', 'deleteThing'].includes(id)).sort();
}

void test('d1_259: a usecase the L4 integration implies (a call on its entity, a serve that writes it) is not removed as "no page needs it"', () => {
  const all = ['createTool', 'deleteThing', 'getAgent', 'getAgentDraft', 'undoAgentChange'];
  // Without the integration nothing is implied: every def no page asks for is removed, as before.
  assert.deepEqual(removedWith(undefined), all);
  assert.deepEqual(removedWith([]), all);
  const integration = [
    { connectionId: 'cm', operationId: 'readAgent', direction: 'call', effect: 'read', entityRefs: ['Agent', 'AgentBehavior'] },
    { connectionId: 'cm', operationId: 'undoAgentChange', direction: 'call', effect: 'update', entityRefs: ['AgentBehavior'] },
    { connectionId: 'platform', operationId: 'releaseCatalogChanged', direction: 'serve', entityEffects: [{ entityId: 'Tool', effects: ['create', 'update'] }] },
    { connectionId: 'cm', operationId: 'dropThing', direction: 'call', effect: 'remove', entityRefs: ['Thing'] },
  ];
  // read → get, update on AgentBehavior, a serve write on Tool, remove → delete; AgentDraft is nobody's outside call.
  assert.deepEqual(removedWith(integration), ['getAgentDraft']);
  // A row that names another entity or another operation implies nothing about these.
  assert.deepEqual(removedWith([
    { connectionId: 'cm', operationId: 'listAgents', direction: 'call', effect: 'list', entityRefs: ['Agent'] },
    { connectionId: 'cm', operationId: 'other', direction: 'serve', entityEffects: [{ entityId: 'Tool', effects: ['list'] }] },
  ]), all);
});

void test('alias resolution reuses an l1 usecase of another name', async () => {
  const host = installHost(102039);
  seedControleChamados(host);
  const inventory = await readL1Inventory(102039, 'controleChamados');
  const needs = parseP1Needs({
    schemaVersion: '2026-09-21-p2-needs-v1',
    moduleName: 'controleChamados',
    device: 'web',
    pages: [{
      pageId: 'chamadoCatalogue',
      actors: ['atendente'],
      reads: [{ entity: 'Chamado', family: 'tdm', scope: 'organization', derived: [], from: ['organism:list'] }],
      writes: [{ entity: 'Chamado', operation: 'transition', transitionRef: 'resolve', from: ['journey:resolver/act'] }],
    }],
  });
  const before = planP1Backend({ needs, inventory, ontology: CHAMADOS_ONTOLOGY, now: AT });
  assert.ok(before.unresolved.some(item => item.candidateUsecaseId === 'resolve'));
  const after = planP1Backend({
    needs,
    inventory,
    ontology: CHAMADOS_ONTOLOGY,
    now: AT,
    resolution: {
      aliases: [{ candidateUsecaseId: 'resolve', existingUsecaseId: 'closeChamado', reason: 'closeChamado already settles the chamado' }],
      merges: [],
    },
  });
  assert.equal(after.unresolved.length, 0);
  assert.equal(after.file.meta.llmCalled, true);
  const close = after.file.usecases.find(item => item.usecaseId === 'closeChamado');
  assert.ok(close);
  assert.equal(close?.status, 'done');
  assert.equal(after.file.usecases.some(item => item.usecaseId === 'resolve'), false);
  assert.ok(after.file.endpoints.some(item => item.usecaseRef === 'closeChamado' && item.kind === 'cmd'));
});

void test('external kind is its own family and gets no port or table', () => {
  const view = parseP1Entity({ entityId: 'RemoteRecord', kind: 'external', source: { connectionId: 'link' } });
  assert.equal(view?.family, 'external');
  assert.equal(view?.storageTarget, '');
  const needs = parseP1Needs({
    schemaVersion: '2026-09-21-p2-needs-v1',
    moduleName: 'sampleModule',
    device: 'web',
    pages: [{
      pageId: 'remotePage',
      actors: ['operator'],
      reads: [
        { entity: 'RemoteRecord', family: 'external', scope: 'organization', derived: [], from: ['organism:list'] },
        { entity: 'Mensalidade', family: 'tdm', scope: 'organization', derived: [], from: ['organism:list'] },
        { entity: 'Atendente', family: 'mdm', scope: 'organization', derived: [], from: ['organism:list'] },
      ],
      writes: [],
    }],
  });
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: [
      view!,
      ...ACADEMIA_ONTOLOGY,
      { entityId: 'Atendente', family: 'mdm', storageKind: '', storageTarget: 'mdm', transitions: [], rules: [] },
    ],
    now: AT,
  });
  const remote = planned.file.usecases.find(item => item.usecaseId === 'listRemoteRecord');
  assert.ok(remote && remote.ports.length === 0);
  assert.deepEqual(remote?.tableRefs, []);
  assert.equal(planned.file.ports.some(item => item.entity === 'RemoteRecord'), false);
  assert.equal(planned.file.tables.some(item => item.entity === 'RemoteRecord'), false);
  assert.deepEqual(planned.file.usecases.find(item => item.usecaseId === 'listMensalidade')?.tableRefs, ['mensalidade']);
  assert.equal(planned.file.usecases.find(item => item.usecaseId === 'listAtendente')?.noTable, 'mdm');
  assert.equal(planned.file.tables.some(item => item.entity === 'Mensalidade'), true);
});

void test('MDM entities get a usecase and never a port or table', () => {
  const needs = parseP1Needs({
    schemaVersion: '2026-09-21-p2-needs-v1',
    moduleName: 'controleChamados',
    device: 'web',
    pages: [{
      pageId: 'atendenteCatalogue',
      actors: ['atendente'],
      reads: [{ entity: 'Atendente', family: 'mdm', scope: 'organization', derived: [], from: ['organism:list'] }],
      writes: [],
    }],
  });
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: CHAMADOS_ONTOLOGY,
    now: AT,
  });
  const list = planned.file.usecases.find(item => item.usecaseId === 'listAtendente');
  assert.ok(list && list.ports.length === 0);
  assert.deepEqual(list?.tableRefs, []);
  assert.equal(list?.noTable, 'mdm');
  assert.equal(planned.file.endpoints.find(item => item.usecaseRef === 'listAtendente')?.noTable, 'mdm');
  assert.equal(planned.file.ports.length, 0);
  assert.equal(planned.file.tables.length, 0);
});

void test('102047 Aluno is mdm with noTable mdm and tables are ok', () => {
  const needs = parseP1Needs({
    schemaVersion: '2026-09-21-p2-needs-v1',
    moduleName: 'mensalidadesAcademia',
    device: 'web',
    pages: [{
      pageId: 'atendimento_recepcao',
      actors: ['recepcao'],
      reads: [
        { entity: 'Aluno', family: 'mdm', scope: 'organization', derived: [], from: ['organism:list'] },
        { entity: 'Mensalidade', family: 'tdm', scope: 'organization', derived: [], from: ['organism:list'] },
      ],
      writes: [],
    }],
  });
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: [
      ...ACADEMIA_ONTOLOGY,
      { entityId: 'Aluno', family: 'mdm', storageKind: '', storageTarget: 'mdm', transitions: [], rules: [] },
    ],
    now: AT,
  });
  const aluno = planned.file.usecases.find(item => item.usecaseId === 'listAluno');
  assert.deepEqual(aluno?.tableRefs, []);
  assert.equal(aluno?.noTable, 'mdm');
  const mensalidade = planned.file.usecases.find(item => item.usecaseId === 'listMensalidade');
  assert.deepEqual(mensalidade?.tableRefs, ['mensalidade']);
  assert.equal(mensalidade?.noTable, 'ok');
  assert.equal(planned.file.endpoints.find(item => item.usecaseRef === 'listAluno')?.noTable, 'mdm');
  assert.ok(planned.file.tables.every(item => item.noTable === 'ok'));
  assert.deepEqual(planned.file.changes, []);
  assert.deepEqual(planned.file.meta.unmappedChanges, []);
});

void test('changes[] from l4diff: field, rule without entity, shared grant', () => {
  const l4diff = parseP1L4Diff(JSON.parse(readFileSync(
    path.join(HERE, 'fixtures/l4diff-mensalidadesAcademia.json'),
    'utf8',
  )) as unknown);
  assert.ok(l4diff);
  const needs = parseP1Needs(NEEDS_ACADEMIA);
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: ACADEMIA_ONTOLOGY,
    now: AT,
    l4diff,
  });
  assert.equal(planned.file.changes.length, 3);

  const field = planned.file.changes.find(item => item.changeId === 'field:Mensalidade.desconto');
  assert.ok(field);
  assert.equal(field?.kind, 'field');
  assert.equal(field?.op, 'added');
  assert.deepEqual(field?.tableRefs, ['mensalidade']);
  assert.equal(field?.noTable, 'ok');
  assert.ok(field?.usecaseRefs.includes('listMensalidade'));
  assert.match(field?.reason || '', /desconto/);
  assert.equal(field?.source, 'ontology/Mensalidade.defs.ts');

  const rule = planned.file.changes.find(item => item.changeId === 'rule:globalLateFee');
  assert.ok(rule);
  assert.deepEqual(rule?.tableRefs, []);
  assert.equal(rule?.noTable, 'none');
  assert.deepEqual(rule?.usecaseRefs, []);

  const grant = planned.file.changes.find(item => item.changeId === 'grant:recepcao-financeiro');
  assert.ok(grant);
  assert.equal(planned.file.changes.filter(item => item.changeId === 'grant:recepcao-financeiro').length, 1);
  assert.deepEqual(grant?.tableRefs, ['mensalidade', 'pagamento']);
  assert.equal(grant?.noTable, 'ok');
  assert.ok(grant?.usecaseRefs.includes('listMensalidade'));
  assert.ok(grant?.usecaseRefs.includes('createPagamento'));
  assert.ok(grant?.usecaseRefs.includes('getPagamento'));
  assert.deepEqual(planned.file.meta.unmappedChanges, []);
});

void test('parseP1Entity keeps ontology rules[] verbatim from the real l4 fixture', () => {
  const [mensalidade, pagamento] = ontologyFromRealL4Fixture();
  assert.deepEqual(mensalidade.rules, [
    'mensalidadeUnicaPorMatriculaECompetencia',
    'mensalidadeGeradaParaMatriculaAtiva',
    'situacaoMensalidadeDerivada',
  ]);
  assert.deepEqual(pagamento.rules, [
    'paymentAmountPositive',
    'paymentUpdatesMonthlyFee',
    'paymentRegularizesStudentWhenApplicable',
  ]);
});

void test('rule change falls back to ontology rules[] when inventory does not resolve', () => {
  const l4diff = parseP1L4Diff(JSON.parse(readFileSync(
    path.join(HERE, 'fixtures/l4diff-ontology-rules.json'),
    'utf8',
  )) as unknown);
  assert.ok(l4diff);
  const needs = parseP1Needs(NEEDS_ACADEMIA);
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: ontologyFromRealL4Fixture(),
    now: AT,
    l4diff,
  });

  const linked = planned.file.changes.find(item => item.changeId === 'rule:situacaoMensalidadeDerivada');
  assert.ok(linked);
  assert.equal(linked?.entity, 'Mensalidade');
  assert.deepEqual(linked?.tableRefs, ['mensalidade']);
  assert.equal(linked?.noTable, 'ok');
  assert.ok(linked?.usecaseRefs.includes('listMensalidade'));
  assert.equal(linked?.usecaseRefs.some(id => id.includes('Pagamento')), false);

  const orphan = planned.file.changes.find(item => item.changeId === 'rule:alunoBloqueadoPorDuasMensalidadesVencidas');
  assert.ok(orphan);
  assert.equal(orphan?.entity, '');
  assert.deepEqual(orphan?.tableRefs, []);
  assert.equal(orphan?.noTable, 'none');
  assert.deepEqual(orphan?.usecaseRefs, []);
});

void test('rule cited by two ontology entities is one change with both tableRefs', () => {
  const l4diff = parseP1L4Diff({
    schemaVersion: '2026-09-21-p4-l4diff-v1',
    moduleName: 'mensalidadesAcademia',
    base: 'base',
    candidate: 'candidate',
    items: [{
      changeId: 'rule:sharedAcrossTables',
      kind: 'rule',
      op: 'changed',
      entity: '',
      source: 'rules.defs.ts',
      before: {},
      after: { ruleId: 'sharedAcrossTables' },
    }],
  });
  assert.ok(l4diff);
  const [mensalidade, pagamento] = ontologyFromRealL4Fixture();
  const planned = planP1Backend({
    needs: parseP1Needs(NEEDS_ACADEMIA),
    inventory: EMPTY_INVENTORY,
    ontology: [
      { ...mensalidade, rules: [...mensalidade.rules, 'sharedAcrossTables'] },
      { ...pagamento, rules: [...pagamento.rules, 'sharedAcrossTables'] },
    ],
    now: AT,
    l4diff,
  });
  const shared = planned.file.changes.filter(item => item.changeId === 'rule:sharedAcrossTables');
  assert.equal(shared.length, 1);
  assert.deepEqual(shared[0]?.tableRefs, ['mensalidade', 'pagamento']);
  assert.equal(shared[0]?.noTable, 'ok');
  assert.equal(shared[0]?.entity, '');
  assert.ok(shared[0]?.usecaseRefs.includes('listMensalidade'));
  assert.ok(shared[0]?.usecaseRefs.includes('createPagamento'));
  assert.ok(shared[0]?.usecaseRefs.includes('getPagamento'));
});

void test('inventory rulesApplied wins over ontology rules[] for a rule change', () => {
  const l4diff = parseP1L4Diff(JSON.parse(readFileSync(
    path.join(HERE, 'fixtures/l4diff-ontology-rules.json'),
    'utf8',
  )) as unknown);
  assert.ok(l4diff);
  const planned = planP1Backend({
    needs: parseP1Needs(NEEDS_ACADEMIA),
    inventory: inventoryCiting('createPagamento', 'situacaoMensalidadeDerivada'),
    ontology: ontologyFromRealL4Fixture(),
    now: AT,
    l4diff,
  });
  const linked = planned.file.changes.find(item => item.changeId === 'rule:situacaoMensalidadeDerivada');
  assert.ok(linked);
  assert.deepEqual(linked?.usecaseRefs, ['createPagamento']);
  assert.equal(linked?.entity, '');
  assert.deepEqual(linked?.tableRefs, []);
  assert.equal(linked?.noTable, 'none');
});

void test('rule ontology match is exact and does not fold case', () => {
  const l4diff = parseP1L4Diff({
    schemaVersion: '2026-09-21-p4-l4diff-v1',
    moduleName: 'mensalidadesAcademia',
    base: 'base',
    candidate: 'candidate',
    items: [{
      changeId: 'rule:mensalidadeUnicaPorMatriculaEcompetencia',
      kind: 'rule',
      op: 'changed',
      entity: '',
      source: 'rules.defs.ts',
      before: {},
      after: { ruleId: 'mensalidadeUnicaPorMatriculaEcompetencia' },
    }],
  });
  assert.ok(l4diff);
  const planned = planP1Backend({
    needs: parseP1Needs(NEEDS_ACADEMIA),
    inventory: EMPTY_INVENTORY,
    ontology: ontologyFromRealL4Fixture(),
    now: AT,
    l4diff,
  });
  const missed = planned.file.changes.find(item => item.changeId === 'rule:mensalidadeUnicaPorMatriculaEcompetencia');
  assert.ok(missed);
  assert.equal(missed?.entity, '');
  assert.deepEqual(missed?.tableRefs, []);
  assert.equal(missed?.noTable, 'none');
  assert.deepEqual(missed?.usecaseRefs, []);
});

void test('unknown l4diff kinds stay out of changes[] and land in meta.unmappedChanges', () => {
  const l4diff = parseP1L4Diff(JSON.parse(readFileSync(
    path.join(HERE, 'fixtures/l4diff-unknown-kinds.json'),
    'utf8',
  )) as unknown);
  assert.ok(l4diff);
  const needs = parseP1Needs(NEEDS_ACADEMIA);
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: [
      ...ACADEMIA_ONTOLOGY,
      { entityId: 'Aluno', family: 'mdm', storageKind: '', storageTarget: 'mdm', transitions: [], rules: [] },
    ],
    now: AT,
    l4diff,
  });
  assert.equal(planned.file.changes.some(item => item.changeId === 'outbound:cancelarMatricula'), false);
  assert.equal(planned.file.changes.some(item => item.changeId === 'task:lembrarGeracaoMensalidades.alertarGerenciaGeracao'), false);
  assert.ok(planned.file.changes.some(item => item.changeId === 'entity:Aluno' && item.kind === 'entity'));
  assert.deepEqual(planned.file.meta.unmappedChanges, [
    { changeId: 'outbound:cancelarMatricula', kind: 'outbound', source: 'integration.defs.ts' },
    { changeId: 'task:lembrarGeracaoMensalidades.alertarGerenciaGeracao', kind: 'task', source: 'workflows.defs.ts' },
  ]);
});

void test('pool message is l1→l2 with backend.json and the thread round', () => {
  const needs = parseP1Needs(NEEDS_ACADEMIA);
  const planned = planP1Backend({ needs, inventory: EMPTY_INVENTORY, ontology: ACADEMIA_ONTOLOGY, now: AT });
  const message = buildP1BackendMessage({
    file: planned.file,
    received: { thread: 'mensalidadesAcademia-20260920103000', round: 1, mode: 'estimate' },
  });
  assert.equal(message.from, 'l1');
  assert.equal(message.to, 'l2');
  assert.equal(message.round, 1);
  assert.equal(message.subject, p1BackendSubject('mensalidadesAcademia'));
  assert.deepEqual(message.artifacts, ['pool/l2/web/backend.json']);
});

void test('transition usecaseId is the transitionRef without concatenating the entity', () => {
  assert.equal(p1UsecaseId('transition', 'Matricula', 'cancelarMatricula'), 'cancelarMatricula');
  assert.equal(p1UsecaseId('transition', 'Mensalidade', 'settleMensalidade'), 'settleMensalidade');
  assert.equal(p1UsecaseId('custom', 'Matricula', 'registrarPagamento'), 'registrarPagamento');
  assert.equal(
    p1Route('mensalidadesAcademia', 'minha_matricula', 'cmd', 'cancelarMatricula'),
    'mensalidadesAcademia.minha_matricula.cmdCancelarMatricula',
  );
  const needs = parseP1Needs({
    schemaVersion: '2026-09-21-p2-needs-v1',
    moduleName: 'mensalidadesAcademia',
    device: 'web',
    pages: [{
      pageId: 'minha_matricula',
      actors: ['aluno'],
      reads: [],
      writes: [{ entity: 'Matricula', operation: 'transition', transitionRef: 'cancelarMatricula', from: ['journey:cancelar/act'] }],
    }, {
      pageId: 'mensalidades_pagamentos',
      actors: ['recepcao'],
      reads: [],
      writes: [{ entity: 'Mensalidade', operation: 'transition', transitionRef: 'settleMensalidade', from: ['journey:quitar/act'] }],
    }],
  });
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: [
      ...ACADEMIA_ONTOLOGY,
      { entityId: 'Matricula', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
    ],
    now: AT,
  });
  assert.deepEqual(planned.file.usecases.map(item => item.usecaseId), ['cancelarMatricula', 'settleMensalidade']);
  assert.ok(planned.file.endpoints.some(item => item.route === 'mensalidadesAcademia.minha_matricula.cmdCancelarMatricula' && item.usecaseRef === 'cancelarMatricula'));
  assert.ok(planned.file.endpoints.some(item => item.route === 'mensalidadesAcademia.mensalidades_pagamentos.cmdSettleMensalidade' && item.usecaseRef === 'settleMensalidade'));
});

void test('two entities sharing aprovar become aprovarA and aprovarB, each keeping transitionRef', () => {
  const needs = parseP1Needs({
    schemaVersion: '2026-09-21-p2-needs-v1',
    moduleName: 'mensalidadesAcademia',
    device: 'web',
    pages: [{
      pageId: 'fila_a',
      actors: ['aluno'],
      reads: [{ entity: 'A', from: ['journey:ver/locate'], derived: [] }],
      writes: [{ entity: 'A', operation: 'transition', transitionRef: 'aprovar', from: ['journey:aprovarA/act'] }],
    }, {
      pageId: 'fila_b',
      actors: ['aluno'],
      reads: [],
      writes: [{ entity: 'B', operation: 'transition', transitionRef: 'aprovar', from: ['journey:aprovarB/act'] }],
    }],
  });
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: [
      { entityId: 'A', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
      { entityId: 'B', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
    ],
    now: AT,
  });
  const a = planned.file.usecases.find(item => item.usecaseId === 'aprovarA');
  const b = planned.file.usecases.find(item => item.usecaseId === 'aprovarB');
  assert.equal(a?.entity, 'A');
  assert.equal(b?.entity, 'B');
  assert.equal(a?.transitionRef, 'aprovar');
  assert.equal(b?.transitionRef, 'aprovar');
  assert.equal(planned.file.usecases.find(item => item.usecaseId === 'listA')?.transitionRef, undefined);
  assert.ok(planned.file.endpoints.some(item => item.usecaseRef === 'aprovarA' && item.route.endsWith('cmdAprovarA')));
  assert.ok(planned.file.endpoints.some(item => item.usecaseRef === 'aprovarB' && item.route.endsWith('cmdAprovarB')));
});

const ENTITY = (entityId: string): P1EntityView => ({
  entityId, family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [],
});

function planWithWorkflows(workflows: unknown[] | undefined, pages: unknown[]) {
  return planP1Backend({
    needs: parseP1Needs({
      schemaVersion: '2026-09-21-p2-needs-v1',
      moduleName: 'sample',
      device: 'web',
      pages,
    }),
    inventory: EMPTY_INVENTORY,
    ontology: [ENTITY('Thing'), ENTITY('Other')],
    now: AT,
    ...(workflows ? { workflows } : {}),
  });
}

void test('a mechanical process transition outside any journey is a planned usecase and not a page endpoint', () => {
  const planned = planWithWorkflows([
    { processId: 'apply', tasks: [{ taskId: 'block', kind: 'mechanical', entityRef: 'Thing', effect: 'transition', transitionRef: 'blockByCm' }] },
  ], [{ pageId: 'home', actors: ['person'], reads: [], writes: [] }]);
  const usecase = planned.file.usecases.find(item => item.usecaseId === 'blockByCm');
  assert.equal(usecase?.entity, 'Thing');
  assert.equal(usecase?.operation, 'transition');
  assert.equal(usecase?.transitionRef, 'blockByCm');
  assert.equal(usecase?.status, 'toCreate');
  assert.deepEqual(usecase?.ports, ['Thing']);
  assert.equal(planned.file.endpoints.length, 0);
});

void test('the same transition from a page and a process is one usecase', () => {
  const planned = planWithWorkflows([
    { processId: 'apply', tasks: [{ taskId: 'block', kind: 'mechanical', entityRef: 'Thing', effect: 'transition', transitionRef: 'blockByCm' }] },
  ], [{
    pageId: 'home',
    actors: ['person'],
    reads: [],
    writes: [{ entity: 'Thing', operation: 'transition', transitionRef: 'blockByCm', from: ['journey:block/act'] }],
  }]);
  assert.equal(planned.file.usecases.filter(item => item.usecaseId === 'blockByCm').length, 1);
  assert.equal(planned.file.endpoints.filter(item => item.usecaseRef === 'blockByCm').length, 1);
});

void test('a mechanical process create is a planned usecase and not a page endpoint', () => {
  const planned = planWithWorkflows([
    { processId: 'apply', tasks: [{ taskId: 'make', kind: 'mechanical', entityRef: 'Thing', effect: 'create' }] },
  ], [{ pageId: 'home', actors: ['person'], reads: [], writes: [] }]);
  const usecase = planned.file.usecases.find(item => item.usecaseId === 'createThing');
  assert.equal(usecase?.entity, 'Thing');
  assert.equal(usecase?.operation, 'create');
  assert.equal(usecase?.status, 'toCreate');
  assert.equal(usecase?.existing, '');
  assert.deepEqual(usecase?.ports, ['Thing']);
  assert.equal(planned.file.endpoints.length, 0);
});

void test('an llm process update is a planned usecase and not a page endpoint', () => {
  const planned = planWithWorkflows([
    { processId: 'apply', tasks: [{ taskId: 'patch', kind: 'llm', entityRef: 'Thing', effect: 'update' }] },
  ], [{ pageId: 'home', actors: ['person'], reads: [], writes: [] }]);
  const usecase = planned.file.usecases.find(item => item.usecaseId === 'updateThing');
  assert.equal(usecase?.entity, 'Thing');
  assert.equal(usecase?.operation, 'update');
  assert.equal(usecase?.status, 'toCreate');
  assert.equal(planned.file.endpoints.length, 0);
});

void test('the same create from a page and a process is one usecase', () => {
  const planned = planWithWorkflows([
    { processId: 'apply', tasks: [{ taskId: 'make', kind: 'mechanical', entityRef: 'Thing', effect: 'create' }] },
  ], [{
    pageId: 'home',
    actors: ['person'],
    reads: [],
    writes: [{ entity: 'Thing', operation: 'create', from: ['journey:make/act'] }],
  }]);
  assert.equal(planned.file.usecases.filter(item => item.usecaseId === 'createThing').length, 1);
  assert.equal(planned.file.endpoints.filter(item => item.usecaseRef === 'createThing').length, 1);
});

void test('a human task, a missing entityRef, or a read effect adds no usecase', () => {
  const planned = planWithWorkflows([
    { processId: 'apply', tasks: [
      { taskId: 'ask', kind: 'human', entityRef: 'Thing', effect: 'transition', transitionRef: 'askPerson' },
      { taskId: 'note', kind: 'llm', entityRef: 'Thing', effect: 'transition' },
      { taskId: 'make', kind: 'mechanical', effect: 'create' },
      { taskId: 'look', kind: 'mechanical', entityRef: 'Thing', effect: 'read' },
    ] },
  ], [{ pageId: 'home', actors: ['person'], reads: [], writes: [] }]);
  assert.deepEqual(planned.file.usecases, []);
});

void test('empty workflows keep the page-only plan', () => {
  const pages = [{
    pageId: 'home',
    actors: ['person'],
    reads: [],
    writes: [{ entity: 'Thing', operation: 'create', from: ['journey:make/act'] }],
  }];
  const withEmpty = planWithWorkflows([], pages);
  const without = planWithWorkflows(undefined, pages);
  assert.deepEqual(withEmpty.file.usecases.map(item => item.usecaseId), without.file.usecases.map(item => item.usecaseId));
  assert.deepEqual(withEmpty.file.usecases.map(item => item.usecaseId), ['createThing']);
});

void test('entityEffects create/update on a module entity is a planned usecase', () => {
  const planned = planWithWorkflows([
    { processId: 'apply', tasks: [{
      taskId: 'make',
      kind: 'mechanical',
      entityRef: 'Thing',
      effect: 'create',
      entityEffects: [
        { entityId: 'Thing', effects: ['create'] },
        { entityId: 'Other', effects: ['update'] },
      ],
    }] },
  ], [{ pageId: 'home', actors: ['person'], reads: [], writes: [] }]);
  assert.deepEqual(planned.file.usecases.map(item => item.usecaseId).sort(), ['createThing', 'updateOther']);
  assert.equal(planned.file.endpoints.length, 0);
});

void test('absent workflows keep the page-only plan', () => {
  const planned = planWithWorkflows(undefined, [{
    pageId: 'home',
    actors: ['person'],
    reads: [],
    writes: [{ entity: 'Thing', operation: 'create', from: ['journey:make/act'] }],
  }]);
  assert.deepEqual(planned.file.usecases.map(item => item.usecaseId), ['createThing']);
});

void test('same transitionRef on two entities suffixes the entity on every colliding side', () => {
  const needs = parseP1Needs({
    schemaVersion: '2026-09-21-p2-needs-v1',
    moduleName: 'mensalidadesAcademia',
    device: 'web',
    pages: [{
      pageId: 'minha_matricula',
      actors: ['aluno'],
      reads: [],
      writes: [{ entity: 'Matricula', operation: 'transition', transitionRef: 'cancelar', from: ['journey:cancelarMatricula/act'] }],
    }, {
      pageId: 'meu_plano',
      actors: ['aluno'],
      reads: [],
      writes: [{ entity: 'Plano', operation: 'transition', transitionRef: 'cancelar', from: ['journey:cancelarPlano/act'] }],
    }],
  });
  const planned = planP1Backend({
    needs,
    inventory: EMPTY_INVENTORY,
    ontology: [
      { entityId: 'Matricula', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
      { entityId: 'Plano', family: 'tdm', storageKind: 'relational', storageTarget: 'moduleDatabase', transitions: [], rules: [] },
    ],
    now: AT,
  });
  assert.deepEqual(planned.file.usecases.map(item => item.usecaseId), ['cancelarMatricula', 'cancelarPlano']);
  assert.equal(planned.file.usecases.find(item => item.usecaseId === 'cancelarMatricula')?.entity, 'Matricula');
  assert.equal(planned.file.usecases.find(item => item.usecaseId === 'cancelarPlano')?.entity, 'Plano');
  assert.ok(planned.file.endpoints.some(item => item.route === 'mensalidadesAcademia.minha_matricula.cmdCancelarMatricula' && item.usecaseRef === 'cancelarMatricula'));
  assert.ok(planned.file.endpoints.some(item => item.route === 'mensalidadesAcademia.meu_plano.cmdCancelarPlano' && item.usecaseRef === 'cancelarPlano'));
});

void test('resolution tool schema is provider-clean and has no optional single-value fields', () => {
  const schema = buildP1ResolutionSchema();
  const tool = buildP1BackendTool(schema);
  assert.equal(tool.function.name, 'submitP1BackendResolution');
  assert.equal(lintToolSchema(JSON.stringify(tool.function.parameters)), null);
  assert.deepEqual(requiredIncludesAllProperties(schema), []);
  assert.deepEqual(requiredIncludesAllProperties(tool.function.parameters), []);
});

void test('d1_294: a time series with a declared writer is tdm; without one it stays ddm', () => {
  const message = {
    entityId: 'Message',
    kind: 'entity',
    writer: 'inbound',
    storage: { target: 'moduleDatabase', kind: 'timeSeries', table: 'telegram_message' },
  };
  assert.equal(parseP1Entity(message)?.family, 'tdm');
  assert.equal(parseP1Entity({ ...message, writer: 'journey' })?.family, 'tdm');
  assert.equal(parseP1Entity({ ...message, writer: 'crud' })?.family, 'tdm');
  const panel = parseP1Entity({ ...message, entityId: 'PainelRecebiveis', writer: undefined });
  assert.equal(panel?.family, 'ddm');
  assert.equal(parseP1Entity({ ...message, family: 'ddm' })?.family, 'tdm');
  assert.equal(parseP1Entity({
    entityId: 'Painel',
    storage: { target: 'moduleDatabase', kind: 'relational' },
    capabilities: { 'aggregate.byWindow': true },
  })?.family, 'ddm');
});

void test('a relational entity with only read.window is ddm; aggregate.byWindow stays ddm; neither stays tdm', () => {
  const storage = { target: 'moduleDatabase', kind: 'relational' };
  assert.equal(parseP1Entity({ entityId: 'Panel', storage, capabilities: { 'read.window': 'Resume by window.' } })?.family, 'ddm');
  assert.equal(parseP1Entity({ entityId: 'Series', storage, capabilities: { 'aggregate.byWindow': 'Resume by month.' } })?.family, 'ddm');
  assert.equal(parseP1Entity({ entityId: 'Row', storage })?.family, 'tdm');
  assert.equal(parseP1Entity({ entityId: 'Task', storage, capabilities: { 'read.mdmRecord': 'Master record.' } })?.family, 'tdm');
});
