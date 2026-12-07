/// <mls fileReference="_102021_/l2/agentDefsL1/steps/input20/gate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import { NS5_INTEGRATION_SCHEMA_VERSIONS } from '/_102035_/l2/solution/types.js';
import {
  D1_SOURCE_SCHEMAS,
  type D1InputArtifacts,
  type D1InputSnapshot,
} from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { buildD1InputSnapshot, recomposeOrConflict } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { parseD1Source, sha256Text } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { readContractAst } from '/_102021_/l2/agentDefsL1/steps/usecases50/contractsAst.js';

const MODULE = 'controleEstoque';
const PROJECT = 102047;
const FIXTURE_ID = 'controleEstoque-39a5166';

function loadHead(): D1InputArtifacts {
  const files = loadD1Fixture(FIXTURE_ID);
  const parsed = new Map<string, unknown>();
  const contractTexts: Record<string, string> = {};
  const contracts: D1InputArtifacts['contracts'] = {};
  for (const [file, text] of Object.entries(files)) {
    const kind = file.endsWith('.defs.ts') ? 'defs' : 'json';
    parsed.set(file, parseD1Source(text, kind));
    const contract = new RegExp(`^l2/${MODULE}/web/contracts/([A-Za-z0-9_]+)\\.defs\\.ts$`).exec(file);
    if (!contract) continue;
    contractTexts[contract[1]] = text;
    contracts[contract[1]] = readContractAst(text, file);
  }
  const journeys: Record<string, unknown> = {};
  const entities: Record<string, unknown> = {};
  for (const [file, value] of parsed) {
    if (file.includes('/journeys/') && !file.endsWith('/index.defs.ts') && !file.includes('/_102034_/')) {
      journeys[baseName(file, '.defs.ts')] = value;
    }
    if (file.includes('/ontology/') && !file.endsWith('/index.defs.ts') && !file.includes('/_102034_/')) {
      entities[baseName(file, '.defs.ts')] = value;
    }
  }
  const root = `l4/${MODULE}`;
  return {
    sources: [...parsed.keys()].sort().map(file => ({
      path: file,
      sha256: 'fixture',
      bytes: 1,
      schemaVersion: '',
      state: 'present' as const,
    })),
    module: parsed.get(`${root}/module.defs.ts`) ?? null,
    journeyIndex: parsed.get(`${root}/journeys/index.defs.ts`) ?? null,
    journeys,
    ontologyIndex: parsed.get(`${root}/ontology/index.defs.ts`) ?? null,
    entities,
    rules: parsed.get(`${root}/rules.defs.ts`) ?? null,
    workflows: parsed.get(`${root}/workflows.defs.ts`) ?? null,
    access: parsed.get(`${root}/access.defs.ts`) ?? null,
    integration: parsed.get(`${root}/integration.defs.ts`) ?? null,
    menu: parsed.get(`${root}/pool/l2/web/menu.json`) ?? null,
    needs: parsed.get(`${root}/pool/l1/web/needs.json`) ?? null,
    backend: parsed.get(`${root}/pool/l2/web/backend.json`) ?? null,
    effort: parsed.get(`${root}/pool/l2/web/effort.json`) ?? null,
    planner: parsed.get(`${root}/pool/l1/pipeline.json`) ?? null,
    contracts,
    contractTexts,
    presentDefs: [],
  };
}

const EFFORT_PATH = `l4/${MODULE}/pool/l2/web/effort.json`;
const BACKEND_PATH = `l4/${MODULE}/pool/l2/web/backend.json`;



function baseName(file: string, suffix: string): string {
  const name = file.slice(file.lastIndexOf('/') + 1);
  return name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
}

function withoutRoute(source: string, route: string): string {
  const marker = `'${route}':`;
  const at = source.indexOf(marker);
  if (at < 0) throw new Error(`missing route ${route}`);
  const open = source.indexOf('{', at + marker.length);
  let depth = 0;
  let end = open;
  for (; end < source.length; end += 1) {
    if (source[end] === '{') depth += 1;
    else if (source[end] === '}') {
      depth -= 1;
      if (depth === 0) {
        end += 1;
        break;
      }
    }
  }
  if (source[end] === ';') end += 1;
  return source.slice(0, at) + source.slice(end);
}

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function build(artifacts: D1InputArtifacts, previous: D1InputSnapshot | null = null): D1InputSnapshot {
  return buildD1InputSnapshot({ project: PROJECT, moduleName: MODULE }, artifacts, previous);
}

function codes(snapshot: D1InputSnapshot, severity: 'error' | 'review'): string[] {
  return snapshot.problems.filter(problem => problem.severity === severity).map(problem => problem.code);
}

function fileOf(snapshot: D1InputSnapshot, artifactType: string, identity: string) {
  return snapshot.files.find(file => file.artifactType === artifactType && file.identity === identity);
}

void test('supported plan schemas are the producers versions', () => {
  const files = loadD1Fixture(FIXTURE_ID);
  const backend = JSON.parse(files[`l4/${MODULE}/pool/l2/web/backend.json`]) as { schemaVersion: string };
  const effort = JSON.parse(files[`l4/${MODULE}/pool/l2/web/effort.json`]) as { schemaVersion: string };
  assert.equal(backend.schemaVersion, D1_SOURCE_SCHEMAS.backend);
  assert.equal(effort.schemaVersion, D1_SOURCE_SCHEMAS.effort);
});

void test('only the current backend plan is read; another version is refused by path', () => {
  const upgraded = clone(loadHead());
  const backend = upgraded.backend as Record<string, unknown>;
  backend.schemaVersion = '2026-09-21-p1-backend-v9';
  const refused = build(upgraded).problems.filter(problem => problem.code === 'SCHEMA_DIVERGENT' && problem.path === BACKEND_PATH);
  assert.equal(refused.length, 1);
  assert.match(refused[0].message, /'2026-09-21-p1-backend-v9', expected 2026-09-21-p1-backend-v1\.2\. Regenerate/);
});

void test('integration v2 and v3 are accepted; an external entity plans no table or port', () => {
  const v2 = build(loadHead());
  const integrationPath = `l4/${MODULE}/integration.defs.ts`;
  assert.equal(v2.problems.some(problem => problem.code === 'SCHEMA_DIVERGENT' && problem.path === integrationPath), false);

  const v3 = clone(loadHead());
  (v3.integration as Record<string, unknown>).schemaVersion = NS5_INTEGRATION_SCHEMA_VERSIONS[1];
  const v3Build = build(v3);
  assert.equal(v3Build.problems.some(problem => problem.code === 'SCHEMA_DIVERGENT' && problem.path === integrationPath), false);

  const other = clone(loadHead());
  (other.integration as Record<string, unknown>).schemaVersion = '2020-01-01-ns5-integration-v9';
  assert.equal(build(other).problems.some(problem => problem.code === 'SCHEMA_DIVERGENT' && problem.path === integrationPath), true);

  const external = clone(loadHead());
  const index = external.ontologyIndex as { entities: Array<{ entityId: string; kind: string }> };
  const row = index.entities.find(entity => entity.entityId === 'MovimentacaoEstoque');
  assert.ok(row);
  row.kind = 'external';
  const snapshot = build(external);
  assert.equal(snapshot.selection.tables.some(table => table.entity === 'MovimentacaoEstoque'), false);
  assert.equal(snapshot.selection.ports.some(port => port.entity === 'MovimentacaoEstoque'), false);
  // d1_396 s5: a table or a port declared for an external entity is a review (it is left out of the selection), not an error.
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXTERNAL_TABLE' && problem.severity === 'review'), true);
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXTERNAL_PORT' && problem.severity === 'review'), true);
});

void test('the v2 seed is cut by the contract routes, not by backend endpoints', () => {
  const snapshot = build(loadHead());
  assert.equal('routes' in snapshot.selection, false);
  // d1_217: the inbound event line from compras is a route on a pseudo-page named by the publisher.
  assert.deepEqual(snapshot.selection.pages.map(page => page.pageId), ['compras', 'movimentacoes', 'produtos']);
  const requestRoutes = snapshot.selection.requests.map(item => item.route).sort();
  assert.deepEqual(snapshot.selection.pages.flatMap(page => page.routes).sort(), requestRoutes);
  assert.equal(requestRoutes.includes('controleEstoque.movimentacoes.load'), true);
  assert.equal(requestRoutes.includes('controleEstoque.movimentacoes.qryListMovimentacaoEstoque'), false);
  assert.deepEqual(snapshot.selection.usecases.map(item => item.usecaseId).sort(), [
    'createMovimentacaoEstoque', 'createProduto', 'listMovimentacaoEstoque', 'listProduto',
  ]);
  assert.equal(snapshot.files.filter(file => file.artifactType === 'httpController').length, 3);
  assert.equal(snapshot.files.filter(file => file.artifactType === 'requestService').length, 3);
  for (const pageId of ['movimentacoes', 'produtos']) {
    const service = snapshot.files.find(file => file.id === `requestService:${pageId}`);
    const controller = snapshot.files.find(file => file.id === `controller:${pageId}`);
    assert.equal(service?.defPath, `l1/${MODULE}/layer_2_application/requests/${pageId}.defs.ts`);
    assert.equal(controller?.dependsOn.includes(`requestService:${pageId}`), true);
  }
  assert.equal(codes(snapshot, 'error').includes('DAG_CYCLE'), false);
  for (const file of snapshot.files) {
    for (const dep of file.dependsOn) assert.ok(snapshot.files.some(item => item.id === dep), `${file.id} -> ${dep}`);
  }
});

void test('integration outbound def is inventoried from an inbound item, with no outbound events', async () => {
  const artifacts = clone(loadHead());
  const integration = artifacts.integration as { outbound: unknown[]; inbound: unknown[] };
  integration.outbound = [];
  integration.inbound = [{ id: 'chamadaRecebida', kind: 'inbound', transitionRef: 'registrarFalta', mechanism: 'queue' }];
  const snapshot = build(artifacts);
  assert.ok(fileOf(snapshot, 'integrationOutbound', 'outbound'));
});

void test('a process without an outbound event plans workflow:<id> and not integration outbound', () => {
  const artifacts = clone(loadHead());
  const integration = artifacts.integration as { outbound: unknown[]; inbound: unknown[]; plugins: unknown[] };
  integration.outbound = [];
  integration.inbound = [];
  integration.plugins = [];
  const workflows = artifacts.workflows as Record<string, unknown>;
  workflows.processes = [{
    processId: 'cicloTarefa',
    trigger: { kind: 'manual', actorRef: 'membroEquipe' },
    tasks: [{ kind: 'mechanical', taskId: 'abrir', entityRef: 'Produto', effect: 'create' }],
    functions: [],
  }];
  workflows.journeyDecisions = [];
  const snapshot = build(artifacts);
  const file = fileOf(snapshot, 'workflowProcess', 'cicloTarefa');
  assert.equal(file?.id, 'workflow:cicloTarefa');
  assert.equal(file?.defPath, `l1/${MODULE}/layer_2_application/workflows/cicloTarefa.defs.ts`);
  assert.deepEqual(file?.ownerRefs, ['process:cicloTarefa']);
  assert.equal(file?.dependsOn.includes('usecase:createProduto'), true);
  assert.equal(fileOf(snapshot, 'integrationOutbound', 'outbound'), undefined);
  assert.equal(codes(snapshot, 'error').includes('DAG_CYCLE'), false);
});

void test('a process and an outbound event plan both defs', () => {
  const artifacts = clone(loadHead());
  const integration = artifacts.integration as { outbound: unknown[]; inbound: unknown[]; plugins: unknown[] };
  integration.outbound = [{ id: 'produtoCriado', on: 'Produto.criar' }];
  integration.inbound = [];
  integration.plugins = [];
  const workflows = artifacts.workflows as Record<string, unknown>;
  workflows.processes = [{
    processId: 'cicloTarefa',
    trigger: { kind: 'event', event: 'Produto.criar' },
    tasks: [],
    functions: [],
  }];
  workflows.journeyDecisions = [];
  const snapshot = build(artifacts);
  assert.equal(fileOf(snapshot, 'workflowProcess', 'cicloTarefa')?.id, 'workflow:cicloTarefa');
  assert.ok(fileOf(snapshot, 'integrationOutbound', 'outbound'));
});

void test('a module with only a call connection plans outbound.defs.ts', () => {
  const artifacts = clone(loadHead());
  const integration = artifacts.integration as { outbound: unknown[]; inbound: unknown[]; plugins: unknown[]; connections?: unknown[] };
  integration.outbound = [];
  integration.inbound = [];
  integration.plugins = [];
  integration.connections = [{ connectionId: 'cm', operationId: 'listAgents', direction: 'call', usedBy: ['listProduto'] }];
  const snapshot = build(artifacts);
  assert.ok(fileOf(snapshot, 'integrationOutbound', 'outbound'));
  assert.equal(fileOf(snapshot, 'integrationOutbound', 'outbound')?.defPath, `l1/${MODULE}/layer_1_external/adapters/integration/outbound.defs.ts`);
});

function markExternal(artifacts: D1InputArtifacts, entityId: string): void {
  const index = artifacts.ontologyIndex as { entities: Array<{ entityId: string; kind: string }> };
  const row = index.entities.find(entity => entity.entityId === entityId);
  assert.ok(row);
  row.kind = 'external';
}

function setOperation(artifacts: D1InputArtifacts, usecaseId: string, operation: string, transitionRef = ''): void {
  for (const plan of [artifacts.backend, artifacts.effort]) {
    const usecases = (plan as { usecases: Array<Record<string, unknown>> }).usecases;
    const row = usecases.find(item => item.usecaseId === usecaseId);
    assert.ok(row);
    row.operation = operation;
    if (operation === 'transition') row.transitionRef = transitionRef;
  }
}

function addUsecase(artifacts: D1InputArtifacts, usecaseId: string, entity: string, operation: string): void {
  const backend = artifacts.backend as { usecases: Array<Record<string, unknown>> };
  const effort = artifacts.effort as { usecases: Array<Record<string, unknown>> };
  backend.usecases.push({
    usecaseId, entity, operation, ports: [], status: 'toCreate', existing: '', reason: '', tableRefs: [], noTable: 'ok',
  });
  effort.usecases.push({ usecaseId, entity, operation, status: 'toCreate', existing: '' });
}

function stepsOf(artifacts: D1InputArtifacts, journeyId: string): Array<Record<string, unknown>> {
  const journey = (artifacts.journeys as Record<string, { business: { steps: Array<Record<string, unknown>> } }>)[journeyId];
  return journey.business.steps;
}

void test('external list, get and update are covered by the call that cites the step', () => {
  const artifacts = clone(loadHead());
  markExternal(artifacts, 'MovimentacaoEstoque');
  setOperation(artifacts, 'createMovimentacaoEstoque', 'update');
  addUsecase(artifacts, 'getMovimentacaoEstoque', 'MovimentacaoEstoque', 'get');
  const steps = stepsOf(artifacts, 'registrarMovimentacaoEstoque');
  steps.push(
    { stepId: 'verMovimentacao', kind: 'inspect', entity: 'MovimentacaoEstoque' },
    { stepId: 'listarMovimentacao', kind: 'locate', entity: 'MovimentacaoEstoque' },
    { stepId: 'atualizarMovimentacao', kind: 'act', entity: 'MovimentacaoEstoque', effect: 'update' },
  );
  const integration = artifacts.integration as { connections?: unknown[] };
  integration.connections = [
    { connectionId: 'cm', operationId: 'listStock', direction: 'call', usedBy: ['registrarMovimentacaoEstoque.listarMovimentacao'] },
    { connectionId: 'cm', operationId: 'readStock', direction: 'call', usedBy: ['registrarMovimentacaoEstoque.verMovimentacao'] },
    { connectionId: 'cm', operationId: 'saveStock', direction: 'call', entityRefs: ['Produto'], effect: 'create', usedBy: ['registrarMovimentacaoEstoque.atualizarMovimentacao'] },
  ];
  const snapshot = build(artifacts);
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXTERNAL_STEP_WITHOUT_CALL'), false);
});

void test('a serving step with no citing call is EXTERNAL_STEP_WITHOUT_CALL', () => {
  const artifacts = clone(loadHead());
  markExternal(artifacts, 'MovimentacaoEstoque');
  stepsOf(artifacts, 'registrarMovimentacaoEstoque').push(
    { stepId: 'listarMovimentacao', kind: 'locate', entity: 'MovimentacaoEstoque' },
  );
  const integration = artifacts.integration as { connections?: unknown[] };
  integration.connections = [
    { connectionId: 'cm', operationId: 'listStock', direction: 'call', entityRefs: ['MovimentacaoEstoque'], effect: 'list', usedBy: ['registrarMovimentacaoEstoque.listarMovimentacao'] },
  ];
  const snapshot = build(artifacts);
  const missing = snapshot.problems.find(problem => problem.code === 'EXTERNAL_STEP_WITHOUT_CALL' && problem.ownerRef === 'createMovimentacaoEstoque');
  assert.ok(missing);
  assert.equal(missing.severity, 'review', 'd1_396 s5: a review, not an error');
  assert.match(missing.message, /registrarMovimentacaoEstoque\.registrarMovimentacao/);
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXTERNAL_STEP_WITHOUT_CALL' && problem.ownerRef === 'listMovimentacaoEstoque'), false);
});

void test('transition on an external entity is the call that cites the step', () => {
  const artifacts = clone(loadHead());
  markExternal(artifacts, 'MovimentacaoEstoque');
  setOperation(artifacts, 'createMovimentacaoEstoque', 'transition', 'fechar');
  stepsOf(artifacts, 'registrarMovimentacaoEstoque').push(
    { stepId: 'fecharMovimentacao', kind: 'act', entity: 'MovimentacaoEstoque', effect: 'transition', transitionRef: 'fechar' },
    { stepId: 'listarMovimentacao', kind: 'locate', entity: 'MovimentacaoEstoque' },
  );
  const integration = artifacts.integration as { connections?: unknown[] };
  integration.connections = [
    { connectionId: 'cm', operationId: 'listStock', direction: 'call', usedBy: ['registrarMovimentacaoEstoque.listarMovimentacao'] },
    { connectionId: 'cm', operationId: 'closeStock', direction: 'call', usedBy: ['registrarMovimentacaoEstoque.fecharMovimentacao'] },
  ];
  const snapshot = build(artifacts);
  const owned = (code: string) => snapshot.problems.some(problem => problem.code === code && problem.ownerRef === 'createMovimentacaoEstoque');
  assert.equal(owned('EXTERNAL_STEP_WITHOUT_CALL'), false);
  assert.equal(owned('DIVERGENT_SOURCE'), false);
  assert.equal(owned('REQUEST_USECASE_UNPLANNED'), false);
});

void test('custom on an external entity is not an effect charge', () => {
  const artifacts = clone(loadHead());
  markExternal(artifacts, 'MovimentacaoEstoque');
  setOperation(artifacts, 'createMovimentacaoEstoque', 'custom');
  setOperation(artifacts, 'listMovimentacaoEstoque', 'custom');
  const snapshot = build(artifacts);
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXTERNAL_STEP_WITHOUT_CALL'), false);
});

void test('a module without an external entity does not gain effect coverage problems', () => {
  const snapshot = build(loadHead());
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXTERNAL_STEP_WITHOUT_CALL'), false);
});

void test('a serve connection does not plan outbound.defs.ts', () => {
  const artifacts = clone(loadHead());
  const integration = artifacts.integration as { outbound: unknown[]; inbound: unknown[]; plugins: unknown[]; connections?: unknown[] };
  integration.outbound = [];
  integration.inbound = [];
  integration.plugins = [];
  integration.connections = [{ connectionId: 'cm', operationId: 'describe', direction: 'serve', usedBy: ['listProduto'] }];
  const snapshot = build(artifacts);
  assert.equal(fileOf(snapshot, 'integrationOutbound', 'outbound'), undefined);
});

void test('integration outbound def is absent with no outbound event, process, inbound or plugin', async () => {
  const artifacts = clone(loadHead());
  const integration = artifacts.integration as { outbound: unknown[]; inbound: unknown[]; plugins: unknown[] };
  integration.outbound = [];
  integration.inbound = [];
  integration.plugins = [];
  const snapshot = build(artifacts);
  assert.equal(fileOf(snapshot, 'integrationOutbound', 'outbound'), undefined);
});

void test('removing one route keeps a usecase another page still uses', () => {
  const artifacts = clone(loadHead());
  const route = 'controleEstoque.movimentacoes.load';
  artifacts.contractTexts.movimentacoes = withoutRoute(artifacts.contractTexts.movimentacoes, route);
  const snapshot = build(artifacts);
  const requestRoutes = snapshot.selection.requests.map(item => item.route);
  assert.equal(requestRoutes.includes(route), false);
  assert.equal(requestRoutes.includes('controleEstoque.produtos.load'), true);
  assert.ok(snapshot.selection.usecases.some(usecase => usecase.usecaseId === 'listProduto'));
  assert.ok(fileOf(snapshot, 'usecase', 'listProduto'));
  assert.equal(snapshot.problems.some(problem => problem.code === 'REMOVE_STILL_REFERENCED'), false);
});

void test('an update keeps existing identity only with an inventoried hash', () => {
  const artifacts = clone(loadHead());
  const head = build(artifacts);
  const usecaseId = 'createMovimentacaoEstoque';
  const defPath = fileOf(head, 'usecase', usecaseId)!.defPath;
  const hash = 'sha256:ab'.padEnd(7 + 64, 'c');
  const previous = clone(head);
  previous.files.find(file => file.defPath === defPath)!.contentHash = hash;
  const backend = artifacts.backend as { usecases: Array<Record<string, string>> };
  const effort = artifacts.effort as { usecases: Array<Record<string, string>>; totals: { usecases: Record<string, number> } };
  const usecase = backend.usecases.find(item => item.usecaseId === usecaseId)!;
  usecase.status = 'toUpdate';
  usecase.existing = usecaseId;
  const effortRow = effort.usecases.find(item => item.usecaseId === usecaseId)!;
  effortRow.status = 'toUpdate';
  effortRow.existing = usecaseId;
  effort.totals.usecases.toCreate -= 1;
  effort.totals.usecases.toUpdate += 1;
  artifacts.presentDefs = [{ path: defPath, sha256: hash }];
  const snapshot = build(artifacts, previous);
  const file = fileOf(snapshot, 'usecase', usecaseId);
  assert.equal(file?.action, 'update');
  assert.equal(file?.contentHash, hash);
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXISTING_UNRESOLVED' && problem.ownerRef === `usecase:${usecaseId}`), false);
});

/** d1_254: the planner names a `done` usecase by the path of its def; only the def of this very module is an owner, any other path is not. */
function withExisting(existing: string): { snapshot: D1InputSnapshot; usecaseId: string; defPath: string } {
  const artifacts = clone(loadHead());
  const head = build(artifacts);
  const usecaseId = 'createMovimentacaoEstoque';
  const defPath = fileOf(head, 'usecase', usecaseId)!.defPath;
  const hash = 'sha256:ab'.padEnd(7 + 64, 'c');
  const previous = clone(head);
  previous.files.find(file => file.defPath === defPath)!.contentHash = hash;
  const backend = artifacts.backend as { usecases: Array<Record<string, string>> };
  const effort = artifacts.effort as { usecases: Array<Record<string, string>>; totals: { usecases: Record<string, number> } };
  for (const rows of [backend.usecases, effort.usecases]) {
    const row = rows.find(item => item.usecaseId === usecaseId)!;
    row.status = 'toUpdate';
    row.existing = existing;
  }
  effort.totals.usecases.toCreate -= 1;
  effort.totals.usecases.toUpdate += 1;
  artifacts.presentDefs = [{ path: defPath, sha256: hash }];
  return { snapshot: build(artifacts, previous), usecaseId, defPath };
}

void test('d1_254: existing as the path of the usecase def of this module is the id in the file name', () => {
  const own = `l1/${MODULE}/layer_2_application/usecases/createMovimentacaoEstoque.defs.ts`;
  const { snapshot, usecaseId, defPath } = withExisting(own);
  assert.equal(snapshot.problems.some(problem => problem.code === 'EXISTING_UNRESOLVED' && (problem.message.includes('is not an id') || problem.ownerRef === `usecase:${usecaseId}`)), false);
  const file = fileOf(snapshot, 'usecase', usecaseId);
  assert.equal(file?.defPath, defPath);
  assert.equal(file?.action, 'update');
  assert.equal(snapshot.selection.usecases.find(usecase => usecase.usecaseId === usecaseId)?.identity, 'createMovimentacaoEstoque');
});

void test('d1_254: existing as another module, another folder or a prefix stays EXISTING_UNRESOLVED', () => {
  for (const existing of [
    'l1/outroModulo/layer_2_application/usecases/createMovimentacaoEstoque.defs.ts',
    `l1/${MODULE}/layer_2_application/requests/createMovimentacaoEstoque.defs.ts`,
    `l1/${MODULE}/layer_2_application/usecases/`,
    `l1/${MODULE}/layer_2_application/usecases/createMovimentacaoEstoque.ts`,
    `l1/${MODULE}/layer_2_application/usecases/sub/createMovimentacaoEstoque.defs.ts`,
    `l1/${MODULE}`,
  ]) {
    const { snapshot } = withExisting(existing);
    assert.equal(snapshot.problems.some(problem => problem.code === 'EXISTING_UNRESOLVED' && problem.message.includes(`existing '${existing}' is not an id`)), true, existing);
  }
});

void test('alias existing keeps the inventoried id and does not mint the candidate', () => {
  const artifacts = clone(loadHead());
  const head = build(artifacts);
  const defPath = fileOf(head, 'usecase', 'listProduto')!.defPath;
  const hash = `sha256:${'d'.repeat(64)}`;
  const previous = clone(head);
  previous.files.find(file => file.defPath === defPath)!.contentHash = hash;
  const backend = artifacts.backend as { usecases: Array<Record<string, string>> };
  const effort = artifacts.effort as { usecases: Array<Record<string, string>>; totals: { usecases: Record<string, number> } };
  const row = backend.usecases.find(item => item.usecaseId === 'listProduto')!;
  row.usecaseId = 'listProdutoNovo';
  row.existing = 'listProduto';
  row.status = 'toUpdate';
  const effortRow = effort.usecases.find(item => item.usecaseId === 'listProduto')!;
  effortRow.usecaseId = 'listProdutoNovo';
  effortRow.existing = 'listProduto';
  effortRow.status = 'toUpdate';
  effort.totals.usecases.toCreate -= 1;
  effort.totals.usecases.toUpdate += 1;
  artifacts.presentDefs = [{ path: defPath, sha256: hash }];
  const snapshot = build(artifacts, previous);
  assert.equal(fileOf(snapshot, 'usecase', 'listProduto')?.action, 'update');
  assert.equal(snapshot.files.some(file => file.defPath.endsWith('/listProdutoNovo.defs.ts')), false);
  assert.equal(snapshot.selection.usecases.find(usecase => usecase.usecaseId === 'listProdutoNovo')?.identity, 'listProduto');
});

void test('a done usecase with no file stays done and is not created', () => {
  const artifacts = clone(loadHead());
  const backend = artifacts.backend as { usecases: Array<Record<string, string>> };
  const effort = artifacts.effort as { usecases: Array<Record<string, string>>; totals: { usecases: Record<string, number> } };
  backend.usecases.find(item => item.usecaseId === 'listProduto')!.status = 'done';
  effort.usecases.find(item => item.usecaseId === 'listProduto')!.status = 'done';
  effort.totals.usecases.toCreate -= 1;
  effort.totals.usecases.done += 1;
  const snapshot = build(artifacts);
  const file = fileOf(snapshot, 'usecase', 'listProduto');
  assert.equal(file?.action, 'preserve');
  assert.equal(snapshot.problems.some(problem => problem.code === 'DONE_ABSENT' && problem.ownerRef === 'usecase:listProduto'), true);
  assert.equal(snapshot.consumersReleased, false);
});

void test('unattributed changes are recorded and do not add files', () => {
  const artifacts = clone(loadHead());
  const head = build(artifacts);
  const backend = artifacts.backend as { changes: unknown[]; meta: { unmappedChanges: unknown[] } };
  const effort = artifacts.effort as { unattributed: unknown[] };
  backend.meta.unmappedChanges.push({ changeId: 'chg-map', kind: 'field', source: 'ontology/Produto.defs.ts' });
  backend.changes.push({ changeId: 'chg-open', kind: 'field', op: 'changed', entity: 'Produto', tableRefs: [], noTable: 'ok', usecaseRefs: [], reason: '', source: 'ontology/Produto.defs.ts' });
  effort.unattributed.push({ changeId: 'chg-effort', kind: 'rule', op: 'changed', reason: 'no page' });
  const snapshot = build(artifacts);
  const owners = snapshot.problems.filter(problem => problem.code === 'UNATTRIBUTED_CHANGE').map(problem => problem.ownerRef).sort();
  assert.deepEqual(owners, ['chg-effort', 'chg-map', 'chg-open']);
  assert.ok(snapshot.problems.filter(problem => problem.code === 'UNATTRIBUTED_CHANGE').every(problem => problem.path.includes(MODULE)));
  assert.equal(snapshot.files.length, head.files.length);
  assert.deepEqual(snapshot.selection.requests.map(item => item.route), head.selection.requests.map(item => item.route));
});

void test('a new L4 hash does not validate an unchanged plan', () => {
  const artifacts = clone(loadHead());
  const head = build(artifacts);
  const next = clone(artifacts);
  const target = `l4/${MODULE}/ontology/Produto.defs.ts`;
  const source = next.sources.find(item => item.path === target)!;
  const fresh = `sha256:${'e'.repeat(64)}`;
  source.sha256 = fresh;
  const snapshot = build(next, head);
  const problem = snapshot.problems.find(item => item.code === 'STALE_L4' && item.path === target);
  assert.ok(problem);
  assert.match(problem.message, new RegExp(fresh));
  assert.match(problem.message, /does not validate the plan/);
  assert.equal(snapshot.sources.find(item => item.path === target)?.sha256, fresh);
  assert.equal(snapshot.consumersReleased, false);
});

void test('toRemove on a live row is not treated as a removal', () => {
  const artifacts = clone(loadHead());
  const effort = artifacts.effort as { endpoints: Array<Record<string, string>>; totals: { endpoints: Record<string, number> } };
  const backend = artifacts.backend as { endpoints: Array<Record<string, string>> };
  const route = 'controleEstoque.movimentacoes.qryListMovimentacaoEstoque';
  backend.endpoints.find(item => item.route === route)!.status = 'toRemove';
  effort.endpoints.find(item => item.route === route)!.status = 'toRemove';
  effort.totals.endpoints.toCreate -= 1;
  effort.totals.endpoints.toRemove += 1;
  const snapshot = build(artifacts);
  assert.ok(snapshot.problems.some(problem => problem.code === 'STATUS_NOT_IN_REMOVED' && problem.ownerRef === route));
  assert.equal(snapshot.selection.requests.some(item => item.route === route), false);
  assert.equal(snapshot.removed.some(item => item.id === route), false);
});

void test('an existing unreadable contract is CONTRACT_UNPARSED, never ABSENT', () => {
  const artifacts = loadHead();
  const pageId = 'movimentacoes';
  const contract = `l2/${MODULE}/web/contracts/${pageId}.defs.ts`;
  const broken = 'export interface Broken { id: string';
  artifacts.contractTexts[pageId] = broken;
  artifacts.contracts[pageId] = readContractAst(broken, contract);
  const snapshot = build(artifacts);
  const unparsed = snapshot.problems.filter(problem => problem.code === 'CONTRACT_UNPARSED' && problem.path === contract);
  assert.ok(unparsed.length >= 1);
  assert.match(unparsed[0].message, /Broken/);
  assert.equal(snapshot.problems.some(problem => problem.code === 'CONTRACT_ABSENT' && problem.path === contract), false);
  assert.equal(snapshot.consumersReleased, false);
});

const WRITTEN = new Set(['domainEntity', 'repositoryPort', 'table', 'repositoryAdapter', 'usecase']);
const HASH = `sha256:${'ab'.repeat(32)}`;
const OTHER = `sha256:${'cd'.repeat(32)}`;

function releasedHead(): { artifacts: D1InputArtifacts; first: D1InputSnapshot } {
  const artifacts = loadHead();
  return { artifacts, first: build(artifacts) };
}

void test('resume accepts the writer receipt and keeps the plan', () => {
  const { artifacts, first } = releasedHead();
  const written = first.files.filter(file => WRITTEN.has(file.artifactType));
  assert.ok(written.length > 0);
  for (const artifactType of WRITTEN) assert.ok(written.some(file => file.artifactType === artifactType), artifactType);
  artifacts.presentDefs = written.map(file => ({ path: file.defPath, sha256: HASH }));
  artifacts.writerReceipts = written.map(file => ({ defPath: file.defPath, desiredHash: HASH }));
  const resume = build(artifacts, first);
  assert.equal(resume.problems.some(problem => problem.code === 'EXISTS_WITHOUT_RECEIPT'), false);
  assert.deepEqual(resume.files, first.files);
  assert.deepEqual(resume.problems, first.problems);
});

void test('a def changed outside the receipt stays refused', () => {
  const { artifacts, first } = releasedHead();
  const written = first.files.filter(file => WRITTEN.has(file.artifactType));
  const target = written[0];
  artifacts.presentDefs = written.map(file => ({
    path: file.defPath,
    sha256: file.defPath === target.defPath ? OTHER : HASH,
  }));
  artifacts.writerReceipts = written.map(file => ({ defPath: file.defPath, desiredHash: HASH }));
  const resume = build(artifacts, first);
  const problem = resume.problems.find(item => item.code === 'EXISTS_WITHOUT_RECEIPT' && item.path === target.defPath);
  assert.ok(problem);
  assert.match(problem.message, new RegExp(HASH));
  assert.match(problem.message, new RegExp(OTHER));
  assert.equal(resume.files.find(file => file.defPath === target.defPath)?.action, 'conflict');
  assert.equal(resume.problems.filter(item => item.code === 'EXISTS_WITHOUT_RECEIPT').length, 1);
  assert.equal(resume.consumersReleased, false);
});

void test('a missing def is planned again even when a writer receipt names it', () => {
  const { artifacts, first } = releasedHead();
  const target = first.files.find(file => file.artifactType === 'usecase');
  assert.ok(target);
  artifacts.writerReceipts = [{ defPath: target.defPath, desiredHash: HASH }];
  const resume = build(artifacts, first);
  assert.equal(resume.problems.some(item => item.code === 'EXISTS_WITHOUT_RECEIPT'), false);
  assert.equal(resume.files.find(file => file.defPath === target.defPath)?.action, 'create');
  assert.deepEqual(resume.files, first.files);
  assert.deepEqual(resume.problems, first.problems);
});

void test('a present def with no receipt is still refused', () => {
  const { artifacts, first } = releasedHead();
  const target = first.files.find(file => file.artifactType === 'usecase');
  assert.ok(target);
  artifacts.presentDefs = [{ path: target.defPath, sha256: HASH }];
  const resume = build(artifacts, first);
  const problem = resume.problems.find(item => item.code === 'EXISTS_WITHOUT_RECEIPT' && item.path === target.defPath);
  assert.ok(problem);
  assert.match(problem.message, /exists without an inventoried path and hash/);
  assert.equal(resume.consumersReleased, false);
});

void test('disagreeing writer receipts do not authorize a present def', () => {
  const { artifacts, first } = releasedHead();
  const target = first.files.find(file => file.artifactType === 'usecase');
  assert.ok(target);
  artifacts.presentDefs = [{ path: target.defPath, sha256: HASH }];
  artifacts.writerReceipts = [
    { defPath: target.defPath, desiredHash: HASH },
    { defPath: target.defPath, desiredHash: OTHER },
  ];
  const resume = build(artifacts, first);
  const problem = resume.problems.find(item => item.code === 'EXISTS_WITHOUT_RECEIPT' && item.path === target.defPath);
  assert.ok(problem);
  assert.match(problem.message, /disagreeing receipts/);
  assert.match(problem.message, new RegExp(HASH));
  assert.match(problem.message, new RegExp(OTHER));
  assert.equal(resume.consumersReleased, false);
});

void test('an inventoried hash still recomposes without a writer receipt', () => {
  const { artifacts, first } = releasedHead();
  const target = first.files.find(file => file.artifactType === 'usecase');
  assert.ok(target);
  const previous = clone(first);
  previous.files.find(file => file.defPath === target.defPath)!.contentHash = HASH;
  artifacts.presentDefs = [{ path: target.defPath, sha256: HASH }];
  const resume = build(artifacts, previous);
  const file = resume.files.find(item => item.defPath === target.defPath);
  assert.equal(file?.action, 'recompose');
  assert.equal(file?.contentHash, HASH);
  assert.equal(resume.problems.some(item => item.code === 'EXISTS_WITHOUT_RECEIPT'), false);
});

void test('a port and a table of an entity outside the closure leave the plan with a review', () => {
  const clean = build(loadHead());
  const orphan = 'OrphanPanel';
  const artifacts = clone(loadHead());
  const backend = artifacts.backend as { ports: Array<Record<string, unknown>>; tables: Array<Record<string, unknown>> };
  const effort = artifacts.effort as { tables: Array<Record<string, unknown>>; totals: { tables: { toCreate: number } } };
  const keptEntity = clean.selection.usecases[0]?.entity;
  assert.ok(keptEntity);
  backend.ports.push(
    { portId: 'OrphanPanelRepository', entity: orphan, status: 'toCreate' },
    { portId: 'KeptEntityRepository', entity: keptEntity, status: 'toCreate' },
  );
  backend.tables.push({ tableId: 'orphanPanel', entity: orphan, status: 'toCreate' });
  effort.tables.push({ tableId: 'orphanPanel', entity: orphan, status: 'toCreate' });
  effort.totals.tables.toCreate += 1;
  const snapshot = build(artifacts);
  assert.equal(snapshot.selection.ports.some(port => port.entity === orphan), false);
  assert.equal(snapshot.selection.tables.some(table => table.entity === orphan), false);
  assert.equal(snapshot.selection.entities.includes(orphan), false);
  assert.equal(snapshot.selection.ports.some(port => port.portId === 'KeptEntityRepository'), true);
  const portNotice = snapshot.problems.find(problem => problem.code === 'PORT_WITHOUT_USECASE');
  const tableNotice = snapshot.problems.find(problem => problem.code === 'TABLE_WITHOUT_USECASE');
  assert.equal(portNotice?.severity, 'review');
  assert.match(portNotice?.message || '', /OrphanPanelRepository \(OrphanPanel\)/);
  assert.equal(tableNotice?.severity, 'review');
  assert.match(tableNotice?.message || '', /orphanPanel \(OrphanPanel\)/);
  assert.equal(snapshot.consumersReleased, true);
});

const catalogText = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8');
const CATALOG_PATH = '/_102034_/l2/shared/contracts/connections/cm.ts';

function withServe(operationId: string, effect: string | undefined, entity: string | undefined): D1InputArtifacts {
  const artifacts = clone(loadHead());
  const integration = artifacts.integration as { outbound: unknown[]; inbound: unknown[]; plugins: unknown[]; connections?: unknown[] };
  integration.outbound = [];
  integration.inbound = [];
  integration.plugins = [];
  integration.connections = [{
    connectionId: 'cm',
    operationId,
    direction: 'serve',
    ...(entity ? { entityRefs: [entity], effect } : {}),
  }];
  (artifacts.access as { grants: unknown[] }).grants = [];
  return artifacts;
}

void test('a serve that creates plans the connection controller, the request service and scope files', () => {
  const artifacts = withServe('record', 'create', 'MovimentacaoEstoque');
  artifacts.catalogTexts = { cm: catalogText };
  const snapshot = build(artifacts);
  const request = snapshot.selection.requests.find(item => item.serves === 'cm.record');
  assert.ok(request);
  assert.equal(request.route, `${MODULE}.cm.record`);
  assert.equal(request.pageId, 'cm');
  assert.equal(request.kind, 'cmd');
  assert.deepEqual(request.uses, ['createMovimentacaoEstoque']);
  const usecase = snapshot.selection.usecases.find(item => item.usecaseId === 'createMovimentacaoEstoque');
  assert.ok(usecase?.routes.includes(`${MODULE}.cm.record`));
  assert.equal(snapshot.selection.pages.some(page => page.pageId === 'cm'), true);
  assert.equal(fileOf(snapshot, 'httpController', 'cm')?.id, 'controller:cm');
  assert.equal(fileOf(snapshot, 'requestService', 'cm')?.id, 'requestService:cm');
  assert.ok(fileOf(snapshot, 'accessScope', 'accessScope'));
  assert.ok(fileOf(snapshot, 'authorityMap', 'authorityMap'));
  assert.equal(fileOf(snapshot, 'httpController', 'cm')?.dependsOn.includes('scope:access'), true);
  assert.equal(fileOf(snapshot, 'integrationOutbound', 'outbound'), undefined);
  assert.equal(snapshot.problems.some(problem => problem.code === 'CONTRACT_ABSENT' && problem.ownerRef === 'cm'), false);
  assert.equal(snapshot.problems.some(problem => problem.code === 'CONNECTION_CATALOG_MISSING'), false);
});

void test('d1_206: the serve a process starts on (L4 trigger event) plans no usecase from its effect; the same serve with no process does', () => {
  const free = withServe('record', 'create', 'MovimentacaoEstoque');
  free.catalogTexts = { cm: catalogText };
  const freeRequest = build(free).selection.requests.find(item => item.serves === 'cm.record');
  assert.deepEqual(freeRequest?.uses, ['createMovimentacaoEstoque']);

  const started = withServe('record', 'create', 'MovimentacaoEstoque');
  started.catalogTexts = { cm: catalogText };
  const workflows = started.workflows as { processes: Array<Record<string, unknown>> };
  workflows.processes = [...(workflows.processes ?? []), { processId: 'recordIntake', trigger: { kind: 'event', event: 'cm.record' }, tasks: [] }];
  const snapshot = build(started);
  const request = snapshot.selection.requests.find(item => item.serves === 'cm.record');
  assert.ok(request);
  assert.deepEqual(request.uses, []);
  assert.equal(request.route, `${MODULE}.cm.record`);
  assert.equal(snapshot.problems.some(problem => problem.code === 'USECASE_FROM_CONTRACT' && problem.ownerRef === 'createMovimentacaoEstoque'), false);
});

void test('a connection id that matches a page is a review and is not merged into that page (d1_396 s5)', () => {
  const artifacts = withServe('describe', undefined, undefined);
  const integration = artifacts.integration as { connections: Array<Record<string, unknown>> };
  integration.connections[0].connectionId = 'movimentacoes';
  artifacts.catalogTexts = { movimentacoes: catalogText };
  const snapshot = build(artifacts);
  const problem = snapshot.problems.find(item => item.code === 'SERVE_CONNECTION_PAGE_COLLISION');
  assert.ok(problem);
  assert.equal(problem.severity, 'review');
  assert.equal(problem.ownerRef, 'movimentacoes');
  const page = snapshot.selection.pages.find(item => item.pageId === 'movimentacoes');
  assert.equal(page?.routes.some(route => route.endsWith('.movimentacoes.describe')), false);
  assert.equal(snapshot.selection.requests.some(item => item.serves), false);
});

void test('a serve line without catalog text is a review and plans no request (d1_396 s5)', () => {
  const artifacts = withServe('record', 'create', 'MovimentacaoEstoque');
  const snapshot = build(artifacts);
  const problem = snapshot.problems.find(item => item.code === 'CONNECTION_CATALOG_MISSING');
  assert.ok(problem);
  assert.equal(problem.severity, 'review');
  assert.equal(snapshot.selection.requests.some(item => item.serves), false);
  assert.equal(fileOf(snapshot, 'httpController', 'cm'), undefined);
});

void test('a module without a serve line keeps the snapshot it had before serve planning', () => {
  const left = build(loadHead());
  const right = build(loadHead());
  assert.deepEqual(left, right);
  assert.equal(left.selection.requests.some(item => item.serves), false);
  assert.equal(left.selection.pages.some(page => page.pageId === 'cm'), false);
  assert.equal(left.sources.some(source => source.path.includes('/connections/')), false);
});

void test('the snapshot carries the serve catalog digest, so a catalog change changes the source key', async () => {
  const artifacts = withServe('describe', undefined, undefined);
  artifacts.catalogTexts = { cm: catalogText };
  const digest = await sha256Text(catalogText);
  artifacts.sources = [...artifacts.sources, { path: CATALOG_PATH, sha256: digest, bytes: catalogText.length, schemaVersion: '', state: 'present' }];
  const first = build(artifacts);
  assert.equal(first.sources.find(source => source.path === CATALOG_PATH)?.sha256, digest);
  const changed = clone(artifacts);
  changed.sources = changed.sources.map(source => source.path === CATALOG_PATH ? { ...source, sha256: 'sha256:changed' } : source);
  const second = build(changed);
  assert.notEqual(second.sources.find(source => source.path === CATALOG_PATH)?.sha256, first.sources.find(source => source.path === CATALOG_PATH)?.sha256);
});

/** d1_260: the plan removed `listProduto` ("no page needs it") and a route of the contract needs it. */
function removedButRead(): { snapshot: D1InputSnapshot; artifacts: D1InputArtifacts } {
  const artifacts = clone(loadHead());
  for (const file of [artifacts.backend, artifacts.effort] as Array<{ usecases: Array<Record<string, unknown>>; endpoints?: Array<Record<string, unknown>>; removed: Array<Record<string, unknown>>; totals?: { usecases: Record<string, number> } }>) {
    const row = file.usecases.find(item => item.usecaseId === 'listProduto')!;
    file.usecases = file.usecases.filter(item => item.usecaseId !== 'listProduto');
    if (file.endpoints) file.endpoints = file.endpoints.filter(item => item.usecaseRef !== 'listProduto');
    if (file.totals) file.totals.usecases[String(row.status)] -= 1;
    file.removed.push({ kind: 'usecase', id: 'listProduto', status: 'toRemove', reason: 'exists in l1, no page needs it', tableRefs: [], noTable: 'none' });
  }
  return { snapshot: build(artifacts), artifacts };
}

void test('d1_260: a usecase the plan removed that a route reads is taken for the route and leaves removed', () => {
  const { snapshot } = removedButRead();
  const codesOf = snapshot.problems.filter(problem => problem.severity === 'error').map(problem => problem.code);
  assert.equal(codesOf.includes('REQUEST_USECASE_UNPLANNED'), false, codesOf.join(','));
  assert.equal(codesOf.includes('REMOVE_STILL_REFERENCED'), false, codesOf.join(','));
  assert.ok(snapshot.selection.usecases.some(usecase => usecase.usecaseId === 'listProduto'));
  assert.ok(fileOf(snapshot, 'usecase', 'listProduto'));
  assert.equal(snapshot.removed.some(item => item.id === 'listProduto'), false);
  const review = snapshot.problems.find(problem => problem.code === 'REMOVED_USECASE_READ_BY_ROUTE');
  assert.ok(review);
  assert.match(review.message, /Usecase listProduto was removed by the plan \(no page needs it\) and controleEstoque\./u);
});

void test('d1_260: what no route reads stays removed, and a usecase both planned and removed is still an error', () => {
  const artifacts = clone(loadHead());
  const backend = artifacts.backend as { removed: Array<Record<string, unknown>> };
  const effort = artifacts.effort as { removed: Array<Record<string, unknown>> };
  for (const file of [backend, effort]) file.removed.push({ kind: 'usecase', id: 'nobodyReadsThis', status: 'toRemove', reason: 'exists in l1, no page needs it', tableRefs: [], noTable: 'none' });
  const alone = build(artifacts);
  assert.equal(alone.removed.some(item => item.id === 'nobodyReadsThis'), true);
  assert.equal(alone.problems.some(problem => problem.code === 'REMOVED_USECASE_READ_BY_ROUTE'), false);
  // The same id planned and removed: the plan contradicts itself, which no route can settle.
  for (const file of [backend, effort]) file.removed.push({ kind: 'usecase', id: 'listProduto', status: 'toRemove', reason: 'x', tableRefs: [], noTable: 'none' });
  const both = build(artifacts);
  assert.equal(both.problems.some(problem => problem.code === 'REMOVE_STILL_REFERENCED'), true);
});

void test('d1_260: a def rewritten after the snapshot (the receipt names the disk) is recomposed; an edited one is not', () => {
  const path = 'l1/controleEstoque/layer_1_external/adapters/http/controllers/produtos.defs.ts';
  const previous = { files: [{ defPath: path, contentHash: 'sha256:old' }], removed: [] } as unknown as D1InputSnapshot;
  const receipts = (written: string) => ({ hash: new Map([[path, written]]), conflict: new Map<string, string[]>() }) as never;
  const run = (disk: string, written: string, snapshot: D1InputSnapshot | null = previous) => {
    const problems: Array<{ code: string }> = [];
    const action = recomposeOrConflict(path, new Map(disk ? [[path, disk]] : []), snapshot, receipts(written), problems as never, 'controller:produtos');
    return { action, codes: problems.map(item => item.code) };
  };
  // The inventory is current: as before.
  assert.deepEqual(run('sha256:old', 'sha256:old'), { action: 'recompose', codes: [] });
  // The inventory is older than the receipt and the disk is what the receipt names: the D1 wrote it.
  assert.deepEqual(run('sha256:new', 'sha256:new'), { action: 'recompose', codes: [] });
  // The disk is neither the inventory nor the receipt: someone edited the def.
  assert.deepEqual(run('sha256:hand', 'sha256:new'), { action: 'conflict', codes: ['EXISTING_UNRESOLVED'] });
  // No file yet: create.
  assert.deepEqual(run('', '', null), { action: 'create', codes: [] });
});

void test('d1_428: the usecases the code called beyond the plan come back to the uses of the route; the rest of the inventory is the same', () => {
  const base = build(loadHead());
  const first = base.selection.requests.find(item => item.uses.length > 0)!;
  const extra = base.selection.usecases.find(item => !first.uses.includes(item.usecaseId))!;
  assert.ok(extra, 'the fixture has a usecase the first route does not use');
  const artifacts = loadHead();
  artifacts.usesAccumulated = { [first.route]: [extra.usecaseId] };
  const withRecord = build(artifacts);
  const route = withRecord.selection.requests.find(item => item.route === first.route)!;
  assert.deepEqual(route.uses, [...first.uses, extra.usecaseId]);
  assert.deepEqual(route.fromCode, [extra.usecaseId]);
  assert.equal(withRecord.selection.usecases.find(item => item.usecaseId === extra.usecaseId)!.routes.includes(first.route), true, 'the usecase knows the route');
  // The rest is the same: the other routes, and the whole inventory once the route is put back.
  const restored = JSON.parse(JSON.stringify(withRecord)) as D1InputSnapshot;
  const back = restored.selection.requests.find(item => item.route === first.route)!;
  back.uses = [...first.uses];
  delete back.fromCode;
  const baseUsecase = base.selection.usecases.find(item => item.usecaseId === extra.usecaseId)!;
  restored.selection.usecases.find(item => item.usecaseId === extra.usecaseId)!.routes = baseUsecase.routes;
  assert.deepEqual(restored.selection, base.selection);
  // A record of usecases the plan does not have, or of another route: nothing is added and the plan's loss is named.
  const stale = loadHead();
  stale.usesAccumulated = { [first.route]: ['noSuchUsecase'], 'no.such.route': [extra.usecaseId] };
  const dropped = build(stale);
  assert.deepEqual(dropped.selection, base.selection);
  assert.equal(dropped.problems.some(problem => problem.code === 'USES_FROM_CODE_DROPPED' && problem.ownerRef === 'noSuchUsecase'), true);
  // No record: the inventory is the one the plan gives.
  assert.deepEqual(build(loadHead()).selection, base.selection);
});
