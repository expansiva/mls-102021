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
import { derivedReadProblems, inputMembers, listFilterProblems, parentRuleProblems, repositoryProblems, transitionTargetProblems, undeclaredInputProblems, usesNodeBuiltin, testsGate, usecaseGate, usecaseParameterCount, versionProblems } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { processUnitsOf, createContext, layerUnits, materializeUnit, recipeDraft, rulesNotEmitted, rulesToEnforce, unitInputHash, unitNeedsLlm, writeAndProve } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { missingImports, readNotApplicable } from '/_102021_/l2/agentMaterializeL1/helpers/m12ModelUnits.js';
import { transitionPayload, usecasePlan } from '/_102021_/l2/agentMaterializeL1/emitters/usecaseIntent.js';
import { moduleTickSource, transitionDestinations, workflowEngineSource, workflowTablesFromL4 } from '/_102021_/l2/agentMaterializeL1/emitters/workflowEmit.js';
import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { createRequestContext } from '/_102034_/l1/server/layer_2_controllers/execBff.js';
import { prepareWorkflowPlan, type TaskOccurrenceAdvanceCommand, type TaskOccurrenceOpenCommand, type TaskOccurrencePort, type TaskOccurrenceSnapshot, type TaskWorkflowEngine, type WorkflowPlanInput } from '/_102034_/l1/workflow/index.js';
import { childWriteMethods, processPortMethods, routeChildWrites, withProcessMethods } from '/_102021_/l2/agentMaterializeL1/emitters/processPorts.js';
import { REGISTRATION_REF, engineUseRules, l4Process, loadWorkflowContext, onboardingModuleId, operationUsecase, registrationAccessSection, workflowEngineShown, workflowFacts, workflowGate, workflowTransitionProblems } from '/_102021_/l2/agentMaterializeL1/steps/workflows45/context.js';
import { collapseCollections, emitPersistence, type ReferenceSeedDataset } from '/_102021_/l2/agentMaterializeL1/emitters/emitPersistence.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { referenceSeedUnit, seedRowProblems, seedRowsHuman } from '/_102021_/l2/agentMaterializeL1/hexagonal/shared/seedRowsContext.js';
import { createAgent as seedRowUnitAgent, settleReferenceSeed } from '/_102021_/l2/agentMaterializeL1/steps/seedRows25/agentM12SeedRowUnit.js';
import { reconcileL5Backend, type L5FileFact } from '/_102021_/l2/agentMaterializeL1/helpers/reconcileL5.js';
import { workflowRouteProblems, workflowRoutes } from '/_102021_/l2/agentMaterializeL1/steps/requests50/context.js';
import { mdmLinks, mdmLinksSection } from '/_102021_/l2/agentMaterializeL1/helpers/m12MdmLinks.js';
import { USECASE_SPEC } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/agentM12UsecaseUnit.js';
import { authorityActorIds, authorityActorsText, citedEntities, citesState, mdmContextSection, ontologyNames, ruleNames, transitionTarget, usesMdm } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';
import { REQUEST_SPEC } from '/_102021_/l2/agentMaterializeL1/steps/requests50/agentM12RequestService.js';
import { delegatedRuleProblems, mdmInputProblems, mdmInputRoutes, mdmPlatformSectionForRequest, normalizeRequestsTyping, requestGate, requestsTypeOf, unownedMdmEntities, unownedMdmSection, untypedInputProblems } from '/_102021_/l2/agentMaterializeL1/steps/requests50/context.js';
import { buildM12PlannedSteps as planSteps, runArgsJson, type M12Layer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { createAgent as domainAgent } from '/_102021_/l2/agentMaterializeL1/steps/domain10/agentM12Domain.js';
import { createAgent as persistenceAgent } from '/_102021_/l2/agentMaterializeL1/steps/persistence20/agentM12Persistence.js';
import { createAgent as controllersAgent } from '/_102021_/l2/agentMaterializeL1/steps/controllers30/agentM12Controllers.js';
import { createAgent as usecasesAgent } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/agentM12Usecases.js';
import { createAgent as seedRowsAgent, emitSeedsWhenReady } from '/_102021_/l2/agentMaterializeL1/steps/seedRows25/agentM12SeedRows.js';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { readOptional, readUnitStatus, removeStorFile, writeDraft, writeText, type M12UnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { M12_STUDIO_COMPILE_ENABLED, compileM12Files, diagnosticLocation, isUnavailable, markWorkerDown, releaseCompileModels, withCompileTimeout, type M12Compiler } from '/_102021_/l2/agentMaterializeL1/helpers/m12Compile.js';
import { borrowedModelScopeSize } from '/_102035_/l2/solution/studioCompile.js';
import { contractRoutes } from '/_102021_/l2/agentMaterializeL1/steps/tests60/context.js';
import { exportSignatures, ruleTexts } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';
import { normalizeTestCases, orderCases, renderPageTests } from '/_102021_/l2/agentMaterializeL1/steps/tests60/render.js';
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
  const steps = buildM12PlannedSteps(PROJECT, { scope: MODULE, target: '', force: false }, [{ module: MODULE, layers: ['domain', 'usecases', 'controllers', 'tests'], register: true }]);
  assert.deepEqual(steps.map(step => step.planning?.planId), ['domain10-m', 'usecases40-m', 'controllers30-m', 'tests60-m', 'register70-m', 'finalize80-m'].map(id => id.replace('-m', `-${MODULE}`)));
  assert.deepEqual(steps[2].planning?.dependsOn, [`usecases40-${MODULE}`], 'a controller compiles after what it imports');
  assert.equal(registersModule({ scope: MODULE, target: '', force: false }, MODULE), true);
  assert.equal(registersModule({ scope: `${MODULE}/layer_2_application`, target: '', force: false }, MODULE), false);
  assert.equal(registersModule({ scope: '', target: 'x', force: true }, MODULE), false);
});

// ---- gates ----

void test('the usecase gate names every problem a repair can act on', () => {
  const header = '/// <mls fileReference="_102047_/l1/m/u/fecharComanda.ts" enhancement="_blank"/>';
  const good = [header, "import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';", "export async function fecharComanda(input: unknown, ctx: unknown) { throw new AppError('X', 'y', 400, { ruleId: 'pagamentoObrigatorioNoFechamento' }); }"].join('\n');
  assert.deepEqual(usecaseGate(good, { header, functionName: 'fecharComanda', project: 102047, moduleName: 'm', ruleIds: ['pagamentoObrigatorioNoFechamento'] }), []);
  const bad = ['// no header', "import x from 'lodash';", "import { y } from '/_102099_/l1/other/y.js';", 'export function fecharComanda() { try { } catch { } }'].join('\n');
  const problems = usecaseGate(bad, { header, functionName: 'fecharComanda', project: 102047, moduleName: 'm', ruleIds: ['descontoNaoExcedeSubtotal'] });
  assert.ok(problems.some(item => item.startsWith('The first line')));
  assert.ok(problems.some(item => item.includes('async function fecharComanda')));
  assert.ok(problems.some(item => item.includes('"lodash"')));
  assert.ok(problems.some(item => item.includes('/_102099_/')));
  assert.ok(problems.some(item => item.includes('empty catch')));
  assert.ok(problems.some(item => item.includes('descontoNaoExcedeSubtotal')));
});

void test('the usecase context lists the actor ids of the authorityMap', () => {
  const map = 'export const entries = [\n  { "grantId": "g", "actorRef": "companyOwner" }\n] as const;\n';
  assert.deepEqual(authorityActorIds(map), ['companyOwner']);
  const text = authorityActorsText(authorityActorIds(map));
  assert.ok(text.includes('an actor named in a rule check is one of these ids; never another name'));
  assert.ok(text.includes('companyOwner'));
});

void test('the tests gate refuses an unknown route, a wrong mutating flag and a marker without its field ref', () => {
  const routes = [{ route: 'm.p.load', kind: 'qry' as const, inputFields: ['id'] }, { route: 'm.p.save', kind: 'cmd' as const, inputFields: ['name'] }];
  const ok = normalizeTestCases([
    { id: 'm.p.load.ok', routine: 'm.p.load', params: { id: '<seedRef>' }, paramFieldRefs: { id: 'Mesa.id' }, expect: { ok: true }, mutating: false },
    { id: 'm.p.save.ok', routine: 'm.p.save', params: { name: 'A' }, expect: { ok: true }, mutating: true },
    { id: 'm.p.save.name.required', routine: 'm.p.save', params: {}, expect: { ok: false, errorCode: 'VALIDATION_ERROR' }, mutating: true },
  ]);
  assert.deepEqual(testsGate(ok, { routes, entities: ['Mesa'] }), []);
  const bad = normalizeTestCases([
    { id: 'x', routine: 'm.p.nope', params: {}, expect: { ok: true }, mutating: false },
    { id: 'y', routine: 'm.p.save', params: { id: '<seedRef>' }, expect: { ok: true }, mutating: false },
    { id: 'm.p.save.code.required', routine: 'm.p.save', params: {}, expect: { ok: false }, mutating: true },
  ]);
  const problems = testsGate(bad, { routes, entities: ['Mesa'] });
  assert.ok(problems.some(item => item.includes('m.p.nope')));
  assert.ok(problems.some(item => item.includes('mutating must be true')));
  assert.ok(problems.some(item => item.includes('paramFieldRefs.id')));
  assert.ok(problems.some(item => item.includes('"code"') || item.includes('code is not one')));
  assert.ok(problems.some(item => item.includes('m.p.load has no positive case')));
});

void test('read cases are rendered first and the file is data only', () => {
  const cases = normalizeTestCases([
    { id: 'c', routine: 'm.p.save', params: {}, expect: { ok: true }, mutating: true },
    { id: 'r', routine: 'm.p.load', params: {}, expect: { ok: true }, mutating: false },
  ]);
  assert.deepEqual(orderCases(cases).map(item => item.id), ['r', 'c']);
  const file = { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters/http/controllers`, shortName: 'mesas', extension: '.test.ts' };
  const text = renderPageTests({ file, moduleName: MODULE, pageId: 'mesas', actor: 'caixa', cases });
  assert.ok(text.startsWith(`/// <mls fileReference="${fileRef(file)}"`));
  assert.ok(text.includes('export const pageTests = '));
  assert.ok(!/\bimport\b/u.test(text));
});

void test('rule ids are read from the def and searched as literals in the source', () => {
  const definition = { data: { rulePlan: [
    { ruleId: 'a', enforcement: 'local', origin: 'l4/x/rules.defs.ts#a' },
    { ruleId: '', enforcement: 'local', origin: 'l4/x/ontology/E.defs.ts#uniqueKeys' },
    { ruleId: 'b', enforcement: 'pending', gap: 'RULE_UNBOUND' },
    { ruleId: 'c', enforcement: 'pending', gap: 'APPLICABILITY_UNDECLARED' },
  ] } } as never;
  assert.deepEqual(rulesToEnforce(definition), ['a'], 'a RULE_UNBOUND row is not required');
  assert.deepEqual(rulesNotEmitted(definition, 'throw x({ ruleId: "a" })'), []);
  assert.deepEqual(rulesNotEmitted(definition, 'throw x({ ruleId: "b" })'), ['a']);
  assert.deepEqual(rulesNotEmitted(definition, "throw x({ ruleId: 'a' }); throw y({ ruleId: 'b' })"), [], 'single quotes, as the prompt asks, count');
  assert.deepEqual(ruleTexts('"rules": { "a": "Texto \\"A\\"." }', ['a', 'z']), [{ ruleId: 'a', text: 'Texto "A".' }, { ruleId: 'z', text: '(text not found in rules.defs.ts)' }]);
  assert.match(exportSignatures('export interface X {\n  a: string;\n}\nconst y = 1;\nexport function f(a: string): number {\n  return 1;\n}'), /export interface X \{\n  a: string;\n\}\nexport function f\(a: string\): number \{ … \}/u);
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

void test('the request gate holds the contract routes, the atomic command and the route rules', () => {
  const routes = [
    { route: 'm.p.load', kind: 'qry' as const, inputFields: [], actors: ['a'], rules: ['subtotalCalc'] },
    { route: 'm.p.close', kind: 'cmd' as const, inputFields: ['id'], actors: ['a'], rules: ['payRequired'] },
  ];
  const header = '/// <mls fileReference="_102047_/l1/m/layer_2_application/requests/p.ts" enhancement="_blank"/>';
  const good = [header, "import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';", 'export const requests = {',
    "  'm.p.load': async function (input, ctx) { /* subtotalCalc */ return {}; },",
    "  'm.p.close': async function (input, ctx) { return ctx.data.moduleData.runInTransaction(async () => { throw new AppError('X', 'y', 400, { ruleId: 'payRequired' }); }); },",
    '};'].join('\n');
  assert.deepEqual(requestGate(good, { header, routes, project: 102047, moduleName: 'm', pageId: 'p' }), []);
  const bad = [header, 'export const requests = {', "  'm.p.load': async function () { return {}; },", "  'm.p.extra': async function () { return {}; },", '};'].join('\n');
  const problems = requestGate(bad, { header, routes, project: 102047, moduleName: 'm', pageId: 'p' });
  assert.ok(problems.some(item => item.includes('m.p.close of the contract has no function')));
  assert.ok(problems.some(item => item.includes('runInTransaction')));
  assert.ok(problems.some(item => item.includes('m.p.extra, which is not a route')));
  assert.ok(!problems.some(item => item.includes('subtotalCalc')), 'a rule declared not applicable is not required');
  const prescribed = good.replace('export const requests = {', 'export const requests: Record<string, (input: Record<string, unknown>, ctx: RequestContext) => Promise<Record<string, unknown>>> = {');
  assert.ok(requestGate(prescribed, { header, routes, project: 102047, moduleName: 'm', pageId: 'p' }).some(item => item.includes('Do not type a parameter `input: Record')), 'an input typed Record<…unknown> hides the contract input');
  // With the page interface known, only the contract-mapped type passes, and escape casts are refused.
  const withIface = { header, contractsInterface: 'PContracts', routes, project: 102047, moduleName: 'm', pageId: 'p' };
  assert.ok(requestGate(prescribed, withIface).some(item => item.includes('must be typed')), 'a Record<…unknown> type hides the output shape');
  const mappedGood = good.replace('export const requests = {', `export const requests: ${requestsTypeOf('PContracts')} = {`);
  assert.deepEqual(requestGate(mappedGood, withIface), []);
  assert.ok(requestGate(mappedGood.replace('return {};', 'return {} as unknown as never;'), withIface).some(item => item.includes('as unknown as')));
  // A ruleId of the module the unit does not list is dropped (05/10); one no rule of the module has is a problem. A listed one needs a reason of at least 10 characters, and the repair names the rule and what arrived.
  assert.deepEqual(readNotApplicable([{ ruleId: 'x', reason: 'long enough reason' }, { ruleId: 'y', reason: 'another operation' }], ['x'], ['x', 'y']), { items: [{ ruleId: 'x', reason: 'long enough reason' }], problems: [] });
  assert.deepEqual(readNotApplicable([{ ruleId: 'x', reason: 'long enough reason' }, { ruleId: 'z', reason: 'another operation' }], ['x'], ['x', 'y']), { items: [{ ruleId: 'x', reason: 'long enough reason' }], problems: ['notApplicable "z" is not a rule of this module.'] });
  assert.deepEqual(readNotApplicable([{ ruleId: 'x', reason: '' }], ['x']).problems, ['notApplicable x needs a reason of at least 10 characters (why this rule does not govern this operation); got "" (0 characters).']);
});

void test('every prompt declares a model type the Collab LLM proxy knows (no default "cost" alias)', () => {
  const stepsDirs = [path.join(HERE, 'steps'), path.join(HERE, 'hexagonal', 'steps')];
  const prompts = stepsDirs.flatMap(steps => readdirSync(steps).map(step => path.join(steps, step, 'prompt.md'))).filter(file => existsSync(file));
  assert.equal(prompts.length, 11, 'external15, adapter17, usecases40, workflows45, requests50, tests60, seedRows25, l1adapters06, usecases08, routes10 and seeds11 call the model');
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

void test('a usecase takes exactly (input, ctx), and a Contracts annotation on requests is swapped for the function table', () => {
  const three = 'export async function f(\n  input: FInput,\n  ctx: RequestContext,\n  ports: { a: A; b: Map<string, () => void> },\n): Promise<FOutput> {';
  const two = 'export async function f(input: FInput, ctx: RequestContext,): Promise<FOutput> {';
  assert.equal(usecaseParameterCount(three, 'f'), 3);
  assert.equal(usecaseParameterCount(two, 'f'), 2);
  const header = '/// <mls fileReference="x" enhancement="_blank"/>';
  assert.ok(usecaseGate(`${header}\n${three}}`, { header, functionName: 'f', project: 1, moduleName: 'm', ruleIds: [] }).some(item => item.includes('exactly two parameters')));
  const spec = '/_102047_/l2/m/web/contracts/p.defs.js';
  for (const annotation of [': PContracts', ': Record<string, (input: Record<string, unknown>, ctx: RequestContext) => Promise<Record<string, unknown>>>', '']) {
    const typed = [header, `export const requests${annotation} = {`, '};'].join('\n');
    const fixed = normalizeRequestsTyping(typed, 'PContracts', spec);
    assert.ok(fixed.includes(`export const requests: ${requestsTypeOf('PContracts')} = {`), fixed);
    assert.ok(fixed.includes(`import type { PContracts } from '${spec}';`) && fixed.includes("import type { RequestContext } from '/_102034_/l1/server/layer_2_controllers/contracts.js';"));
    assert.equal(fixed.split('\n')[0], header, 'the header line stays first');
    assert.equal(normalizeRequestsTyping(fixed, 'PContracts', spec), fixed, 'idempotent');
  }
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

// ---- the bench: comandaRestaurante of mls-102047, end to end without the Studio compiler ----

void test('the contract routes of the bench are read with kind, inputs, actors and rules', { skip: !HAS_BENCH }, () => {
  const text = readFileSync(path.join(ROOT, `mls-${PROJECT}`, 'l2', MODULE, 'web', 'contracts', 'fechamento.defs.ts'), 'utf8');
  const routes = contractRoutes(text, MODULE, 'fechamento');
  assert.deepEqual(routes.map(route => route.route.split('.').pop()), ['carregarFechamento', 'buscarComandasAbertas', 'carregarMaisComandasAbertas', 'obterComandaParaFechamento', 'fecharComandaPaga']);
  const close = routes.find(route => route.route.endsWith('fecharComandaPaga'))!;
  assert.equal(close.kind, 'cmd');
  assert.deepEqual(close.inputFields, ['id', 'version', 'details']);
  assert.deepEqual(close.actors, ['caixa']);
  assert.ok(close.rules.includes('pagamentoObrigatorioNoFechamento'));
});

void test('the bench: recipes for domain and persistence, real prompts and gates for every model unit', { skip: BENCH_SKIP }, async () => {
  const files = installStor();
  seedTree(files, PROJECT, 1, MODULE, name => name.endsWith('.defs.ts')); // the defs only: a generated output on disk would be reused
  seedTree(files, PROJECT, 2, `${MODULE}/web/contracts`);
  seedTree(files, PROJECT, 4, MODULE);
  seedTree(files, PROJECT, 5, '');
  seedTree(files, 102034, 1, 'server');
  seedTree(files, 102034, 1, 'mdm');
  const run = { project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false };
  assert.deepEqual(requestModules(PROJECT, run, storEntries()).modules, [MODULE]);
  const loaded = await loadModuleUnits(PROJECT, MODULE, storEntries());
  assert.deepEqual(loaded.problems, []);
  const selected = selectUnits(PROJECT, MODULE, loaded.units, run);
  assert.equal(selected.length, loaded.units.length);
  assert.deepEqual(selectedLayers(selected), ['domain', 'persistence', 'seedRows', 'usecases', 'requests', 'controllers', 'tests']);
  // Rule of 05/10/2026: a type the recipe derives only sometimes always goes to the model.
  for (const unit of selected) assert.equal(unitNeedsLlm(unit), unit.layer === 'usecases' || unit.layer === 'workflows' || unit.layer === 'requests', unit.defRef);
  const ctx = createContext(run, loaded.units, 'presentation', BYTES_COMPILER);
  const outcome: Record<string, string> = {};
  const record = async (layer: M12Layer, unitId: string): Promise<void> => {
    const status = await readUnitStatus(PROJECT, MODULE, layer, unitId);
    assert.ok(status, `${layer}/${unitId} has a status file`);
    assert.notEqual(status!.code, 'EXCEPTION', `${layer}/${unitId}: ${status!.diagnostic}`);
    outcome[`${layer}/${unitId}`] = `${status!.status}${status!.code ? ` ${status!.code}` : ''}`;
  };
  for (const layer of ['domain', 'persistence'] as const) {
    for (const unit of orderWithinLayer(layerUnits(selected, layer))) { await materializeUnit(ctx, unit); await record(layer, unit.unitId); }
  }
  assert.equal(outcome['persistence/outbound'], 'gap MECHANISM_UNBOUND');
  // A comanda opens with empty details: the adapter must still return `details: {}` (getComanda read details.x and threw a 500).
  const adapter = await ctx.read(`_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/persistence/comandaRepositoryAdapter.ts`);
  assert.ok(adapter?.includes('A declared object comes back even when none of its fields holds a value'), 'fromRow rebuilds every declared object');
  assert.ok(Object.entries(outcome).every(([key, value]) => key === 'persistence/outbound' || value === 'done'), JSON.stringify(outcome, null, 2));

  // Usecases: the prompt is built for every one; where the recipe has a draft, the draft plays the model answer.
  for (const unit of orderWithinLayer(layerUnits(selected, 'usecases'))) {
    const human = await USECASE_SPEC.context(ctx, unit);
    assert.ok(human.length + 6000 < 160_000, `${unit.unitId} prompt fits`);
    assert.ok(human.includes('## Definition (inventory and hints') && human.includes('## Recipe attempt'), unit.unitId);
    assert.ok(human.includes('/ontology/') && human.includes('(source)'), `${unit.unitId} carries the l4 ontology of its entity as the source`);
    if (unit.unitId === 'createItemComanda') {
      // §2.1 ex. 5: the D1 attached no rule here; the rule texts of the launch reach the model anyway.
      assert.ok(human.includes('- itensSomenteEmComandaAberta: ') && human.includes('- precoUnitarioRegistradoNoLancamento: '), human.slice(0, 200));
      // The price rule names the menu item: its entity and port come with their field names; an entity no rule of it names does not.
      assert.ok(human.includes('## Entity cited by a rule: repositoryPort ItemCardapioRepository (precoUnitarioRegistradoNoLancamento)'), 'the port of the menu item is sent');
      assert.ok(human.includes('## Entity cited by a rule: domainEntity ItemCardapio (precoUnitarioRegistradoNoLancamento)') && human.includes('precoVigente'), 'the menu item entity is sent');
      assert.ok(!human.includes('Entity cited by a rule: domainEntity Mesa') && !human.includes('Entity cited by a rule: repositoryPort MesaRepository'), 'no rule of the launch names the mesa');
    }
    if (unit.unitId === 'listItemComanda') {
      // Every filter of a list is optional in the scaffold: required filters made the request invent values.
      assert.ok(/comandaId\?: string;/u.test(human) && /itemCardapioId\?: string;/u.test(human), 'list filters are optional');
    }
    if (unit.unitId === 'createComanda') {
      // The answer that shipped on 06/10 checked `mesa.details.disponivel` (derived, never stored): every mesa was refused.
      const shipped = "const mesa = await mesaRepository.get(mesaId);\nif (mesa.details.disponivel !== true) throw new AppError('MESA_NOT_AVAILABLE', 'The comanda can only be opened for an available mesa.', 409, { ruleId: 'mesaDisponivelParaAbrirComanda' });";
      const refused = await USECASE_SPEC.gate(ctx, unit, shipped, []);
      assert.ok(refused.some(problem => problem.includes('derived field `details.disponivel`')), refused.join('\n'));
    }
    if (unit.unitId === 'fecharComanda') {
      // "o subtotal da comanda … soma dos valores dos itens": the items reach the prompt through Comanda's relationship `itens`.
      assert.ok(/## Entity cited by a rule: domainEntity ItemComanda \([^)]*subtotalComandaCalculado/u.test(human) && human.includes('precoUnitario'), 'the items of the comanda are sent for the subtotal');
      assert.ok(/## Entity cited by a rule: repositoryPort ItemComandaRepository \(/u.test(human), 'with their port');
    }
    for (const ruleId of rulesToEnforce(unit.definition)) assert.ok(human.includes(`- ${ruleId}: `), `${unit.unitId} carries the l4 text of ${ruleId}`);
    const draft = await recipeDraft(ctx, unit);
    if (!('source' in draft)) { outcome[`usecases/${unit.unitId}`] = `model (${draft.refusal.split(':')[0]})`; continue; }
    if (unit.unitId === 'listComanda') {
      assert.ok(draft.source.includes('const start = (page - 1) * size;'), 'the list recipe pages from 1, as the platform');
      assert.ok(draft.source.includes('Object.keys(value as object).length === 0'), 'an empty object is not a filter');
    }
    // The transition recipe still writes a `ports` parameter: the model must drop it (every usecase is (input, ctx)).
    const all = [...await USECASE_SPEC.gate(ctx, unit, draft.source, []), ...await missingImports(ctx, draft.source)];
    // The transition recipe names itemComandaOperacaoSomenteComandaAberta on the item's own state and never reads the
    // comanda: the model must read it (the parent-rule gate holds it to that).
    const parentRule = all.filter(item => item.includes('and the file never reads it'));
    if (unit.unitId === 'cancelarItemComanda') assert.ok(parentRule.some(item => item.includes('itemComandaOperacaoSomenteComandaAberta')), 'the cancel recipe leaves the comanda unread');
    const problems = all
      .filter(item => !item.includes('takes exactly two parameters') && !item.includes('No `as unknown as`') && !parentRule.includes(item));
    assert.deepEqual(problems, [], `${unit.unitId}: the recipe draft passes the model gate (but the rules the model must apply over the recipe)`);
    const proved = await writeAndProve(ctx, unit, draft.source, await unitInputHash(ctx, unit));
    assert.equal(proved.status, 'done', proved.line);
    await record('usecases', unit.unitId);
  }
  assert.match(outcome['usecases/fecharComanda'], /^model \(RULE_NOT_EMITTED\)/u);
  assert.match(outcome['usecases/createComanda'], /^model \(UNIQUE_RULE_UNNAMED\)/u);

  // Request services: every page gets a prompt with its contract; the recipe draft of a page plays the answer.
  for (const unit of orderWithinLayer(layerUnits(selected, 'requests'))) {
    const human = await REQUEST_SPEC.context(ctx, unit);
    assert.ok(human.includes('(the source of truth)') && human.includes('Finalidade:'), `${unit.unitId} carries the contract JSDoc`);
    const draft = await recipeDraft(ctx, unit);
    if (!('source' in draft)) { outcome[`requests/${unit.unitId}`] = `model (${draft.refusal.split(':')[0]})`; continue; }
    const problems = await REQUEST_SPEC.gate(ctx, unit, draft.source, []);
    outcome[`requests/${unit.unitId}`] = problems.length ? `model (gate: ${problems.length} problem(s))` : 'recipe draft passes';
  }
  console.log(JSON.stringify(outcome, null, 2));
});

void test('the phase agents run in order: recipes write domain and persistence, then every usecase goes to a model worker', { skip: BENCH_SKIP }, async () => {
  const files = installStor();
  // As a Studio whose addOrUpdateFile hands back a copy: the index keeps an object with no content of ours.
  const stor = (mls as unknown as { stor: { addOrUpdateFile: (info: M12FileInfo) => Promise<FakeFile> } }).stor;
  stor.addOrUpdateFile = async (info: M12FileInfo) => {
    const key = keyOf(info);
    if (!files[key]) files[key] = fakeFile(info, '', 'new');
    return fakeFile(info, '', 'new');
  };
  seedTree(files, PROJECT, 1, MODULE, name => name.endsWith('.defs.ts')); // the defs only: a generated output on disk would be reused
  seedTree(files, PROJECT, 2, `${MODULE}/web/contracts`);
  seedTree(files, PROJECT, 4, MODULE);
  seedTree(files, PROJECT, 5, '');
  seedTree(files, 102034, 1, 'server');
  seedTree(files, 102034, 1, 'mdm');
  const request = { scope: MODULE, target: '', force: false };
  const steps = planSteps(PROJECT, request, [{ module: MODULE, layers: ['domain', 'persistence', 'usecases', 'requests', 'controllers', 'tests'], register: true }]);
  assert.deepEqual(steps.map(step => step.agentName).slice(0, 7), ['agentM12Domain', 'agentM12Persistence', 'agentM12SeedRows', 'agentM12Usecases', 'agentM12Requests', 'agentM12UsesFromCode', 'agentM12Controllers']);
  assert.equal(steps[2].planning?.planId, `seedRows25-${MODULE}`);
  assert.deepEqual(steps[2].planning?.dependsOn, [`persistence20-${MODULE}`]);
  const context = { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as unknown as mls.msg.ExecutionContext;
  const meta = { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta;
  const parent = { stepId: 1 } as mls.msg.AIAgentStep;
  const run = async (agent: { beforePromptStep?: unknown }, index: number) => {
    const step = { ...steps[index], stepId: 10 + index } as mls.msg.AIAgentStep;
    const hook = agent.beforePromptStep as (a: IAgentMeta, c: mls.msg.ExecutionContext, p: mls.msg.AIAgentStep, s: mls.msg.AIAgentStep, h: number, args?: string) => Promise<Array<Record<string, any>>>;
    return hook(meta, context, parent, step, index, step.prompt);
  };
  const statusOf = (intents: Array<Record<string, any>>) => intents.filter(item => item.type === 'update-status').map(item => item.status);
  const domain = await run(domainAgent(), 0);
  assert.deepEqual(statusOf(domain), ['completed'], JSON.stringify(domain));
  assert.ok(!String(domain[0].traceMsg).includes('failed'), domain[0].traceMsg);
  const persistence = await run(persistenceAgent(), 1);
  assert.deepEqual(statusOf(persistence), ['completed']);
  const entity = await readUnitStatus(PROJECT, MODULE, 'domain', 'comanda');
  assert.equal(entity?.status, 'done', 'a later phase reads the status an earlier phase wrote');
  assert.equal(entity?.code, 'COMPILE_UNAVAILABLE_L1');
  void controllersAgent;
  const seedRows = await run(seedRowsAgent(), 2);
  assert.deepEqual(statusOf(seedRows), ['completed'], 'a module whose l4 does not say the seed loads a table does not call the model');
  assert.equal(seedRows.some(item => item.type === 'add-step'), false);
  const usecases = await run(usecasesAgent(), 3);
  const workers = usecases.filter(item => item.type === 'add-step');
  const usecaseDefs = (await loadModuleUnits(PROJECT, MODULE, storEntries())).units.filter(unit => unit.layer === 'usecases').length;
  assert.ok(usecaseDefs > 0);
  assert.equal(workers.length, usecaseDefs, `every usecase is dispatched to the model: ${String(usecases.find(item => item.type === "update-status")?.traceMsg)}`);
  assert.ok(workers.every(item => item.step.agentName === 'agentM12UsecaseUnit'));
  assert.deepEqual(statusOf(usecases), ['in_progress']);
  assert.ok(runArgsJson({ project: PROJECT, module: MODULE, ...request }).includes(MODULE));
});

test('a rule text names the entities of the module by their l4 title', () => {
  const titles = [
    { entityId: 'Comanda', title: 'Comanda' },
    { entityId: 'ItemCardapio', title: 'Item do cardápio' },
    { entityId: 'ItemComanda', title: 'Item da comanda' },
    { entityId: 'Mesa', title: 'Mesa' },
  ];
  assert.deepEqual(citedEntities('O preço unitário do item da comanda deve corresponder ao preço vigente do item do cardápio no momento do lançamento.', titles).sort(), ['ItemCardapio', 'ItemComanda']);
  assert.deepEqual(citedEntities('Uma comanda só pode ser aberta para uma mesa disponível.', titles).sort(), ['Comanda', 'Mesa']);
  assert.deepEqual(citedEntities('Um item só pode ser lançado em uma comanda aberta.', titles), ['Comanda']);
  assert.deepEqual(citedEntities('As mesas livres', titles), ['Mesa'], 'a plural in s still names the entity');
  assert.deepEqual(citedEntities('Comandante', titles), [], 'a title is matched as whole words');
});

test('d1_306: a rule that cites a parent counts as about the parent only when it also names a state of that parent', () => {
  const comanda = 'export const x = {"title": "Comanda", "lifecycleStates": [{"state": "open"}, {"state": "closed"}], "record": {"fields": {"status": {"type": "enum", "values": [{"value": "open", "title": "Aberta"}, {"value": "closed", "title": "Fechada"}]}}}} as const;';
  const names = ontologyNames('Comanda', comanda);
  assert.deepEqual(names?.states?.sort(), ['Aberta', 'Fechada', 'closed', 'open']);
  assert.equal(citesState('Um item só pode ser lançado em uma comanda aberta.', names?.states), true, 'the title of the state, as the l4 writes it');
  assert.equal(citesState('The comanda is closed.', names?.states), true, 'the id of the state');
  assert.equal(citesState('Um item é lançado em uma comanda.', names?.states), false, 'the parent alone');
  assert.equal(citesState('Qualquer texto', undefined), false);
  assert.equal(ontologyNames('Mesa', 'export const x = {"title": "Mesa"} as const;')?.states?.length, 0, 'an entity without lifecycle has no state to check');
});

test('d1_306: the audit rule of the telegram (mls-102047@6df20c2b) names the bot and the conversation but no state of them', () => {
  const git = (file: string): string => {
    const shown = spawnSync('git', ['-C', path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), 'mls-102047'), 'show', `6df20c2b:${file}`], { maxBuffer: 16 * 1024 * 1024 });
    if (shown.status !== 0) throw new Error(shown.stderr?.toString() || file);
    return shown.stdout.toString();
  };
  const rules = JSON.parse(/=\s*(\{[\s\S]*\})\s*as const/u.exec(git('l4/telegram/rules.defs.ts'))![1]) as { rules: Record<string, string> };
  const text = rules.rules.auditEveryMessage;
  const entities = ['MessageAudit', 'TelegramBot', 'TelegramConversation'].map(id => ontologyNames(id, git(`l4/telegram/ontology/${id}.defs.ts`))!);
  const own = entities.find(entity => entity.entityId === 'MessageAudit')!;
  const parentsCited = citedEntities(text, ruleNames('MessageAudit', entities)).filter(cited => own.parents.includes(cited));
  assert.equal(parentsCited.length > 0, true, 'the rule does cite a parent (the old criterion marked it)');
  for (const parent of parentsCited) assert.equal(citesState(text, entities.find(entity => entity.entityId === parent)?.states), false, `${parent}: no state named`);
});

test('a rule names an entity through a relationship of the usecase entity (itens → ItemComanda)', () => {
  const comanda = ontologyNames('Comanda', 'export const x = {"title": "Comanda", "relationships": {"mesa": {"to": "Mesa", "title": "Mesa da comanda"}, "itens": {"to": "ItemComanda", "title": "Itens lançados"}}} as const;');
  assert.ok(comanda);
  const entities = [comanda, { entityId: 'ItemComanda', title: 'Item da comanda', relationships: [], derived: [], parents: [] }, { entityId: 'Mesa', title: 'Mesa', relationships: [], derived: [], parents: [] }];
  const text = 'O subtotal da comanda deve ser calculado pela soma dos valores dos itens não cancelados.';
  assert.deepEqual(citedEntities(text, ruleNames('Comanda', entities)).sort(), ['Comanda', 'ItemComanda']);
  assert.deepEqual(citedEntities(text, ruleNames('Mesa', entities)), ['Comanda'], 'a relationship counts only for the entity that has it');
});

test('a repository is typed only by a port of the module', () => {
  const ports = "import type { ComandaRepository } from '/_102047_/l1/comandaRestaurante/layer_2_application/ports/comandaRepository.js';\n";
  assert.deepEqual(repositoryProblems(`${ports}const r = resolveRepository<ComandaRepository>(ctx, 'ComandaRepository');`), []);
  const own = `${ports}interface ItemComandaRepository { list(f: Record<string, unknown>): Promise<unknown[]>; }\nconst r = resolveRepository<ItemComandaRepository>(ctx, 'ItemComandaRepository');`;
  const problems = repositoryProblems(own);
  assert.equal(problems.length, 2, problems.join('\n'));
  assert.ok(problems[0].includes('Do not declare the repository type `ItemComandaRepository`'));
  assert.ok(repositoryProblems("type RecordRepository = { list(): Promise<unknown[]> };").length === 1);
});

test('a write keeps the version it read: the repository adapter increments it', () => {
  assert.equal(versionProblems('const next: Comanda = { ...current, status: \'closed\', version: current.version + 1 };').length, 1);
  assert.equal(versionProblems('next.version += 1;').length, 1);
  assert.equal(versionProblems('const v = saved.version + 1;').length, 1);
  assert.deepEqual(versionProblems('const next: Comanda = { ...current, status: \'closed\', version: current.version };'), []);
  assert.deepEqual(versionProblems('const record = { id, version: 1, details };'), [], 'a create starts at 1');
  assert.deepEqual(versionProblems('if (current.version !== Number(input.version)) throw stale;'), []);
});

test('a usecase never reads a derived field from a record the repository returned (createComanda refused every mesa)', () => {
  const derived = ['details.disponivel', 'details.subtotal', 'details.valorTotal', 'disponivelSolto'];
  assert.equal(derivedReadProblems("const mesa = await mesaRepository.get(mesaId);\nif (mesa.details.disponivel !== true) throw new AppError('MESA_NOT_AVAILABLE', '', 409);", derived).length, 1);
  assert.equal(derivedReadProblems('const mesas = await mesaRepository.list({ id });\nconst mesa = mesas.find((m: Mesa) => m.id === id);\nif (mesa?.details?.disponivel) ok();', derived).length, 1, 'through find and optional chaining');
  assert.equal(derivedReadProblems('const rows = await comandaRepository.list({});\nconst kept = rows.filter((comanda) => Number(comanda.details.subtotal) > 0);', derived).length, 1, 'a callback over the stored rows');
  assert.equal(derivedReadProblems('const [mesa] = await mesaRepository.list({ id });\nreturn mesa.details.disponivel;', derived).length, 1, 'destructured');
  assert.equal(derivedReadProblems('const items = await itemRepository.list({ comandaId });\nfor (const item of items) total += Number(item.details.valorTotal);', derived).length, 1, 'for-of over the stored rows');
  // listItemComanda (06/10) was refused three times for these two lines; neither reads a stored record.
  const listItem = [
    'const details = input.details;',
    'const records = await repository.list(filter);',
    'const calculated = records.map((record): ItemComanda => { const valorTotal = calc(record.details.quantidade); return { ...record, details: { ...record.details, valorTotal } }; });',
    'const requestedValorTotal = details?.valorTotal;',
    'const filtered = calculated.filter((record) => record.details.valorTotal === String(requestedValorTotal));',
  ].join('\n');
  assert.deepEqual(derivedReadProblems(listItem, derived), [], 'a value the usecase calculated, and the caller filter, pass');
  assert.deepEqual(derivedReadProblems('const disponivel = open.length === 0; return { details: { disponivel } };', derived), [], 'calculating and returning it is fine');
  assert.deepEqual(derivedReadProblems('const wanted = input.details?.disponivel;', derived), [], "the caller's filter is not a stored record");
  assert.deepEqual(derivedReadProblems('const x = input.disponivelSolto;', derived), [], 'a bare name is not checked');
});

test('a list applies every filter its input declares (listItemComanda returned the items of every comanda)', () => {
  const head = [
    'export interface ListItemComandaInput extends Record<string, unknown> {',
    '  id?: string;',
    '  comandaId?: string;',
    '  itemCardapioId?: string;',
    '  status?: string;',
    '  details?: {',
    '    quantidade?: number;',
    '    valorTotal?: string;',
    '  };',
    '  page?: number;',
    '  pageSize?: number;',
    '}',
  ].join('\n');
  assert.deepEqual(inputMembers(head), ['id', 'comandaId', 'itemCardapioId', 'status', 'details', 'page', 'pageSize'], 'nested members are not top-level filters');
  // What shipped on 06/10: only id and details were read.
  const shipped = `${head}\nif (input.id !== undefined) filter.id = String(input.id);\nconst requested = input.details?.valorTotal;`;
  const problems = listFilterProblems(shipped);
  assert.equal(problems.length, 1);
  assert.ok(problems[0].includes('`comandaId`, `itemCardapioId`, `status`'), problems[0]);
  // listItemCardapio reads through an alias of the input; destructuring counts too.
  const alias = `${head}\nconst rawInput: Record<string, unknown> = input;\nconst a = rawInput.id; const b = rawInput.comandaId; const c = rawInput['itemCardapioId']; const d = rawInput.status; const e = rawInput.details;`;
  assert.deepEqual(listFilterProblems(alias), []);
  const destructured = `${head}\nconst { id, comandaId, itemCardapioId, status, details } = input;`;
  assert.deepEqual(listFilterProblems(destructured), []);
});

test('a rule about a parent record obliges reading it (an item was launched in a closed comanda)', async () => {
  const rules = [{ ruleId: 'itensSomenteEmComandaAberta', parents: [{ entityId: 'Comanda', port: 'ComandaRepository' }] }];
  // What shipped on 06/10: the ruleId on a "comanda and item are required" check; the comanda never read.
  const shipped = "if (!comandaId) throw new AppError('INVALID_VALUE', 'The comanda and menu item are required.', 400, { ruleId: 'itensSomenteEmComandaAberta' });";
  const problems = parentRuleProblems(shipped, rules);
  assert.equal(problems.length, 1);
  assert.ok(problems[0].includes('resolveRepository<ComandaRepository>'), problems[0]);
  const reads = "const comanda = await resolveRepository<ComandaRepository>(ctx, 'ComandaRepository').get(comandaId);\nif (comanda.status !== 'open') throw new AppError('RULE', 'closed', 409, { ruleId: 'itensSomenteEmComandaAberta' });";
  assert.deepEqual(parentRuleProblems(reads, rules), []);
  assert.deepEqual(parentRuleProblems('const x = 1;', rules), [], 'a file that does not name the rule is not concerned');

  // The request handed the rule to createItemComanda in a comment.
  const request = "import { createItemComanda } from '/_102047_/l1/comandaRestaurante/layer_2_application/usecases/createItemComanda.js';\n// createItemComanda enforces itensSomenteEmComandaAberta and precoUnitarioRegistradoNoLancamento.\nawait createItemComanda(input, ctx);";
  const without = await delegatedRuleProblems(request, ['itensSomenteEmComandaAberta'], async () => 'export async function createItemComanda() {}');
  assert.equal(without.length, 1);
  assert.ok(without[0].includes('handed to createItemComanda'), without[0]);
  const withIt = await delegatedRuleProblems(request, ['itensSomenteEmComandaAberta'], async () => "throw new AppError('X', '', 409, { ruleId: 'itensSomenteEmComandaAberta' });");
  assert.deepEqual(withIt, []);
  // d1_265: the def of the usecase decides whether it was given the rule. One that lists it is held to it (the case above); one that does not (a read, and a
  // rule of non-effect the route notes in a comment) is not.
  const note = "import { listAgentSimulation } from '/_102047_/l1/agents/layer_2_application/usecases/listAgentSimulation.js';\n// simulationSavesNothing: listAgentSimulation performs a simulation, not a write.\nawait listAgentSimulation(input, ctx);";
  assert.equal((await delegatedRuleProblems(note, ['simulationSavesNothing'], async () => 'export async function listAgentSimulation() {}')).length, 1, 'with no def to read the demand stays');
  assert.deepEqual(await delegatedRuleProblems(note, ['simulationSavesNothing'], async () => 'export async function listAgentSimulation() {}', async () => []), [], 'the def gave it no rule');
  assert.equal((await delegatedRuleProblems(note, ['simulationSavesNothing'], async () => 'export async function listAgentSimulation() {}', async () => ['simulationSavesNothing'])).length, 1, 'the def gave it this rule: held to it');
  assert.equal((await delegatedRuleProblems(request, ['itensSomenteEmComandaAberta'], async () => 'export async function createItemComanda() {}', async () => ['itensSomenteEmComandaAberta'])).length, 1);
  assert.deepEqual(await delegatedRuleProblems("// valorTotalItemComandaCalculado: quantidade x preço\nconst total = q * p;", ['valorTotalItemComandaCalculado'], async () => null), [], 'a comment on a calculation still names the rule');
});

test('node: is an import, not a local named node (the MDM recipe writes `let node: unknown`)', () => {
  assert.equal(usesNodeBuiltin("import { readFileSync } from 'node:fs';"), true);
  assert.equal(usesNodeBuiltin("const fs = await import('node:fs');"), true);
  assert.equal(usesNodeBuiltin("const fs = require('node:fs');"), true);
  assert.equal(usesNodeBuiltin('let node: unknown = source;\nfor (const part of path) node = (node as Record<string, unknown>)[part];'), false);
  assert.equal(usesNodeBuiltin("import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';"), false);
});

test('an MDM usecase is told the engine is flat today (agendaClinica read details.identification and failed)', () => {
  const ontology = readFileSync(path.join(ROOT, 'mls-102034', 'l4', 'ontology', 'mdm.defs.ts'), 'utf8');
  const facade = readFileSync(path.join(ROOT, 'mls-102034', 'l1', 'mdm', 'layer_3_usecases', 'mdmFacade.ts'), 'utf8');
  const text = mdmContextSection('agendaClinica', ontology, facade);
  assert.ok(text.includes('`details.name`') && text.includes('FLAT today'), 'the flat mapping is stated');
  assert.ok(text.includes('knownDivergences.grouped-document: The branches of this file are the target.'), 'with the platform divergence, verbatim');
  assert.ok(text.includes('NO `version`') && text.includes('"contains" search'), 'the list rows and the name search');
  for (const type of ['export interface MdmEntityReadResult', 'export interface MdmEntityUpdateInput', 'export interface MdmListByTypeInput', 'export type MdmListByTypeItem', 'export interface MdmListByTypeResult']) assert.ok(text.includes(type), type);
  assert.ok(text.includes('`details.agendaClinica`'), 'the module branch is named after the module');
  assert.ok(text.includes('`null` is the same as absent') && text.includes('never throw because a field is `null`'), 'null from the engine is absent');
  const withRules = mdmContextSection('agendaClinica', ontology, facade, ['rule-person-privacy-consent-required-br-eu']);
  assert.ok(withRules.includes('the MDM engine applies them') && withRules.includes('forced to Inactive'), 'a platform rule is the engine\'s, with its text');
  assert.ok(!text.includes('Platform rules this definition lists'), 'no rule section when the definition lists none');
  const unit = (dependencies: string[], sequence: unknown[]) => ({ definition: { dependencies, data: { sequence } } }) as unknown as Parameters<typeof usesMdm>[0];
  assert.equal(usesMdm(unit(['_102034_/l4/ontology/mdm.defs.ts'], [])), true);
  assert.equal(usesMdm(unit([], [{ kind: 'mdm', call: 'get' }])), true);
  assert.equal(usesMdm(unit(['_102047_/l1/comandaRestaurante/layer_3_domain/entities/comanda.defs.ts'], [{ kind: 'port', call: 'get' }])), false);
});

test('a named MDM type uses the platform interface and the platform functions read from the files', () => {
  const ontology = readFileSync(path.join(ROOT, 'mls-102034', 'l4', 'ontology', 'mdm.defs.ts'), 'utf8');
  const facade = readFileSync(path.join(ROOT, 'mls-102034', 'l1', 'mdm', 'layer_3_usecases', 'mdmFacade.ts'), 'utf8');
  const moduleSource = readFileSync(path.join(ROOT, 'mls-102034', 'l1', 'mdm', 'module.ts'), 'utf8');
  const text = mdmContextSection('onboarding', ontology, facade, [], moduleSource);
  assert.ok(text.includes('never rebuilt from other fields or reimplemented'), 'the platform API rule is generic');
  assert.ok(text.includes('built in its exported shape; server-owned fields come from the server'), 'a platform record follows the export');
  assert.ok(text.includes('export interface PrivacyConsentValue'), 'the named type interface comes from the module file');
  assert.ok(text.includes('consentedAt: string'), 'required members come from that export');
  assert.ok(text.includes('getLoginEmail(mdmId: string)'), 'a facade method comes from the facade file');
  assert.ok(text.includes('listUsers(input?: MdmListUsersInput)'), 'a facade method comes from the facade file');
  assert.ok(!text.includes("channel `web`") && !text.includes("channel `'web'`"), 'no platform field value written by hand');
  const fixture = 'export const mdm = { fields: { name: { type: "string" } } } as const;';
  const without = mdmContextSection('onboarding', fixture, null, [], moduleSource);
  assert.ok(!without.includes('PrivacyConsent'), 'no named of, no platform type from the module');
  assert.ok(!without.includes('isValidPrivacyConsent'), 'no function name written by hand');
});

test('a request contract that names an MDM entity a usecase owns still gets the platform MDM APIs', () => {
  const ontology = readFileSync(path.join(ROOT, 'mls-102034', 'l4', 'ontology', 'mdm.defs.ts'), 'utf8');
  const unit = (artifactType: string, data: Record<string, unknown>): M12Unit => ({ definition: { artifactType, artifactId: String(data.entityId ?? data.usecaseId ?? artifactType), data, dependencies: [] } } as unknown as M12Unit);
  const owned = [
    unit('domainEntity', { entityId: 'Member', storageTarget: 'mdm' }),
    unit('usecase', { usecaseId: 'updateMember', entityId: 'Member' }),
  ];
  const cited = 'export interface MyAccessContracts { save(input: { member: { name: string } }): { member: { name: string } } }';
  const facadeSource = readFileSync(path.join(ROOT, 'mls-102034', 'l1', 'mdm', 'layer_3_usecases', 'mdmFacade.ts'), 'utf8');
  const moduleSource = readFileSync(path.join(ROOT, 'mls-102034', 'l1', 'mdm', 'module.ts'), 'utf8');
  const text = mdmPlatformSectionForRequest(cited, owned, ontology, facadeSource, moduleSource);
  assert.ok(text.includes('## The platform APIs for MDM data (source: the platform MDM facade)'), text.slice(0, 120));
  assert.ok(text.includes('never rebuilt from other fields or reimplemented'), text.slice(0, 200));
  // d1_91 s2d: the request path gets the platform functions too; they come from the facade files, not from the generator.
  assert.ok(text.includes('isPersonAccessComplete'), 'the request gets the platform predicates from the module file');
  assert.ok(text.includes('listUsers'), 'the request gets the facade methods from the facade file');
  const bare = mdmPlatformSectionForRequest(cited, owned, ontology);
  assert.ok(!bare.includes('isPersonAccessComplete'), 'without the files, no function name is written by hand');
  assert.equal(mdmPlatformSectionForRequest('export interface PageContracts { save(input: { title: string }): { title: string } }', owned, ontology), '', 'a contract that names no MDM entity gets no section');
  const unowned = [unit('domainEntity', { entityId: 'Member', storageTarget: 'mdm' })];
  assert.equal(mdmPlatformSectionForRequest(cited, unowned, ontology), '', 'an entity with no usecase stays on the MDM section, which already carries these lines');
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

test('a request never casts the contract input onto a usecase input', () => {
  const head = '/// <mls fileReference="_102047_/l1/agendaClinica/layer_2_application/requests/profissionais.ts" enhancement="_blank"/>';
  const code = `${head}\nexport const requests = { 'agendaClinica.profissionais.createProfessional': async function (input, ctx) { return { professional: await createProfissional(input as Parameters<typeof createProfissional>[0], ctx) }; } };`;
  const problems = requestGate(code, { header: head, routes: [], project: 102047, moduleName: 'agendaClinica', pageId: 'profissionais' });
  assert.ok(problems.some(problem => problem.includes('No `as Parameters<typeof <usecase>>[0]`')), problems.join('\n'));
});

test('a request reads its contract input through the contract type (registrarAtendimento read the wrong path)', () => {
  assert.equal(requestsTypeOf('PContracts'), "{ [K in keyof PContracts]: (input: PContracts[K]['input'], ctx: RequestContext) => Promise<PContracts[K]['output']> }");
  // What shipped on 07/10: the note is details.details.attendanceNote in the contract.
  const shipped = "const rawDetails = input.details;\nconst noteValue = (rawDetails as Record<string, unknown>).attendanceNote;";
  assert.ok(untypedInputProblems(shipped).some(problem => problem.includes('Do not cast the input')), 'a cast of a value taken from the input');
  assert.ok(untypedInputProblems('const d = input.details as Record<string, unknown>;').length === 1, 'a cast of the input');
  assert.ok(untypedInputProblems('async function locate(input: Record<string, unknown>, ctx: RequestContext) {}').length === 1, 'a helper typed Record');
  assert.deepEqual(untypedInputProblems("const note = input.details.details.attendanceNote;\nconst out = result as Record<string, unknown>;"), [], 'a typed read, and a cast of something else, pass');
});

test('a transition writes the state it leads to (confirmarConsulta kept scheduled)', () => {
  const ontology = 'export const consulta = ' + JSON.stringify({ entityId: 'Consulta', transitions: [{ transitionId: 'confirmarConsulta', from: ['scheduled'], to: 'confirmed' }, { transitionId: 'registrarFalta', from: ['scheduled', 'confirmed'], to: 'noShow' }] }) + ' as const;';
  const target = transitionTarget(ontology, 'confirmarConsulta');
  assert.deepEqual(target, { transitionId: 'confirmarConsulta', to: 'confirmed' });
  assert.equal(transitionTarget(ontology, 'nao-existe'), undefined);
  // What shipped on 07/10: the read record went to transition() unchanged.
  const shipped = "if (current.status !== 'scheduled') throw x;\nconst transitioned = await consultaRepository.transition(current, 'confirmarConsulta');";
  assert.equal(transitionTargetProblems(shipped, target).length, 1);
  assert.deepEqual(transitionTargetProblems("const next = { ...current, status: 'confirmed' as const };\nawait repo.transition(next, 'confirmarConsulta');", target), []);
  assert.deepEqual(transitionTargetProblems(shipped, undefined), [], 'not a transition');
});

test('a usecase reads only the input it declares (createComanda required an undeclared number)', () => {
  const head = 'export interface CreateComandaInput extends Record<string, unknown> {\n  mesaId: string;\n}';
  const shipped = `${head}\nconst mesaId = String(input.mesaId);\nconst number = Number(input.number);`;
  const problems = undeclaredInputProblems(shipped);
  assert.equal(problems.length, 1);
  assert.ok(problems[0].includes('`input.number`') && problems[0].includes('highest number plus one'), problems[0]);
  assert.deepEqual(undeclaredInputProblems(`${head}\nconst raw: Record<string, unknown> = input;\nconst m = raw.mesaId;`), [], 'an alias reading a declared member');
  assert.equal(undeclaredInputProblems(`${head}\nconst raw = input;\nconst n = raw['number'];`).length, 1, 'an alias reading an undeclared member');
  assert.deepEqual(undeclaredInputProblems('const n = input.number;'), [], 'no Input interface, nothing to compare');
});

test('an MDM link is read under its compact key, on each side (a manager never saw his team)', () => {
  const mdm = readFileSync(path.join(ROOT, 'mls-102034', 'l4', 'ontology', 'mdm.defs.ts'), 'utf8');
  const onto = (entityId: string, relationships: Record<string, unknown>) => ({ entityId, source: 'export const x = ' + JSON.stringify({ entityId, relationships }) + ' as const;' });
  const links = mdmLinks([
    onto('Colaborador', { gestorResponsavel: { to: 'GestorEquipe', via: 'ReportsTo', cardinality: 'N:1' } }),
    onto('GestorEquipe', { colaboradores: { to: 'Colaborador', via: 'ReportsTo', cardinality: '1:N', direction: 'to' }, despesasDaEquipe: { to: 'Despesa', via: 'Despesa', mode: 'throughTable' } }),
  ], mdm);
  assert.deepEqual(links, [{ type: 'ReportsTo', from: { entityId: 'Colaborador', key: 'reportManagers' }, to: { entityId: 'GestorEquipe', key: 'reports' } }], 'one link, both sides, a module table via is not an MDM link');
  const text = mdmLinksSection(links);
  assert.ok(text.includes('On a Colaborador: `relationshipRefs.reportManagers` = ids of its GestorEquipe') && text.includes('On a GestorEquipe: `relationshipRefs.reports`'), text);
  assert.equal(mdmLinksSection([]), '', 'no MDM link, no section');
});

test('a repository is never typed inline nor named outside the ports of the module (ColaboradorRepository)', () => {
  const shipped = "const colaboradorRepository = resolveRepository<{ get(id: string): Promise<Colaborador> }>(ctx, 'ColaboradorRepository');";
  const problems = repositoryProblems(shipped, ['DespesaRepository']);
  assert.ok(problems.some(p => p.includes('Do not type a repository inline')), problems.join('\n'));
  assert.ok(problems.some(p => p.includes("ColaboradorRepository is not a repository port of this module (its ports: DespesaRepository)")), problems.join('\n'));
  const ok = "import type { DespesaRepository } from '/_102047_/l1/reembolsoDespesas/layer_2_application/ports/despesaRepository.js';\nconst r = resolveRepository<DespesaRepository>(ctx, 'DespesaRepository');";
  assert.deepEqual(repositoryProblems(ok, ['DespesaRepository']), []);
});

test('an MDM entity no usecase owns is written by the request, the own anchor being the session actor (inscricaoEvento had no way to the participant)', () => {
  const unit = (artifactType: string, data: Record<string, unknown>): M12Unit => ({ definition: { artifactType, artifactId: String(data.entityId ?? data.usecaseId ?? artifactType), data, dependencies: [] } } as unknown as M12Unit);
  const units = [
    unit('domainEntity', { entityId: 'Participante', storageTarget: 'mdm' }),
    unit('domainEntity', { entityId: 'Colaborador', storageTarget: 'mdm' }),
    unit('domainEntity', { entityId: 'Inscricao', storageTarget: 'moduleDatabase' }),
    unit('usecase', { usecaseId: 'getColaborador', entityId: 'Colaborador' }),
    unit('usecase', { usecaseId: 'createInscricao', entityId: 'Inscricao' }),
    unit('accessScope', { grants: [{ grantId: 'publicoMinhasInscricoes', scopeMode: 'own', anchorEntity: 'Participante', path: [{ entityId: 'Inscricao', steps: [{ from: 'Inscricao', to: 'Participante', field: 'Inscricao.participanteId' }], pending: '' }] }] }),
  ];
  const unowned = unownedMdmEntities(units);
  assert.deepEqual(unowned, [{ entityId: 'Participante', key: 'participante', anchor: { grantIds: ['publicoMinhasInscricoes'], recordField: 'participanteId' } }], 'a usecase owns Colaborador; a table entity is not MDM');
  const text = unownedMdmSection('inscricaoEvento', unowned);
  // d1_396 s3: the id of the login is `person.mdmId` (the test froze `actorId`, which is the sign-in service id when the login is not in the MDM).
  assert.ok(text.includes('`ctx.sessionContext.person.mdmId`') && text.includes('into `participanteId`') && text.includes("attachRole(mdmId, 'inscricaoEvento.Participante')"), text);
  const routes = [
    { route: 'inscricaoEvento.eventos_abertos.inscreverEmEvento', kind: 'cmd' as const, inputFields: ['eventoId', 'participante'], actors: ['publico'], rules: [] },
    { route: 'inscricaoEvento.eventos_abertos.obterEventoPublico', kind: 'qry' as const, inputFields: ['eventoId'], actors: ['publico'], rules: [] },
  ];
  const inputs = mdmInputRoutes(routes, unowned);
  assert.deepEqual(inputs.map(item => item.route), ['inscricaoEvento.eventos_abertos.inscreverEmEvento']);
  assert.equal(mdmInputProblems('await createInscricao({ eventoId, participanteId: ctx.sessionContext.actorId }, bound);', inputs).length, 1, 'the participant was dropped');
  assert.deepEqual(mdmInputProblems('await bound.mdm.entity.update({ mdmId, expectedVersion: found.version, patch });', inputs), []);
  assert.equal(unownedMdmSection('m', []), '', 'no unowned MDM entity, no section');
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

test('a workflowProcess is a model unit between the usecases and the request services (§11)', () => {
  const steps = planSteps(102047, { project: 102047, module: '', scope: 'tarefas', target: '', force: false } as never, [{ module: 'tarefas', layers: ['usecases', 'workflows', 'requests'], register: false }]);
  const titles = steps.map(step => step.stepTitle);
  const at = (text: string) => titles.findIndex(title => title.startsWith(text));
  assert.ok(at('Materialize usecases') < at('Materialize the workflow service') && at('Materialize the workflow service') < at('Materialize request services'), titles.join(' | '));
});

test('the workflow service: its facts, its l4 process, the usecase of each operation and the gate of its answer (§11)', async () => {
  const unit = (artifactType: string, unitId: string, data: Record<string, unknown>): M12Unit => ({ unitId, definition: { artifactType, artifactId: unitId, data, dependencies: [] }, declared: { data } } as unknown as M12Unit);
  const avisos = unit('workflowProcess', 'avisoDiario', { processId: 'avisoDiario', trigger: { kind: 'scheduled', schedule: 'Todo dia às 8h' }, functions: ['gerarAvisosDiarios'], operations: [{ operation: 'AvisoVencimento.create', steps: ['task:gerarAvisos'] }], occurrence: { entityId: 'AvisoVencimento' } });
  const ciclo = unit('workflowProcess', 'cicloTarefa', { processId: 'cicloTarefa', trigger: { kind: 'manual', actorRef: 'membroEquipe' }, functions: ['abrirOcorrenciaTarefa', 'avancarEtapaTarefa'], operations: [{ operation: 'Tarefa.aceitar', steps: ['journey:revisarTarefa/aceitarTarefa'] }, { operation: 'Tarefa.create', steps: ['journey:criarTarefa/preencherTarefa'] }] });
  const units = [avisos, ciclo,
    unit('usecase', 'aceitar', { entityId: 'Tarefa', operation: 'transition', transitionRef: 'aceitar' }),
    unit('usecase', 'createTarefa', { entityId: 'Tarefa', operation: 'create' }),
    unit('usecase', 'listTarefa', { entityId: 'Tarefa', operation: 'list' })];
  const facts = workflowFacts(avisos);
  assert.deepEqual([facts.trigger.kind, facts.occurrence, facts.functions.join()], ['scheduled', 'AvisoVencimento', 'gerarAvisosDiarios']);
  assert.equal(operationUsecase(units, 'Tarefa.aceitar')?.unitId, 'aceitar', 'a transition is reached by its transitionRef');
  const l4Both = 'export const workflows = ' + JSON.stringify({ processes: [{ processId: 'comMdm', functions: [] }, { processId: 'semMdm', functions: [] }] }) + ' as const;';
  const asUnit = (artifactType: string, unitId: string, data: Record<string, unknown>): M12Unit => ({ unitId, definition: { artifactType, artifactId: unitId, data, dependencies: [] }, declared: { data } } as unknown as M12Unit);
  const comMdm = asUnit('workflowProcess', 'comMdm', { processId: 'comMdm', trigger: { kind: 'event', event: 'pedido' }, functions: ['liberar'], operations: [{ operation: 'Pessoa.get', steps: ['a'] }] });
  const semMdm = asUnit('workflowProcess', 'semMdm', { processId: 'semMdm', trigger: { kind: 'event', event: 'pedido' }, functions: ['listar'], operations: [{ operation: 'Pessoa.list', steps: ['b'] }] });
  const getPessoa = asUnit('usecase', 'getPessoa', { entityId: 'Pessoa', operation: 'get', mdm: { store: 'platform' }, sequence: [] });
  const listPessoa = asUnit('usecase', 'listPessoa', { entityId: 'Pessoa', operation: 'list', sequence: [] });
  const read = async (ref: string) => ref.endsWith('/l4/inicio/workflows.defs.ts') ? l4Both : null;
  const withMdm = await loadWorkflowContext({ run: { project: 102047, module: 'inicio' }, units: [comMdm, getPessoa], read } as never, comMdm);
  const without = await loadWorkflowContext({ run: { project: 102047, module: 'inicio' }, units: [semMdm, listPessoa], read } as never, semMdm);
  assert.match(withMdm.human, /## The platform MDM \(source: how the engine stores and returns this entity today\)/);
  assert.match(withMdm.human, /ctx\.mdm\.entity\.get\(\{ mdmId \}\)/);
  assert.equal(without.human.includes('The platform MDM'), false);
  assert.match(withMdm.human, /occurrenceRecordId\(ctx, 'comMdm'\)/);
  assert.match(withMdm.human, /createOccurrenceContext/);
  assert.match(withMdm.human, /first `newId`/);
  assert.equal(withMdm.human.includes('taskOccurrence'), false);
  assert.equal(withMdm.human.includes('TRANSITIONS'), false);
  const workflowPrompt = readFileSync(path.join(HERE, 'steps/workflows45/prompt.md'), 'utf8');
  assert.equal(workflowPrompt.includes('taskOccurrence'), false);
  assert.equal(workflowPrompt.includes('TRANSITIONS'), false);
  assert.match(workflowPrompt, /engine\.open/);
  assert.match(workflowPrompt, /engine\.advance/);
  assert.match(workflowPrompt, /requestMeta\.requestId/);
  assert.match(workflowPrompt, /<recordId>:<to>/);
  assert.match(workflowPrompt, /<taskId>:<step>:<wake\.seq>/);
  assert.match(workflowPrompt, /expectedRevision/);
  assert.match(workflowPrompt, /kind: 'routine'/);
  assert.equal(workflowPrompt.includes('concluirAviso'), false);
  assert.match(workflowPrompt, /success transition and `to: 'end'/);
  assert.match(workflowPrompt, /falharAviso/);
  assert.match(workflowPrompt, /ctx\.clock/);
  assert.match(workflowPrompt, /WORKFLOW_CM_BUSY/);
  assert.match(workflowPrompt, /WORKFLOW_IDENTITY_UNLINKED/);
  assert.match(workflowPrompt, /for that\s+recipient only/);
  assert.match(workflowPrompt, /NOTICE_DELIVERY_NOT_CONFIRMED/);
  assert.match(workflowPrompt, /Never invent an interval/);
  assert.equal(workflowPrompt.includes('Before the block on a previous day'), false);
  assert.equal(workflowPrompt.includes('engine.advance(ctx, table,'), false);
  assert.equal(workflowPrompt.includes("'1'"), false);
  const l4 = 'export const workflows = ' + JSON.stringify({ processes: [{ processId: 'avisoDiario', functions: [{ functionId: 'gerarAvisosDiarios', description: 'Gera um aviso por responsável e dia.' }] }] }) + ' as const;';
  const tarefasRead = async (ref: string) => ref.endsWith('/l4/tarefas/workflows.defs.ts') ? l4 : null;
  const tarefasCtx = await loadWorkflowContext({ run: { project: 102047, module: 'tarefas' }, units: [avisos], read: tarefasRead } as never, avisos);
  const rules = engineUseRules('tarefas', 'avisoDiario', 'scheduled');
  assert.match(tarefasCtx.human, /How every process function uses the engine/);
  assert.ok(tarefasCtx.human.includes(rules), 'the tarefas context carries the engine-use rules');
  assert.match(tarefasCtx.human, /for that recipient only/);
  assert.match(tarefasCtx.human, /A `wait` step requests a wake only when the L4/);
  assert.equal(tarefasCtx.human.includes('Before the block on a previous day'), false);
  assert.equal(operationUsecase(units, 'AvisoVencimento.concluirAviso'), undefined, 'a system transition has no usecase');
  assert.ok(l4Process(l4, 'avisoDiario').includes('Gera um aviso por responsável'));
  assert.equal(l4Process(l4, 'outro'), '');

  const header = '/// <mls fileReference="_102047_/l1/tarefas/layer_2_application/workflows/avisoDiario.ts" enhancement="_blank"/>';
  const empty = workflowGate(`${header}\nexport async function gerarAvisosDiarios(input: unknown, ctx: unknown) {}`, { header, facts, project: 102047, moduleName: 'tarefas', ports: [] });
  assert.ok(empty.some(problem => problem.includes('onTick')) && empty.some(problem => problem.includes('workflow/engine.js')), empty.join('\n'));
  const good = [header,
    "import { evaluateSchedule } from '/_102034_/l1/server/layer_2_application/schedule/evaluateSchedule.js';",
    "import { workflowEngine } from '/_102047_/l1/tarefas/layer_1_external/adapters/workflow/engine.js';",
    'export async function gerarAvisosDiarios(input: unknown, ctx: unknown) { void workflowEngine; }',
    "export async function onTick(ctx: unknown, now: Date) { if (evaluateSchedule('Todo dia às 8h', now, null)) await gerarAvisosDiarios({}, ctx); }"].join('\n');
  assert.deepEqual(workflowGate(good, { header, facts, project: 102047, moduleName: 'tarefas', ports: [] }), []);

  const routes = workflowRoutes(units, { requests: [{ route: 'tarefas.minhas_tarefas.aceitarEntrega', uses: ['aceitar'] }, { route: 'tarefas.minhas_tarefas.minhasTarefas', uses: ['listTarefa'] }] }, 102047, 'tarefas');
  assert.deepEqual(routes.map(item => `${item.route}:${item.processId}:${item.operation}`), ['tarefas.minhas_tarefas.aceitarEntrega:cicloTarefa:Tarefa.aceitar'], 'a list outside the process does not go through it');
  // d1_264: a process the system starts reaches an operation by its own `task:` steps only: the route of a page that uses the usecase is not in it.
  // The process a person starts, or one with a journey step on the operation, stays.
  const rotina = unit('workflowProcess', 'rotina', { processId: 'rotina', trigger: { kind: 'event', event: 'catalogo' }, functions: ['refazer'], operations: [{ operation: 'Tarefa.aceitar', steps: ['task:escolherNovas'] }] });
  const mista = unit('workflowProcess', 'mista', { processId: 'mista', trigger: { kind: 'event', event: 'catalogo' }, functions: ['refazer'], operations: [{ operation: 'Tarefa.aceitar', steps: ['task:escolherNovas', 'journey:revisarTarefa/aceitarTarefa'] }] });
  const request = { requests: [{ route: 'tarefas.minhas_tarefas.aceitarEntrega', uses: ['aceitar'] }] };
  assert.deepEqual(workflowRoutes([rotina, units[2]], request, 102047, 'tarefas'), [], 'an event process with a task step only is not reached by a route');
  assert.deepEqual(workflowRoutes([mista, units[2]], request, 102047, 'tarefas').map(item => item.processId), ['mista'], 'a journey step on the operation keeps it');
  assert.equal(workflowRouteProblems("import { aceitar } from '/_102047_/l1/tarefas/layer_2_application/usecases/aceitar.js';", routes).length, 1);
  assert.deepEqual(workflowRouteProblems("import { avancarEtapaTarefa } from '/_102047_/l1/tarefas/layer_2_application/workflows/cicloTarefa.js';", routes), []);
});

test('the onboarding module sees the platform access-request signature; another module does not', async () => {
  const registration = readFileSync(path.join(ROOT, 'mls-102034', 'l1', 'mdm', 'registration.ts'), 'utf8');
  const l5 = JSON.stringify({ onboarding: { moduleId: 'inicio' } });
  assert.equal(onboardingModuleId(l5), 'inicio');
  const inicio = registrationAccessSection('inicio', l5, registration);
  const tarefas = registrationAccessSection('tarefas', l5, registration);
  assert.match(inicio, /export async function readAccessRequestState/u);
  assert.match(inicio, /export async function listPendingAccessRequests/u);
  assert.match(inicio, /person: \{ mdmId: string \}/u);
  assert.match(inicio, /requestId/u);
  assert.match(inicio, /person\.mdmId/u);
  assert.match(inicio, /POST \/session\/registration\/resolve/u);
  assert.equal(tarefas, '');
  assert.equal(registrationAccessSection('inicio', '{}', registration), '');

  const asUnit = (processId: string): M12Unit => ({ unitId: processId, definition: { artifactType: 'workflowProcess', artifactId: processId, data: { processId, trigger: { kind: 'event', event: 'pedido' }, functions: ['ler'], operations: [] }, dependencies: [] }, declared: { data: { processId, trigger: { kind: 'event', event: 'pedido' }, functions: ['ler'], operations: [] } } } as unknown as M12Unit);
  const l4 = 'export const workflows = ' + JSON.stringify({ processes: [{ processId: 'liberacao', functions: [] }] }) + ' as const;';
  const read = async (ref: string) => {
    if (ref === '_102047_/l5/config.json') return l5;
    if (ref === REGISTRATION_REF) return registration;
    if (ref.endsWith('/workflows.defs.ts')) return l4;
    return null;
  };
  const unit = asUnit('liberacao');
  const onboarding = await loadWorkflowContext({ run: { project: 102047, module: 'inicio' }, units: [unit], read } as never, unit);
  const other = await loadWorkflowContext({ run: { project: 102047, module: 'tarefas' }, units: [unit], read } as never, unit);
  assert.match(onboarding.human, /export async function readAccessRequestState/u);
  assert.equal(other.human.includes('readAccessRequestState'), false);
  assert.equal(other.human.includes('registration.js'), false);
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

test('transitionTo is a literal map: a known key typechecks and an unknown key does not', () => {
  const source = workflowEngineSource(102047, 'compras', [], { enviar: 'enviada', autorizar: 'autorizada' });
  assert.match(source, /enviar: "enviada"/u);
  assert.match(source, /\} as const satisfies Readonly<Record<string, string>>;/u);
  const literal = workflowEngineShown(source).match(/export const transitionTo = \{[\s\S]*?satisfies Readonly<Record<string, string>>;/u)?.[0] ?? '';
  assert.match(literal, /autorizar: "autorizada"/u);
  assert.equal(probeErrors(`${literal}\nconst ok: string = transitionTo.enviar;\n`).length, 0);
  assert.ok(probeErrors(`${literal}\nconst bad: string = transitionTo['X.enviar'];\n`).length > 0);
  const keyType = source.match(/export type TransitionKey = keyof typeof transitionTo;/u)?.[0] ?? '';
  const lookup = source.match(/export function destinationOf\(operation: TransitionKey\): string \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.ok(keyType && lookup, 'the engine exports TransitionKey and destinationOf');
  const typed = `${literal}\n${keyType}\n${lookup}\n`;
  assert.equal(probeErrors(`${typed}const ok: string = destinationOf('enviar');\n`).length, 0);
  assert.ok(probeErrors(`${typed}const bad: string = destinationOf('X.enviar');\n`).length > 0);
  const byString = probeErrors(`${typed}function helper(operation: string): string { return transitionTo[operation]; }\n`);
  assert.ok(byString.some(item => item.code === 7053), 'an index by string is TS7053');
  const byTemplate = probeErrors(`${typed}function helper(name: string): string { return transitionTo[\`X.\${name}\`]; }\n`);
  assert.ok(byTemplate.some(item => item.code === 7053), 'an index by template is TS7053');
  const bare = workflowEngineSource(102047, 'semProcesso', [], {});
  assert.match(bare, /export const transitionTo = \{\n\} as const satisfies Readonly<Record<string, string>>;/u);
  const previous = bare.replace(
    'export const transitionTo = {\n} as const satisfies Readonly<Record<string, string>>;',
    'export const transitionTo: Readonly<Record<string, string>> = {\n};',
  );
  assert.equal(previous.replace(/export const transitionTo:[\s\S]*?\};/u, ''), bare.replace(/export const transitionTo =[\s\S]*?;/u, ''));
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

test('a workflow transition writes the state it leads to on the record (the daily notice stayed pending)', () => {
  const targets = new Map([['concluirAviso', 'completed'], ['falharAviso', 'failed']]);
  const shipped = "const concluido = { ...aviso, details: { ...aviso.details, finalizadoEm } };\nawait repository.transition(concluido, 'concluirAviso');\nreturn 'completed';";
  const problems = workflowTransitionProblems(shipped, targets);
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.ok(problems[0].includes("leads to 'completed'"), 'a bare return of the state is not a write');
  assert.deepEqual(workflowTransitionProblems("const concluido = { ...aviso, status: 'completed' };\nawait repository.transition(concluido, 'concluirAviso');", targets), []);
  assert.deepEqual(workflowTransitionProblems("await repository.transition(x, 'outra');", targets), [], 'a transition the module does not declare is not judged here');
  // The object built inside the call (the second generation of the daily notice): the call is read by its brackets.
  const inline = "await repo.transition(\n  { ...aviso, details: { ...aviso.details, finalizadoEm: ctx.clock.nowIso() } },\n  'concluirAviso',\n);";
  assert.equal(workflowTransitionProblems(inline, targets).length, 1, 'an inline record with no state');
  assert.deepEqual(workflowTransitionProblems("await repo.transition({ ...aviso, status: 'completed', details: { motivo: 'a, b (c)' } }, 'concluirAviso');", targets), []);
  assert.equal(workflowTransitionProblems("const outro = { status: 'completed' };\nawait repo.transition({ ...aviso }, 'concluirAviso');", targets).length, 1, 'the state written elsewhere does not count for an inline record');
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

test('reference seed rows come from the l4, are checked, and are emitted beside def rows', async () => {
  const fixture = path.join(HERE, 'steps', 'seedRows25', 'fixture');
  const countrySource = readFileSync(path.join(fixture, 'Country.defs.ts'), 'utf8');
  const privacySource = readFileSync(path.join(fixture, 'PrivacyText.defs.ts'), 'utf8');
  const seedPrompt = readFileSync(path.join(HERE, 'steps', 'seedRows25', 'prompt.md'), 'utf8');
  assert.ok(seedPrompt.includes('A long text the l4 does not give is a placeholder, clearly marked as one.'), 'the generic placeholder rule');
  assert.equal(/privacy/i.test(seedPrompt), false, 'no entity-named rule in the seed prompt');
  assert.match(seedPrompt, /Return every row the l4 description implies, never a sample: when it names a standard list \(for example the ISO 3166-1 countries\), return all of its entries\./);
  const country = referenceSeedUnit({ scenarioId: 'maintainCountries', tableId: 'country', ontologySource: countrySource, states: ['active'], stateField: 'status' });
  const privacy = referenceSeedUnit({ scenarioId: 'completeMyAccess', tableId: 'privacyText', ontologySource: privacySource, states: [], stateField: '' });
  assert.ok(country && privacy);
  assert.match(seedRowsHuman(country), /What the table brings in every database: Every ISO 3166-1 country/);
  assert.match(seedRowsHuman(privacy), /What the table brings in every database: The organization's privacy texts/);
  const withoutScenario = referenceSeedUnit({
    scenarioId: 'initial',
    tableId: 'zone',
    ontologySource: 'export const zone = { "entityId": "Zone", "kind": "entity", "description": "A zone.", "initialData": "rows to help fill the DB", "record": { "fields": { "code": { "type": "string", "required": true } } } } as const;\n',
    states: [],
    stateField: '',
  });
  assert.equal(withoutScenario?.tableId, 'zone');
  assert.equal(withoutScenario?.initialData, 'rows to help fill the DB');
  const countryRows = [
    { code: 'BR', name: 'Brazil', status: 'active', details: {} },
    { code: 'US', name: 'United States', status: 'active', details: {} },
  ];
  const privacyRows = [{ version: 1, publishedAt: '2026-01-01T00:00:00Z', details: { title: 'Privacy', body: 'a provisional privacy text', language: 'en' } }];
  const settledCountry = await settleReferenceSeed(country, () => JSON.stringify({ rows: countryRows }));
  const settledPrivacy = await settleReferenceSeed(privacy, () => JSON.stringify({ rows: privacyRows }));
  assert.equal(settledCountry.calls, 1);
  assert.equal(settledPrivacy.calls, 1);
  assert.equal(settledCountry.reason, null);
  const reference: ReferenceSeedDataset[] = [
    { seedFor: 'country', rows: settledCountry.rows },
    { seedFor: 'privacyText', rows: settledPrivacy.rows },
  ];
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'persistenceSeeds',
    artifactId: 'seeds',
    moduleName: 'onboarding',
    status: 'pending',
    dependencies: [],
    data: {
      seedId: 'seeds',
      phase: 'plan',
      scenarios: [
        { scenarioId: 'maintainCountries', tableId: 'country', states: ['active'], entityId: 'Country' },
        { scenarioId: 'completeMyAccess', tableId: 'privacyText', states: [], entityId: 'PrivacyText' },
        { scenarioId: 'journeyOnly', tableId: 'note', states: [], entityId: 'Note' },
      ],
      datasets: [
        { datasetId: 'country', tableId: 'country', owners: ['maintainCountries'] },
        { datasetId: 'privacyText', tableId: 'privacyText', owners: ['completeMyAccess'] },
        { datasetId: 'note', tableId: 'note', owners: ['journeyOnly'] },
        { datasetId: 'fromDef', seedFor: 'noteKept', tableId: 'noteKept', rows: [{ id: 'kept' }] },
      ],
    },
  };
  definition.data.scenarios = [
    ...(definition.data.scenarios as unknown[]),
    { scenarioId: 'kept', tableId: 'noteKept', states: [] },
  ];
  const emitted = await emitPersistence('persistence.persistenceSeeds', definition, '_102056_/l1/onboarding/layer_1_external/adapters/persistence/seeds.ts', async () => null, [], reference);
  assert.ok(!('code' in emitted));
  if ('code' in emitted) return;
  assert.match(emitted.source, /"seedFor":"country"/);
  assert.match(emitted.source, /"code":"BR"/);
  assert.match(emitted.source, /"name":"Brazil"/);
  assert.match(emitted.source, /"status":"active"/);
  assert.match(emitted.source, /"seedFor":"privacyText"/);
  assert.match(emitted.source, /"version":1/);
  assert.match(emitted.source, /"seedFor":"noteKept"/);
  assert.equal(emitted.source.includes('"tableId": "note"') && emitted.source.includes('seedRows'), true);
  const noteSeed = emitted.source.includes('"seedFor":"note"');
  assert.equal(noteSeed, false);
  assert.deepEqual(seedRowProblems(country, [{ code: 'BR', name: 'Brazil', status: 'active', details: {}, extra: 1 }]), ['row 0.extra is not a column.']);
  assert.ok(seedRowProblems(country, [countryRows[0], { ...countryRows[0] }]).some(problem => problem.includes('repeats unique key')));
  const refused = await settleReferenceSeed(country, () => JSON.stringify({ rows: [{ code: 'BR', name: 'Brazil', status: 'active', details: {}, extra: 1 }] }));
  assert.equal(refused.calls, 2);
  assert.deepEqual(refused.rows, []);
  assert.ok(refused.reason);
  let controlCalls = 0;
  const control = referenceSeedUnit({
    scenarioId: 'journeyOnly',
    tableId: 'note',
    ontologySource: 'export const note = { "entityId": "Note", "kind": "entity", "description": "A note loaded by the module seed.", "capabilities": { "create": "Writes a note from the module seed." }, "record": { "fields": {} } } as const;\n',
    states: [],
    stateField: '',
  });
  assert.equal(control, null);
  assert.equal(controlCalls, 0);
});

test('the onboarding fixture passes seedRows25 after persistence20 and a table the l4 does not load by seed is not dispatched', async () => {
  const files = installStor();
  const moduleName = 'refdata';
  const fixture = path.join(HERE, 'steps', 'seedRows25', 'fixture');
  const put = (info: M12FileInfo, content: string) => { files[keyOf(info)] = fakeFile(info, content); };
  for (const entityId of ['Country', 'PrivacyText']) {
    put(
      { project: PROJECT, level: 4, folder: `${moduleName}/ontology`, shortName: entityId, extension: '.defs.ts' },
      readFileSync(path.join(fixture, `${entityId}.defs.ts`), 'utf8'),
    );
  }
  put(
    { project: PROJECT, level: 4, folder: `${moduleName}/ontology`, shortName: 'Note', extension: '.defs.ts' },
    'export const note = { "entityId": "Note", "kind": "entity", "description": "A note loaded by the module seed.", "capabilities": { "create": "Writes a note from the module seed." }, "record": { "fields": {} } } as const;\n',
  );
  put(
    { project: PROJECT, level: 4, folder: `${moduleName}/ontology`, shortName: 'Zone', extension: '.defs.ts' },
    'export const zone = { "entityId": "Zone", "kind": "entity", "description": "A zone with no seed scenario.", "initialData": "rows to help fill the DB", "record": { "fields": { "code": { "type": "string", "required": true } } } } as const;\n',
  );
  putSeedTableDefs(put, moduleName, [
    { tableId: 'zone', entityId: 'Zone', fields: [{ name: 'id', type: 'uuid', indexed: true }, { name: 'code', type: 'string', indexed: true }], uniqueKeys: [['code']] },
  ]);
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'persistenceSeeds',
    artifactId: 'seeds',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      seedId: 'seeds',
      scenarios: [
        { scenarioId: 'maintainCountries', tableId: 'country', states: ['active'], entityId: 'Country' },
        { scenarioId: 'completeMyAccess', tableId: 'privacyText', states: [], entityId: 'PrivacyText' },
        { scenarioId: 'journeyOnly', tableId: 'note', states: [], entityId: 'Note' },
      ],
    },
  };
  const defPath = `_${PROJECT}_/l1/${moduleName}/layer_1_external/adapters/persistence/seeds.defs.ts`;
  const rendered = renderDefinition(definition, defPath);
  assert.ok(!('issues' in rendered), 'issues' in rendered ? rendered.issues.join(' ') : '');
  if ('issues' in rendered) return;
  put(
    { project: PROJECT, level: 1, folder: `${moduleName}/layer_1_external/adapters/persistence`, shortName: 'seeds', extension: '.defs.ts' },
    rendered.source,
  );
  const request = { scope: moduleName, target: '', force: false };
  const steps = planSteps(PROJECT, request, [{ module: moduleName, layers: ['persistence'], register: false }]);
  assert.deepEqual(steps.map(step => step.planning?.planId), [`persistence20-${moduleName}`, `seedRows25-${moduleName}`, `finalize80-${moduleName}`]);
  assert.deepEqual(steps[1].planning?.dependsOn, [`persistence20-${moduleName}`]);
  const context = { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as unknown as mls.msg.ExecutionContext;
  const meta = { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta;
  const parent = { stepId: 1 } as mls.msg.AIAgentStep;
  const step = { ...steps[1], stepId: 12 } as mls.msg.AIAgentStep;
  const hook = seedRowsAgent().beforePromptStep as (a: IAgentMeta, c: mls.msg.ExecutionContext, p: mls.msg.AIAgentStep, s: mls.msg.AIAgentStep, h: number, args?: string) => Promise<Array<Record<string, any>>>;
  const intents = await hook(meta, context, parent, step, 0, step.prompt);
  const workers = intents.filter(item => item.type === 'add-step');
  assert.deepEqual(workers.map(item => item.step.agentName), ['agentM12SeedRowUnit', 'agentM12SeedRowUnit', 'agentM12SeedRowUnit']);
  assert.deepEqual(workers.map(item => JSON.parse(item.step.prompt).unitId), ['country', 'privacyText', 'zone']);
  assert.equal(intents.some(item => item.type === 'update-status' && item.status === 'in_progress'), true);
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

test('a flow run emits seeds.ts once, from seedRows25, and the persistence20 receipt does not list the seed', async () => {
  const files = installStor();
  const moduleName = 'refdata';
  const fixture = path.join(HERE, 'steps', 'seedRows25', 'fixture');
  const put = (info: M12FileInfo, content: string) => { files[keyOf(info)] = fakeFile(info, content); };
  for (const entityId of ['Country', 'PrivacyText']) {
    put(
      { project: PROJECT, level: 4, folder: `${moduleName}/ontology`, shortName: entityId, extension: '.defs.ts' },
      readFileSync(path.join(fixture, `${entityId}.defs.ts`), 'utf8'),
    );
  }
  putSeedTableDefs(put, moduleName);
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'persistenceSeeds',
    artifactId: 'seeds',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      seedId: 'seeds',
      phase: 'plan',
      scenarios: [
        { scenarioId: 'maintainCountries', tableId: 'country', states: ['active'], entityId: 'Country' },
        { scenarioId: 'completeMyAccess', tableId: 'privacyText', states: [], entityId: 'PrivacyText' },
      ],
      datasets: [
        { datasetId: 'fromDef', seedFor: 'noteKept', tableId: 'noteKept', rows: [{ id: 'kept' }] },
        { datasetId: 'country', tableId: 'country', owners: ['maintainCountries'] },
        { datasetId: 'privacyText', tableId: 'privacyText', owners: ['completeMyAccess'] },
      ],
    },
  };
  definition.data.scenarios = [
    ...(definition.data.scenarios as unknown[]),
    { scenarioId: 'kept', tableId: 'noteKept', states: [], entityId: 'Note' },
  ];
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${moduleName}/layer_1_external/adapters/persistence/seeds.defs.ts`);
  assert.ok(!('issues' in rendered), 'issues' in rendered ? rendered.issues.join(' ') : '');
  if ('issues' in rendered) return;
  put(
    { project: PROJECT, level: 1, folder: `${moduleName}/layer_1_external/adapters/persistence`, shortName: 'seeds', extension: '.defs.ts' },
    rendered.source,
  );
  let seedWrites = 0;
  const stor = mls.stor as unknown as { localStor: { setContent: (file: FakeFile, value: { content?: string | null }) => Promise<boolean> } };
  const write = stor.localStor.setContent.bind(stor.localStor);
  stor.localStor.setContent = async (file, value) => {
    if (file.shortName === 'seeds' && file.extension === '.ts') seedWrites += 1;
    return write(file, value);
  };
  const context = { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as unknown as mls.msg.ExecutionContext;
  const meta = { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta;
  const parent = { stepId: 1 } as mls.msg.AIAgentStep;
  const request = { scope: moduleName, target: '', force: false };
  const steps = planSteps(PROJECT, request, [{ module: moduleName, layers: ['persistence'], register: false }]);
  const run = async (agent: { beforePromptStep?: unknown }, index: number) => {
    const step = { ...steps[index], stepId: 20 + index } as mls.msg.AIAgentStep;
    const hook = agent.beforePromptStep as (a: IAgentMeta, c: mls.msg.ExecutionContext, p: mls.msg.AIAgentStep, s: mls.msg.AIAgentStep, h: number, args?: string) => Promise<Array<Record<string, any>>>;
    return hook(meta, context, parent, step, index, step.prompt);
  };
  const persistence = await run(persistenceAgent(), 0);
  const receipt = persistence.filter(item => item.type === 'update-status').map(item => String(item.traceMsg ?? '')).join('\n');
  assert.equal(receipt.includes('seeds'), false);
  assert.equal(seedWrites, 0);
  const dispatched = await run(seedRowsAgent(), 1);
  const workers = dispatched.filter(item => item.type === 'add-step');
  assert.deepEqual(workers.map(item => JSON.parse(item.step.prompt).unitId), ['country', 'privacyText']);
  assert.equal(seedWrites, 0);
  const seedRun = parseM12StepInvocation(steps[1].prompt ?? '', PROJECT);
  assert.equal(seedRun.kind, 'run');
  if (seedRun.kind !== 'run') return;
  const pendingHold = await emitSeedsWhenReady((await loadRun(seedRun)).ctx);
  assert.equal(pendingHold, false, 'a pending draft does not emit seeds.ts');
  assert.equal(seedWrites, 0);
  const countryRows = [
    { code: 'BR', name: 'Brazil', status: 'active', details: {} },
    { code: 'US', name: 'United States', status: 'active', details: {} },
  ];
  const privacyRows = [{ version: 1, publishedAt: '2026-01-01T00:00:00Z', details: { title: 'Privacy', body: 'a provisional privacy text', language: 'en' } }];
  const answer = (worker: Record<string, any>, code: string, stepId: number) => {
    const step = {
      ...worker.step,
      stepId,
      interaction: { payload: [{ type: 'flexible', result: { toolName: 'writeSeedRows', arguments: { code: JSON.stringify({ rows: JSON.parse(code) }) } } }] },
    } as mls.msg.AIAgentStep;
    const hook = seedRowUnitAgent().afterPromptStep as (a: IAgentMeta, c: mls.msg.ExecutionContext, p: mls.msg.AIAgentStep, s: mls.msg.AIAgentStep, h: number) => Promise<Array<Record<string, any>>>;
    return hook(meta, context, parent, step, stepId);
  };
  const first = await answer(workers[0], JSON.stringify(countryRows), 31);
  assert.equal(seedWrites, 0);
  assert.match(String(first.find(item => item.type === 'update-status')?.traceMsg ?? ''), /rows accepted/);
  const second = await answer(workers[1], JSON.stringify(privacyRows), 32);
  assert.equal(seedWrites, 1);
  assert.match(String(second.find(item => item.type === 'update-status')?.traceMsg ?? ''), /seeds\.ts emitted/);
  const source = files[keyOf({ project: PROJECT, level: 1, folder: `${moduleName}/layer_1_external/adapters/persistence`, shortName: 'seeds', extension: '.ts' })]?.content ?? '';
  assert.match(source, /"seedFor":"refdataCountry"/);
  assert.match(source, /"code":"BR"/);
  assert.match(source, /"seedFor":"refdataPrivacyText"/);
  assert.match(source, /"version":1/);
  assert.match(source, /"seedFor":"noteKept"/);
  const seedReceipt = await readUnitStatus(PROJECT, moduleName, 'seedRows', 'seeds');
  assert.equal(seedReceipt?.layer, 'seedRows');
  assert.equal(seedReceipt?.unitId, 'seeds');
  assert.ok(seedReceipt && (seedReceipt.status === 'done' || seedReceipt.status === 'reused'), seedReceipt?.status);
});

test('production appEnv refuses the reference seed and a pending draft does not emit', async () => {
  const files = installStor();
  const moduleName = 'refdataProd';
  const fixture = path.join(HERE, 'steps', 'seedRows25', 'fixture');
  const put = (info: M12FileInfo, content: string) => { files[keyOf(info)] = fakeFile(info, content); };
  for (const entityId of ['Country', 'PrivacyText']) {
    put(
      { project: PROJECT, level: 4, folder: `${moduleName}/ontology`, shortName: entityId, extension: '.defs.ts' },
      readFileSync(path.join(fixture, `${entityId}.defs.ts`), 'utf8'),
    );
  }
  putSeedTableDefs(put, moduleName);
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'persistenceSeeds',
    artifactId: 'seeds',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      seedId: 'seeds',
      phase: 'plan',
      scenarios: [
        { scenarioId: 'maintainCountries', tableId: 'country', states: ['active'], entityId: 'Country' },
        { scenarioId: 'completeMyAccess', tableId: 'privacyText', states: [], entityId: 'PrivacyText' },
      ],
    },
  };
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${moduleName}/layer_1_external/adapters/persistence/seeds.defs.ts`);
  assert.ok(!('issues' in rendered), 'issues' in rendered ? rendered.issues.join(' ') : '');
  if ('issues' in rendered) return;
  put(
    { project: PROJECT, level: 1, folder: `${moduleName}/layer_1_external/adapters/persistence`, shortName: 'seeds', extension: '.defs.ts' },
    rendered.source,
  );
  put(
    { project: PROJECT, level: 5, folder: '', shortName: 'project', extension: '.json' },
    `${JSON.stringify({ appEnv: 'production' })}\n`,
  );
  let seedWrites = 0;
  const stor = mls.stor as unknown as { localStor: { setContent: (file: FakeFile, value: { content?: string | null }) => Promise<boolean> } };
  const write = stor.localStor.setContent.bind(stor.localStor);
  stor.localStor.setContent = async (file, value) => {
    if (file.shortName === 'seeds' && file.extension === '.ts') seedWrites += 1;
    return write(file, value);
  };
  const context = { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as unknown as mls.msg.ExecutionContext;
  const meta = { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta;
  const parent = { stepId: 1 } as mls.msg.AIAgentStep;
  const request = { scope: moduleName, target: '', force: false };
  const steps = planSteps(PROJECT, request, [{ module: moduleName, layers: ['persistence'], register: false }]);
  const step = { ...steps[1], stepId: 41 } as mls.msg.AIAgentStep;
  const hook = seedRowsAgent().beforePromptStep as (a: IAgentMeta, c: mls.msg.ExecutionContext, p: mls.msg.AIAgentStep, s: mls.msg.AIAgentStep, h: number, args?: string) => Promise<Array<Record<string, any>>>;
  const dispatched = await hook(meta, context, parent, step, 0, step.prompt);
  const workers = dispatched.filter(item => item.type === 'add-step');
  const countryRows = [{ code: 'BR', name: 'Brazil', status: 'active', details: {} }];
  const privacyRows = [{ version: 1, publishedAt: '2026-01-01T00:00:00Z', details: { title: 'Privacy', body: 'a provisional privacy text', language: 'en' } }];
  const answer = (worker: Record<string, any>, code: string, stepId: number) => {
    const answered = {
      ...worker.step,
      stepId,
      interaction: { payload: [{ type: 'flexible', result: { toolName: 'writeSeedRows', arguments: { code: JSON.stringify({ rows: JSON.parse(code) }) } } }] },
    } as mls.msg.AIAgentStep;
    const after = seedRowUnitAgent().afterPromptStep as (a: IAgentMeta, c: mls.msg.ExecutionContext, p: mls.msg.AIAgentStep, s: mls.msg.AIAgentStep, h: number) => Promise<Array<Record<string, any>>>;
    return after(meta, context, parent, answered, stepId);
  };
  await answer(workers[0], JSON.stringify(countryRows), 42);
  assert.equal(seedWrites, 0);
  await answer(workers[1], JSON.stringify(privacyRows), 43);
  assert.equal(seedWrites, 0, 'production refuses the seed file');
  const receipt = await readUnitStatus(PROJECT, moduleName, 'seedRows', 'seeds');
  assert.equal(receipt?.code, 'PROFILE_REFUSED');
  await writeDraft(PROJECT, moduleName, 'seedRows', 'country', 'rows', JSON.stringify({ pending: true }));
  const seedRun = parseM12StepInvocation(step.prompt ?? '', PROJECT);
  assert.equal(seedRun.kind, 'run');
  if (seedRun.kind !== 'run') return;
  assert.equal(await emitSeedsWhenReady((await loadRun(seedRun)).ctx), false);
  assert.equal(seedWrites, 0);
});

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

test('d1_396 s3: the id of the login the own anchor gives is `ctx.sessionContext.person.mdmId`, for any role, and the section does not send the model to `actorId` for it', () => {
  const unit = (artifactType: string, data: Record<string, unknown>): M12Unit => ({ definition: { artifactType, artifactId: String(data.entityId ?? data.usecaseId ?? artifactType), data, dependencies: [] } } as unknown as M12Unit);
  const unowned = unownedMdmEntities([
    unit('domainEntity', { entityId: 'Member', storageTarget: 'mdm' }),
    unit('domainEntity', { entityId: 'Entry', storageTarget: 'moduleDatabase' }),
    unit('accessScope', { grants: [{ grantId: 'ownEntries', scopeMode: 'own', anchorEntity: 'Member', path: [{ entityId: 'Entry', steps: [{ from: 'Entry', to: 'Member', field: 'Entry.memberId' }], pending: '' }] }] }),
  ]);
  const text = unownedMdmSection('m', unowned);
  assert.match(text, /Its mdmId is `ctx\.sessionContext\.person\.mdmId`/u);
  assert.equal(/Its mdmId is `ctx\.sessionContext\.actorId`/u.test(text), false, 'actorId is not where the id comes from');
  assert.equal(/replaces the\s+actor id/u.test(text), false);
  assert.match(text, /no person[^\n]*FORBIDDEN_ACTOR/iu, 'without a person in the MDM the error is explicit');
});
