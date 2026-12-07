/// <mls fileReference="_102021_/l2/agentDefsL1/steps/support70/processes.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { installStudio, seed } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { fileInfoFromDisplay } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';
import { seedD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import type { D1SelectedUsecase } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { workflowProcessIssues } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';
import { D1_RESOLVE_VERSION } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { arrivalUpserts, inboundOperation, occurrenceOf, processesOf, stateFieldOf } from '/_102021_/l2/agentDefsL1/steps/support70/io.js';

const PROJECT = 102047;

/** Every derived operation except `ItemChecklist.update` has a selected usecase. */
function selectedExceptChecklist(): D1SelectedUsecase[] {
  const rows: Array<[string, string, string?]> = [
    ['Tarefa', 'create'],
    ['Tarefa', 'update'],
    ['Tarefa', 'transition', 'iniciar'],
    ['Tarefa', 'transition', 'enviarParaRevisao'],
    ['Tarefa', 'transition', 'aceitar'],
    ['Tarefa', 'transition', 'devolver'],
    ['Tarefa', 'transition', 'cancelar'],
    ['AvisoVencimento', 'create'],
  ];
  return rows.map(([entity, operation, transitionRef]) => ({
    usecaseId: transitionRef ? `${entity}.${transitionRef}` : `${entity}.${operation}`,
    entity,
    operation,
    transitionRef,
    status: 'toCreate',
    existing: '',
    identity: transitionRef ? `${entity}.${transitionRef}` : `${entity}.${operation}`,
    routes: [],
  }));
}

void test('tarefas cicloTarefa and avisoDiario plans come from the frozen fixture', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'tarefas-7495be0', PROJECT);
  const plans = await processesOf(PROJECT, 'tarefas', selectedExceptChecklist());
  const ciclo = plans.find(plan => plan.processId === 'cicloTarefa');
  const aviso = plans.find(plan => plan.processId === 'avisoDiario');
  assert.ok(ciclo);
  assert.ok(aviso);
  assert.equal(ciclo.occurrence, 'Tarefa');
  assert.deepEqual(ciclo.functions, [
    'abrirOcorrenciaTarefa',
    'avancarEtapaTarefa',
    'reatribuirQuemAge',
    'resolverQuemAgeAgora',
  ]);
  assert.deepEqual(ciclo.operations, [
    { operation: 'ItemChecklist.update', steps: ['journey:executarTarefa/marcarChecklist'], selected: false },
    { operation: 'Tarefa.aceitar', steps: ['journey:revisarTarefa/aceitarTarefa'], selected: true },
    {
      operation: 'Tarefa.cancelar',
      steps: ['journey:cancelarTarefaCriador/cancelarCriada', 'journey:cancelarTarefaGestor/cancelarPeloGestor'],
      selected: true,
    },
    { operation: 'Tarefa.create', steps: ['journey:criarTarefa/preencherTarefa'], selected: true },
    { operation: 'Tarefa.devolver', steps: ['journey:revisarTarefa/devolverTarefa'], selected: true },
    {
      operation: 'Tarefa.enviarParaRevisao',
      steps: ['journey:executarTarefa/enviarRevisao', 'journey:retomarTarefaDevolvida/reenviarRevisao'],
      selected: true,
    },
    { operation: 'Tarefa.iniciar', steps: ['journey:executarTarefa/iniciarTarefa'], selected: true },
    {
      operation: 'Tarefa.update',
      steps: [
        'journey:retomarTarefaDevolvida/ajustarCampos',
        'journey:reatribuirTarefaCriador/trocarResponsavel',
        'journey:reatribuirTarefaGestor/reatribuir',
      ],
      selected: true,
    },
  ]);
  assert.equal(ciclo.operations.some(row => row.steps.some(step => step.includes('editarTarefa'))), false);
  assert.equal(aviso.occurrence, 'AvisoVencimento');
  assert.deepEqual(aviso.functions, ['gerarAvisosDiarios', 'resolverResponsaveisComVencimento']);
  assert.deepEqual(aviso.operations, [
    { operation: 'AvisoVencimento.create', steps: ['task:gerarAvisos'], selected: true },
  ]);
});

void test('mensalidadesAcademia scheduled alert process has no occurrence', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'mensalidadesAcademia-7495be0', PROJECT);
  const plans = await processesOf(PROJECT, 'mensalidadesAcademia', []);
  assert.equal(plans.length, 1);
  assert.equal(plans[0].processId, 'geracaoMensalMensalidades');
  assert.equal(plans[0].occurrence, '');
  assert.deepEqual(plans[0].operations, []);
});

void test('d1_232: the arrival that starts a process says create and update on an entity: the process plan has both operations, whatever its tasks say', async () => {
  const host = installStudio(PROJECT);
  const workflows = 'export const workflows = {"processes":[{"processId":"refresh","trigger":{"kind":"event","event":"sys.arrived"},"tasks":[{"taskId":"rebuild","kind":"mechanical","entityRef":"Item","effect":"update"}],"functions":[]}]} as const;\n';
  seed(host, fileInfoFromDisplay(PROJECT, 'l4/sample/workflows.defs.ts')!, workflows);
  const usecase = (entity: string, operation: string): D1SelectedUsecase => ({ usecaseId: `${operation}${entity}`, entity, operation, status: 'toCreate', existing: '', identity: `${operation}${entity}`, routes: [] });
  const selected = [usecase('Item', 'create'), usecase('Item', 'update')];
  const alone = await processesOf(PROJECT, 'sample', selected, new Set(['sys.arrived']));
  assert.deepEqual(alone[0].operations, [{ operation: 'Item.update', steps: ['task:rebuild'], selected: true }]);
  const arrivals = arrivalUpserts([{ serves: 'sys.arrived', upserts: [{ entityId: 'Item' }] }, { consumes: 'other.thing', upserts: [{ entityId: 'Else' }] }, { serves: 'x.y' }]);
  assert.deepEqual([...arrivals], [['sys.arrived', ['Item']], ['other.thing', ['Else']]]);
  const both = await processesOf(PROJECT, 'sample', selected, new Set(['sys.arrived']), arrivals);
  assert.deepEqual(both[0].operations, [
    { operation: 'Item.create', steps: ['task:rebuild'], selected: true },
    { operation: 'Item.update', steps: ['task:rebuild'], selected: true },
  ]);
});

void test('d1_232: the consumer of an inbound line is read through the one reader: per entity effects, the old line, and a line that writes nothing', () => {
  const selected: D1SelectedUsecase[] = [
    { usecaseId: 'createItem', entity: 'Item', operation: 'create', status: 'toCreate', existing: '', identity: 'createItem', routes: [] },
    { usecaseId: 'updateItem', entity: 'Item', operation: 'update', status: 'toCreate', existing: '', identity: 'updateItem', routes: [] },
    { usecaseId: 'createOther', entity: 'Other', operation: 'create', status: 'toCreate', existing: '', identity: 'createOther', routes: [] },
  ];
  const upsert = inboundOperation({ id: 'e1', entityEffects: [{ entityId: 'Item', effects: ['create', 'update'] }, { entityId: 'Other', effects: ['create'] }] }, selected);
  assert.deepEqual(upsert?.operations, ['createItem', 'updateItem', 'createOther']);
  assert.equal(upsert?.consumer, 'createItem');
  assert.deepEqual(inboundOperation({ id: 'e1', writes: ['Item', 'Other'], effect: 'create' }, selected)?.operations, ['createItem', 'createOther']);
  assert.deepEqual(inboundOperation({ id: 'e1', entityEffects: [] }, selected)?.operations, []);
});

// d1_275: the plan says which arrival each function receives, from the L4 field and not from the prose.
void test('d1_275 (on 2e3e5a1b): the plan of virtualEmployeeCreation says receiveDraftOutcome receives cm.agentDraftReady', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'agents-2e3e5a1b', PROJECT);
  const plans = await processesOf(PROJECT, 'agents', []);
  assert.deepEqual(plans.find(plan => plan.processId === 'virtualEmployeeCreation')?.receives, [{ function: 'receiveDraftOutcome', arrival: 'cm.agentDraftReady' }]);
  assert.deepEqual(plans.find(plan => plan.processId === 'toolCatalogRefresh')?.receives, []);
});

void test('d1_275: data.receives names a function of the process and an arrival, once each', () => {
  const base = { processId: 'p', trigger: { kind: 'manual', actorRef: 'admin' }, functions: ['receive', 'other'], operations: [{ operation: 'AgentDraft.create', steps: ['task:a'] }] };
  assert.deepEqual(workflowProcessIssues({ ...base, receives: [{ function: 'receive', arrival: 'cm.agentDraftReady' }] }), []);
  assert.deepEqual(workflowProcessIssues(base), []);
  assert.ok(workflowProcessIssues({ ...base, receives: [] }).length > 0, 'a present list is not empty');
  assert.ok(workflowProcessIssues({ ...base, receives: [{ function: 'nope', arrival: 'cm.agentDraftReady' }] }).some(item => item.includes('not in data.functions')));
  assert.ok(workflowProcessIssues({ ...base, receives: [{ function: 'receive', arrival: 'not an arrival' }] }).some(item => item.includes('<connectionId>.<operationId>')));
  assert.ok(workflowProcessIssues({ ...base, receives: [{ function: 'receive', arrival: 'cm.a' }, { function: 'other', arrival: 'cm.a' }] }).some(item => item.startsWith('Duplicate')));
});


// d1_281 s2 (measured on 102047@6b9297d7 with the generator of the HEAD): the port of AgentDraft came out without `update` and the process named no usecase for the
// create of AgentTool, because the arrival `cm.agentDraftReady` (AgentDraft update, AgentTool create) is received by a function of the process, which owns it
// (d1_275), and only the arrival that starts a process (d1_232) was read for what it writes.
void test('d1_281 (on 2e3e5a1b): the process that receives cm.agentDraftReady has AgentDraft.update and AgentTool.create among its operations', async () => {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'agents-2e3e5a1b', PROJECT);
  const selected = ['create', 'update'].map(operation => ({ usecaseId: `${operation}AgentTool`, entity: 'AgentTool', operation, status: 'toCreate' as const, existing: '', identity: `${operation}AgentTool`, routes: [] }));
  const plan = (await processesOf(PROJECT, 'agents', selected)).find(item => item.processId === 'virtualEmployeeCreation')!;
  assert.deepEqual(plan.receives, [{ function: 'receiveDraftOutcome', arrival: 'cm.agentDraftReady' }]);
  const line = (operation: string) => plan.operations.find(item => item.operation === operation);
  assert.ok(line('AgentDraft.update'), 'the arrival updates the draft');
  assert.equal(line('AgentDraft.update')?.selected, false, 'no usecase of the pool does it: the process applies it through the port');
  assert.equal(line('AgentTool.create')?.selected, true, 'createAgentTool is the usecase of the create');
  assert.equal(line('AgentTool.create')?.steps.every(step => step.startsWith('task:')), true);
  // A process that receives nothing is not touched.
  const other = (await processesOf(PROJECT, 'agents', selected)).find(item => item.processId === 'toolCatalogRefresh')!;
  assert.deepEqual(other.receives, []);
  assert.equal(other.operations.some(item => item.operation === 'AgentDraft.update'), false);
});

// d1_418 s2: `processesOf` reads the answer of resolve25 from the receipt, by code, for a process started by a transition of the module's own ontology.
function openerHost() {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, 'tarefas-7495be0', PROJECT);
  const workflows = Object.values(host.files).find(file => file.project === PROJECT && file.level === 4 && file.folder === 'tarefas' && file.shortName === 'workflows');
  assert.ok(workflows);
  workflows.content = workflows.content.replace('"kind": "manual",\n        "actorRef": "membroEquipe"', '"kind": "event",\n        "event": "Tarefa.iniciar"');
  assert.notEqual(workflows.content, undefined);
  return host;
}

const TAREFA_ENTITIES = { Tarefa: { entityId: 'Tarefa', record: { fields: { situacao: { type: 'enum', values: [{ value: 'aberta' }, { value: 'emAndamento' }] }, prioridade: { type: 'enum', values: [{ value: 'alta' }, { value: 'baixa' }] } } }, lifecycleStates: [{ state: 'aberta' }, { state: 'emAndamento' }], transitions: [{ transitionId: 'iniciar', from: ['aberta'], to: 'emAndamento', description: 'Start the task.' }] } };

function receiptWith(choice: string | null, route = 'processOpener:cicloTarefa') {
  return {
    schemaVersion: D1_RESOLVE_VERSION,
    project: PROJECT,
    moduleName: 'tarefas',
    sourceKey: 'k',
    llmCalls: 1,
    routes: choice === null ? [] : [{ route, pageId: 'processOpener', answers: [{ path: route.slice('processOpener:'.length), kind: 'processOpener' as const, choice, call: 'resolve25-worker-r0', gapKey: 'g' }] }],
  };
}

void test('d1_418 s2: the plan of a process started by an own transition carries opens from the receipt', async () => {
  openerHost();
  const plans = await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), TAREFA_ENTITIES, receiptWith('abrirOcorrenciaTarefa'));
  const ciclo = plans.find(plan => plan.processId === 'cicloTarefa');
  assert.deepEqual(ciclo?.opens, { event: 'Tarefa.iniciar', function: 'abrirOcorrenciaTarefa', input: { id: 'Tarefa.id', from: 'Tarefa.situacao' } });
  assert.equal(ciclo?.opensUnanswered, undefined);
  const aviso = plans.find(plan => plan.processId === 'avisoDiario');
  assert.equal(aviso?.opens, undefined);
  assert.equal(aviso?.opensUnanswered, undefined);
});

void test('d1_418 s2: no row, none, or a function the process does not have is unanswered, never a guess', async () => {
  openerHost();
  for (const receipt of [null, receiptWith(null), receiptWith('none'), receiptWith('notAFunction')]) {
    const plans = await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), TAREFA_ENTITIES, receipt);
    const ciclo = plans.find(plan => plan.processId === 'cicloTarefa');
    assert.equal(ciclo?.opens, undefined);
    assert.equal(ciclo?.opensUnanswered, true);
  }
});

void test('d1_418 s2: a trigger that is not a transition of the own ontology has no question, so neither field', async () => {
  openerHost();
  const plans = await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), {}, receiptWith('abrirOcorrenciaTarefa'));
  const ciclo = plans.find(plan => plan.processId === 'cicloTarefa');
  assert.equal(ciclo?.opens, undefined);
  assert.equal(ciclo?.opensUnanswered, undefined);
});

void test('d1_418 s2: the def accepts opens with a function of the process and refuses the rest', () => {
  const base = { processId: 'p', trigger: { kind: 'event', event: 'Order.submit' }, functions: ['open', 'other'], operations: [{ operation: 'Order.create', steps: ['task:a'] }] };
  assert.deepEqual(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'open' } }), []);
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'nope' } }).some(item => item.includes('not in data.functions')));
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'submit', function: 'open' } }).some(item => item.includes('<Entity>.<transition>')));
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'open', extra: 1 } }).length > 0);
  assert.ok(workflowProcessIssues({ ...base, opens: 'open' }).length > 0);
});

void test('d1_418 s2b: the state field is the one enum field that covers every lifecycle state, else none', () => {
  const lifecycleStates = [{ state: 'a' }, { state: 'b' }];
  assert.equal(stateFieldOf({ record: { fields: { stage: { type: 'enum', values: [{ value: 'a' }, { value: 'b' }, { value: 'c' }] }, kind: { type: 'enum', values: [{ value: 'x' }] }, note: { type: 'text' } } }, lifecycleStates }), 'stage');
  assert.equal(stateFieldOf({ record: { fields: { stage: { type: 'enum', values: ['a', 'b'] } } }, lifecycleStates }), 'stage', 'plain string values too');
  assert.equal(stateFieldOf({ record: { fields: { one: { type: 'enum', values: ['a', 'b'] }, two: { type: 'enum', values: ['a', 'b', 'c'] } } }, lifecycleStates }), '', 'two candidates: no guess');
  assert.equal(stateFieldOf({ record: { fields: { stage: { type: 'enum', values: ['a'] } } }, lifecycleStates }), '', 'does not cover every state');
  assert.equal(stateFieldOf({ record: { fields: { stage: { type: 'enum', values: ['a', 'b'] } } } }), '', 'no lifecycle');
  assert.equal(stateFieldOf(undefined), '');
});

void test('d1_418 s2b: the def accepts opens.input as <Entity>.<field> twice and refuses the rest', () => {
  const base = { processId: 'p', trigger: { kind: 'event', event: 'Order.submit' }, functions: ['open'], operations: [{ operation: 'Order.create', steps: ['task:a'] }] };
  assert.deepEqual(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'open', input: { id: 'Order.id', from: 'Order.stage' } } }), []);
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'open', input: { id: 'id', from: 'Order.stage' } } }).some(item => item.includes('<Entity>.<field>')));
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'open', input: { id: 'Order.id' } } }).length > 0);
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'open', input: { id: 'Order.id', from: 'Order.stage', x: 'Order.y' } } }).length > 0);
});

void test('d1_410: the occurrence of an event process is the entity of its prefix only when the module has that entity; otherwise it is the record of the first task', () => {
  const entities = { Order: {}, Line: {} };
  const task = { taskId: 'sync', kind: 'mechanical', entityEffects: [{ entityId: 'Line', effects: ['update'] }] };
  const acts = new Map();
  // `<Entity>.<action>` of the module: the entity, as before (not served, not a connection).
  assert.equal(occurrenceOf({ kind: 'event', event: 'Order.close' }, [task], acts, new Set(), entities), 'Order');
  // The prefix is the module that publishes the event, or a connection nobody serves: no entity of the module, so the first task's record.
  assert.equal(occurrenceOf({ kind: 'event', event: 'publisher.changed' }, [task], acts, new Set(), entities), 'Line');
  assert.equal(occurrenceOf({ kind: 'event', event: 'channel.send' }, [task], acts, new Set(), entities), 'Line');
  // An event a connection serves: the first task's record, as before.
  assert.equal(occurrenceOf({ kind: 'event', event: 'channel.send' }, [task], acts, new Set(['channel.send']), entities), 'Line');
  // No first task to say it: no occurrence, never the prefix.
  assert.equal(occurrenceOf({ kind: 'event', event: 'publisher.changed' }, [], acts, new Set(), entities), '');
  // Not an event: unchanged.
  assert.equal(occurrenceOf({ kind: 'manual' }, [task], acts, new Set(), entities), 'Line');
});

// d1_431: a process started by a transition of the module's own ontology that declares no function: the function that opens it is named by code, with no question.
function noFunctionHost() {
  const host = openerHost();
  const workflows = Object.values(host.files).find(file => file.project === PROJECT && file.level === 4 && file.folder === 'tarefas' && file.shortName === 'workflows');
  assert.ok(workflows);
  const match = /^([\s\S]*?=\s*)(\{[\s\S]*\})(\s*as const[\s\S]*)$/u.exec(workflows.content);
  assert.ok(match);
  const body = JSON.parse(match[2]) as { processes: Array<{ processId: string; functions?: unknown[] }> };
  const ciclo = body.processes.find(item => item.processId === 'cicloTarefa');
  assert.ok(ciclo);
  ciclo.functions = [];
  workflows.content = `${match[1]}${JSON.stringify(body, null, 2)}${match[3]}`;
  return host;
}

void test('d1_431: a process of an own transition with no function in the L4 gets opens.generated, with no question and no opensUnanswered', async () => {
  noFunctionHost();
  const plans = await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), TAREFA_ENTITIES, null);
  const ciclo = plans.find(plan => plan.processId === 'cicloTarefa');
  assert.deepEqual(ciclo?.functions, []);
  assert.deepEqual(ciclo?.opens, { event: 'Tarefa.iniciar', function: 'openCicloTarefa', input: { id: 'Tarefa.id', from: 'Tarefa.situacao' }, generated: true });
  assert.equal(ciclo?.opensUnanswered, undefined);
  // The same with a receipt: the process has nothing to choose, so the receipt changes nothing.
  const withReceipt = (await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), TAREFA_ENTITIES, receiptWith('anything'))).find(plan => plan.processId === 'cicloTarefa');
  assert.deepEqual(withReceipt?.opens, ciclo?.opens);
  // A scheduled process and a process that is not started by an own transition get nothing.
  assert.equal(plans.find(plan => plan.processId === 'avisoDiario')?.opens, undefined);
  const foreign = (await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), {}, null)).find(plan => plan.processId === 'cicloTarefa');
  assert.equal(foreign?.opens, undefined);
});

void test('d1_431: a process with a function keeps what it had (the answer, or opensUnanswered)', async () => {
  openerHost();
  const answered = (await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), TAREFA_ENTITIES, receiptWith('abrirOcorrenciaTarefa'))).find(plan => plan.processId === 'cicloTarefa');
  assert.deepEqual(answered?.opens, { event: 'Tarefa.iniciar', function: 'abrirOcorrenciaTarefa', input: { id: 'Tarefa.id', from: 'Tarefa.situacao' } });
  const unanswered = (await processesOf(PROJECT, 'tarefas', selectedExceptChecklist(), new Set(), new Map(), TAREFA_ENTITIES, null)).find(plan => plan.processId === 'cicloTarefa');
  assert.equal(unanswered?.opens, undefined);
  assert.equal(unanswered?.opensUnanswered, true);
});

void test('d1_431: the def accepts a generated opener that is not a function of the L4, and only that', () => {
  const base = { processId: 'p', trigger: { kind: 'event', event: 'Order.submit' }, functions: [], operations: [{ operation: 'Order.create', steps: ['task:a'] }] };
  assert.deepEqual(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'openP', generated: true } }), []);
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'openP' } }).some(item => item.includes('not in data.functions')));
  assert.ok(workflowProcessIssues({ ...base, opens: { event: 'Order.submit', function: 'openP', generated: false } }).length > 0);
  assert.ok(workflowProcessIssues({ ...base, functions: ['openP'], opens: { event: 'Order.submit', function: 'openP', generated: true } }).some(item => item.includes('must not be in data.functions')));
});
