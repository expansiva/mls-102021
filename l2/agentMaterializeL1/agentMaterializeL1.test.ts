/// <mls fileReference="_102021_/l2/agentMaterializeL1/agentMaterializeL1.test.ts" enhancement="_blank"/>

import { tarefasTree } from '/_102021_/l2/agentMaterializeL1/testing/tarefasFixture.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { fileURLToPath } from 'node:url';

import { buildM12PlannedSteps, parseM12MessageInvocation, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { defOfRef, fileRef, infoOfRef, type M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { type M12Unit, loadModuleUnits, orderWithinLayer, registersModule, requestModules, selectUnits, selectedLayers, storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { validateSource, emitDomain, recordFieldFromGrant, recordFieldsFromGrant, scopeJoins, membersOfType, namedMemberType, ontologyCollections, unopenedNamedMembers } from '/_102021_/l2/agentMaterializeL1/emitters/emit.js';
import { processUnitsOf, createContext, layerUnits, materializeUnit, recipeDraft, rulesNotEmitted, rulesToEnforce, unitInputHash, unitNeedsLlm, writeAndProve } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { transitionPayload, usecasePlan } from '/_102021_/l2/agentMaterializeL1/emitters/usecaseIntent.js';
import { moduleTickSource, transitionDestinations, workflowEngineSource, workflowTablesFromL4 } from '/_102021_/l2/agentMaterializeL1/emitters/workflowEmit.js';
import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { createRequestContext } from '/_102034_/l1/server/layer_2_controllers/execBff.js';
import { prepareWorkflowPlan, type TaskOccurrenceAdvanceCommand, type TaskOccurrenceOpenCommand, type TaskOccurrencePort, type TaskOccurrenceSnapshot, type TaskWorkflowEngine, type WorkflowPlanInput } from '/_102034_/l1/workflow/index.js';
import { childWriteMethods, processPortMethods, routeChildWrites, withProcessMethods } from '/_102021_/l2/agentMaterializeL1/emitters/processPorts.js';
import { collapseCollections, emitPersistence, type ReferenceSeedDataset } from '/_102021_/l2/agentMaterializeL1/emitters/emitPersistence.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { referenceSeedUnit, seedRowProblems, seedRowsHuman } from '/_102021_/l2/agentMaterializeL1/hexagonal/shared/seedRowsContext.js';
import { reconcileL5Backend, type L5FileFact } from '/_102021_/l2/agentMaterializeL1/helpers/reconcileL5.js';
import { buildM12PlannedSteps as planSteps, runArgsJson, type M12Layer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { createAgent as domainAgent } from '/_102021_/l2/agentMaterializeL1/steps/domain10/agentM12Domain.js';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { readOptional, readUnitStatus, removeStorFile, writeDraft, writeText, type M12UnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { M12_STUDIO_COMPILE_ENABLED, compileM12Files, diagnosticLocation, isUnavailable, markWorkerDown, releaseCompileModels, withCompileTimeout, type M12Compiler } from '/_102021_/l2/agentMaterializeL1/helpers/m12Compile.js';
import { borrowedModelScopeSize } from '/_102035_/l2/solution/studioCompile.js';
import { applyPendingArrivals, buildM12Report, summarizeM12Report } from '/_102021_/l2/agentMaterializeL1/steps/finalize80/agentM12Finalize.js';
import { planModules } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const PROJECT = 102047;
const MODULE = 'comandaRestaurante';
const HAS_BENCH = existsSync(path.join(ROOT, `mls-${PROJECT}`, 'l1', MODULE));
// The usecase def carries only its intent since 15/10 (§10) and the shared validator refuses the older format: a bench
// whose defs still name their function waits for the module to be regenerated.
const BENCH_USECASE = path.join(ROOT, `mls-${PROJECT}`, 'l1', MODULE, 'layer_2_application', 'usecases', 'createComanda.defs.ts');
const BENCH_SKIP: string | boolean = !HAS_BENCH
  ? true
  : existsSync(BENCH_USECASE) && readFileSync(BENCH_USECASE, 'utf8').includes('"functions"')
    ? `${MODULE} defs predate the usecase intent (materializadorL1.md §10): regenerate them`
    : false;

// ---- an in-memory Studio stor over the real files ----

interface FakeFile extends M12FileInfo {
  status: string;
  content: string;
  updatedAt: string;
  getContent(): Promise<string>;
  getValueInfo(): Promise<{ content: string }>;
}

function keyOf(info: M12FileInfo): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function extOf(name: string): string {
  for (const ext of ['.defs.ts', '.test.ts', '.d.ts']) if (name.endsWith(ext)) return ext;
  const at = name.lastIndexOf('.');
  return at < 0 ? '' : name.slice(at);
}

function fakeFile(info: M12FileInfo, content: string, status = 'changed'): FakeFile {
  const file: FakeFile = {
    ...info, status, content, updatedAt: 'seed',
    getContent: async () => file.content,
    getValueInfo: async () => ({ content: file.content }),
  };
  return file;
}

/** Files under `mls-<project>/l<level>/<start>`, seeded with their stor identity. */
function seedTree(files: Record<string, FakeFile>, project: number, level: number, start: string, only?: (name: string) => boolean): void {
  const base = path.join(ROOT, `mls-${project}`, `l${level}`);
  const walk = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      const abs = path.join(dir, name);
      if (statSync(abs).isDirectory()) { walk(abs); continue; }
      if (only && !only(name)) continue;
      const extension = extOf(name);
      const info = { project, level, folder: path.relative(base, dir).split(path.sep).join('/'), shortName: name.slice(0, name.length - extension.length), extension };
      files[keyOf(info)] = fakeFile(info, readFileSync(abs, 'utf8'));
    }
  };
  walk(path.join(base, start));
}

function installStor(): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      // As the Studio: an existing entry is updated in place, a new one is created.
      addOrUpdateFile: async (params: M12FileInfo) => {
        const key = keyOf(params);
        const file = files[key] ?? fakeFile(params, '', 'new');
        files[key] = file;
        return file;
      },
      localStor: {
        setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; },
        deleteFile: async (file: FakeFile) => { file.status = 'deleted'; },
      },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

/** A compiler that checks the bytes like the Studio path does and reports no diagnostic. */
const BYTES_COMPILER: M12Compiler = {
  available: () => true,
  enter: () => undefined,
  leave: () => undefined,
  read: async info => {
    const file = (mls.stor.files as unknown as Record<string, FakeFile>)[keyOf(info)];
    return file && file.status !== 'deleted' ? await file.getContent() : null;
  },
  model: async info => {
    const file = (mls.stor.files as unknown as Record<string, FakeFile>)[keyOf(info)];
    if (!file) return null;
    const text = await file.getContent();
    return { model: { getValue: () => text } };
  },
  preload: async () => [],
  compile: async () => ({ errors: [] }),
};

// ---- invocation, refs, selection ----

void test('the invocation takes scope, target and force as the L22 does', () => {
  assert.deepEqual(parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"comandaRestaurante"}', PROJECT), { kind: 'run', project: PROJECT, scope: 'comandaRestaurante', target: '', force: false, scratch: false });
  const target = parseM12MessageInvocation('@@agentMaterializeL1 {"target":"_102047_/l1/comandaRestaurante/layer_2_application/usecases/createMesa.defs.ts"}', PROJECT);
  assert.equal(target.kind, 'run');
  assert.equal(target.kind === 'run' && target.force, true, 'a target regenerates regardless of reuse');
  assert.equal(target.kind === 'run' && target.scratch, false, 'a target alone is not "from scratch" for a model unit (d1_329)');
  const forced = parseM12MessageInvocation('@@agentMaterializeL1 {"target":"_102047_/l1/comandaRestaurante/layer_2_application/usecases/createMesa.defs.ts","force":true}', PROJECT);
  assert.equal(forced.kind === 'run' && forced.scratch, true, '"force": true is from scratch');
  assert.equal(parseM12MessageInvocation('@@agentMaterializeL1', PROJECT).kind, 'run');
  assert.equal(parseM12MessageInvocation('@@agentMaterializeL1 /help', PROJECT).kind, 'help');
  assert.equal(parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"a","target":"b"}', PROJECT).kind, 'refusal');
  assert.equal(parseM12MessageInvocation('@@agentMaterializeL1 {"module":"x"}', PROJECT).kind, 'refusal');
  assert.equal(parseM12MessageInvocation('@@agentMaterializeL1 comandaRestaurante', PROJECT).kind, 'refusal');
  assert.equal(parseM12StepInvocation(JSON.stringify({ project: 1, module: 'x', scope: '', target: '', force: false }), PROJECT).kind, 'refusal');
});

void test('d1_508 s6b: onlyUnits reopens named units with scope and without refresh', () => {
  const parsed = parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"m","onlyUnits":["a","p.fn_x"]}', PROJECT);
  assert.equal(parsed.kind, 'run');
  if (parsed.kind === 'run') {
    assert.deepEqual(parsed.onlyUnits, ['a', 'p.fn_x']);
    assert.equal(parsed.refresh, undefined);
    assert.equal(parsed.scope, 'm');
  }
  for (const bad of ['{"scope":"m","onlyUnits":[]}', '{"scope":"m","onlyUnits":["a b"]}', '{"scope":"m","onlyUnits":["a/b"]}', '{"scope":"m","onlyUnits":["ok",1]}']) {
    const refused = parseM12MessageInvocation(`@@agentMaterializeL1 ${bad}`, PROJECT);
    assert.equal(refused.kind, 'refusal', bad);
    assert.match(refused.kind === 'refusal' ? refused.diagnostic : '', /"onlyUnits" is a non-empty list of unit names/u);
  }
  for (const bad of ['{"target":"x","onlyUnits":["a"]}', '{"scope":"m","force":true,"onlyUnits":["a"]}', '{"scope":"m","refresh":true,"onlyUnits":["a"]}', '{"stamp":true,"scope":"m","onlyUnits":["a"]}', '{"report":true,"scope":"m","onlyUnits":["a"]}']) {
    assert.equal(parseM12MessageInvocation(`@@agentMaterializeL1 ${bad}`, PROJECT).kind, 'refusal', bad);
  }
  const refresh = parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"m","refresh":true,"only":"BinAdapter,Crate"}', PROJECT);
  assert.equal(refresh.kind, 'run');
  if (refresh.kind === 'run') {
    assert.equal(refresh.refresh, true);
    assert.deepEqual(refresh.onlyAdapters, ['BinAdapter']);
    assert.deepEqual(refresh.onlyUnits, ['Crate']);
  }
});

void test('d1_508 s6c: onlyUnits accepts a route key and refuses one the module does not have', async () => {
  const files = installStor();
  const moduleName = 'routeKeyMod';
  const put = (folder: string, shortName: string, content: string): void => {
    const info = { project: PROJECT, level: 1, folder, shortName, extension: '.defs.ts' };
    files[keyOf(info)] = fakeFile(info, content);
  };
  put(`${moduleName}/layer_1_external`, 'assembly', 'export const definition = {"artifactType":"l1Assembly"} as const;\n');
  put(`${moduleName}/layer_2_application/usecases`, 'OpenBin', 'export const definition = {"usecaseId":"OpenBin"} as const;\n');
  put(`${moduleName}/layer_2_application/derived`, 'BinDerived', 'export const definition = {"entityId":"Bin"} as const;\n');
  const page = { page: 'desk', routes: [{ route: 'desk.read', function: 'desk_readTicket', contract: 'c', needs: [], usecases: ['OpenBin'] }] };
  put(`${moduleName}/layer_1_external/http_controllers`, 'desk', `export const definition = ${JSON.stringify(page)} as const;\n`);
  const request = { scope: moduleName, target: '', force: false };
  assert.equal((await planModules(PROJECT, { ...request, onlyUnits: ['desk.desk_readTicket'] })).refusal, '');
  assert.equal((await planModules(PROJECT, { ...request, onlyUnits: ['OpenBin'] })).refusal, '');
  assert.equal((await planModules(PROJECT, { ...request, onlyUnits: ['Bin'] })).refusal, '');
  const missing = await planModules(PROJECT, { ...request, onlyUnits: ['desk.naoExiste'] });
  assert.equal(missing.refusal, 'only names a unit the module does not have: desk.naoExiste');
  assert.equal(missing.modules.length, 0);
});

void test('d1_508 s6d: onlyUnits accepts the stage use case name from the real compras defs', async () => {
  const files = installStor();
  const fixture = path.join(HERE, 'fixtures', 'comprasReal');
  // Copies of the real defs. `assembly.defs.ts` is extra: `hasHexagonalDefs` requires
  // `layer_1_external/assembly.defs.ts`, otherwise `planModules` drops the module before it checks names.
  const putDir = (dir: string, folder: string): void => {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.defs.ts')) continue;
      const info = { project: PROJECT, level: 1, folder, shortName: name.slice(0, -'.defs.ts'.length), extension: '.defs.ts' };
      files[keyOf(info)] = fakeFile(info, readFileSync(path.join(dir, name), 'utf8'));
    }
  };
  putDir(path.join(fixture, 'usecases'), 'compras/layer_2_application/usecases');
  putDir(path.join(fixture, 'http_controllers'), 'compras/layer_1_external/http_controllers');
  const assembly = { project: PROJECT, level: 1, folder: 'compras/layer_1_external', shortName: 'assembly', extension: '.defs.ts' };
  files[keyOf(assembly)] = fakeFile(assembly, readFileSync(path.join(fixture, 'assembly.defs.ts'), 'utf8'));
  const onlyUnits = [
    'authorizeRequest', 'createRequest', 'rejectRequest', 'listDelayedOrders', 'listSuppliers', 'linkProductsToSupplier', 'listOrders',
    'fornecedores.compras_fornecedores_listarFornecedores', 'fornecedores.compras_fornecedores_buscarFornecedor', 'fornecedores.compras_fornecedores_vincularProdutos',
    'inicio_almoxarife.compras_inicio_almoxarife_listarAlertas',
    'painel_compras.compras_painel_compras_autorizarSolicitacao', 'painel_compras.compras_painel_compras_rejeitarSolicitacao',
    'pedidos_compra_almoxarife.compras_pedidos_compra_almoxarife_pedidos', 'pedidos_compra_almoxarife.compras_pedidos_compra_almoxarife_destaquesPedidos',
    'pedidos_compra_comprador.compras_pedidos_compra_comprador_listPedidos', 'pedidos_compra_comprador.compras_pedidos_compra_comprador_resumoPedidos',
    'pedidos_compra_gerenteCompras.compras_pedidos_compra_gerenteCompras_listarPedidos',
    'produtos.compras_produtos_criarSolicitacao',
    'recebimentos.compras_recebimentos_listPedidoCompra',
    'solicitacoes_comprador.compras_solicitacoes_comprador_criarSolicitacao',
    'solicitacoes_gerente.compras_solicitacoes_gerente_autorizarSolicitacao', 'solicitacoes_gerente.compras_solicitacoes_gerente_rejeitarSolicitacao',
  ];
  const request = { scope: 'compras', target: '', force: false };
  assert.equal((await planModules(PROJECT, { ...request, onlyUnits })).refusal, '');
  const missing = await planModules(PROJECT, { ...request, onlyUnits: ['authorizeRequestX'] });
  assert.equal(missing.refusal, 'only names a unit the module does not have: authorizeRequestX');
});

void test('refs read in every form the emitters pass', () => {
  assert.deepEqual(infoOfRef('_102047_/l1/m/layer_3_domain/entities/mesa.defs.ts', 1), { project: 102047, level: 1, folder: 'm/layer_3_domain/entities', shortName: 'mesa', extension: '.defs.ts' });
  assert.deepEqual(infoOfRef('/_102034_/l1/server/layer_2_controllers/contracts.js', 1), { project: 102034, level: 1, folder: 'server/layer_2_controllers', shortName: 'contracts', extension: '.ts' });
  assert.deepEqual(infoOfRef('/_102047_/l2/m/web/contracts/a.defs.js', 1), { project: 102047, level: 2, folder: 'm/web/contracts', shortName: 'a', extension: '.defs.ts' });
  assert.deepEqual(infoOfRef('l2/m/web/contracts/a.defs.ts', 102047), { project: 102047, level: 2, folder: 'm/web/contracts', shortName: 'a', extension: '.defs.ts' });
  assert.equal(infoOfRef('_102047_/l1/../x.ts', 1), null);
  assert.equal(fileRef(defOfRef('_102047_/l1/m/x/createMesa.ts', 102047)!), '_102047_/l1/m/x/createMesa.defs.ts');
});

void test('the plan chains the phases and registers only a whole-module run', () => {
  const steps = buildM12PlannedSteps(PROJECT, { scope: MODULE, target: '', force: false }, [{ module: MODULE, layers: ['domain', 'ports', 'endpoints'], register: true }]);
  assert.deepEqual(steps.map(step => step.planning?.planId), ['domain10-m', 'ports05-m', 'endpoints07-m', 'register70-m', 'finalize80-m'].map(id => id.replace('-m', `-${MODULE}`)));
  assert.deepEqual(steps[2].planning?.dependsOn, [`ports05-${MODULE}`], 'the assembly is written after what it imports');
  assert.equal(registersModule({ scope: MODULE, target: '', force: false }, MODULE), true);
  assert.equal(registersModule({ scope: `${MODULE}/layer_2_application`, target: '', force: false }, MODULE), false);
  assert.equal(registersModule({ scope: '', target: 'x', force: true }, MODULE), false);
});

void test('the report keeps every unit that is not generated, with its code', () => {
  const status = (unitId: string, state: M12UnitStatus['status'], code = ''): M12UnitStatus => ({ schemaVersion: '2026-10-05-m12-unit-v1', layer: 'usecases', unitId, defRef: '', status: state, code, attempt: 1, diagnostic: code, inputHash: '', outputs: {}, updatedAt: '' });
  const report = buildM12Report(PROJECT, MODULE, [status('a', 'done'), status('b', 'blocked', 'RULE_NOT_EMITTED'), status('c', 'gap', 'MECHANISM_UNBOUND')], [], [], null);
  assert.equal(report.status, 'partial');
  assert.deepEqual(report.open.map(item => `${item.unitId}:${item.code}`), ['b:RULE_NOT_EMITTED', 'c:MECHANISM_UNBOUND']);
  assert.equal(buildM12Report(PROJECT, MODULE, [status('a', 'done'), status('c', 'gap', 'MECHANISM_UNBOUND')], [], [], null).status, 'complete');
});

void test('d1_415: a pending arrival is listed under Not generated and the module is partial; none leaves the text as it is', () => {
  const done = buildM12Report(PROJECT, MODULE, [], [], [], null);
  const same = buildM12Report(PROJECT, MODULE, [], [], [], null);
  applyPendingArrivals(same, []);
  assert.equal(summarizeM12Report(same), summarizeM12Report(done));
  assert.equal(same.status, 'complete');
  assert.equal('pendingArrivals' in same, false);
  const pending = buildM12Report(PROJECT, MODULE, [], [], [], null);
  applyPendingArrivals(pending, [{ route: 'mod.seller.arrived', consumes: 'seller.arrived', needs: [{ field: 'Item.qty', from: '', status: 'noSource' }], usecases: ['createItem'] }]);
  assert.equal(pending.status, 'partial');
  assert.match(summarizeM12Report(pending), /Not generated:\n- Arrival seller\.arrived not generated: integration pending \(Item\.qty: noSource\); usecases createItem are ready with no caller until the pending item is resolved\./u);
});

void test('a worker call that never answers fails by name instead of hanging the phase', async () => {
  const never = new Promise<never>(() => undefined);
  await assert.rejects(withCompileTimeout('_102047_/l1/m/x.ts', never, 20), /M12_COMPILER_TIMEOUT: .*_102047_\/l1\/m\/x\.ts/u);
  assert.equal(await withCompileTimeout('x', Promise.resolve(7), 20), 7);
});

void test('a write persists without an editor model; once the worker is down the l1 compile is reported unavailable', { skip: !M12_STUDIO_COMPILE_ENABLED && 'the Studio compile is switched off for the tests (M12_STUDIO_COMPILE_ENABLED)' }, async () => {
  const files = installStor();
  const calls: string[] = [];
  const stor = (mls as unknown as { stor: { localStor: Record<string, unknown> } }).stor;
  stor.localStor.setContent = async (file: FakeFile, value: { content?: string | null }) => {
    calls.push('setContent');
    file.content = value.content ?? '';
    return true;
  };
  (mls as unknown as Record<string, unknown>).editor = new Proxy({}, { get: (_target, name) => { calls.push(`editor.${String(name)}`); return () => undefined; } });
  (mls as unknown as Record<string, unknown>).l2 = { typescript: new Proxy({}, { get: (_target, name) => { calls.push(`typescript.${String(name)}`); return () => undefined; } }) };
  const info = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'unit', extension: '.ts' };
  await writeText(info, 'export const a = 1;\n');
  assert.equal(await readOptional(info), 'export const a = 1;\n');
  assert.equal(files[keyOf(info)].status, 'new');
  assert.deepEqual(calls, ['setContent'], 'a new file is createStorFile, which stores the bytes and does not open an editor model');
  markWorkerDown('M12_COMPILER_TIMEOUT: test');
  const results = await compileM12Files([{ info, expected: 'export const a = 1;\n' }]);
  assert.ok(isUnavailable(results[0].errors[0]) && results[0].errors[0].includes('M12_COMPILER_TIMEOUT: test'), results[0].errors[0]);
  assert.deepEqual(calls, ['setContent'], 'with the worker down, the Studio editor and worker are not asked again');
  markWorkerDown('');
});

void test('a new file is created without an editor model; an existing file is setContent; removing a new file clears it', async () => {
  const files = installStor();
  const calls: string[] = [];
  const stor = (mls as unknown as { stor: { addOrUpdateFile: (info: M12FileInfo) => Promise<FakeFile>; localStor: { setContent: (file: FakeFile, value: { content?: string | null; contentType?: string }) => Promise<boolean> } } }).stor;
  const add = stor.addOrUpdateFile.bind(stor);
  stor.addOrUpdateFile = async (info) => { calls.push('addOrUpdateFile'); return add(info); };
  stor.localStor.setContent = async (file, value) => {
    calls.push(`setContent:${value.content === null ? 'null' : value.content}`);
    file.content = value.content ?? '';
    return true;
  };
  (mls as unknown as Record<string, unknown>).editor = new Proxy({}, { get: () => { calls.push('editor'); return () => undefined; } });
  const info = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'unit', extension: '.ts' };
  const text = 'export const a = 1;\n';
  await writeText(info, text);
  assert.deepEqual(calls, ['addOrUpdateFile', `setContent:${text}`], 'a new file is createStorFile (addOrUpdateFile then setContent) and no editor model');
  assert.equal(await files[keyOf(info)].getContent(), text);
  calls.length = 0;
  files[keyOf(info)].status = 'changed';
  await writeText(info, 'export const a = 2;\n');
  assert.deepEqual(calls, ['setContent:export const a = 2;\n'], 'an existing file is localStor.setContent only');
  assert.equal(await files[keyOf(info)].getContent(), 'export const a = 2;\n');
  calls.length = 0;
  await removeStorFile(info);
  assert.deepEqual(calls, ['setContent:null'], 'a file this session created is removed even after the host marks it changed');
  assert.equal(files[keyOf(info)], undefined);
  const prior = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'prior', extension: '.ts' };
  files[keyOf(prior)] = fakeFile(prior, 'export const kept = 1;\n', 'changed');
  calls.length = 0;
  await writeText(prior, 'export const kept = 2;\n');
  assert.deepEqual(calls, ['setContent:export const kept = 2;\n']);
  calls.length = 0;
  await removeStorFile(prior);
  assert.deepEqual(calls, [], 'a file that existed before is never removed here');
  assert.equal(files[keyOf(prior)].content, 'export const kept = 2;\n');
  assert.equal(files[keyOf(prior)].status, 'changed');
});

void test('every prompt declares a model type the Collab LLM proxy knows (no default "cost" alias)', () => {
  const stepsDirs = [path.join(HERE, 'steps'), path.join(HERE, 'hexagonal', 'steps')];
  const prompts = stepsDirs.flatMap(steps => readdirSync(steps).map(step => path.join(steps, step, 'prompt.md'))).filter(file => existsSync(file));
  assert.equal(prompts.length, 5, 'l1adapters06, refusals09, usecases08, routes10 and seeds11 call the model');
  for (const file of prompts) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const declared = lines[0]?.startsWith('<!-- modelType:') ? lines[0] : lines[1] ?? '';
    assert.match(declared, /^<!-- modelType: (code|design|reasoning) -->$/u, `${path.relative(HERE, file)} modelType`);
  }
});

void test('an l1 file is proven by worker diagnostics only: never compile, emit, decorators or JSON doc', { skip: !M12_STUDIO_COMPILE_ENABLED && 'the Studio compile is switched off for the tests (M12_STUDIO_COMPILE_ENABLED)' }, async () => {
  const files = installStor();
  const calls: string[] = [];
  const info = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'unit', extension: '.ts' };
  const text = 'export const a: number = "x";\n';
  await writeText(info, text);
  const storFile = files[keyOf(info)];
  const model = { model: { getValue: () => text, setValue: () => undefined, uri: { toString: () => 'file://server/_102047_/l1/x/unit.ts' } }, storFile: { ...info } };
  const editorKey = 'k';
  (mls as unknown as Record<string, unknown>).editor = { getKeyModel: () => editorKey, models: { [editorKey]: { ts: model } } };
  (mls as unknown as Record<string, unknown>).l2 = { typescript: {
    compile: async () => { calls.push('compile'); return true; },
    compileAndPostProcess: async () => { calls.push('compileAndPostProcess'); return true; },
    getTypeScriptWorker: async () => { calls.push('getTypeScriptWorker'); return { getEmitOutput: () => calls.push('getEmitOutput') }; },
    getDiagnostics: async (fileName: string) => { calls.push(`getDiagnostics ${fileName}`); return [{ code: 2322, messageText: "Type 'string' is not assignable to type 'number'." }]; },
  } };
  void storFile;
  markWorkerDown('');
  const results = await compileM12Files([{ info, expected: text }]);
  assert.deepEqual(calls, ['getTypeScriptWorker', 'getDiagnostics file://server/_102047_/l1/x/unit.ts']);
  assert.deepEqual(results[0].errors, ["TS2322 - Type 'string' is not assignable to type 'number'."], 'a type error is a compile failure, not unavailable');
});

void test('the imports are loaded first, the worker is warmed once before any compile, then the l2 import compiles and the file is checked', { skip: !M12_STUDIO_COMPILE_ENABLED && 'the Studio compile is switched off for the tests (M12_STUDIO_COMPILE_ENABLED)' }, async () => {
  installStor();
  const calls: string[] = [];
  const root = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'unit', extension: '.ts' };
  const dep = { project: PROJECT, level: 2, folder: 'x', shortName: 'dep', extension: '.ts' };
  const rootText = `import { b } from '/_${PROJECT}_/l2/x/dep.js';\nexport const a: number = b;\n`;
  const depText = 'export const b = 1;\n';
  await writeText(root, rootText);
  await writeText(dep, depText);
  const modelOf = (info: typeof root, text: string, uri: string) => ({ model: { getValue: () => text, setValue: () => undefined, uri: { toString: () => uri } }, storFile: { ...info }, compilerResults: {} });
  const models: Record<string, unknown> = {
    unit: { ts: modelOf(root, rootText, 'file://server/unit.ts') },
    dep: { ts: modelOf(dep, depText, 'file://server/dep.ts') },
  };
  (mls as unknown as Record<string, unknown>).editor = { getKeyModel: (_project: number, shortName: string) => shortName, models };
  (mls as unknown as Record<string, unknown>).l2 = { typescript: {
    compile: async () => { calls.push('compile dep'); return true; },
    getTypeScriptWorker: async () => ({}),
    getDiagnostics: async (fileName: string) => { calls.push(`getDiagnostics ${fileName}`); return []; },
  } };
  markWorkerDown('');
  const results = await compileM12Files([{ info: root, expected: rootText }]);
  assert.deepEqual(calls, ['getDiagnostics file://server/unit.ts', 'compile dep', 'getDiagnostics file://server/unit.ts']);
  assert.deepEqual(results[0].errors, []);
});

void test('an l1 file with compile and no worker is proven by compilerResults.errors', { skip: !M12_STUDIO_COMPILE_ENABLED && 'the Studio compile is switched off for the tests (M12_STUDIO_COMPILE_ENABLED)' }, async () => {
  const files = installStor();
  const info = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'host', extension: '.ts' };
  const text = 'export const a: number = "x";\n';
  await writeText(info, text);
  const storFile = files[keyOf(info)];
  const model = { model: { getValue: () => text, uri: { toString: () => 'mem://host.ts' } }, storFile: { ...info }, compilerResults: { errors: [] as unknown[] } };
  const editorKey = 'host';
  (mls as unknown as Record<string, unknown>).editor = { getKeyModel: () => editorKey, models: { [editorKey]: { ts: model } } };
  (mls as unknown as Record<string, unknown>).l2 = { typescript: {
    compile: async (target: { compilerResults?: { errors: unknown[] } }) => {
      target.compilerResults = { errors: [{ code: 2345, messageText: "Argument of type 'string' is not assignable to parameter of type 'MdmEntityGetInput'." }] };
      return false;
    },
  } };
  void storFile;
  markWorkerDown('');
  const results = await compileM12Files([{ info, expected: text }]);
  assert.equal(results[0].errors.some(error => error.startsWith('M12_COMPILE_UNAVAILABLE_L1') || error.startsWith('COMPILE_UNAVAILABLE_L1')), false);
  assert.deepEqual(results[0].errors, ["TS2345 - Argument of type 'string' is not assignable to parameter of type 'MdmEntityGetInput'."]);
});

void test('a host compile error with start names the line and column', { skip: !M12_STUDIO_COMPILE_ENABLED && 'the Studio compile is switched off for the tests (M12_STUDIO_COMPILE_ENABLED)' }, async () => {
  const files = installStor();
  const info = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'located', extension: '.ts' };
  const text = 'export function f(id: string) { return ctx.mdm.entity.get(id); }\n';
  await writeText(info, text);
  const start = text.indexOf('get(id)');
  const model = { model: { getValue: () => text, uri: { toString: () => 'mem://located.ts' } }, storFile: { ...info }, compilerResults: { errors: [] as unknown[] } };
  (mls as unknown as Record<string, unknown>).editor = { getKeyModel: () => 'located', models: { located: { ts: model } } };
  (mls as unknown as Record<string, unknown>).l2 = { typescript: {
    compile: async (target: { compilerResults?: { errors: unknown[] } }) => {
      target.compilerResults = { errors: [{ code: 2345, messageText: "Argument of type 'string' is not assignable to parameter of type 'MdmEntityGetInput'.", start }] };
      return false;
    },
  } };
  void files;
  markWorkerDown('');
  const results = await compileM12Files([{ info, expected: text }]);
  const line = text.slice(0, start).split('\n').length;
  const column = start - text.lastIndexOf('\n', start - 1);
  assert.match(results[0].errors[0], new RegExp(`\\(line ${line}, column ${column}:`));
});

void test('an l1 file with neither worker nor compile stays COMPILE_UNAVAILABLE_L1', async () => {
  const files = installStor();
  const info = { project: PROJECT, level: 1, folder: `${MODULE}/x`, shortName: 'none', extension: '.ts' };
  const text = 'export const a = 1;\n';
  await writeText(info, text);
  const editorKey = 'none';
  const model = { model: { getValue: () => text, uri: { toString: () => 'mem://none.ts' } }, storFile: { ...info } };
  (mls as unknown as Record<string, unknown>).editor = { getKeyModel: () => editorKey, models: { [editorKey]: { ts: model } } };
  (mls as unknown as Record<string, unknown>).l2 = { typescript: {} };
  void files;
  markWorkerDown('');
  const results = await compileM12Files([{ info, expected: text }]);
  assert.ok(isUnavailable(results[0].errors[0]), results[0].errors[0]);
  markWorkerDown('');
});

void test('a controller input opens the named interfaces of its contract (details: DetalhesItemCardapio)', { skip: !HAS_BENCH }, () => {
  const text = readFileSync(path.join(ROOT, `mls-${PROJECT}`, 'l2', MODULE, 'web', 'contracts', 'cardapio.defs.ts'), 'utf8');
  const members = membersOfType(text, '{ name: string; details: DetalhesItemCardapio }');
  assert.ok(members, 'the input is read');
  assert.deepEqual([...members!.allowedPaths].sort(), ['details', 'details.details', 'details.details.precoVigente', 'name']);
  assert.ok(members!.requiredFields.includes('details.details.precoVigente'));
  assert.deepEqual(unopenedNamedMembers(text, '{ name: string; details: DetalhesItemCardapio }', members!.allowedPaths), []);
  assert.deepEqual(unopenedNamedMembers(text, '{ name: string; details: DetalhesItemCardapio }', ['name', 'details']), ['details: DetalhesItemCardapio'], 'the old reading is refused by name');
  assert.equal(namedMemberType(' Item[] | null;'), 'Item');
  assert.equal(namedMemberType(' string;'), '');
});

test('a compile error carries its line, column and code (the model never found the missing brace)', () => {
  const text = 'const a = 1;\nreturn { id: value.id, identification: { details: { name: i.name } } ;\nexport {};';
  const start = text.indexOf(' ;');
  const where = diagnosticLocation({ start, code: 1005, messageText: "'}' expected." }, text);
  assert.ok(where.startsWith(' (line 2, column '), where);
  assert.ok(where.includes('⟨here⟩'), where);
  assert.equal(diagnosticLocation({ code: 1005 }, text), '', 'no offset, no location');
});

test('an l4 collection is a list, and an MDM entity follows the optionality of its l4 (contacts is [])', () => {
  // The shape of the agendaClinica Paciente ontology (07/10), reduced to the fields this test reads.
  const ontology = 'export const paciente = ' + JSON.stringify({ entityId: 'Paciente', record: { fields: { id: { type: 'uuid', required: true }, details: { type: 'object', required: true, fields: { identification: { type: 'object', fields: { docId: { type: 'string' } } }, base: { type: 'object', fields: { contacts: { type: 'object', required: true, collection: true, of: 'ContactSummary' } } } } } } } }) + ' as const;';
  const collections = ontologyCollections(ontology);
  assert.ok(collections.has('details.base.contacts'), [...collections].join(','));
  const def = { artifactType: 'domainEntity', artifactId: 'Paciente', moduleName: 'agendaClinica', dependencies: [], data: { entityId: 'Paciente', storageTarget: 'mdm', fields: [{ name: 'id', type: 'uuid' }, { name: 'details.base.contacts', type: 'object' }, { name: 'details.identification.docId', type: 'string' }] } } as unknown as Parameters<typeof emitDomain>[0];
  const emitted = emitDomain(def, '_102047_/l1/agendaClinica/layer_3_domain/entities/paciente.ts', new Set(['details.identification.docId']), new Map(), collections);
  assert.ok('source' in emitted && emitted.source.includes('contacts: Record<string, unknown>[];'), JSON.stringify(emitted));
  assert.ok('source' in emitted && emitted.source.includes('docId?: string;'), 'optional where the l4 does not require it');
});

test('a usecase def with only its intent gets its function, port, selector, payload and rules from the operation, the entity and the l4 (§10)', async () => {
  const def = (ref: string, artifactType: string, data: Record<string, unknown>, dependencies: string[] = []) => [ref, `export const definition = ${JSON.stringify({ schemaVersion: '2026-09-24-d1-definition-v2', artifactType, artifactId: String(data.usecaseId ?? data.entityId ?? data.interfaceName ?? 'x'), moduleName: 'tarefas', status: 'pending', dependencies, data })} as const;`] as const;
  const P = '_102047_/l1/tarefas';
  const files = new Map<string, string>([
    def(`${P}/layer_3_domain/entities/tarefa.defs.ts`, 'domainEntity', { entityId: 'Tarefa', storageTarget: 'moduleDatabase', fields: [
      { name: 'id', type: 'uuid', derived: true }, { name: 'version', type: 'integer', derived: true }, { name: 'titulo', type: 'string' },
      { name: 'status', type: 'enum' }, { name: 'details', type: 'object' }, { name: 'details.motivoDevolucao', type: 'text' }, { name: 'details.atrasada', type: 'boolean', derived: true }] }),
    def(`${P}/layer_2_application/ports/tarefaRepository.defs.ts`, 'repositoryPort', { entityId: 'Tarefa', interfaceName: 'TarefaRepository', methods: ['get'] }),
    def(`${P}/layer_1_external/adapters/persistence/tarefa.defs.ts`, 'table', { tableId: 'tarefa', entityId: 'Tarefa', physicalName: 't', primaryKey: ['id'], uniqueKeys: [['chaveCriacao']], indexes: [] }),
    ['_102047_/l4/tarefas/ontology/Tarefa.defs.ts', 'export const tarefa = ' + JSON.stringify({ lifecycle: { transitions: [{ transitionId: 'devolver', from: ['emRevisao'], to: 'devolvida', payload: ['details.motivoDevolucao'], ruleRefs: ['somenteCriadorRevisa'] }] } }) + ' as const;'],
  ]);
  const read = async (ref: string) => files.get(ref) ?? null;
  const deps = [`${P}/layer_2_application/ports/tarefaRepository.defs.ts`, `${P}/layer_3_domain/entities/tarefa.defs.ts`, '_102047_/l4/tarefas/ontology/Tarefa.defs.ts'];
  const intent = (usecaseId: string, operation: string, extra: Record<string, unknown> = {}) => parseIntent(def(`${P}/layer_2_application/usecases/${usecaseId}.defs.ts`, 'usecase', { usecaseId, entityId: 'Tarefa', operation, rulesApplied: [], effects: [], ...extra }, deps)[1]);
  const parseIntent = (source: string) => JSON.parse(/export const definition = (\{[\s\S]*\}) as const;/u.exec(source)![1]);
  const names = (rows: unknown) => (rows as Array<{ name: string }>).map(row => row.name);

  const devolver = (await usecasePlan(intent('devolver', 'transition', { transitionRef: 'devolver', rulesApplied: ['somenteCriadorRevisa', 'regraSolta'] }), read)).definition.data;
  const fn = (devolver.functions as Array<{ functionName: string; input: unknown; output: unknown }>)[0];
  assert.equal(fn.functionName, 'devolver');
  assert.deepEqual(names(fn.input), ['id', 'version', 'details.motivoDevolucao'], 'selector, concurrency and the l4 payload');
  assert.deepEqual(devolver.ports, ['TarefaRepository']);
  assert.deepEqual(devolver.portCalls, ['transition']);
  assert.deepEqual((devolver.lifecycle as { payload: string[] }).payload, ['details.motivoDevolucao']);
  assert.deepEqual(rulesToEnforce({ data: devolver } as never), ['somenteCriadorRevisa'], 'a rule the transition cites is enforced');
  const solta = (devolver.rulePlan as Array<{ ruleId: string; enforcement: string; gap: string }>).find(row => row.ruleId === 'regraSolta');
  assert.deepEqual(solta && { enforcement: solta.enforcement, gap: solta.gap }, { enforcement: 'pending', gap: 'RULE_UNBOUND' }, 'a rule no transition cites stays unbound');
  const kept = (await usecasePlan(intent('devolver', 'transition', { transitionRef: 'devolver', rulesApplied: ['regraSolta'], rulePlan: [{ ruleId: 'regraSolta', origin: 'l4/tarefas/rules.defs.ts#regraSolta', consumer: 'operation:transition', enforcement: 'pending', gap: 'RULE_UNBOUND' }] }), read)).definition.data;
  const keptRow = (kept.rulePlan as Array<{ ruleId: string; enforcement: string; gap: string; consumer: string }>).find(row => row.ruleId === 'regraSolta');
  assert.equal(keptRow?.enforcement, 'pending');
  assert.equal(keptRow?.gap, 'RULE_UNBOUND');
  assert.equal(keptRow?.consumer, 'operation:transition');

  const create = (await usecasePlan(intent('createTarefa', 'create'), read)).definition.data;
  assert.deepEqual(names((create.functions as Array<{ input: unknown }>)[0].input), ['titulo', 'status', 'details', 'details.motivoDevolucao'], 'no derived field is an input');
  assert.ok((create.rulePlan as Array<{ origin: string }>).some(row => row.origin === `${P}/layer_1_external/adapters/persistence/tarefa.defs.ts#uniqueKeys`), 'the unique keys come from the table def');

  const list = (await usecasePlan(intent('listTarefa', 'list'), read)).definition.data;
  const listFn = (list.functions as Array<{ input: unknown; output: unknown }>)[0];
  assert.deepEqual(names(listFn.output), ['items', 'hasMore']);
  assert.ok(names(listFn.input).includes('page') && !names(listFn.input).includes('version'));

  const missing = await usecasePlan(intent('devolver', 'transition', { transitionRef: 'naoExiste' }), read);
  assert.match(missing.detail, /has no transition naoExiste/u, 'a transition the l4 does not have is named, not guessed');
  assert.equal(transitionPayload(files.get('_102047_/l4/tarefas/ontology/Tarefa.defs.ts')!, 'devolver')!.join(), 'details.motivoDevolucao');
});

test('an own grant is read per entity: a direct step is a column, a longer chain is a join (membroTarefasProprias had two chains and read empty)', () => {
  const grant = {
    grantId: 'membroTarefasProprias', scopeMode: 'own', anchorEntity: 'MembroEquipe', entityRefs: ['Tarefa', 'ItemChecklist'],
    path: [
      { entityId: 'Tarefa', steps: [{ relationshipId: 'tarefaCriador', from: 'Tarefa', to: 'MembroEquipe', field: 'Tarefa.criadorId' }], pending: '' },
      { entityId: 'ItemChecklist', steps: [
        { relationshipId: 'itemTarefa', from: 'ItemChecklist', to: 'Tarefa', field: 'ItemChecklist.tarefaId' },
        { relationshipId: 'tarefaCriador', from: 'Tarefa', to: 'MembroEquipe', field: 'Tarefa.criadorId' }], pending: '' },
    ],
  };
  assert.deepEqual(recordFieldsFromGrant(grant), { Tarefa: 'criadorId' });
  assert.equal(recordFieldFromGrant(grant), 'criadorId', 'the one direct field, read before as empty for two chains');
  assert.deepEqual(scopeJoins(grant).map(join => join.entityId), ['ItemChecklist']);
  assert.deepEqual(recordFieldsFromGrant({ ...grant, scopeMode: 'organization' }), {}, 'only an own grant binds a field');
  const pending = { ...grant, path: [grant.path[0], { entityId: 'Evento', steps: [], pending: 'ANCHOR_UNRESOLVED' }] };
  assert.deepEqual(recordFieldsFromGrant(pending), { Tarefa: 'criadorId' }, 'an entity with no path names no field and does not void the others');
});

const TAREFAS_L4 = path.join(tarefasTree(), 'l4', 'tarefas');

function probeErrors(source: string): readonly ts.Diagnostic[] {
  const fileName = path.join(tmpdir(), 'd1-171-transitionTo.ts');
  const options: ts.CompilerOptions = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext };
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, languageVersion, onError, shouldCreate) => (
    name === fileName ? ts.createSourceFile(name, source, languageVersion, true) : read(name, languageVersion, onError, shouldCreate)
  );
  const exists = host.fileExists.bind(host);
  host.fileExists = name => name === fileName || exists(name);
  return ts.getPreEmitDiagnostics(ts.createProgram([fileName], options, host)).filter(item => item.file?.fileName === fileName);
}

test('the module engine copies the l4 step tables and the ontology destination of each operation (§13)', { skip: !existsSync(path.join(TAREFAS_L4, 'workflows.defs.ts')) }, () => {
  const l4 = readFileSync(path.join(TAREFAS_L4, 'workflows.defs.ts'), 'utf8');
  const ontology = readFileSync(path.join(TAREFAS_L4, 'ontology', 'Tarefa.defs.ts'), 'utf8');
  const tables = workflowTablesFromL4(l4);
  const ciclo = tables.find(table => table.processId === 'cicloTarefa');
  const aviso = tables.find(table => table.processId === 'avisoDiario');
  assert.equal(ciclo?.steps.length, 10);
  assert.equal(ciclo?.steps[0]?.stepId, 'criar');
  assert.equal(ciclo?.steps[0]?.kind, 'human');
  assert.equal(ciclo?.steps[0]?.actorRef, 'membroEquipe');
  assert.equal(ciclo?.steps[0]?.journeyRef, 'criarTarefa');
  assert.deepEqual(ciclo?.steps[0]?.next, ['aguardarInicio']);
  assert.ok((ciclo?.steps[0]?.title?.length ?? 0) > 0);
  assert.equal(ciclo?.steps[1]?.actorRef, undefined);
  assert.equal(ciclo?.steps[1]?.journeyRef, undefined);
  assert.equal(aviso?.steps.length, 2);
  assert.deepEqual(aviso?.steps.map(step => step.stepId), ['gerarAvisos', 'avisarResponsavel']);
  const targets = transitionDestinations([ontology], new Set(['iniciar', 'enviarParaRevisao', 'aceitar', 'devolver', 'cancelar']));
  assert.deepEqual(targets, { iniciar: 'emAndamento', enviarParaRevisao: 'emRevisao', aceitar: 'concluida', devolver: 'emAndamento', cancelar: 'cancelada' });
  const source = workflowEngineSource(102047, 'tarefas', tables, targets);
  assert.ok(source.startsWith('/// <mls fileReference="_102047_/l1/tarefas/layer_1_external/adapters/workflow/engine.ts"'));
  assert.equal(source.includes('createMemoryOccurrencePort'), false);
  assert.equal(source.includes('createMessagesTaskOccurrencePort'), false);
  assert.match(source, /import \{ createRuntimeMessagesTaskPort, createWorkflowEngine,/u);
  assert.match(source, /export const workflowEngine = createModuleWorkflowEngine\(createRuntimeMessagesTaskPort\(\{/u);
  assert.match(source, /projectId: "102047"/u);
  assert.match(source, /moduleId: "tarefas"/u);
  assert.equal(source.includes('asUserId'), false);
  assert.equal(source.includes('payload'), false);
  assert.ok(source.includes('export function createModuleWorkflowEngine(port: TaskOccurrencePort)'));
  assert.ok(source.includes('processId: "cicloTarefa"') && source.includes('processId: "avisoDiario"'));
  assert.ok(source.includes('title: "Ciclo da tarefa"') && source.includes('title: "Aviso diário de vencimentos"'));
  assert.match(source, /async advance<P extends string>\(ctx: RequestContext, key: OccurrenceKey & \{ processId: P \}, command: /u);
  assert.equal(source.includes('table: WorkflowTable'), false);
  assert.ok(source.includes('iniciar: "emAndamento"') && source.includes('cancelar: "cancelada"'));
  assert.equal(source.includes('taskOccurrence'), false);
  const tick = moduleTickSource(102047, 'tarefas', ['avisoDiario']);
  assert.ok(tick.includes("import { onTick as avisoDiarioTick } from '/_102047_/l1/tarefas/layer_2_application/workflows/avisoDiario.js';"));
  assert.ok(tick.includes('export async function onTick(ctx: RequestContext, now: Date)') && tick.includes('TICK_FAILED'), 'one failing process does not stop the others');
});

test('the generated module engine opens with the process plan, does the owner action on entry, and keeps an absent notice pending', { skip: !existsSync(path.join(TAREFAS_L4, 'workflows.defs.ts')) }, async () => {
  const tables = workflowTablesFromL4(readFileSync(path.join(TAREFAS_L4, 'workflows.defs.ts'), 'utf8'));
  const llmTable = { processId: 'pensarTarefa', title: 'Pensar', moduleTitle: 'tarefas', steps: [{ stepId: 'pensar', kind: 'llm', title: 'Agente', next: [] }] };
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'd1_89-')), 'engine.ts');
  writeFileSync(file, workflowEngineSource(102047, 'tarefas', [...tables, llmTable], {}));
  const generated = await import(file) as {
    workflowPlans: Record<string, WorkflowPlanInput>;
    noticeState: (moduleMessage?: { state: 'sent' | 'pending' }) => 'sent' | 'pending';
    createModuleWorkflowEngine: (port: TaskOccurrencePort) => TaskWorkflowEngine;
  };
  assert.deepEqual(Object.keys(generated.workflowPlans).sort(), ['avisoDiario', 'cicloTarefa', 'pensarTarefa']);

  const key = { project: '102047', module: 'tarefas', processId: 'cicloTarefa', entity: 'Tarefa', recordId: 'rec-1' };
  const opens: TaskOccurrenceOpenCommand[] = [];
  const advances: TaskOccurrenceAdvanceCommand[] = [];
  let stored: TaskOccurrenceSnapshot | null = null;
  const snapshot = (plan: WorkflowPlanInput, step: string, processId: string): TaskOccurrenceSnapshot => ({
    ref: { ...key, processId, workflowVersion: 'rel-s1' }, step, actorNow: 'person-1', done: false, history: [],
    plan: prepareWorkflowPlan(plan), title: 'Tarefa', taskId: 'task-1', revision: 1, status: 'in progress', owner: 'owner-1',
    origin: { kind: 'screen', by: 'person-1' }, room: { mode: 'exclusive' }, roomId: 'room-1', pass: 1,
  });
  const port: TaskOccurrencePort = {
    kind: 'task',
    async find() { return stored; },
    async open(_ctx, command) {
      opens.push(command);
      stored = snapshot(command.plan, command.firstStep, command.ref.processId);
      return { outcome: 'created', occurrence: stored };
    },
    async advance(_ctx, advanceKey, command) {
      advances.push(command);
      stored = snapshot(generated.workflowPlans[advanceKey.processId]!, command.to, advanceKey.processId);
      return { outcome: 'advanced', occurrence: stored };
    },
  };
  const engine = generated.createModuleWorkflowEngine(port);
  const ctx: RequestContext = createRequestContext();
  ctx.moduleId = 'tarefas';
  const person = { kind: 'person' as const, mdmId: 'person-1' };

  const opened = await engine.open(ctx, {
    key, plan: generated.workflowPlans.cicloTarefa!, title: 'Tarefa', firstStep: 'criar', actorNow: 'person-1', owner: 'owner-1',
    origin: { kind: 'screen', by: 'person-1' }, executor: person, room: { mode: 'exclusive' },
  });
  assert.equal(opens[0]?.plan.title, 'Ciclo da tarefa');
  assert.ok(opens[0]?.message, 'entering a human step carries the notice');
  assert.equal(opened.moduleMessage, undefined);
  assert.equal(generated.noticeState(opened.moduleMessage), 'pending');
  assert.equal(generated.noticeState({ state: 'pending' }), 'pending');
  assert.equal(generated.noticeState({ state: 'sent' }), 'sent');

  await engine.advance(ctx, key, { commandId: 'c1', expectedRevision: 1, from: 'aguardarInicio', to: 'executar', actorNow: 'person-1', executor: person });
  assert.equal(advances.length, 1, 'one advance, one notice');
  assert.ok(advances[0]?.message);
  assert.equal(advances[0]?.wake, undefined);

  const wake = { everyMinutes: 30, routine: 'tarefas.cicloTarefa.lembrar' };
  await engine.advance(ctx, key, { commandId: 'c2', expectedRevision: 1, from: 'criar', to: 'aguardarInicio', actorNow: null, executor: person, wake, message: { content: 'x' } });
  assert.deepEqual(advances[1]?.wake, wake);
  assert.equal(advances[1]?.message, undefined, 'a wait step carries no notice');
  await engine.advance(ctx, key, { commandId: 'c3', expectedRevision: 1, from: 'criar', to: 'aguardarInicio', actorNow: null, executor: person });
  assert.equal(advances[2]?.wake, undefined, 'an absent wake stays absent');
  assert.equal(advances[2]?.message, undefined);

  await engine.advance(ctx, key, { commandId: 'c4', expectedRevision: 1, from: 'executar', to: 'end', actorNow: null, executor: person, message: { content: 'x' } });
  assert.equal(advances[3]?.message, undefined, 'closing sends no notice');
  assert.equal(advances[3]?.done, true);

  const aviso = { ...key, processId: 'avisoDiario', entity: 'AvisoVencimento' };
  stored = snapshot(generated.workflowPlans.avisoDiario!, 'gerarAvisos', 'avisoDiario');
  await engine.advance(ctx, aviso, { commandId: 'c5', expectedRevision: 1, from: 'gerarAvisos', to: 'avisarResponsavel', actorNow: 'person-1', executor: { kind: 'routine', name: 'tarefas.avisoDiario.gerarAvisosDiarios' } });
  assert.ok(advances[4]?.message, 'an alert step carries the notice');

  // An llm step has an owner action today (the engine emits it): the advance is accepted and carries no notice, no wake. (It was refused with STEP_OWNER_NOT_SUPPORTED before the llm owner.)
  stored = snapshot(generated.workflowPlans.pensarTarefa!, 'pensar', 'pensarTarefa');
  await engine.advance(ctx, { ...key, processId: 'pensarTarefa' }, { commandId: 'c6', expectedRevision: 1, from: 'pensar', to: 'pensar', actorNow: null, executor: person });
  assert.equal(advances[5]?.message, undefined, 'an llm step carries no notice');
  await assert.rejects(
    () => engine.advance(ctx, { ...key, processId: 'semPlano' }, { commandId: 'c7', expectedRevision: 1, from: 'a', to: 'b', actorNow: null, executor: person }),
    (error: unknown) => (error as { code?: string }).code === 'WORKFLOW_INCOMPATIBLE',
  );
});

test('a port carries the methods a process applies through it and no usecase brings (the daily notice could not create an aviso)', () => {
  const def = (artifactType: string, data: Record<string, unknown>) => ({ artifactType, artifactId: 'x', data, dependencies: [] }) as never;
  const defs = [
    def('domainEntity', { entityId: 'AvisoVencimento', lifecycle: { transitions: [
      { transitionId: 'concluirAviso', from: ['pending'], to: 'completed', by: [] },
      { transitionId: 'arquivar', from: ['completed'], to: 'archived', by: ['gestor'] }] } }),
    def('usecase', { usecaseId: 'getAvisoVencimento', entityId: 'AvisoVencimento', operation: 'get' }),
    def('usecase', { usecaseId: 'aceitar', entityId: 'Tarefa', operation: 'transition', transitionRef: 'aceitar' }),
    def('workflowProcess', { processId: 'avisoDiario', occurrence: { entityId: 'AvisoVencimento' }, operations: [{ operation: 'AvisoVencimento.create' }, { operation: 'Tarefa.aceitar' }] }),
  ];
  const needed = processPortMethods(defs);
  assert.deepEqual(needed.get('AvisoVencimento')?.map(item => item.name), ['create', 'transition'], 'a create with no usecase and a system transition (by: [])');
  assert.equal(needed.get('Tarefa'), undefined, 'an operation a usecase runs brings its own method');
  const port = def('repositoryPort', { entityId: 'AvisoVencimento', interfaceName: 'AvisoVencimentoRepository', methods: [{ name: 'list', params: ['AvisoVencimentoFilter'], returns: 'AvisoVencimento[]' }, { name: 'get', params: ['id'], returns: 'AvisoVencimento' }] });
  const methods = ((withProcessMethods(port, defs) as { data: { methods: Array<{ name: string; params: string[] }> } }).data.methods);
  assert.deepEqual(methods.map(item => item.name), ['list', 'get', 'create', 'transition']);
  assert.deepEqual(methods.find(item => item.name === 'transition')?.params, ['AvisoVencimento', 'transitionId'], 'the shape the adapter renders');
  assert.equal(withProcessMethods(port, defs.slice(0, 3)), port, 'no process, the port is the def');
});

test('a collection of objects is a list in the entity and is stored whole (the daily notice of two tasks kept one)', () => {
  const entity = { artifactType: 'domainEntity', artifactId: 'AvisoVencimento', data: { entityId: 'AvisoVencimento', fields: [
    { name: 'id', type: 'uuid' }, { name: 'details', type: 'object' }, { name: 'details.tarefas', type: 'object' },
    { name: 'details.tarefas.tarefaId', type: 'record' }, { name: 'details.tarefas.prazo', type: 'date' }, { name: 'details.quantidadeTarefas', type: 'integer' }] }, dependencies: [] } as never;
  const source = emitDomain(entity, '_102047_/l1/tarefas/layer_3_domain/entities/avisoVencimento.ts', new Set(), new Map(), new Set(['details.tarefas'])).source;
  assert.match(source.replace(/\s+/gu, ' '), /tarefas: \{ tarefaId: string; prazo: string; \}\[\];/u, source);
  const leaf = emitDomain(entity, 'x', new Set(), new Map(), new Set(['details.quantidadeTarefas'])).source;
  assert.ok(leaf.includes('quantidadeTarefas: number[];') && !leaf.includes('[][]'), 'a leaf collection keeps its single marker');
  const json = (field: string) => ({ field, column: `json:${field}`, nullable: true, placement: 'json' as const });
  const collapsed = collapseCollections([{ field: 'id', column: 'id', nullable: false, placement: 'column' }, json('details.tarefas.tarefaId'), json('details.tarefas.prazo'), json('details.quantidadeTarefas')], new Set(['details.tarefas']));
  assert.deepEqual(collapsed.map(binding => binding.column), ['id', 'json:details.tarefas', 'json:details.quantidadeTarefas']);
  assert.equal(collapseCollections(collapsed, new Set(['details.base.contacts'])).length, 3, 'a collection with no inner binding changes nothing');
});

test('the emitted input validator is run on every shape a contract has: nested, optional parent, list of objects, null', () => {
  // The validator is copied into every controller; reading its text proved nothing. Run it (tarefas 16/10: editing a
  // task always failed with "checklist.ordem is required", the list was read as if it were one item).
  const js = ts.transpileModule(`${validateSource()}\nreturn validateInput;`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  class AppError extends Error { constructor(public code: string, message: string) { super(message); } }
  const validateInput = new Function('AppError', js)(AppError) as (params: unknown, fields: string[], allowed: string[], nullable?: string[], unions?: Record<string, readonly string[]>) => AppError | null;
  const fields = ['id', 'checklist.ordem', 'checklist.details', 'checklist.details.details', 'checklist.details.details.descricao', 'details', 'details.motivo'];
  const allowed = ['id', 'checklist', 'checklist.id', 'checklist.ordem', 'checklist.details', 'checklist.details.details', 'checklist.details.details.descricao', 'details', 'details.motivo', 'details.nota'];
  const item = (ordem?: number) => ({ ...(ordem === undefined ? {} : { ordem }), details: { details: { descricao: 'x' } } });
  const run = (body: unknown, nullable: string[] = [], unions?: Record<string, readonly string[]>) => validateInput(body, fields, allowed, nullable, unions)?.message ?? 'ok';
  assert.equal(run({ id: '1', checklist: [item(1), item(2)], details: { motivo: 'm' } }), 'ok', 'every item has its required members');
  assert.equal(run({ id: '1', checklist: [], details: { motivo: 'm' } }), 'ok', 'an empty list requires nothing');
  assert.equal(run({ id: '1', details: { motivo: 'm' } }), 'ok', 'an absent optional list requires nothing');
  assert.equal(run({ id: '1', checklist: [item(1), item()], details: { motivo: 'm' } }), 'checklist[1].ordem is required.', 'the item is named');
  assert.equal(run({ id: '1', checklist: [item(1)], details: {} }), 'details.motivo is required.');
  assert.equal(run({ checklist: [], details: { motivo: 'm' } }), 'id is required.');
  assert.equal(run({ id: '1', checklist: [{ ...item(1), extra: 1 }], details: { motivo: 'm' } }), 'checklist.extra is not permitted.');
  assert.equal(run({ id: '1', details: { motivo: null } }), 'details.motivo must not be null.');
  assert.equal(run({ id: '1', details: { motivo: null } }, ['details.motivo']), 'ok', 'null where the contract allows it');
  assert.equal(validateInput({ termo: '' }, ['termo'], ['termo'])?.message ?? 'ok', 'ok', 'an empty string is a present string');
  const outside = validateInput({ filtro: 'x' }, [], ['filtro'], [], { filtro: ['criadasPorMim', 'atribuidasAMim', 'emRevisao', 'devolvidas'] });
  assert.equal(outside?.code, 'VALIDATION_ERROR');
  assert.equal(outside?.message, 'filtro is not a permitted value.');
  assert.equal(validateInput({ filtro: 'criadasPorMim' }, [], ['filtro'], [], { filtro: ['criadasPorMim', 'atribuidasAMim'] })?.message ?? 'ok', 'ok', 'a value of the closed union passes');
  assert.equal(validateInput({}, ['termo'], ['termo'])?.message, 'termo is required.', 'a missing required member is still refused');
  const parsed = membersOfType('', "{ filtro?: 'criadasPorMim' | 'atribuidasAMim' | 'emRevisao' | 'devolvidas'; termo: string; page: number }");
  assert.deepEqual(parsed?.unions, [{ path: 'filtro', values: ['criadasPorMim', 'atribuidasAMim', 'emRevisao', 'devolvidas'] }]);
  assert.deepEqual(parsed?.requiredFields.filter(field => field === 'termo' || field === 'filtro'), ['termo']);
});

test('a child a route writes with its parent is found by its fields and gets its port methods (repo.create is not a function)', async () => {
  const def = (artifactType: string, data: Record<string, unknown>) => ({ artifactType, artifactId: 'x', data, dependencies: [] }) as never;
  const defs = [
    def('domainEntity', { entityId: 'Pedido', fields: [{ name: 'id' }, { name: 'cliente' }, { name: 'details' }, { name: 'details.obs' }] }),
    def('domainEntity', { entityId: 'LinhaPedido', fields: [{ name: 'id' }, { name: 'pedidoId' }, { name: 'quantidade' }, { name: 'details' }, { name: 'details.produto' }] }),
    def('requestService', { pageId: 'pedidos', requests: [{ route: 'vendas.pedidos.salvar' }, { route: 'vendas.pedidos.editar' }] }),
  ];
  // The shape agentDefsL2 writes: one member per line, a named type per level (ItemChecklistEntradaDetalhes).
  const contract = `export interface ItemEntradaDetalhes {
  details: {
    produto: string;
  };
}

export interface ItemEntrada {
  id?: string;
  quantidade: number;
  details: ItemEntradaDetalhes;
}

export interface PedidosContracts {
  'vendas.pedidos.salvar': {
    kind: 'cmd';
    writes: 'Pedido.create';
    input: { cliente: string; details: { obs?: string }; itens?: ItemEntrada[] };
    output: {};
  };
  'vendas.pedidos.editar': {
    kind: 'cmd';
    writes: 'Pedido.update';
    input: { id: string; itens: ItemEntrada[] };
    output: {};
  };
}`;
  const ontology = 'export const pedido = ' + JSON.stringify({ relationships: { linhasDoPedido: { to: 'LinhaPedido', via: 'LinhaPedido.pedidoId', cardinality: '1:N' } } }) + ' as const;';
  const files = new Map([['_1_/l2/vendas/web/contracts/pedidos.defs.ts', contract], ['_1_/l4/vendas/ontology/Pedido.defs.ts', ontology]]);
  const writes = await routeChildWrites(defs, async ref => files.get(ref) ?? null, 1, 'vendas');
  assert.deepEqual(writes.map(item => `${item.route}:${item.inputKey}->${item.child}.${item.foreignKey}`),
    ['vendas.pedidos.salvar:itens->LinhaPedido.pedidoId', 'vendas.pedidos.editar:itens->LinhaPedido.pedidoId'], 'matched by fields: the member is itens, the relationship linhasDoPedido; details is the parent\'s own field');
  assert.deepEqual(childWriteMethods(writes).get('LinhaPedido')?.map(item => item.name), ['create', 'update', 'delete'], 'an edit replaces the list');
  const port = def('repositoryPort', { entityId: 'LinhaPedido', interfaceName: 'LinhaPedidoRepository', methods: [{ name: 'list', params: ['LinhaPedidoFilter'], returns: 'LinhaPedido[]' }] });
  assert.deepEqual(((withProcessMethods(port, defs, childWriteMethods(writes)) as { data: { methods: Array<{ name: string }> } }).data.methods).map(item => item.name), ['list', 'create', 'update', 'delete']);
});

test('a file with no editor model is created on the canonical Studio path and the borrow is released', { skip: !M12_STUDIO_COMPILE_ENABLED && 'the Studio compile is switched off for the tests (M12_STUDIO_COMPILE_ENABLED)' }, async () => {
  const helper = readFileSync(path.join(HERE, 'helpers/m12Compile.ts'), 'utf8');
  assert.equal(helper.includes('lib' + 'Model'), false);
  const previous = (globalThis as { mls?: unknown }).mls;
  const info: M12FileInfo = { project: 1, level: 1, folder: 'm', shortName: 'a', extension: '.ts' };
  const source = 'export const a = 1;\n';
  const editorKey = `${info.project}|${info.level}|${info.folder}|${info.shortName}`;
  let created = 0;
  const released: unknown[][] = [];
  const models: Record<string, unknown> = {};
  const file = {
    ...info,
    status: 'changed',
    getContent: async () => source,
    getOrCreateModel: async () => {
      created += 1;
      const slot = {
        model: { getValue: () => source, uri: { toString: () => 'mem://a.ts' } },
        storFile: { ...info },
      };
      models[editorKey] = { ts: slot };
      return slot;
    },
  };
  (globalThis as { mls: unknown }).mls = {
    stor: { files: { [keyOf(info)]: file }, getKeyToFile: keyOf },
    editor: {
      models,
      getKeyModel: () => editorKey,
      deleteModels: (...args: unknown[]) => { released.push(args); delete models[editorKey]; },
    },
    l2: {
      typescript: {
        compile: async () => undefined,
        getTypeScriptWorker: async () => ({}),
        getDiagnostics: async () => [],
      },
    },
  };
  try {
    const results = await compileM12Files([{ info, expected: source }]);
    assert.deepEqual(results, [{ path: '_1_/l1/m/a.ts', errors: [] }]);
    assert.equal(created, 1, 'the missing model is created through file.getOrCreateModel');
    assert.equal(borrowedModelScopeSize(), 1);
    releaseCompileModels();
    assert.equal(borrowedModelScopeSize(), 0);
    assert.deepEqual(released, [[info.project, info.shortName, info.folder, true, info.level]]);
  } finally {
    releaseCompileModels();
    (globalThis as { mls?: unknown }).mls = previous;
  }
});

const CONTROLLER_REF = '_102047_/l1/inicio/layer_2_controllers/home.ts';
const CONTROLLER_SOURCE = "export const routes = [{ key: 'inicio.home' }];\n";

function l5Files(withTable: boolean): L5FileFact[] {
  const files: L5FileFact[] = [{ ref: CONTROLLER_REF, source: CONTROLLER_SOURCE, role: 'httpController' }];
  if (withTable) {
    files.push({
      ref: '_102047_/l1/inicio/layer_1_external/adapters/persistence/table.ts',
      source: 'export const tableDefinition = {};\n',
      role: 'table',
    });
  }
  return files;
}

test('a module with no table unit registers backend controllers and no persistence', () => {
  const open = reconcileL5Backend({
    project: 102047,
    moduleName: 'inicio',
    allowStructureStub: true,
    phase: 'verified',
    projectJson: `${JSON.stringify({ modules: [] })}\n`,
    files: l5Files(false),
    catalogRef: null,
    localTables: false,
  });
  assert.equal(open.action, 'patch');
  assert.equal(open.backend && 'persistence' in open.backend, false);
  assert.equal(open.backend?.backendControllers, './_102047_/l1/inicio/layer_2_controllers');
  assert.deepEqual(open.backend?.routeKeys, ['inicio.home']);
  assert.equal(open.pendings.some(item => item.reason === 'LOCAL_TABLE_ABSENT' || item.reason === 'COMPOSITION_ROOT_ABSENT'), false);
  const blocked = reconcileL5Backend({
    project: 102047,
    moduleName: 'inicio',
    allowStructureStub: true,
    phase: 'structure',
    projectJson: `${JSON.stringify({ modules: [] })}\n`,
    files: l5Files(false),
    catalogRef: null,
    localTables: true,
  });
  assert.equal(blocked.action, 'pending');
  assert.equal(blocked.backend, null);
  assert.equal(blocked.pendings.some(item => item.reason === 'LOCAL_TABLE_ABSENT'), true);
});

/** Table and entity defs of the seeded `country` and `privacyText` tables: the seed rows are checked against their columns. */
type SeedTableSpec = { tableId: string; entityId: string; fields: Array<Record<string, unknown>>; uniqueKeys: string[][] };

function putSeedTableDefs(put: (info: M12FileInfo, content: string) => void, moduleName: string, extra: readonly SeedTableSpec[] = []): void {
  const tables: SeedTableSpec[] = [
    {
      tableId: 'country',
      entityId: 'Country',
      fields: [
        { name: 'id', type: 'uuid', indexed: true },
        { name: 'version', type: 'integer' },
        { name: 'code', type: 'string', indexed: true },
        { name: 'name', type: 'string', indexed: true },
        { name: 'status', type: 'string', indexed: true },
        { name: 'details.localizedNames', type: 'object' },
      ],
      uniqueKeys: [['code']],
    },
    {
      tableId: 'privacyText',
      entityId: 'PrivacyText',
      fields: [
        { name: 'id', type: 'uuid', indexed: true },
        { name: 'version', type: 'integer' },
        { name: 'publishedAt', type: 'timestamp', indexed: true },
        { name: 'details.title', type: 'string' },
        { name: 'details.body', type: 'string' },
        { name: 'details.language', type: 'string' },
      ],
      uniqueKeys: [['version']],
    },
    ...extra,
  ];
  for (const table of tables) {
    const entityFolder = `${moduleName}/layer_3_domain/entities`;
    const tableFolder = `${moduleName}/layer_1_external/adapters/persistence`;
    const entityRef = `_${PROJECT}_/l1/${entityFolder}/${table.tableId}.defs.ts`;
    const defs: Array<[string, M1Definition]> = [
      [entityFolder, {
        schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'domainEntity', artifactId: table.tableId, moduleName, status: 'pending', dependencies: [],
        data: { entityId: table.entityId, storageTarget: 'moduleDatabase', fields: table.fields, lifecycle: [], invariants: [], imports: [] },
      }],
      [tableFolder, {
        schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'table', artifactId: table.tableId, moduleName, status: 'pending', dependencies: [entityRef],
        data: { tableId: table.tableId, entityId: table.entityId, physicalName: `${moduleName.toLowerCase()}_${table.tableId.toLowerCase()}`, primaryKey: ['id'], uniqueKeys: table.uniqueKeys, indexes: [] },
      }],
    ];
    for (const [folder, definition] of defs) {
      const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${folder}/${table.tableId}.defs.ts`);
      assert.ok(!('issues' in rendered), 'issues' in rendered ? rendered.issues.join(' ') : '');
      if ('issues' in rendered) return;
      put({ project: PROJECT, level: 1, folder, shortName: table.tableId, extension: '.defs.ts' }, rendered.source);
    }
  }
}

test('a request service waits for the workflow of the processes its routes reach (it spent three model calls on a file that did not exist)', () => {
  const unit = (artifactType: string, unitId: string, data: Record<string, unknown>): M12Unit => ({ unitId, definition: { artifactType, artifactId: unitId, data, dependencies: [] } } as unknown as M12Unit);
  const units = [
    unit('usecase', 'aceitar', { entityId: 'Tarefa', operation: 'transition', transitionRef: 'aceitar' }),
    unit('usecase', 'listTarefa', { entityId: 'Tarefa', operation: 'list' }),
    unit('workflowProcess', 'cicloTarefa', { processId: 'cicloTarefa', operations: [{ operation: 'Tarefa.aceitar' }] }),
    unit('workflowProcess', 'avisoDiario', { processId: 'avisoDiario', operations: [{ operation: 'AvisoVencimento.create' }] }),
  ];
  const page = unit('requestService', 'minhas_tarefas', { pageId: 'minhas_tarefas', requests: [{ route: 'r1', uses: ['aceitar'] }, { route: 'r2', uses: ['listTarefa'] }] });
  assert.deepEqual(processUnitsOf(units, page).map(item => item.unitId), ['cicloTarefa']);
  assert.deepEqual(processUnitsOf(units, unit('requestService', 'listas', { requests: [{ route: 'r3', uses: ['listTarefa'] }] })), [], 'a page outside every process waits for none');
  assert.deepEqual(processUnitsOf(units, units[0]), [], 'only a request service waits for a process');
});

test('d1_360: a request whose route serves an arrival waits for the process that receives it; one that serves another arrival does not', () => {
  const unit = (artifactType: string, unitId: string, data: Record<string, unknown>): M12Unit => ({ unitId, definition: { artifactType, artifactId: unitId, data, dependencies: [] } } as unknown as M12Unit);
  const units = [
    unit('workflowProcess', 'receiveX', { processId: 'receiveX', operations: [], receives: [{ function: 'accept', arrival: 'x.arrived' }] }),
    unit('workflowProcess', 'receiveY', { processId: 'receiveY', operations: [], receives: [{ function: 'accept', arrival: 'y.arrived' }] }),
  ];
  const request = unit('requestService', 'x', { requests: [{ route: 'POST /x', uses: [], serves: 'x.arrived' }] });
  assert.deepEqual(processUnitsOf(units, request).map(item => item.unitId), ['receiveX']);
  assert.deepEqual(processUnitsOf(units, unit('requestService', 'z', { requests: [{ route: 'GET /z', uses: [] }] })), [], 'no serves, no wait');
  assert.deepEqual(processUnitsOf(units, unit('requestService', 'z', { requests: [{ route: 'POST /z', uses: [], serves: 'z.arrived' }] })), [], 'an arrival no process receives');
});

test('an import the compiler did not load in time is the compiler, not the code: unproven, no repair (cicloTarefa, 19/10)', async () => {
  const text = 'export const a = 1;\n';
  const info = { project: 102047, level: 1, folder: 'tarefas/layer_2_application/workflows', shortName: 'cicloTarefa', extension: '.ts' };
  const fake = (missing: string[]): M12Compiler => ({
    available: () => true, enter: () => undefined, leave: () => undefined,
    read: async () => text, model: async () => ({ model: { getValue: () => text } }),
    preload: async () => missing, compile: async () => ({ errors: [] }),
  }) as unknown as M12Compiler;
  const timeout = '_102029_/l2/webCrypto.ts (M12_COMPILER_TIMEOUT: the Studio TypeScript worker did not answer for _102029_/l2/webCrypto.ts in 60s)';
  const [slow] = await compileM12Files([{ info, expected: text }], fake([timeout, timeout.replace('webCrypto', 'runtimeConfigTypes')]));
  assert.equal(slow.errors.length, 1);
  assert.ok(isUnavailable(slow.errors[0]) && slow.errors[0].includes('webCrypto'), slow.errors[0]);
  const [absent] = await compileM12Files([{ info, expected: text }], fake([timeout, '_102047_/l1/tarefas/x.ts']));
  assert.ok(!isUnavailable(absent.errors[0]) && absent.errors[0].startsWith('imports unavailable:'), 'an import that does not exist is still the code');
  // A fetch the Studio could not make (project 102036 not loaded, no GitHub session: tarefas 21/10) is the environment.
  const fetchFailed = '_102036_/l2/shared/interfaces.ts (fecthQl: Please connect to github!)';
  const [offline] = await compileM12Files([{ info, expected: text }], fake([fetchFailed]));
  assert.ok(isUnavailable(offline.errors[0]) && offline.errors[0].includes('_102036_/l2/shared/interfaces.ts'), offline.errors[0]);
  const [offlineAndAbsent] = await compileM12Files([{ info, expected: text }], fake([fetchFailed, '_102047_/l1/tarefas/x.ts']));
  assert.ok(!isUnavailable(offlineAndAbsent.errors[0]), 'one import that does not exist keeps it the code');
  const [unreadable] = await compileM12Files([{ info, expected: text }], fake(['_102047_/l1/tarefas/y.ts (source unreadable)']));
  assert.ok(!isUnavailable(unreadable.errors[0]), 'a source that cannot be read is not a fetch failure');
  const [ok] = await compileM12Files([{ info, expected: text }], fake([]));
  assert.deepEqual(ok.errors, []);
});
