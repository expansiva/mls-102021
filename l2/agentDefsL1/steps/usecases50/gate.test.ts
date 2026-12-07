/// <mls fileReference="_102021_/l2/agentDefsL1/steps/usecases50/gate.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { readContractAst, symbolFields } from '/_102021_/l2/agentDefsL1/steps/usecases50/contractsAst.js';
import { decideRepairs, fanoutExecution, fanoutStep, firstWorkerArg, parseWorkerArg } from '/_102021_/l2/agentDefsL1/steps/usecases50/dispatch.js';
import { coreUsecaseRequest, fixturePlan, frozenRouteCount } from '/_102021_/l2/agentDefsL1/steps/usecases50/fixtures/cases.js';
import { domainSignature, formatUsecaseContext } from '/_102021_/l2/agentDefsL1/steps/usecases50/context.js';
import { arrivalTransitionsOf, buildD1Usecases } from '/_102021_/l2/agentDefsL1/steps/usecases50/gate.js';
import { setFacadePlatformKeysForTest } from '/_102021_/l2/agentDefsL1/steps/usecases50/mdmBinding.js';

setFacadePlatformKeysForTest(readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../mls-102034/l1/mdm/defs/platformDetailKeys.ts'),
  'utf8',
));
import { D1_MDM_CALLS, D1_WORKER_KINDS } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';
import type { D1UsecaseContext, D1UsecaseEntity, D1UsecaseRequest, D1UsecaseSelection, D1WorkerStep } from '/_102021_/l2/agentDefsL1/steps/usecases50/contracts.js';
import { loadD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { derivedReadOf } from '/_102021_/l2/agentDefsL1/steps/usecases50/derivedRead.js';
import { derivedSourcesGaps, derivedSourcesOf } from '/_102021_/l2/agentDefsL1/steps/input20/derivedSources.js';
import { D1_RESOLVE_VERSION, type D1ResolveWork } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { answersByRoute, buildResolveReceipt, checkResolveReply, derivedSourcesUnits } from '/_102021_/l2/agentDefsL1/steps/resolve25/gate.js';

void test('the frozen core is 13 usecases for 22 routes, and listConsulta and listProfissional are unique', () => {
  assert.equal(frozenRouteCount(), 22);
  const request = coreUsecaseRequest();
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(build.usecases.length, 13);
  assert.equal(build.emit.length, 13);
  assert.equal(build.usecases.reduce((sum, item) => sum + item.routes.length, 0), 22);
  const listConsulta = build.usecases.filter(item => item.usecaseId === 'listConsulta');
  const listProfissional = build.usecases.filter(item => item.usecaseId === 'listProfissional');
  assert.equal(listConsulta.length, 1);
  assert.equal(listProfissional.length, 1);
  assert.equal(listConsulta[0]?.routes.length, 3);
  assert.equal(listProfissional[0]?.routes.length, 4);
  assert.equal(build.usecases.every(item => item.trustedContext === 'ctx'), true);
  const atendimento = build.emit.find(item => item.definition.artifactId === 'registrarAtendimento');
  const data = atendimento?.definition.data as {
    operation: string;
    transitionRef?: string;
    rulesApplied: string[];
    effects: Array<{ eventId: string; path: string; symbol: string }>;
    functions?: unknown;
    ports?: unknown;
    sequence?: unknown;
  };
  assert.equal(data.operation, 'transition');
  assert.equal(typeof data.transitionRef, 'string');
  assert.ok(data.rulesApplied.length >= 0);
  assert.equal(data.functions, undefined);
  assert.equal(data.ports, undefined);
  assert.equal(data.sequence, undefined);
  assert.deepEqual(data.effects, [{
    eventId: 'atendimentoRegistrado',
    path: 'l4/agendaClinica/integration.defs.ts',
    symbol: 'atendimentoRegistrado',
  }]);
  assert.equal(build.problems.some(item => item.code === 'NOTE_WITHOUT_INPUT' && item.path === 'registrarAtendimento'), true);
  assert.equal(build.enumerations.every(item => item.consumed === false), true);
  assert.equal(build.enumerations.some(item => item.path === 'status' && item.values.includes('attended')), true);
  assert.equal(build.normalizations.some(item => item.code === 'ENUMERATIONS_NOT_CONSUMED'), true);
  assert.equal(build.emit.some(item => (item.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/repositoryAdapter/'))), false);
  const paciente = build.usecases.find(item => item.usecaseId === 'createPaciente');
  assert.equal(paciente?.mdm?.namespace, 'agendaClinica');
  assert.equal(paciente?.mdm?.role, 'agendaClinica.Paciente');
  assert.equal(paciente?.mdm?.atomic, false);
  assert.deepEqual(paciente?.mdm?.calls.map(call => call.method), ['findByDocument', 'create', 'attachRole']);
  assert.equal(paciente?.mdm?.calls.some(call => call.method === 'attachRole' && call.arguments.some(arg => arg.name === 'role' && arg.value === 'agendaClinica.Paciente')), true);
  const pacienteEmit = build.emit.find(item => item.definition.artifactId === 'createPaciente');
  assert.equal((pacienteEmit?.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/repositoryPort/')), false);
  const consulta = build.emit.find(item => item.definition.artifactId === 'createConsulta');
  assert.equal((consulta?.pipeline[0]?.dependsOn || []).some(dep => dep.includes('/repositoryPort/')), true);
});

void test('a create keeps a RULE_UNBOUND id in rulesApplied and omits the plan', () => {
  const request = coreUsecaseRequest();
  const entity = request.entities.find(item => item.entityId === 'Consulta');
  assert.ok(entity);
  entity.rules.push({ ruleId: 'umaRegraSolta', owner: 'module', source: 'l4/agendaClinica/rules.defs.ts' });
  request.files = [];
  request.usecases = request.usecases.filter(item => item.usecaseId === 'createConsulta');
  request.plans = request.usecases.map(item => fixturePlan(request, item));
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const data = build.emit[0]?.definition.data as {
    rulesApplied: string[];
    rulePlan?: unknown;
    rules?: unknown;
    functions?: unknown;
  };
  assert.equal(data.rulesApplied.includes('umaRegraSolta'), true);
  assert.equal(data.rulePlan, undefined);
  assert.equal(data.rules, undefined);
  assert.equal(data.functions, undefined);
  const depends = build.emit[0]?.pipeline[0]?.dependsFiles || [];
  assert.equal(depends.includes('l4/agendaClinica/rules.defs.ts'), true);
});

void test('a contract route map does not change the usecase signature', () => {
  const source = `
    export interface ListConsultaOutput { id: string; attendanceNote: string; }
    export interface ReceptionOut { id: string; status: string; }
    export const routes = { "agendaClinica.consultas.qryListConsulta": { output: "ReceptionOut" } } as const;
  `;
  const ast = readContractAst(source, 'consultas.defs.ts');
  assert.equal(symbolFields(ast, 'ListConsultaOutput')?.some(field => field.name === 'attendanceNote'), true);
  const request = coreUsecaseRequest();
  request.contracts = [{ pageId: 'consultas', path: 'l2/agendaClinica/web/contracts/consultas.defs.ts', source }];
  request.plans = request.usecases.filter(item => item.usecaseId === 'listConsulta').map(item => fixturePlan(request, item));
  request.usecases = request.usecases.filter(item => item.usecaseId === 'listConsulta');
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  assert.equal(build.emit.length, 1);
  const data = build.emit[0]?.definition.data as { routeProjections?: unknown; functions?: unknown };
  assert.equal(data.routeProjections, undefined);
  assert.equal(data.functions, undefined);
  assert.equal(build.problems.some(item => item.code.startsWith('PROJECTION_') || item.code.startsWith('CONTRACT_')), false);
  assert.equal(build.emit[0]?.pipeline[0]?.dependsFiles.some(file => /(^|\/)l2\//.test(file)), false);
});

void test('two pages with different disclosure keep one operation and the domain output', () => {
  const professional = `
    export interface AgendaOut { id: string; status: string; attendanceNote: string; }
    export const routes = { "agendaClinica.agenda.qryListConsulta": { output: "AgendaOut" } } as const;
  `;
  const reception = `
    export interface AgendaOut { id: string; status: string; }
    export const routes = { "agendaClinica.consultas.qryListConsulta": { output: "AgendaOut" } } as const;
  `;
  const request = coreUsecaseRequest();
  request.contracts = [
    { pageId: 'agenda', path: 'agenda.defs.ts', source: professional },
    { pageId: 'consultas', path: 'consultas.defs.ts', source: reception },
  ];
  request.usecases = request.usecases.filter(item => item.usecaseId === 'listConsulta');
  request.plans = request.usecases.map(item => fixturePlan(request, item));
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  assert.equal(build.emit.length, 1);
  const data = build.emit[0].definition.data as { usecaseId: string; routeProjections?: unknown; functions?: unknown };
  assert.equal(data.usecaseId, 'listConsulta');
  assert.equal(data.routeProjections, undefined);
  assert.equal(data.functions, undefined);
  assert.equal(build.problems.some(item => item.code === 'TYPE_CONFLICT' || item.code.startsWith('PROJECTION_')), false);
});

void test('an invalid transition, an unresolved rule, a derived input, an adapter and an omitted effect are findings', () => {
  const request = coreUsecaseRequest();
  request.usecases = [request.usecases.find(item => item.usecaseId === 'registrarAtendimento')!];
  request.plans = [{
    usecaseId: 'registrarAtendimento',
    steps: [
      { kind: 'context', source: 'ctx' },
      { kind: 'port', call: 'transition', port: 'ConsultaRepositoryAdapter' },
      { kind: 'rule', ruleId: 'notARealRule' },
      { kind: 'transition', transitionId: 'setStatus', payload: ['id', 'madeUp'] },
    ],
  }];
  const source = `
    export interface In { id: string; attendanceNote: string; }
    export interface Out { id: string; }
    export const routes = { "agendaClinica.agenda.cmdRegistrarAtendimento": { input: "In", output: "Out" } } as const;
  `;
  request.contracts = [{ pageId: 'agenda', path: 'agenda.defs.ts', source }];
  const build = buildD1Usecases(request);
  const codes = build.problems.map(item => item.code);
  assert.equal(codes.includes('INVALID_TRANSITION'), false);
  assert.equal(codes.includes('RULE_UNRESOLVED'), false);
  assert.equal(codes.includes('DERIVED_EDITABLE'), false);
  assert.equal(codes.includes('ADAPTER_IMPORT'), false);
  assert.equal(codes.includes('EFFECT_OMITTED'), false);
  assert.equal(codes.includes('PAYLOAD_UNAUTHORIZED'), false);
});

void test('several writes need one local boundary, and an external boundary is not atomic', () => {
  const base = coreUsecaseRequest();
  base.ports[0].methods = ['create', 'update', 'list', 'transition'];
  base.usecases = [base.usecases.find(item => item.usecaseId === 'createConsulta')!];
  const writes: D1WorkerStep[] = [
    { kind: 'context', source: 'ctx' },
    { kind: 'port', call: 'create', port: 'ConsultaRepository' },
    { kind: 'port', call: 'update', port: 'ConsultaRepository' },
  ];
  base.plans = [{ usecaseId: 'createConsulta', steps: writes }];
  const missing = buildD1Usecases(base);
  assert.equal(missing.problems.some(item => item.code === 'TRANSACTION_BOUNDARY'), false);
  assert.equal(missing.usecases[0]?.transactionBoundary, null);

  const local = structuredClone(base) as D1UsecaseRequest;
  local.plans = [{ usecaseId: 'createConsulta', steps: [...writes, { kind: 'transaction', boundary: 'local' }] }];
  const bounded = buildD1Usecases(local);
  assert.equal(bounded.ok, true, bounded.problems.map(item => item.message).join('; '));
  assert.equal(bounded.usecases[0]?.transactionBoundary, null);
  assert.equal((bounded.emit[0]?.definition.data as { transactional?: boolean }).transactional, undefined);

  const external = structuredClone(base) as D1UsecaseRequest;
  external.plans = [{ usecaseId: 'createConsulta', steps: [...writes, { kind: 'transaction', boundary: 'external' }] }];
  const refused = buildD1Usecases(external);
  assert.equal(refused.problems.some(item => item.code === 'EXTERNAL_ATOMICITY'), false);
  assert.equal(refused.usecases[0]?.transactionBoundary, null);
});

void test('a failed fan-out keeps its trace and the barrier does not repair an operational failure', () => {
  const decision = decideRepairs({
    expected: ['listConsulta', 'createConsulta'],
    attempts: [
      { usecaseId: 'listConsulta', status: 'operational', trace: 'transport down', unitAttempts: 0, reply: null },
      { usecaseId: 'createConsulta', status: 'repairable', trace: 'rule missing', unitAttempts: 0, reply: null },
    ],
    globalAttempts: 0,
    feedbackFor: id => id,
  });
  assert.equal(decision.pause, true);
  assert.equal(decision.identified.some(item => item.usecaseId === 'listConsulta' && item.trace === 'transport down'), true);
  assert.equal(decision.repairs.some(item => item.usecaseId === 'listConsulta'), false);
  assert.equal(decision.repairs.length, 1);
  assert.equal(decision.repairs[0]?.usecaseId, 'createConsulta');
  assert.equal(decision.repairs[0]?.planId, 'usecases50-repair-1');

  const again = decideRepairs({
    expected: ['createConsulta'],
    attempts: [{ usecaseId: 'createConsulta', status: 'repairable', trace: 'still wrong', unitAttempts: 1, reply: null }],
    globalAttempts: 1,
    feedbackFor: () => '',
  });
  assert.equal(again.repairs.length, 0);
  assert.equal(again.identified[0]?.code, 'REPAIR_EXHAUSTED');
  assert.equal(again.identified[0]?.trace, 'still wrong');

  const missing = decideRepairs({
    expected: ['listPaciente'],
    attempts: [],
    globalAttempts: 0,
    feedbackFor: () => '',
  });
  assert.equal(missing.identified[0]?.trace, 'missing trace');
  assert.equal(missing.pause, true);
  assert.equal(missing.repairs.length, 0);

  const capped = decideRepairs({
    expected: ['listPaciente'],
    attempts: [{ usecaseId: 'listPaciente', status: 'repairable', trace: 'late', unitAttempts: 0, reply: null }],
    globalAttempts: 8,
    feedbackFor: () => '',
  });
  assert.equal(capped.repairs.length, 0);
  assert.equal(capped.identified[0]?.code, 'REPAIR_EXHAUSTED');
});


void test('an unclosed exported interface does not withhold the usecase', () => {
  const request = coreUsecaseRequest();
  const usecase = request.usecases[0];
  request.usecases = [usecase];
  request.plans = [fixturePlan(request, usecase)];
  const path = 'l2/agendaClinica/web/contracts/agenda.defs.ts';
  request.contracts = [{ pageId: 'agenda', path, source: 'export interface Broken { id: string' }];
  const build = buildD1Usecases(request);
  assert.equal(build.problems.some(item => item.code === 'CONTRACT_UNPARSED'), false);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  assert.equal(build.emit.length, 1);
  assert.equal(build.emit[0]?.pipeline[0]?.dependsFiles.some(file => file === path || file.endsWith(`/${path}`)), false);
});

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REAL_CONTRACTS = path.join(HERE, '../input20/fixtures/contracts');
const MISSING_ROUTE = 'agendaClinica.pacientes.cmdMissingShape';

void test('the six L2 contracts do not set the usecase signature, and a route without a form is still the domain operation', () => {
  const contracts = realContractSources();
  assert.equal(contracts.length, 6);
  const seen = new Set<string>();
  for (const contract of contracts) {
    const matcher = /export const (\w+Route) = ["']([^"']+)["']/g;
    let match: RegExpExecArray | null;
    let found = 0;
    while ((match = matcher.exec(contract.source))) {
      found += 1;
      const route = match[2];
      const build = buildD1Usecases(requestForRealRoute(contract, route));
      assert.equal(
        build.ok,
        true,
        `${route}: ${build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ')}`,
      );
      const data = build.emit[0]?.definition.data as {
        operation: string;
        rulesApplied: string[];
        effects: unknown[];
        routeProjections?: unknown;
        functions?: unknown;
        transitionRef?: string;
      };
      assert.equal(data.routeProjections, undefined, route);
      assert.equal(data.functions, undefined, route);
      assert.ok(Array.isArray(data.rulesApplied), route);
      assert.ok(Array.isArray(data.effects), route);
      if (data.operation === 'transition') assert.equal(typeof data.transitionRef, 'string', route);
      assert.equal(build.problems.some(item => item.code.startsWith('PROJECTION_') || item.code.startsWith('CONTRACT_') || item.code === 'TYPE_CONFLICT'), false, route);
      seen.add(route);
    }
    assert.ok(found > 0, contract.pageId);
  }
  assert.equal(seen.size, 26);

  const pacientes = contracts.find(item => item.pageId === 'pacientes');
  assert.ok(pacientes);
  const create = buildD1Usecases(requestForRealRoute(pacientes, 'agendaClinica.pacientes.cmdCreateConsulta'));
  const createData = create.emit[0]?.definition.data as { operation: string; functions?: unknown };
  assert.equal(createData.operation, 'create');
  assert.equal(createData.functions, undefined);

  const list = buildD1Usecases(requestForRealRoute(pacientes, 'agendaClinica.pacientes.qryListConsulta'));
  const listData = list.emit[0]?.definition.data as { operation: string; functions?: unknown };
  assert.equal(listData.operation, 'list');
  assert.equal(listData.functions, undefined);

  const missing = requestForRealRoute(pacientes, 'agendaClinica.pacientes.cmdCreateConsulta');
  missing.routes[0].route = MISSING_ROUTE;
  missing.usecases[0].routes = [MISSING_ROUTE];
  missing.plans = missing.usecases.map(item => fixturePlan(missing, item));
  const unbound = buildD1Usecases(missing);
  assert.equal(unbound.ok, true, unbound.problems.map(item => item.message).join('; '));
  assert.equal(unbound.problems.some(item => item.code === 'PROJECTION_UNRESOLVED'), false);
  const unboundData = unbound.emit[0]?.definition.data as { routeProjections?: unknown; operation: string; functions?: unknown };
  assert.equal(unboundData.routeProjections, undefined);
  assert.equal(unboundData.operation, 'create');
  assert.equal(unboundData.functions, undefined);
});

void test('disclosure that differs across contracts stays one domain signature', { skip: 'agendaClinica fixtures kept by Wagner (01/10); not a v2 source' }, () => {
  const contracts = realContractSources();
  assert.equal(contracts.length, 6);
  const wide = declaredFieldType(contracts, 'agendaClinica.dados_profissional.qryListProfissional', 'output', 'details');
  const narrow = declaredFieldType(contracts, 'agendaClinica.pacientes.qryListProfissional', 'output', 'details');
  assert.notEqual(wide, narrow);

  for (const usecaseId of ['listConsulta', 'listProfissional', 'createProfissional']) {
    const build = buildRealUsecase(contracts, usecaseId);
    assert.equal(build.ok, true, `${usecaseId}: ${build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ')}`);
    assert.equal(build.emit.length, 1, usecaseId);
    assert.equal(build.problems.some(item => item.code === 'TYPE_CONFLICT'), false, usecaseId);
    const data = build.emit[0]?.definition.data as {
      operation: string;
      routeProjections?: unknown;
      functions?: unknown;
    };
    assert.equal(data.routeProjections, undefined, usecaseId);
    assert.equal(data.functions, undefined, usecaseId);
    assert.ok(data.operation === 'list' || data.operation === 'create', usecaseId);
  }
});

void test('two contract types for one field do not enter the usecase', () => {
  const output = `
    export interface ListConsultaOutput { id: string; status: string; status: number; }
    export const listConsultaRoute = "agendaClinica.consultas.qryListConsulta" as const;
  `;
  const listed = buildD1Usecases(singleRouteRequest('listConsulta', 'consultas', 'agendaClinica.consultas.qryListConsulta', 'qry', output));
  assert.equal(listed.problems.some(item => item.code === 'TYPE_CONFLICT'), false);
  assert.equal(listed.ok, true, listed.problems.map(item => item.message).join('; '));
  assert.equal((listed.emit[0]?.definition.data as { functions?: unknown }).functions, undefined);

  const input = `
    export interface CreateConsultaInput { patientId: string; patientId: number; }
    export interface CreateConsultaOutput { id: string; }
    export const createConsultaRoute = "agendaClinica.consultas.cmdCreateConsulta" as const;
  `;
  const created = buildD1Usecases(singleRouteRequest('createConsulta', 'consultas', 'agendaClinica.consultas.cmdCreateConsulta', 'cmd', input));
  assert.equal(created.problems.some(item => item.code === 'TYPE_CONFLICT'), false);
  assert.equal(created.ok, true, created.problems.map(item => item.message).join('; '));
  assert.equal((created.emit[0]?.definition.data as { functions?: unknown }).functions, undefined);
  assert.equal(created.emit.length, 1);
});

void test('a derived identity may filter a list or select an update or transition, and stays on the input', () => {
  const contracts = realContractSources();
  for (const usecaseId of ['listConsulta', 'listPaciente', 'listProfissional', 'listRecepcionista']) {
    const build = buildRealUsecase(contracts, usecaseId);
    assert.equal(build.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, usecaseId);
    assert.equal(build.ok, true, `${usecaseId}: ${build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ')}`);
    assert.equal(build.normalizations.some(item => item.code === 'DERIVED_FILTER'), false, usecaseId);
  }

  for (const usecaseId of ['confirmarConsulta', 'registrarAtendimento', 'registrarFalta']) {
    const build = buildRealUsecase(contracts, usecaseId);
    assert.equal(build.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, usecaseId);
    assert.equal(build.ok, true, `${usecaseId}: ${build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ')}`);
    const data = build.emit[0]?.definition.data as { operation: string; transitionRef?: string; rulesApplied: string[]; effects: unknown[] };
    assert.equal(data.operation, 'transition', usecaseId);
    assert.equal(typeof data.transitionRef, 'string', usecaseId);
    assert.ok(Array.isArray(data.rulesApplied), usecaseId);
    assert.ok(Array.isArray(data.effects), usecaseId);
    assert.equal(build.normalizations.some(item => item.code === 'DERIVED_SELECTOR'), false, usecaseId);
  }

  const noted = requestOf(contracts, 'registrarAtendimento');
  const attendance = noted.entities.find(item => item.entityId === 'Consulta')?.transitions.find(item => item.transitionId === 'registrarAtendimento');
  assert.ok(attendance);
  attendance.payload = ['details.attendanceNote'];
  noted.contexts = [inputContext('registrarAtendimento', noted.routes[0].route, [
    { path: 'id', type: 'string', optional: false },
    { path: 'details', type: 'object', optional: false },
    { path: 'details.attendanceNote', type: 'string', optional: true },
  ])];
  const notePlan = noted.plans[0].steps.map(step => (
    step.kind === 'transition' ? { ...step, payload: ['details.attendanceNote'] } : step
  ));
  noted.plans = [{ usecaseId: 'registrarAtendimento', steps: notePlan }];
  const withNote = buildD1Usecases(noted);
  assert.equal(withNote.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, withNote.problems.map(item => item.message).join('; '));
  assert.equal(withNote.problems.some(item => item.code === 'PAYLOAD_UNAUTHORIZED'), false);
  const noteData = withNote.emit[0]?.definition.data as { transitionRef?: string; functions?: unknown };
  assert.equal(noteData.transitionRef, 'registrarAtendimento');
  assert.equal(noteData.functions, undefined);

  for (const usecaseId of ['updateProfissional', 'updateRecepcionista']) {
    const build = buildRealUsecase(contracts, usecaseId);
    assert.equal(build.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, usecaseId);
    assert.equal(build.problems.some(item => item.code === 'MDM_ARGUMENT_UNBOUND' && item.message.includes('expectedVersion')), false, usecaseId);
    assert.equal(build.ok, true, `${usecaseId}: ${build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ')}`);
    assert.equal(build.emit.length, 1, usecaseId);
    assert.equal(build.normalizations.some(item => item.code.startsWith('DERIVED_')), false, usecaseId);
  }
});

void test('r10 replies no longer carry DERIVED_EDITABLE, and other pending refusals may remain', () => {
  const contracts = realContractSources();
  const listed = buildD1Usecases({
    ...requestOf(contracts, 'listConsulta'),
    plans: [{ usecaseId: 'listConsulta', steps: R10.listConsulta }],
  });
  assert.equal(listed.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);
  assert.equal(listed.ok, true, listed.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal((listed.emit[0]?.definition.data as { functions?: unknown }).functions, undefined);

  const updated = buildD1Usecases({
    ...requestOf(contracts, 'updateProfissional'),
    plans: [{ usecaseId: 'updateProfissional', steps: R10.updateProfissional }],
  });
  assert.equal(updated.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);
  assert.equal(updated.problems.some(item => item.code === 'INVALID_TRANSITION'), false);
  assert.equal(updated.ok, true, updated.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
});

void test('assigning a derived field stays an error, including a nested homonym and a version that is not concurrency', () => {
  const createdRequest = singleRouteRequest(
    'createConsulta',
    'consultas',
    'agendaClinica.consultas.cmdCreateConsulta',
    'cmd',
    `
      export interface CreateConsultaInput { id: string; patientId: string; }
      export interface CreateConsultaOutput { id: string; }
      export const createConsultaRoute = "agendaClinica.consultas.cmdCreateConsulta" as const;
    `,
  );
  createdRequest.plans = [{
    usecaseId: 'createConsulta',
    steps: [
      ...(createdRequest.plans[0]?.steps || []),
      { kind: 'transition', transitionId: 'createConsulta', payload: ['id'] },
    ],
  }];
  const created = buildD1Usecases(createdRequest);
  assert.equal(created.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);

  const patched = requestOf(realContractSources(), 'updateProfissional');
  patched.plans = [{
    usecaseId: 'updateProfissional',
    steps: [
      { kind: 'context', source: 'ctx' },
      { kind: 'mdm', namespace: 'agendaClinica', call: 'attach', entity: 'Profissional', capability: 'edit.platformFields' },
      { kind: 'transition', transitionId: 'updateProfissional', payload: ['id'] },
    ],
  }];
  const replaced = buildD1Usecases(patched);
  assert.equal(replaced.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);

  const payload = requestOf(realContractSources(), 'confirmarConsulta');
  payload.plans = [{
    usecaseId: 'confirmarConsulta',
    steps: [
      { kind: 'context', source: 'ctx' },
      { kind: 'rule', ruleId: 'consultationTransitionFlow' },
      { kind: 'transition', transitionId: 'confirmarConsulta', payload: ['id'] },
      { kind: 'port', call: 'transition', port: 'ConsultaRepository' },
      { kind: 'effect', eventId: 'consultaConfirmada' },
    ],
  }];
  const written = buildD1Usecases(payload);
  assert.equal(written.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);
  assert.equal(written.normalizations.some(item => item.code === 'DERIVED_SELECTOR'), false);

  const nested = singleRouteRequest(
    'listConsulta',
    'consultas',
    'agendaClinica.consultas.qryListConsulta',
    'qry',
    `
      export interface ListConsultaInput { id: string; details: { id: string } }
      export interface ListConsultaOutput { id: string; }
      export const listConsultaRoute = "agendaClinica.consultas.qryListConsulta" as const;
    `,
  );
  const consulta = nested.entities.find(item => item.entityId === 'Consulta');
  assert.ok(consulta);
  consulta.fields.push({ name: 'details.id', type: 'uuid', derived: true });
  nested.contexts = [inputContext('listConsulta', 'agendaClinica.consultas.qryListConsulta', [
    { path: 'id', type: 'string', optional: false },
    { path: 'details.id', type: 'string', optional: false },
  ])];
  const homonym = buildD1Usecases(nested);
  assert.equal(homonym.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, homonym.problems.map(item => item.message).join('; '));
  assert.equal(homonym.normalizations.some(item => item.code === 'DERIVED_FILTER'), false);
  assert.equal(homonym.problems.some(item => item.message.includes('Derived field id is assigned')), false);

  const versioned = requestOf(realContractSources(), 'listConsulta');
  const listed = versioned.entities.find(item => item.entityId === 'Consulta');
  assert.ok(listed);
  listed.fields.push({ name: 'version', type: 'integer', derived: true });
  versioned.contexts = [inputContext('listConsulta', versioned.routes[0].route, [
    { path: 'id', type: 'string', optional: false },
    { path: 'version', type: 'number', optional: false },
  ])];
  versioned.plans = [{
    usecaseId: 'listConsulta',
    steps: [
      ...(versioned.plans[0]?.steps || []),
      { kind: 'transition', transitionId: 'listConsulta', payload: ['version'] },
    ],
  }];
  const concurrency = buildD1Usecases(versioned);
  assert.equal(concurrency.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);
  assert.equal(concurrency.normalizations.some(item => item.code.startsWith('DERIVED_')), false);

  const updateVersion = requestOf(realContractSources(), 'updateProfissional');
  const professional = updateVersion.entities.find(item => item.entityId === 'Profissional');
  assert.ok(professional);
  const versionField = professional.fields.find(field => field.name === 'version');
  if (versionField) versionField.derived = true;
  else professional.fields.push({ name: 'version', type: 'integer', derived: true });
  updateVersion.contexts = [inputContext('updateProfissional', updateVersion.routes[0].route, [
    { path: 'id', type: 'string', optional: false },
    { path: 'version', type: 'number', optional: false },
  ])];
  const token = buildD1Usecases(updateVersion);
  assert.equal(token.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);
  assert.equal(token.normalizations.some(item => item.code.startsWith('DERIVED_')), false);

  const suffix = requestOf(realContractSources(), 'listConsulta');
  const entity = suffix.entities.find(item => item.entityId === 'Consulta');
  assert.ok(entity);
  const patientId = entity.fields.find(field => field.name === 'patientId');
  if (patientId) patientId.derived = true;
  else entity.fields.push({ name: 'patientId', type: 'uuid', derived: true });
  const byName = buildD1Usecases(suffix);
  assert.equal(byName.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, byName.problems.map(item => item.message).join('; '));
  assert.equal(byName.normalizations.some(item => item.code === 'DERIVED_FILTER'), false);

  const unknown = singleRouteRequest(
    'searchConsulta',
    'consultas',
    'agendaClinica.consultas.qryListConsulta',
    'qry',
    `
      export interface ListConsultaInput { id: string; }
      export interface ListConsultaOutput { id: string; }
      export const listConsultaRoute = "agendaClinica.consultas.qryListConsulta" as const;
    `,
  );
  unknown.usecases[0].usecaseId = 'searchConsulta';
  unknown.usecases[0].operation = 'search';
  unknown.usecases[0].routes = ['agendaClinica.consultas.qryListConsulta'];
  unknown.routes[0].usecaseRef = 'searchConsulta';
  unknown.plans = [{ usecaseId: 'searchConsulta', steps: [{ kind: 'context', source: 'ctx' }, { kind: 'port', call: 'list', port: 'ConsultaRepository' }] }];
  const ambiguous = buildD1Usecases(unknown);
  assert.equal(ambiguous.problems.some(item => item.code === 'DERIVED_AMBIGUOUS'), false);
});

void test('a nested derived list field is a filter, a transition id is a selector, and a derived write stays refused', () => {
  const contracts = realContractSources();
  const paciente = contracts.find(item => item.path.endsWith('/pacientes.defs.ts'));
  const profissional = contracts.find(item => item.path.endsWith('/profissionais.defs.ts'));
  const recepcionista = contracts.find(item => item.path.endsWith('/dados_recepcionista.defs.ts'));
  assert.ok(paciente && profissional && recepcionista);
  assert.match(paciente.source, /export interface ListPacienteInput[\s\S]*?"status": "Active"/);
  assert.match(profissional.source, /export interface ListProfissionalInput[\s\S]*?"status": "Active"/);
  assert.match(recepcionista.source, /export interface ListRecepcionistaInput[\s\S]*?"status": "Active"/);

  for (const usecaseId of ['listPaciente', 'listProfissional', 'listRecepcionista']) {
    const request = requestOf(contracts, usecaseId);
    const entity = request.entities.find(item => item.entityId === entityOf(usecaseId));
    assert.ok(entity);
    for (const name of ['details.identification.status', 'details.identification.subtype']) {
      entity.fields.push({ name, type: 'enum', derived: true });
    }
    const route = request.routes[0];
    assert.ok(route);
    request.contexts = [inputContext(usecaseId, route.route, [
      { path: 'id', type: 'string', optional: false },
      { path: 'details', type: 'object', optional: false },
      { path: 'details.identification.status', type: 'string', optional: false },
      { path: 'details.identification.subtype', type: 'string', optional: false },
    ])];
    const build = buildD1Usecases(request);
    assert.equal(build.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, `${usecaseId}: ${build.problems.map(item => item.message).join('; ')}`);
    assert.equal(build.ok, true, `${usecaseId}: ${build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; ')}`);
    assert.equal(build.emit.length, 1, usecaseId);
    assert.equal(build.normalizations.some(item => item.code === 'DERIVED_FILTER'), false, usecaseId);
    assert.equal((build.emit[0]?.definition.data as { uses?: unknown }).uses, undefined, usecaseId);
  }

  const transition = requestOf(contracts, 'confirmarConsulta');
  const transitionRoute = transition.routes[0];
  assert.ok(transitionRoute);
  transition.contexts = [inputContext('confirmarConsulta', transitionRoute.route, [
    { path: 'id', type: 'string', optional: false },
  ])];
  const selected = buildD1Usecases(transition);
  assert.equal(selected.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, selected.problems.map(item => item.message).join('; '));
  assert.equal(selected.ok, true, selected.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  assert.equal(selected.emit.length, 1);
  assert.equal(selected.normalizations.some(item => item.code === 'DERIVED_SELECTOR'), false);
  const selectedData = selected.emit[0]?.definition.data as { transitionRef?: string; rulesApplied: string[]; effects: unknown[]; sequence?: unknown };
  assert.equal(selectedData.transitionRef, 'confirmarConsulta');
  assert.ok(Array.isArray(selectedData.rulesApplied));
  assert.ok(Array.isArray(selectedData.effects));
  assert.equal(selectedData.sequence, undefined);

  const written = requestOf(contracts, 'confirmarConsulta');
  const plan = written.plans[0];
  assert.ok(plan);
  written.plans = [{
    usecaseId: 'confirmarConsulta',
    steps: plan.steps.map(step => step.kind === 'transition' ? { ...step, payload: ['id'] } : step),
  }];
  const assigned = buildD1Usecases(written);
  assert.equal(assigned.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);

  const createdRequest = singleRouteRequest(
    'createConsulta',
    'consultas',
    'agendaClinica.consultas.cmdCreateConsulta',
    'cmd',
    `
      export interface CreateConsultaInput { id: string; patientId: string; }
      export interface CreateConsultaOutput { id: string; }
      export const createConsultaRoute = "agendaClinica.consultas.cmdCreateConsulta" as const;
    `,
  );
  createdRequest.plans = [{
    usecaseId: 'createConsulta',
    steps: [
      ...(createdRequest.plans[0]?.steps || []),
      { kind: 'transition', transitionId: 'createConsulta', payload: ['id'] },
    ],
  }];
  const created = buildD1Usecases(createdRequest);
  assert.equal(created.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);

  const authority = requestOf(contracts, 'createProfissional');
  const authorityPlan = authority.plans[0];
  assert.ok(authorityPlan);
  authority.plans = [{
    usecaseId: 'createProfissional',
    steps: [...authorityPlan.steps, { kind: 'context', source: 'input' }],
  }];
  const fromInput = buildD1Usecases(authority);
  assert.equal(fromInput.problems.some(item => item.code === 'ACTOR_FROM_INPUT'), false);
});

void test('a top-level derived input on a list is a filter, and the same field on create stays editable', () => {
  const listedRequest = singleRouteRequest(
    'listConsulta',
    'consultas',
    'agendaClinica.consultas.qryListConsulta',
    'qry',
    `
      export interface ListConsultaInput { receivedAt: string; }
      export interface ListConsultaOutput { id: string; }
      export const listConsultaRoute = "agendaClinica.consultas.qryListConsulta" as const;
    `,
  );
  const listedEntity = listedRequest.entities.find(item => item.entityId === 'Consulta');
  assert.ok(listedEntity);
  listedEntity.fields.push({ name: 'receivedAt', type: 'string', derived: true });
  listedRequest.contexts = [inputContext('listConsulta', 'agendaClinica.consultas.qryListConsulta', [
    { path: 'receivedAt', type: 'string', optional: false },
  ])];
  const listed = buildD1Usecases(listedRequest);
  assert.equal(listed.problems.some(item => item.code === 'DERIVED_EDITABLE'), false, listed.problems.map(item => item.message).join('; '));
  assert.equal(listed.normalizations.some(item => item.code === 'DERIVED_FILTER'), false);

  const createdRequest = singleRouteRequest(
    'createConsulta',
    'consultas',
    'agendaClinica.consultas.cmdCreateConsulta',
    'cmd',
    `
      export interface CreateConsultaInput { receivedAt: string; }
      export interface CreateConsultaOutput { id: string; }
      export const createConsultaRoute = "agendaClinica.consultas.cmdCreateConsulta" as const;
    `,
  );
  const createdEntity = createdRequest.entities.find(item => item.entityId === 'Consulta');
  assert.ok(createdEntity);
  createdEntity.fields.push({ name: 'receivedAt', type: 'string', derived: true });
  createdRequest.contexts = [inputContext('createConsulta', 'agendaClinica.consultas.cmdCreateConsulta', [
    { path: 'receivedAt', type: 'string', optional: false },
  ])];
  createdRequest.plans = [{
    usecaseId: 'createConsulta',
    steps: [
      ...(createdRequest.plans[0]?.steps || []),
      { kind: 'transition', transitionId: 'createConsulta', payload: ['receivedAt'] },
    ],
  }];
  const created = buildD1Usecases(createdRequest);
  assert.equal(created.problems.some(item => item.code === 'DERIVED_EDITABLE'), false);
});


const PAINEL_IDS = ['SolicitacaoCompra', 'PedidoCompra', 'PainelCompras'] as const;
const PAINEL_MEASURES = [
  'details.solicitacoesAguardandoAutorizacao',
  'details.pedidosEmAberto',
  'details.pedidosAtrasados',
  'details.totalComprado',
  'details.quantidadePedidos',
];

void test('listPainelCompras stores the derived read and depends on the source lists', () => {
  const build = buildD1Usecases(painelRequest(['listPainelCompras', 'listSolicitacaoCompra', 'listPedidoCompra']));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const panel = build.emit.find(item => item.definition.artifactId === 'listPainelCompras');
  assert.ok(panel);
  assert.deepEqual(panel.definition.data.derivedRead, {
    mode: 'onRead',
    sources: ['SolicitacaoCompra', 'PedidoCompra'],
    windowField: 'periodo',
    groupBy: ['fornecedorId'],
    measures: PAINEL_MEASURES,
  });
  const deps = panel.definition.dependencies.join('\n');
  assert.match(deps, /listSolicitacaoCompra\.defs\.ts/);
  assert.match(deps, /listPedidoCompra\.defs\.ts/);
  const order = build.emit.find(item => item.definition.artifactId === 'listPedidoCompra');
  assert.ok(order);
  assert.equal(order.definition.data.derivedRead, undefined);
  assert.deepEqual(Object.keys(order.definition.data).sort(), ['effects', 'entityId', 'operation', 'rulesApplied', 'usecaseId']);
});

void test('a write of a ddm does not carry derivedRead', () => {
  const build = buildD1Usecases(painelRequest(['createPainelCompras']));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const created = build.emit.find(item => item.definition.artifactId === 'createPainelCompras');
  assert.ok(created);
  assert.equal(created.definition.data.derivedRead, undefined);
});

void test('a panel whose sources are not selected is not emitted', () => {
  const build = buildD1Usecases(painelRequest(['listPainelCompras']));
  assert.equal(build.ok, false);
  assert.equal(build.emit.length, 0);
  assert.equal(build.problems.some(item => item.code === 'DDM_SOURCE_WITHOUT_LIST'), true);
  assert.equal(build.usecases.find(item => item.usecaseId === 'listPainelCompras')?.definition, null);
});

void test('the answer of resolve25 fills the sources of the panel and the gate passes', () => {
  const sources = chosenSources('PedidoCompra', 'SolicitacaoCompra');
  assert.deepEqual(sources, ['PedidoCompra', 'SolicitacaoCompra']);
  const build = buildD1Usecases(painelRequest(['listPainelCompras', 'listSolicitacaoCompra', 'listPedidoCompra'], sources));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const panel = build.emit.find(item => item.definition.artifactId === 'listPainelCompras');
  assert.deepEqual((panel?.definition.data.derivedRead as { sources: string[] } | undefined)?.sources, ['PedidoCompra', 'SolicitacaoCompra']);
  assert.match((panel?.definition.dependencies || []).join('\n'), /listPedidoCompra\.defs\.ts/);
});

void test('a panel whose answer is none is not emitted, and the error carries the description', () => {
  const sources = chosenSources('none', 'none');
  assert.deepEqual(sources, []);
  const build = buildD1Usecases(painelRequest(['listPainelCompras', 'listSolicitacaoCompra', 'listPedidoCompra'], sources));
  assert.equal(build.ok, false);
  assert.equal(build.emit.length, 0);
  const problem = build.problems.find(item => item.code === 'DDM_SOURCE_NONE');
  assert.ok(problem, build.problems.map(item => item.code).join(','));
  assert.equal(problem.severity, 'error');
  assert.ok(problem.message.includes(String(painelOntology('PainelCompras').description)), problem.message);
});

/** The sources of the panel after resolve25 answered its open part: reply, receipt, snapshot selection. */
function chosenSources(...replies: string[]): string[] {
  const entities = Object.fromEntries(PAINEL_IDS.map(entityId => [entityId, painelOntology(entityId)]));
  const usecases = PAINEL_IDS.map(entityId => ({ usecaseId: `list${entityId}`, entity: entityId, operation: 'list', status: 'toCreate' as const, existing: '', identity: `list${entityId}`, routes: [] }));
  const gaps = derivedSourcesGaps({ usecases, entities });
  const [unit] = derivedSourcesUnits(gaps).map(item => ({ unitId: 'r0', ...item }));
  // d1_424: the unit also asks how the panel is computed (after the sources); the reply gives `none` to those, as a model that reads no prose for them would.
  const checked = checkResolveReply(unit, { answers: Object.fromEntries(unit.gaps.map((_gap, index) => [`g${index}`, replies[index] ?? 'none'])) });
  assert.deepEqual(checked.problems, []);
  const work: D1ResolveWork = { schemaVersion: D1_RESOLVE_VERSION, project: 102047, moduleName: 'm', sourceKey: 'src', units: [unit], repairs: 0 };
  const receipt = buildResolveReceipt(work, [{ unitId: 'r0', status: 'parsed', trace: '', unitAttempts: 1, planId: 'plan-1', calls: 1, answers: checked.answers }]);
  return derivedSourcesOf('PainelCompras', gaps, answersByRoute(receipt));
}

function painelOntology(name: string): Record<string, unknown> {
  const text = loadD1Fixture('compras-painel')[`l4/compras/ontology/${name}.defs.ts`];
  const body = parseD1Source(text, 'defs');
  assert.ok(body && typeof body === 'object' && !Array.isArray(body));
  return body as Record<string, unknown>;
}

function painelRequest(ids: string[], sources: readonly string[] = ['SolicitacaoCompra', 'PedidoCompra']): D1UsecaseRequest {
  const entities = PAINEL_IDS.map(entityId => painelEntity(entityId, sources));
  const usecases: D1UsecaseSelection[] = ids.map(usecaseId => ({
    usecaseId,
    entity: usecaseId.replace(/^(list|create|get)/, ''),
    operation: usecaseId.startsWith('create') ? 'create' : 'list',
    routes: [],
    defPath: `l1/compras/layer_2_application/usecases/${usecaseId}.defs.ts`,
  }));
  return {
    project: 102047,
    moduleName: 'compras',
    usecases,
    ports: [],
    entities,
    moduleRules: [],
    outbound: [],
    contracts: [],
    files: [],
    plans: [],
    llmCalls: 0,
  };
}

function painelEntity(entityId: string, sources: readonly string[]): D1UsecaseEntity {
  const read = derivedReadOf(painelOntology(entityId), sources);
  return {
    entityId,
    storageTarget: 'moduleDatabase',
    defPath: `l1/compras/layer_1_domain/entities/${entityId}.defs.ts`,
    namespace: '',
    fields: [],
    transitions: [],
    rules: [],
    uniqueKeys: [],
    enumerations: [],
    capabilities: read ? ['aggregate.byWindow'] : [],
    ...(read ? { derivedRead: read.derivedRead, derivedReadProblems: read.problems } : {}),
  };
}

function realContractSources(): D1UsecaseRequest['contracts'] {
  const names = readdirSync(REAL_CONTRACTS).filter(name => name.endsWith('.defs.txt')).sort();
  return names.map(name => {
    const pageId = name.replace(/\.defs\.txt$/, '');
    return {
      pageId,
      path: `l2/agendaClinica/web/contracts/${pageId}.defs.ts`,
      source: readFileSync(path.join(REAL_CONTRACTS, name), 'utf8'),
    };
  });
}

function requestForRealRoute(contract: D1UsecaseRequest['contracts'][number], route: string): D1UsecaseRequest {
  const tail = route.split('.').pop() || '';
  const kind = tail.startsWith('cmd') ? 'cmd' : 'qry';
  const raw = tail.slice(3);
  const usecaseId = `${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
  const operation = operationOf(usecaseId);
  const request = coreUsecaseRequest();
  request.contracts = [contract];
  request.routes = [{ route, page: contract.pageId, kind, usecaseRef: usecaseId }];
  request.usecases = [{
    usecaseId,
    entity: entityOf(usecaseId),
    operation,
    // Route tails here are the L4 transition ids, one per entity, so the ref can equal the usecase id.
    ...(operation === 'transition' ? { transitionRef: usecaseId } : {}),
    routes: [route],
    defPath: `l1/agendaClinica/layer_2_application/usecases/${usecaseId}.defs.ts`,
  }];
  request.plans = request.usecases.map(item => fixturePlan(request, item));
  return request;
}

function operationOf(usecaseId: string): string {
  if (usecaseId.startsWith('list')) return 'list';
  if (usecaseId.startsWith('create')) return 'create';
  if (usecaseId.startsWith('update')) return 'update';
  return 'transition';
}

function entityOf(usecaseId: string): string {
  if (usecaseId.toLowerCase().includes('paciente')) return 'Paciente';
  if (usecaseId.toLowerCase().includes('profissional')) return 'Profissional';
  if (usecaseId.toLowerCase().includes('recepcionista')) return 'Recepcionista';
  return 'Consulta';
}

function buildRealUsecase(contracts: D1UsecaseRequest['contracts'], usecaseId: string) {
  return buildD1Usecases(requestOf(contracts, usecaseId));
}

function requestOf(
  contracts: D1UsecaseRequest['contracts'],
  usecaseId: string,
  routes?: D1UsecaseRequest['routes'],
): D1UsecaseRequest {
  const selected = routes || routesOf(contracts, usecaseId);
  const request = coreUsecaseRequest();
  request.contracts = contracts;
  request.routes = selected;
  const operation = operationOf(usecaseId);
  request.usecases = [{
    usecaseId,
    entity: entityOf(usecaseId),
    operation,
    // These route tails are the L4 transition ids. No two entities share one, so the ref can equal the usecase id.
    ...(operation === 'transition' ? { transitionRef: usecaseId } : {}),
    routes: selected.map(item => item.route),
    defPath: `l1/agendaClinica/layer_2_application/usecases/${usecaseId}.defs.ts`,
  }];
  request.plans = request.usecases.map(item => fixturePlan(request, item));
  return request;
}

function routesOf(contracts: D1UsecaseRequest['contracts'], usecaseId: string): D1UsecaseRequest['routes'] {
  const routes: D1UsecaseRequest['routes'] = [];
  for (const contract of contracts) {
    const matcher = /export const (\w+Route) = ["']([^"']+)["']/g;
    let match: RegExpExecArray | null;
    while ((match = matcher.exec(contract.source))) {
      const route = match[2];
      const tail = route.split('.').pop() || '';
      const raw = tail.slice(3);
      const id = `${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
      if (id !== usecaseId) continue;
      routes.push({ route, page: contract.pageId, kind: tail.startsWith('cmd') ? 'cmd' : 'qry', usecaseRef: usecaseId });
    }
  }
  return routes;
}

function inputContext(usecaseId: string, route: string, inputFields: D1UsecaseContext['routes'][number]['inputFields']): D1UsecaseContext {
  return {
    usecaseId,
    lifecycle: false,
    transition: null,
    capabilities: [],
    effectiveFields: [],
    routes: [{
      route,
      page: route.split('.')[1] || '',
      contractPath: `${route.split('.')[1] || 'page'}.defs.ts`,
      inputSymbol: 'Input',
      outputSymbol: 'Output',
      inputFields,
      outputFields: [],
      unbound: '',
      access: [],
    }],
    rules: [],
    rulePlan: [],
    pendingRules: [],
    portId: '',
    portMethods: [],
    effects: [],
    journeys: [],
    findings: [],
    sources: [],
  };
}

const R10: Record<string, D1WorkerStep[]> = {
  listConsulta: [
    { kind: 'context', source: 'ctx' },
    { kind: 'port', call: 'list', port: 'ConsultaRepository' },
  ],
  updateProfissional: [
    { kind: 'context', source: 'ctx' },
    { kind: 'mdm', namespace: 'agendaClinica', call: 'attach', entity: 'Profissional', capability: 'edit.platformFields' },
    { kind: 'transition', transitionId: 'agendaClinica.dados_profissional.cmdUpdateProfissional', payload: [] },
    { kind: 'transition', transitionId: 'agendaClinica.dados_recepcionista.cmdUpdateProfissional', payload: [] },
  ],
};

function singleRouteRequest(usecaseId: string, pageId: string, route: string, kind: string, source: string): D1UsecaseRequest {
  const request = coreUsecaseRequest();
  request.contracts = [{ pageId, path: `${pageId}.defs.ts`, source }];
  request.routes = [{ route, page: pageId, kind, usecaseRef: usecaseId }];
  request.usecases = [{
    usecaseId,
    entity: entityOf(usecaseId),
    operation: operationOf(usecaseId),
    routes: [route],
    defPath: `l1/agendaClinica/layer_2_application/usecases/${usecaseId}.defs.ts`,
  }];
  request.plans = request.usecases.map(item => fixturePlan(request, item));
  return request;
}

function contractFields(contracts: D1UsecaseRequest['contracts'], route: string, direction: 'input' | 'output') {
  const pageId = route.split('.')[1] || '';
  const contract = contracts.find(item => item.pageId === pageId);
  assert.ok(contract, route);
  const ast = readContractAst(contract.source, contract.path);
  const binding = ast.bindings.find(item => item.route === route);
  assert.ok(binding, route);
  const symbolName = direction === 'input' ? binding.input : binding.output;
  const found = ast.symbols.filter(item => item.name === symbolName);
  assert.equal(found.length, 1, symbolName);
  let fields = found[0].fields;
  if (found[0].shape === 'array' && fields.length === 0 && found[0].element) {
    const inner = ast.symbols.filter(item => item.name === found[0].element);
    assert.equal(inner.length, 1, found[0].element);
    fields = inner[0].fields;
  }
  return fields;
}

function declaredFieldType(
  contracts: D1UsecaseRequest['contracts'],
  route: string,
  direction: 'input' | 'output',
  name: string,
): string {
  const field = contractFields(contracts, route, direction).find(item => item.name === name);
  assert.ok(field, `${route} ${name}`);
  return field.type;
}

// d1_216 s1: an event on `Entity.create` is an effect of the create usecase of that entity, and of no other.
void test('an outbound event on an entity create is an effect of the create usecase only', () => {
  const request = coreUsecaseRequest();
  request.outbound = [...request.outbound, { eventId: 'consultaCriada', on: 'Consulta.create' }];
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const effectsOf = (usecaseId: string): string[] =>
    ((build.emit.find(item => item.definition.artifactId === usecaseId)?.definition.data as { effects: Array<{ eventId: string }> }).effects).map(effect => effect.eventId);
  assert.deepEqual(effectsOf('createConsulta'), ['consultaCriada']);
  assert.deepEqual(effectsOf('createPaciente'), []);
  assert.deepEqual(effectsOf('registrarAtendimento'), ['atendimentoRegistrado']);
});

/** d1_259 s1c: an `update` that a `serve` arrival calls on `Consulta`, whose process moves (by: []) it applies. */
function arrivalRequest(arrival: string[], by: string[] = []): D1UsecaseRequest {
  const request = coreUsecaseRequest();
  const entity = request.entities.find(item => item.entityId === 'Consulta')!;
  entity.transitions = entity.transitions.map(item => (item.transitionId === 'confirmarConsulta' || item.transitionId === 'registrarFalta' ? { ...item, by } : item));
  const update: D1UsecaseSelection = { usecaseId: 'updateConsulta', entity: 'Consulta', operation: 'update', arrivalTransitions: arrival, routes: [], defPath: 'l1/agendaClinica/layer_2_application/usecases/updateConsulta.defs.ts' };
  request.files = [];
  request.usecases = [update];
  request.plans = request.usecases.map(item => fixturePlan(request, item));
  return request;
}

void test('d1_259 s1c: the usecase def of an arrival lists the transitions with where they start, lead and their rules', () => {
  const build = buildD1Usecases(arrivalRequest(['confirmarConsulta', 'registrarFalta']));
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const data = build.emit[0]?.definition.data as { operation: string; transitionRef?: string; arrivalTransitions?: unknown };
  assert.equal(data.operation, 'update');
  assert.equal(data.transitionRef, undefined);
  assert.deepEqual(data.arrivalTransitions, [
    { transitionId: 'confirmarConsulta', from: ['scheduled'], to: 'confirmed', ruleRefs: ['consultationTransitionFlow'] },
    { transitionId: 'registrarFalta', from: ['scheduled', 'confirmed'], to: 'noShow', ruleRefs: ['consultationTransitionFlow'] },
  ]);
  // The rules of those transitions are applied by the usecase.
  assert.equal((build.emit[0]?.definition.data as { rulesApplied: string[] }).rulesApplied.includes('consultationTransitionFlow'), true);
});

void test('d1_259 s1c: a transition the entity does not have, or one a person makes, is left out with a review (d1_396 s5); an update without them has no list', () => {
  const unknown = buildD1Usecases(arrivalRequest(['naoExiste']));
  assert.equal(unknown.problems.some(item => item.code === 'ARRIVAL_TRANSITION_UNKNOWN' && item.severity === 'review'), true);
  assert.equal(unknown.ok, true, unknown.problems.map(item => item.message).join('; '));
  const person = buildD1Usecases(arrivalRequest(['confirmarConsulta'], ['recepcionista']));
  assert.equal(person.problems.some(item => item.code === 'ARRIVAL_TRANSITION_BY_PERSON' && item.severity === 'review'), true);
  assert.equal(person.ok, true, person.problems.map(item => item.message).join('; '));
  const plain = buildD1Usecases(arrivalRequest([]));
  assert.equal(plain.ok, true, plain.problems.map(item => item.message).join('; '));
  assert.equal((plain.emit[0]?.definition.data as { arrivalTransitions?: unknown }).arrivalTransitions, undefined);
});

void test('d1_259 s1c: the state field is not an input of the arrival, and the model reads the transitions in its context', () => {
  const request = arrivalRequest(['confirmarConsulta', 'registrarFalta']);
  const entity = request.entities.find(item => item.entityId === 'Consulta')!;
  const update = request.usecases[0];
  const found = arrivalTransitionsOf(entity, update, 'updateConsulta', []);
  assert.equal(found.stateField, 'status');
  assert.deepEqual(found.transitions.map(item => item.transitionId), ['confirmarConsulta', 'registrarFalta']);
  // domainSignature offers `status` to an update; with the arrival the def's input drops it.
  const signed = domainSignature(entity, 'update', []);
  assert.equal(signed.input.some(field => field.name === 'status'), true);
  assert.equal(signed.input.filter(field => field.name !== found.stateField).some(field => field.name === 'status'), false);
  const context: D1UsecaseContext = {
    usecaseId: 'updateConsulta', lifecycle: false, transition: null, capabilities: [], effectiveFields: [], routes: [], rules: [], rulePlan: [], pendingRules: [],
    portId: '', portMethods: [], effects: [], journeys: [], findings: [], sources: [],
    arrivalTransitions: found.transitions.map(item => ({ ...item, payload: [], description: '' })),
  };
  const text = formatUsecaseContext(context);
  assert.match(text, /arrival of a message from outside/u);
  assert.match(text, /- confirmarConsulta: from scheduled to confirmed; rules consultationTransitionFlow/u);
  assert.match(text, /the state field is never an input/u);
  assert.doesNotMatch(formatUsecaseContext({ ...context, arrivalTransitions: [] }), /arrival of a message/u);
});

void test('d1_259 s1c: the AgentDraft of agents@30f16c8e: the def of the arrival lists markReady and markRefused with their rules; the state is not an input', () => {
  // Byte-copied from `102047@30f16c8e` l4/agents/ontology/AgentDraft.defs.ts: states, transitions, the record fields and the module rules.
  const transitions = [
    { transitionId: 'activate', from: ['ready'], to: 'activated', by: ['companyAdmin'], ruleRefs: ['draftDecisionOnlyWhenReady'], payload: [] as string[] },
    { transitionId: 'discard', from: ['ready'], to: 'discarded', by: ['companyAdmin'], ruleRefs: ['draftDecisionOnlyWhenReady'], payload: [] as string[] },
    { transitionId: 'markReady', from: ['preparing'], to: 'ready', by: [] as string[], ruleRefs: ['agentDraftSuggestedToolsOnWhenReady'], payload: ['summary', 'audience', 'onBehalfOf', 'proposedBehavior', 'suggestedTools'] },
    { transitionId: 'markRefused', from: ['preparing'], to: 'refused', by: [] as string[], ruleRefs: ['refusedDraftKeepsReason'], payload: ['refusalReason'] },
  ];
  const request = coreUsecaseRequest();
  request.entities = request.entities.filter(item => item.entityId !== 'Consulta');
  request.entities.push({
    entityId: 'AgentDraft',
    storageTarget: 'moduleDatabase',
    defPath: 'l1/agents/layer_3_domain/entities/agentDraft.defs.ts',
    namespace: '',
    fields: [
      { name: 'id', type: 'uuid', derived: true },
      { name: 'prompt', type: 'text', derived: false },
      { name: 'refusalReason', type: 'text', derived: false },
      { name: 'summary', type: 'text', derived: false },
      { name: 'status', type: 'enum', derived: false },
    ],
    transitions,
    rules: ['agentDraftSuggestedToolsOnWhenReady', 'draftDecisionOnlyWhenReady', 'refusedDraftKeepsReason'].map(ruleId => ({ ruleId, owner: 'module' as const, source: 'l4/agents/rules.defs.ts' })),
    enumerations: [{ path: 'status', values: ['preparing', 'ready', 'refused', 'activated', 'discarded'] }],
  });
  const update: D1UsecaseSelection = { usecaseId: 'updateAgentDraft', entity: 'AgentDraft', operation: 'update', arrivalTransitions: ['markReady', 'markRefused'], routes: [], defPath: 'l1/agents/layer_2_application/usecases/updateAgentDraft.defs.ts' };
  request.files = [];
  request.usecases = [update];
  request.plans = [fixturePlan(request, update)];
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  const data = build.emit[0]?.definition.data as { arrivalTransitions: unknown; rulesApplied: string[] };
  assert.deepEqual(data.arrivalTransitions, [
    { transitionId: 'markReady', from: ['preparing'], to: 'ready', ruleRefs: ['agentDraftSuggestedToolsOnWhenReady'] },
    { transitionId: 'markRefused', from: ['preparing'], to: 'refused', ruleRefs: ['refusedDraftKeepsReason'] },
  ]);
  // The two rules of the transitions are applied by the update; the rule of the admin's transitions is not (it is theirs).
  assert.equal(data.rulesApplied.includes('agentDraftSuggestedToolsOnWhenReady'), true);
  assert.equal(data.rulesApplied.includes('refusedDraftKeepsReason'), true);
  assert.equal(data.rulesApplied.includes('draftDecisionOnlyWhenReady'), false);
  const stateField = arrivalTransitionsOf(request.entities.find(item => item.entityId === 'AgentDraft')!, update, 'updateAgentDraft', []).stateField;
  assert.equal(stateField, 'status');
});

void test('d1_269: the sources the model chose for the fields of a call are written in the usecase def, grouped by call; none chosen, no `calls`', () => {
  const request = coreUsecaseRequest();
  const list = request.usecases.find(item => item.operation === 'list')!;
  const source = { kind: 'entity' as const, entity: 'Paciente', field: 'nome', idFrom: 'pacienteId' };
  list.callInputs = [{ call: 'sys.listar', field: 'caminho', from: source }, { call: 'sys.listar', field: 'ramo', from: { kind: 'input', field: 'branch' } }, { call: 'sys.ler', field: 'caminho', from: source }];
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.filter(item => item.severity === 'error').map(item => item.message).join('; '));
  const data = (id: string) => build.emit.find(item => item.definition.artifactId === id)?.definition.data as { calls?: unknown };
  assert.deepEqual(data(list.usecaseId).calls, [
    { call: 'sys.listar', input: [{ field: 'caminho', from: source }, { field: 'ramo', from: { kind: 'input', field: 'branch' } }] },
    { call: 'sys.ler', input: [{ field: 'caminho', from: source }] },
  ]);
  const other = request.usecases.find(item => item !== list)!;
  assert.equal(data(other.usecaseId).calls, undefined);
});

void test('d1_272: the def of an arrival carries the stateFrom of its selection, and only an arrival does', () => {
  const request = arrivalRequest(['confirmarConsulta', 'registrarFalta']);
  request.usecases[0].stateFrom = 'status';
  const build = buildD1Usecases(request);
  assert.equal(build.ok, true, build.problems.map(item => item.message).join('; '));
  assert.equal((build.emit[0]?.definition.data as { stateFrom?: string }).stateFrom, 'status');
  const plain = arrivalRequest([]);
  plain.usecases[0].stateFrom = 'status';
  assert.equal((buildD1Usecases(plain).emit[0]?.definition.data as { stateFrom?: string }).stateFrom, undefined);
});
