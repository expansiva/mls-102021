/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/context.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { parseDefinitionExport, usecasePlan } from '/_102021_/l2/agentMaterializeL1/emitters/usecaseIntent.js';
import { usecaseGate } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { rulesNotEmitted, rulesToEnforce, rulesUnbound } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { derivedReadSection, derivedReadValue, entityNames, loadUsecaseContext, usecaseAnswerProblems } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/context.js';

const PROJECT = 102099;
const MODULE = 'fila';

function keyOf(info: M12FileInfo): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function ontology(value: unknown): string {
  return `export const definition = ${JSON.stringify(value)} as const;\n`;
}

const TAREFA_ONTOLOGY = ontology({
  title: 'Tarefa',
  record: { fields: { details: { fields: { atrasada: { type: 'boolean', derived: true } } } } },
});
const PARTICIPANTE_ONTOLOGY = ontology({
  title: 'Participante',
  subtype: 'Person',
  record: { fields: { details: { fields: { identification: { fields: { status: { type: 'string', derived: true } } } } } } },
});
const MDM_ONTOLOGY = ontology({
  groups: { identification: { fields: { name: { type: 'string' }, status: { type: 'string' } } } },
  subtypes: { Person: { fields: { privacyConsent: { type: 'boolean' } } } },
});
const RULES = `export const rules = ${JSON.stringify({ rules: { criadorPodeCriar: 'O participante que cria pode criar.' } })} as const;\n`;

function unit(artifactType: string, artifactId: string, data: Record<string, unknown>, outputRef: string, dependencies: string[] = []): M12Unit {
  const definition = { artifactType, artifactId, moduleName: MODULE, data, dependencies };
  return { definition, declared: definition, outputRef, defRef: outputRef.replace(/\.ts$/u, '.defs.ts'), output: { project: PROJECT, level: 1, folder: '', shortName: artifactId, extension: '.ts' } } as unknown as M12Unit;
}

test('an MDM entity a rule cites is read from the platform, and its derived fields are not gated', async () => {
  const previous = globalThis.mls;
  const rulesInfo: M12FileInfo = { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' };
  const rulesFile = { ...rulesInfo, status: 'changed', getContent: async () => RULES, getValueInfo: async () => ({ content: RULES }) };
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: { files: { [keyOf(rulesInfo)]: rulesFile }, getKeyToFile: keyOf },
  };
  const files = new Map<string, string>([
    [`_${PROJECT}_/l4/${MODULE}/ontology/Tarefa.defs.ts`, TAREFA_ONTOLOGY],
    [`_${PROJECT}_/l4/${MODULE}/ontology/Participante.defs.ts`, PARTICIPANTE_ONTOLOGY],
    ['_102034_/l4/ontology/mdm.defs.ts', MDM_ONTOLOGY],
  ]);
  const read = async (ref: string) => files.get(ref) ?? null;
  const tarefaOntology = `_${PROJECT}_/l4/${MODULE}/ontology/Tarefa.defs.ts`;
  const participanteOntology = `_${PROJECT}_/l4/${MODULE}/ontology/Participante.defs.ts`;
  const usecase = unit('usecase', 'createTarefa', {
    usecaseId: 'createTarefa',
    entityId: 'Tarefa',
    operation: 'create',
    functions: [{ functionName: 'createTarefa', input: [{ name: 'titulo', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
    rulePlan: [{ ruleId: 'criadorPodeCriar', enforcement: 'local', origin: 'l4/fila/rules.defs.ts#criadorPodeCriar' }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createTarefa.ts`, [tarefaOntology]);
  const tarefa = unit('domainEntity', 'tarefa', { entityId: 'Tarefa', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/tarefa.ts`, [tarefaOntology]);
  const participante = unit('domainEntity', 'participante', { entityId: 'Participante', storageTarget: 'mdm' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/participante.ts`, [participanteOntology]);
  const port = unit('repositoryPort', 'tarefaRepository', { entityId: 'Tarefa', interfaceName: 'TarefaRepository' }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/tarefaRepository.ts`);
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [usecase, tarefa, participante, port], read };
  try {
    const loaded = await loadUsecaseContext(ctx as never, usecase);
    const cited = loaded.human.split('## Entity cited by a rule: domainEntity participante')[1] ?? '';
    assert.ok(cited.length > 0, 'the cited MDM entity is in the context');
    assert.equal(cited.includes('through this port'), false);
    assert.match(cited, /Read it from the platform MDM; it has no repository port in this module\./u);
    assert.match(cited, /ctx\.mdm\.entity\.get\(\{ mdmId \}\)/u);
    assert.match(cited, /`details\.privacyConsent`/u);

    const header = loaded.header;
    const mdmRead = [
      header,
      "import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';",
      'export async function createTarefa(input: { titulo: string }, ctx: { mdm: { entity: { get(query: { mdmId: string }): Promise<{ details: { identification: { status: string } } }> } } }) {',
      '  const person = await ctx.mdm.entity.get({ mdmId: input.titulo });',
      '  const status = person.details.identification.status;',
      '  void status;',
      "  throw new AppError('X', 'y', 400, { ruleId: 'criadorPodeCriar' });",
      '}',
    ].join('\n');
    assert.deepEqual(await usecaseAnswerProblems(ctx as never, usecase, mdmRead, []), []);

    const storedRead = [
      header,
      "import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';",
      'export async function createTarefa(input: { titulo: string }, ctx: unknown) {',
      '  const row = await tarefaRepository.get(input.titulo);',
      '  const late = row.details.atrasada;',
      '  void late;',
      "  throw new AppError('X', 'y', 400, { ruleId: 'criadorPodeCriar' });",
      '}',
    ].join('\n');
    const refused = await usecaseAnswerProblems(ctx as never, usecase, storedRead, []);
    assert.ok(refused.some(problem => problem.includes('details.atrasada')), refused.join('\n'));
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

const PAINEL_MEASURES = [
  'details.solicitacoesAguardandoAutorizacao',
  'details.pedidosEmAberto',
  'details.pedidosAtrasados',
  'details.totalComprado',
  'details.quantidadePedidos',
];

const DERIVED_READ = {
  mode: 'onRead',
  sources: ['SolicitacaoCompra', 'PedidoCompra'],
  windowField: 'periodo',
  groupBy: ['fornecedorId'],
  measures: PAINEL_MEASURES,
};

test('Derived read names the sources, the window, the groups and the measures, and forbids the summary table', () => {
  const text = derivedReadSection(derivedReadValue({ derivedRead: DERIVED_READ })!, [
    { entityId: 'SolicitacaoCompra', importPath: '/_102099_/l1/compras/layer_2_application/usecases/listSolicitacaoCompra.js', signatures: 'export async function listSolicitacaoCompra' },
    { entityId: 'PedidoCompra', importPath: '/_102099_/l1/compras/layer_2_application/usecases/listPedidoCompra.js', signatures: 'export async function listPedidoCompra' },
  ]);
  assert.match(text, /^## Derived read\n/u);
  assert.match(text, /SolicitacaoCompra/u);
  assert.match(text, /PedidoCompra/u);
  assert.match(text, /listSolicitacaoCompra\.js/u);
  assert.match(text, /listPedidoCompra\.js/u);
  assert.match(text, /export async function listSolicitacaoCompra/u);
  assert.match(text, /`periodo`/u);
  assert.match(text, /`fornecedorId`/u);
  for (const measure of PAINEL_MEASURES) assert.match(text, new RegExp(measure.replace(/\./gu, '\\.'), 'u'));
  assert.match(text, /calculated on read/u);
  assert.match(text, /Do not read or write the table/u);
  assert.match(text, /resolveRepository/u);
  assert.equal(derivedReadValue({ usecaseId: 'listPedidoCompra' }), null);
});

test('a usecase without derivedRead keeps the context it had, and listPainelCompras gains only that section', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const base = {
    usecaseId: 'listPainelCompras',
    entityId: 'PainelCompras',
    operation: 'list',
    rulesApplied: [],
    effects: [],
    functions: [{ functionName: 'listPainelCompras', input: [{ name: 'page', type: 'number' }], output: [{ name: 'items', type: 'unknown[]' }] }],
  };
  const list = (entityId: string, artifactId: string) => unit('usecase', artifactId, {
    usecaseId: artifactId,
    entityId,
    operation: 'list',
    functions: [{ functionName: artifactId, input: [], output: [{ name: 'items', type: 'unknown[]' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/${artifactId}.ts`);
  const solicitacao = list('SolicitacaoCompra', 'listSolicitacaoCompra');
  const pedido = list('PedidoCompra', 'listPedidoCompra');
  const without = unit('usecase', 'listPainelCompras', base, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/listPainelCompras.ts`, [solicitacao.defRef, pedido.defRef]);
  const withField = unit('usecase', 'listPainelCompras', { ...base, derivedRead: DERIVED_READ }, without.outputRef, [solicitacao.defRef, pedido.defRef]);
  const read = async () => null;
  const ctxOf = (usecase: M12Unit) => ({ run: { project: PROJECT, module: MODULE }, units: [usecase, solicitacao, pedido], read });
  try {
    const plain = await loadUsecaseContext(ctxOf(without) as never, without);
    const derived = await loadUsecaseContext(ctxOf(withField) as never, withField);
    assert.equal(plain.human.includes('## Derived read'), false);
    const start = derived.human.indexOf('## Derived read');
    assert.ok(start > 0);
    const section = derived.human.slice(start);
    assert.match(section, /SolicitacaoCompra/u);
    assert.match(section, /PedidoCompra/u);
    assert.match(section, /listSolicitacaoCompra\.js/u);
    assert.match(section, /listPedidoCompra\.js/u);
    assert.match(section, /`periodo`/u);
    assert.match(section, /`fornecedorId`/u);
    for (const measure of PAINEL_MEASURES) assert.match(section, new RegExp(measure.replace(/\./gu, '\\.'), 'u'));
    assert.match(section, /Do not read or write the table/u);
    assert.match(section, /resolveRepository/u);
    const withoutSection = derived.human.replace(/\n## Derived read\n[\s\S]*$/u, '');
    const withoutField = withoutSection.replace(/,?\n    "derivedRead": \{[\s\S]*?\n    \}/u, '');
    assert.equal(withoutField, plain.human);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('Connection gateways lists the consumer gateway and only its operations', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../../..');
  const catalog = readFileSync(path.join(root, 'mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8');
  const usecase = unit('usecase', 'readAgentRow', {
    usecaseId: 'readAgentRow',
    entityId: 'Tarefa',
    operation: 'read',
    functions: [{ functionName: 'readAgentRow', input: [{ name: 'id', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/readAgentRow.ts`);
  const outbound = unit('integrationOutbound', 'outbound', {
    connections: [
      { connectionId: 'cm', operationId: 'readAgent', consumer: 'readAgentRow' },
      { connectionId: 'cm', operationId: 'simulateAgent', consumer: 'otherUsecase' },
    ],
  }, `_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/integration/outbound.defs.ts`);
  const read = async (ref: string) => ref === '/_102034_/l2/shared/contracts/connections/cm.ts' ? catalog : null;
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [usecase, outbound], read };
  try {
    const loaded = await loadUsecaseContext(ctx as never, usecase);
    const section = loaded.human.split('## Connection gateways')[1] ?? '';
    assert.ok(section.length > 0);
    assert.match(section, /CmGateway/u);
    assert.match(section, /layer_1_external\/adapters\/integration\/outbound\.js/u);
    assert.match(section, /readAgent\(input: CmReadAgentInput/u);
    assert.equal(section.includes('simulateAgent'), false);
    assert.match(section, /resolveRepository<CmGateway>\(ctx, 'CmGateway'\)/u);
    assert.match(section, /Do not import `callConnection`/u);

    const header = loaded.header;
    const ok = [
      header,
      `import type { CmGateway } from '/_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/integration/outbound.js';`,
      'export async function readAgentRow(input: { id: string }, ctx: RequestContext) {',
      "  const gateway = resolveRepository<CmGateway>(ctx, 'CmGateway');",
      '  return gateway.readAgent({ agentId: input.id }, ctx);',
      '}',
    ].join('\n');
    assert.deepEqual(await usecaseAnswerProblems(ctx as never, usecase, ok, []), []);

    const direct = [
      header,
      "import { callConnection } from '/_102034_/l1/server/layer_1_external/connections/callConnection.js';",
      'export async function readAgentRow(input: { id: string }, ctx: RequestContext) {',
      "  return callConnection('cm', 'readAgent', input, {});",
      '}',
    ].join('\n');
    const refused = await usecaseAnswerProblems(ctx as never, usecase, direct, []);
    assert.ok(refused.some(problem => problem.startsWith('GATEWAY_BYPASS')), refused.join('\n'));

    const plain = { run: { project: PROJECT, module: MODULE }, units: [usecase], read };
    const without = await loadUsecaseContext(plain as never, usecase);
    assert.equal(without.human.includes('## Connection gateways'), false);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('Connection gateways names expectVersion only for the marked operation', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../../..');
  const catalog = readFileSync(path.join(root, 'mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8');
  const usecase = unit('usecase', 'changeAgent', {
    usecaseId: 'changeAgent',
    entityId: 'Tarefa',
    operation: 'update',
    functions: [{ functionName: 'changeAgent', input: [{ name: 'id', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/changeAgent.ts`);
  const outbound = unit('integrationOutbound', 'outbound', {
    connections: [
      { connectionId: 'cm', operationId: 'updateAgent', consumer: 'changeAgent' },
      { connectionId: 'cm', operationId: 'readAgent', consumer: 'changeAgent' },
    ],
  }, `_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/integration/outbound.defs.ts`);
  const read = async (ref: string) => ref === '/_102034_/l2/shared/contracts/connections/cm.ts' ? catalog : null;
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [usecase, outbound], read };
  try {
    const loaded = await loadUsecaseContext(ctx as never, usecase);
    const section = loaded.human.split('## Connection gateways')[1] ?? '';
    const update = section.split('updateAgent')[1]?.split('\n')[0] ?? '';
    const readLine = section.split('readAgent')[1]?.split('\n')[0] ?? '';
    assert.match(update, /expectVersion/);
    assert.match(update, /invalid/);
    assert.equal(readLine.includes('expectVersion'), false);
    assert.equal(section.split('expectVersion').length, 3);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('Connection gateways returns the later id and names the result operation', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../../..');
  const catalog = readFileSync(path.join(root, 'mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8');
  const laterUsecase = unit('usecase', 'createAgent', {
    usecaseId: 'createAgent',
    entityId: 'Tarefa',
    operation: 'create',
    functions: [{ functionName: 'createAgent', input: [{ name: 'prompt', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createAgent.ts`);
  const nowUsecase = unit('usecase', 'readAgent', {
    usecaseId: 'readAgent',
    entityId: 'Tarefa',
    operation: 'read',
    functions: [{ functionName: 'readAgent', input: [{ name: 'id', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/readAgent.ts`);
  const outbound = unit('integrationOutbound', 'outbound', {
    connections: [
      { connectionId: 'cm', operationId: 'createAgent', consumer: 'createAgent' },
      { connectionId: 'cm', operationId: 'readAgent', consumer: 'readAgent' },
    ],
  }, `_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/integration/outbound.defs.ts`);
  const read = async (ref: string) => ref === '/_102034_/l2/shared/contracts/connections/cm.ts' ? catalog : null;
  try {
    const later = await loadUsecaseContext({ run: { project: PROJECT, module: MODULE }, units: [laterUsecase, outbound], read } as never, laterUsecase);
    const laterSection = later.human.split('## Connection gateways')[1] ?? '';
    const createLine = laterSection.split('createAgent')[1] ?? '';
    assert.match(createLine, /returns the id of the work/u);
    assert.match(createLine, /returns that id as its output/u);
    assert.match(createLine, /correlation table/u);
    assert.match(createLine, /agentDraftReady/u);
    const now = await loadUsecaseContext({ run: { project: PROJECT, module: MODULE }, units: [nowUsecase, outbound], read } as never, nowUsecase);
    const nowSection = now.human.split('## Connection gateways')[1] ?? '';
    assert.equal(nowSection.includes('id of the work'), false);
    assert.equal(nowSection.includes('correlation'), false);
    assert.equal(nowSection.includes('agentDraftReady'), false);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('an external entity usecase lists the gateway effect and no entity port', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../../..');
  const catalog = readFileSync(path.join(root, 'mls-102034/l2/shared/contracts/connections/cm.ts'), 'utf8');
  const usecase = unit('usecase', 'readAgent', {
    usecaseId: 'readAgent',
    entityId: 'Agent',
    operation: 'get',
    functions: [{ functionName: 'readAgent', input: [{ name: 'id', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/readAgent.ts`, [`_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/agentRepository.defs.ts`]);
  const entity = unit('domainEntity', 'agent', { entityId: 'Agent', storageTarget: 'external' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/agent.ts`);
  const port = unit('repositoryPort', 'agentRepository', { entityId: 'Agent', interfaceName: 'AgentRepository' }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/agentRepository.ts`);
  const table = unit('domainEntity', 'tarefa', { entityId: 'Tarefa', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/tarefa.ts`);
  const tablePort = unit('repositoryPort', 'tarefaRepository', { entityId: 'Tarefa', interfaceName: 'TarefaRepository' }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/tarefaRepository.ts`);
  const outbound = unit('integrationOutbound', 'outbound', {
    connections: [
      { connectionId: 'cm', operationId: 'readAgent', consumer: 'readAgent', effect: 'read', entityRefs: ['Agent'] },
    ],
  }, `_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/integration/outbound.defs.ts`);
  const read = async (ref: string) => ref === '/_102034_/l2/shared/contracts/connections/cm.ts' ? catalog : null;
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [usecase, entity, port, table, tablePort, outbound], read };
  try {
    const loaded = await loadUsecaseContext(ctx as never, usecase);
    const section = loaded.human.split('## Connection gateways')[1] ?? '';
    assert.match(section, /CmGateway/u);
    assert.match(section, /Covers effect `read`/u);
    assert.match(section, /kept outside this module/u);
    assert.match(section, /Do not call `resolveRepository` for the entity repository/u);
    assert.equal(loaded.human.includes('Dependency repositoryPort agentRepository'), false);
    assert.equal(loaded.human.includes('AgentRepository'), false);

    const header = loaded.header;
    const refused = await usecaseAnswerProblems(ctx as never, usecase, [
      header,
      "import type { AgentRepository } from '/_" + PROJECT + "_/l1/" + MODULE + "/layer_2_application/ports/agentRepository.js';",
      'export async function readAgent(input: { id: string }, ctx: RequestContext) {',
      "  return resolveRepository<AgentRepository>(ctx, 'AgentRepository');",
      '}',
    ].join('\n'), []);
    assert.ok(refused.some(problem => problem.includes('connection gateway') && problem.includes('AgentRepository')), refused.join('\n'));

    const moduleUsecase = unit('usecase', 'getTarefa', {
      usecaseId: 'getTarefa',
      entityId: 'Tarefa',
      operation: 'get',
      functions: [{ functionName: 'getTarefa', input: [{ name: 'id', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
    }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/getTarefa.ts`);
    const moduleCtx = { run: { project: PROJECT, module: MODULE }, units: [moduleUsecase, table, tablePort], read };
    const moduleLoaded = await loadUsecaseContext(moduleCtx as never, moduleUsecase);
    const kept = await usecaseAnswerProblems(moduleCtx as never, moduleUsecase, [
      moduleLoaded.header,
      "import type { TarefaRepository } from '/_" + PROJECT + "_/l1/" + MODULE + "/layer_2_application/ports/tarefaRepository.js';",
      'export async function getTarefa(input: { id: string }, ctx: RequestContext) {',
      "  return resolveRepository<TarefaRepository>(ctx, 'tarefaRepository');",
      '}',
    ].join('\n'), []);
    assert.deepEqual(kept, []);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('an external entity contributes no derived paths to the usecase gate, as an MDM entity; a module entity keeps them', async () => {
  const derivedOntology = (title: string): string => ontology({ title, record: { fields: { total: { type: 'number', derived: true } } } });
  const refOf = (name: string): string => `_${PROJECT}_/l4/${MODULE}/ontology/${name}.defs.ts`;
  const files = new Map<string, string>([
    [refOf('Tarefa'), derivedOntology('Tarefa')],
    [refOf('Catalogo'), derivedOntology('Catalogo')],
    [refOf('Participante'), derivedOntology('Participante')],
  ]);
  const entity = (id: string, storageTarget: string): M12Unit => unit('domainEntity', id.toLowerCase(), { entityId: id, storageTarget }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/${id.toLowerCase()}.ts`, [refOf(id)]);
  const ctx = {
    run: { project: PROJECT, module: MODULE },
    units: [entity('Tarefa', 'moduleDatabase'), entity('Catalogo', 'external'), entity('Participante', 'mdm')],
    read: async (ref: string) => files.get(ref) ?? null,
  };
  const names = await entityNames(ctx as never);
  const derivedOf = (id: string): string[] | undefined => names.find(item => item.entityId === id)?.derived;
  assert.deepEqual(derivedOf('Tarefa'), ['total']);
  assert.deepEqual(derivedOf('Catalogo'), []);
  assert.deepEqual(derivedOf('Participante'), []);
});

test('the Task section of a write on an external entity says the external system meets the rules; a module entity still enforces them', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const read = async (): Promise<string | null> => null;
  const build = (entityId: string, storageTarget: string): { ctx: unknown; usecase: M12Unit } => {
    const usecase = unit('usecase', 'createThing', {
      usecaseId: 'createThing',
      entityId,
      operation: 'create',
      functions: [{ functionName: 'createThing', input: [{ name: 'name', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
      rulePlan: [{ ruleId: 'nameRequired', enforcement: 'local', origin: 'l4/fila/rules.defs.ts#nameRequired' }],
    }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createThing.ts`);
    const entity = unit('domainEntity', entityId.toLowerCase(), { entityId, storageTarget }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/${entityId.toLowerCase()}.ts`);
    const port = unit('repositoryPort', `${entityId.toLowerCase()}Repository`, { entityId, interfaceName: `${entityId}Repository` }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/${entityId.toLowerCase()}Repository.ts`);
    return { ctx: { run: { project: PROJECT, module: MODULE }, units: [usecase, entity, port], read }, usecase };
  };
  const taskOf = (human: string): string => human.split('## Task')[1]?.split('\n## ')[0] ?? '';
  try {
    const external = build('Agent', 'external');
    const externalTask = taskOf((await loadUsecaseContext(external.ctx as never, external.usecase)).human);
    assert.match(externalTask, /The entity is external/u);
    assert.match(externalTask, /ruleIds: \["nameRequired"\]/u);
    assert.equal(externalTask.includes('Enforce each rule listed under "Rules this usecase must apply"'), false);
    const local = build('Tarefa', 'moduleDatabase');
    const localTask = taskOf((await loadUsecaseContext(local.ctx as never, local.usecase)).human);
    assert.match(localTask, /Enforce each rule listed under "Rules this usecase must apply"/u);
    assert.match(localTask, /goes to `notApplicable`/u);
    assert.equal(localTask.includes('The entity is external'), false);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('the get context of a role with locate.users does not ask for the role tag', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const ontologyRef = `_${PROJECT}_/l4/${MODULE}/ontology/OrganizationUser.defs.ts`;
  const files = new Map<string, string>([
    [ontologyRef, ontology({
      title: 'Organization user',
      kind: 'role',
      subtype: 'Person',
      roleTag: 'fila.OrganizationUser',
      capabilities: {
        'locate.users': 'Lists the organization users who have a platform login.',
        'read.byId': 'Reads one person by record id.',
      },
    })],
  ]);
  const usecase = unit('usecase', 'getOrganizationUser', {
    usecaseId: 'getOrganizationUser',
    entityId: 'OrganizationUser',
    operation: 'get',
    rulesApplied: [],
    effects: [],
    functions: [{ functionName: 'getOrganizationUser', input: [{ name: 'id', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
    mdm: {
      namespace: MODULE,
      role: 'fila.OrganizationUser',
      atomic: true,
      calls: [{
        id: 'get',
        method: 'get',
        target: 'entity',
        capabilities: ['read.byId'],
        arguments: [{ name: 'mdmId', role: 'selector', path: 'id' }],
        result: ['mdmId', 'version', 'details'],
      }],
    },
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/getOrganizationUser.ts`, [ontologyRef]);
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [usecase], read: async (ref: string) => files.get(ref) ?? null };
  try {
    const human = (await loadUsecaseContext(ctx as never, usecase)).human;
    const instructions = human
      .split('\n## ')
      .filter(part => !part.startsWith('l4 ontology') && !part.includes('l4 ontology of the entity'))
      .join('\n');
    assert.match(human, /locate\.users/u);
    assert.equal(/tags\.includes|ROLE_TAG|role tag|without the (role )?tag/iu.test(instructions), false);
    assert.match(instructions, /ctx\.mdm\.entity\.get\(\{ mdmId \}\)/u);
    const definition = human.split('## Definition')[1]?.split('\n## ')[0] ?? '';
    assert.match(definition, /"method": "get"/u);
    assert.match(definition, /"capabilities": \[\s*"read\.byId"\s*\]/u);
    assert.equal(definition.includes('roleTag'), false);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('createExecutionSummary of agents: a reason waives the rules that do not govern this write', async () => {
  // Recorded files of mls-102047 at 77f24a11 (20/11/2026) that this unit reads: a test never reads the live bench.
  const recorded = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/agentsCreateExecutionSummary.recorded.json'), 'utf8')) as Record<string, string>;
  const read = async (ref: string): Promise<string | null> => recorded[ref] ?? null;
  const declared = parseDefinitionExport(await read('_102047_/l1/agents/layer_2_application/usecases/createExecutionSummary.defs.ts') ?? '');
  assert.ok(declared, 'the agents def parses');
  const planned = await usecasePlan(declared, read);
  assert.equal(planned.detail, '');
  const outputRef = '_102047_/l1/agents/layer_2_application/usecases/createExecutionSummary.ts';
  const usecase = {
    definition: planned.definition,
    declared,
    outputRef,
    defRef: outputRef.replace(/\.ts$/u, '.defs.ts'),
    output: { project: 102047, level: 1, folder: 'agents/layer_2_application/usecases', shortName: 'createExecutionSummary', extension: '.ts' },
  } as unknown as M12Unit;
  const previous = globalThis.mls;
  const rulesText = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/agentsRules.recorded.txt'), 'utf8');
  const rulesFile = { project: 102047, level: 4, folder: 'agents', shortName: 'rules', extension: '.defs.ts', getContent: async () => rulesText };
  (globalThis as { mls: unknown }).mls = { actualProject: 102047, stor: { files: { [keyOf(rulesFile)]: rulesFile }, getKeyToFile: keyOf } };
  const ctx = { run: { project: 102047, module: 'agents' }, units: [usecase], read };
  try {
    const loaded = await loadUsecaseContext(ctx as never, usecase);
    const body = (await read(outputRef) ?? '')
      .split('\n')
      .slice(1)
      .filter(line => !line.startsWith('// Rules '))
      .join('\n');
    const code = `${loaded.header}\n${body}`;
    const unboundSection = loaded.human.split('## Rules of this entity that no transition binds')[1]?.split('\n## ')[0] ?? '';
    assert.match(unboundSection, /activityNewestFirst: An agent's activity is listed newest first\./u);
    assert.equal(unboundSection.includes('notApplicable'), false);
    const unbound = (planned.definition.data.rulePlan as Array<{ ruleId: string; enforcement: string; gap: string }>)
      .filter(row => row.enforcement === 'pending' && row.gap === 'RULE_UNBOUND').map(row => row.ruleId);
    assert.ok(unbound.includes('activityNewestFirst') && unbound.includes('executionNeverEdited'), unbound.join(','));
    const localId = 'zzLocalRuleMissing';
    const rulePlan = planned.definition.data.rulePlan as Array<Record<string, string>>;
    rulePlan.push({ ruleId: localId, origin: 'l4/agents/rules.defs.ts#executionRecordedOnce', consumer: 'usecase:createExecutionSummary', enforcement: 'local', gap: '' });
    const released = await usecaseAnswerProblems(ctx as never, usecase, code + `\nthrow new AppError('x', 'y', 409, { ruleId: '${localId}' });`, [{ ruleId: localId, reason: 'This local rule does not govern this write.' }]);
    assert.equal(released.some(problem => problem.includes(localId)), false, released.join('\n'));
    const held = await usecaseAnswerProblems(ctx as never, usecase, code, []);
    assert.ok(held.some(problem => problem.includes(`ruleId '${localId}'`)), held.join('\n'));
    assert.equal(held.some(problem => problem.includes("ruleId 'activityNewestFirst'")), false, held.join('\n'));
    assert.equal(held.some(problem => problem.includes("ruleId 'executionNeverEdited'")), false, held.join('\n'));
    const empty = await usecaseAnswerProblems(ctx as never, usecase, code, [{ ruleId: localId, reason: '' }]);
    assert.ok(empty.some(problem => problem.startsWith(`notApplicable ${localId} needs a reason`) && problem.includes('got ""')), empty.join('\n'));
    const foreign = await usecaseAnswerProblems(ctx as never, usecase, code, [{ ruleId: 'notARule', reason: 'long enough reason' }]);
    assert.ok(foreign.some(problem => problem === 'notApplicable "notARule" is not a rule of this module.'), foreign.join('\n'));
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('createTool of agents: unbound rules are in the context and out of the gate', async () => {
  // Recorded at 399835c1 (20/11/2026). A test never reads the live bench.
  const recorded = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/agentsCreateTool.recorded.json'), 'utf8')) as Record<string, string>;
  const read = async (ref: string): Promise<string | null> => recorded[ref] ?? null;
  const declared = parseDefinitionExport(await read('_102047_/l1/agents/layer_2_application/usecases/createTool.defs.ts') ?? '');
  assert.ok(declared);
  const planned = await usecasePlan(declared, read);
  assert.equal(planned.detail, '');
  assert.deepEqual(rulesToEnforce(planned.definition), []);
  const unbound = rulesUnbound(planned.definition);
  assert.ok(unbound.includes('toolNeverDeleted') && unbound.includes('noTechnicalIdsOnScreen'), unbound.join(','));
  const outputRef = '_102047_/l1/agents/layer_2_application/usecases/createTool.ts';
  const usecase = {
    definition: planned.definition,
    declared,
    outputRef,
    defRef: outputRef.replace(/\.ts$/u, '.defs.ts'),
    output: { project: 102047, level: 1, folder: 'agents/layer_2_application/usecases', shortName: 'createTool', extension: '.ts' },
  } as unknown as M12Unit;
  const previous = globalThis.mls;
  const rulesText = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/agentsRules.recorded.txt'), 'utf8');
  const rulesFile = { project: 102047, level: 4, folder: 'agents', shortName: 'rules', extension: '.defs.ts', getContent: async () => rulesText };
  (globalThis as { mls: unknown }).mls = { actualProject: 102047, stor: { files: { [keyOf(rulesFile)]: rulesFile }, getKeyToFile: keyOf } };
  const ctx = { run: { project: 102047, module: 'agents' }, units: [usecase], read };
  try {
    const human = (await loadUsecaseContext(ctx as never, usecase)).human;
    const section = human.split('## Rules of this entity that no transition binds')[1]?.split('\n## ')[0] ?? '';
    assert.match(section, /toolNeverDeleted: A tool is never deleted from the catalog/u);
    assert.equal(section.includes('notApplicable'), false);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('the five hand-fixed agents drafts pass the rule gate without the hand comments', () => {
  // Copies of pipeline/agentMaterializeL1/drafts/usecases at the l4_p4_138 bench (399835c1, 20/11/2026).
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
  const ids = ['createAgentTool', 'updateAgentTool', 'createExecutionSummary', 'createTool', 'updateTool'];
  for (const id of ids) {
    const code = readFileSync(path.join(dir, `${id}_code.recorded.txt`), 'utf8')
      .split('\n')
      .filter(line => !line.startsWith('// Rules '))
      .join('\n');
    const problems = usecaseGate(code, {
      header: code.split('\n')[0],
      functionName: id,
      project: 102047,
      moduleName: 'agents',
      ruleIds: ['localRuleMissing'],
      operation: id.startsWith('update') ? 'update' : 'create',
    }).filter(problem => problem.startsWith('Rule '));
    assert.deepEqual(problems, [`Rule localRuleMissing is not enforced: no AppError carries ruleId 'localRuleMissing'.`], id);
    const clear = usecaseGate(code, {
      header: code.split('\n')[0],
      functionName: id,
      project: 102047,
      moduleName: 'agents',
      ruleIds: [],
      operation: id.startsWith('update') ? 'update' : 'create',
    }).filter(problem => problem.startsWith('Rule '));
    assert.deepEqual(clear, [], id);
    assert.deepEqual(rulesNotEmitted({ data: { rulePlan: [
      { ruleId: 'toolNeverDeleted', enforcement: 'pending', gap: 'RULE_UNBOUND' },
    ] } } as never, code), [], id);
  }
});

// d1_384: the read usecase of an entity with an onRequest field is told the field is returned with the record, for the server only; every other context stays as it was.
async function contextOf(operation: string, fields: unknown): Promise<string> {
  const previous = globalThis.mls;
  const rulesInfo: M12FileInfo = { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' };
  const rulesFile = { ...rulesInfo, status: 'changed', getContent: async () => RULES, getValueInfo: async () => ({ content: RULES }) };
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: { [keyOf(rulesInfo)]: rulesFile }, getKeyToFile: keyOf } };
  const vaultOntology = `_${PROJECT}_/l4/${MODULE}/ontology/Vault.defs.ts`;
  const files = new Map<string, string>([[vaultOntology, ontology({ title: 'Vault', record: { fields } })]]);
  const id = `${operation}Vault`;
  const usecase = unit('usecase', id, {
    usecaseId: id,
    entityId: 'Vault',
    operation,
    functions: [{ functionName: id, input: [{ name: 'id', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
    rulePlan: [],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/${id}.ts`, [vaultOntology]);
  try {
    return (await loadUsecaseContext({ run: { project: PROJECT, module: MODULE }, units: [usecase], read: async (ref: string) => files.get(ref) ?? null } as never, usecase)).human;
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
}

test('d1_384: a get or list usecase of an entity with an onRequest field says the read returns it for the server, and a request shows it only on its route', async () => {
  const marked = { id: { type: 'uuid', derived: true }, details: { type: 'object', fields: { key: { type: 'string', display: 'onRequest' }, label: { type: 'string' } } } };
  for (const operation of ['get', 'list']) {
    const human = await contextOf(operation, marked);
    assert.match(human, /## Fields shown only on request \(the l4 marks them onRequest\)\n\nThe field `details\.key` of this entity is marked onRequest\. The read returns it with the record, as it is stored, for the server only: a request shows it only on the route that reveals it, and no other route lists it\. Do not leave it out of the result and do not mask it; never log it or put it in an error message\.\n/u, operation);
  }
});

test('d1_384: no other operation, and no entity without an onRequest field, gets the section (the context stays as it was)', async () => {
  const marked = { details: { type: 'object', fields: { key: { type: 'string', display: 'onRequest' } } } };
  const plain = { details: { type: 'object', fields: { key: { type: 'string', secret: true }, label: { type: 'string', display: 'never' } } } };
  for (const operation of ['create', 'update']) assert.equal((await contextOf(operation, marked)).includes('Fields shown only on request'), false, operation);
  for (const operation of ['get', 'list', 'create']) assert.equal((await contextOf(operation, plain)).includes('Fields shown only on request'), false, operation);
});

test('d1_426: a usecase with pluginsUnavailable gains only the section of the plugin; one without keeps the context it had', async () => {
  const previous = globalThis.mls;
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: {}, getKeyToFile: keyOf } };
  const base = {
    usecaseId: 'createPagamento',
    entityId: 'Pagamento',
    operation: 'create',
    rulesApplied: [],
    effects: [],
    functions: [{ functionName: 'createPagamento', input: [{ name: 'metodo', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
  };
  const path = `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createPagamento.ts`;
  const without = unit('usecase', 'createPagamento', base, path);
  const marked = unit('usecase', 'createPagamento', { ...base, pluginsUnavailable: [{ pluginId: 'gatewayX', steps: ['pagar.cartao', 'receber.registrar'] }] }, path);
  const ctxOf = (usecase: M12Unit) => ({ run: { project: PROJECT, module: MODULE }, units: [usecase], read: async () => null });
  try {
    const plain = await loadUsecaseContext(ctxOf(without) as never, without);
    const loaded = await loadUsecaseContext(ctxOf(marked) as never, marked);
    assert.equal(plain.human.includes('## Plugin the platform does not have'), false);
    const start = loaded.human.indexOf('## Plugin the platform does not have');
    assert.ok(start > 0);
    const section = loaded.human.slice(start);
    assert.match(section, /- `gatewayX`, used by the steps `pagar\.cartao`, `receber\.registrar`\./u);
    assert.match(section, /new AppError\('PLUGIN_UNAVAILABLE'/u);
    assert.match(section, /before anything is written/u);
    assert.match(section, /MISSING_FIELD_ORIGIN/u);
    const withoutSection = loaded.human.replace(/\n## Plugin the platform does not have\n[\s\S]*$/u, '');
    const withoutField = withoutSection.replace(/,?\n    "pluginsUnavailable": \[[\s\S]*?\n    \]/u, '');
    assert.equal(withoutField, plain.human);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});

test('d1_439: createMonthlyFee shows Plan.dueDay from a read dependency, and computed does not forbid a read', async () => {
  const previous = globalThis.mls;
  const rulesInfo: M12FileInfo = { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' };
  const rulesSource = `export const rules = ${JSON.stringify({ rules: { matriculaAtiva: 'The Enrollment stays active.' } })} as const;\n`;
  const rulesFile = { ...rulesInfo, status: 'changed', getContent: async () => rulesSource, getValueInfo: async () => ({ content: rulesSource }) };
  (globalThis as { mls: unknown }).mls = { actualProject: PROJECT, stor: { files: { [keyOf(rulesInfo)]: rulesFile }, getKeyToFile: keyOf } };
  const planOntologyRef = `_${PROJECT}_/l4/${MODULE}/ontology/Plan.defs.ts`;
  const enrollmentOntologyRef = `_${PROJECT}_/l4/${MODULE}/ontology/Enrollment.defs.ts`;
  const feeOntologyRef = `_${PROJECT}_/l4/${MODULE}/ontology/MonthlyFee.defs.ts`;
  const planOntology = ontology({
    title: 'Plan',
    record: { fields: { details: { type: 'object', fields: { dueDay: { type: 'integer', description: 'dia de vencimento do plano' } } } } },
  });
  const files = new Map<string, string>([
    [planOntologyRef, planOntology],
    [enrollmentOntologyRef, ontology({ title: 'Enrollment', record: { fields: { status: { type: 'string' } } } })],
    [feeOntologyRef, ontology({ title: 'MonthlyFee', record: { fields: { dueDate: { type: 'date', description: 'Data de vencimento, calculada a partir do dia de vencimento do plano.' } } } })],
  ]);
  const fee = unit('domainEntity', 'monthlyFee', { entityId: 'MonthlyFee', storageTarget: 'moduleDatabase', fields: [{ name: 'dueDate', type: 'date' }] }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/monthlyFee.ts`, [feeOntologyRef]);
  const plan = unit('domainEntity', 'plan', { entityId: 'Plan', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/plan.ts`, [planOntologyRef]);
  const enrollment = unit('domainEntity', 'enrollment', { entityId: 'Enrollment', storageTarget: 'moduleDatabase' }, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/enrollment.ts`, [enrollmentOntologyRef]);
  const planPort = unit('repositoryPort', 'planRepository', { entityId: 'Plan', interfaceName: 'PlanRepository' }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/planRepository.ts`);
  const enrollmentPort = unit('repositoryPort', 'enrollmentRepository', { entityId: 'Enrollment', interfaceName: 'EnrollmentRepository' }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/enrollmentRepository.ts`);
  const feePort = unit('repositoryPort', 'monthlyFeeRepository', { entityId: 'MonthlyFee', interfaceName: 'MonthlyFeeRepository' }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/monthlyFeeRepository.ts`);
  const listPlan = unit('usecase', 'listPlan', {
    usecaseId: 'listPlan', entityId: 'Plan', operation: 'list',
    functions: [{ functionName: 'listPlan', input: [], output: [{ name: 'items', type: 'unknown[]' }] }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/listPlan.ts`);
  const create = unit('usecase', 'createMonthlyFee', {
    usecaseId: 'createMonthlyFee', entityId: 'MonthlyFee', operation: 'create', rulesApplied: [], effects: [],
    functions: [{ functionName: 'createMonthlyFee', input: [{ name: 'enrollmentId', type: 'string' }], output: [{ name: 'id', type: 'string' }] }],
    origins: [{ field: 'dueDate', kind: 'computed' }],
    rulePlan: [{ ruleId: 'matriculaAtiva', enforcement: 'local', origin: 'l4/fila/rules.defs.ts#matriculaAtiva' }],
  }, `_${PROJECT}_/l1/${MODULE}/layer_2_application/usecases/createMonthlyFee.ts`, [feeOntologyRef, planPort.defRef, enrollmentPort.defRef, listPlan.defRef, feePort.defRef]);
  const ctx = { run: { project: PROJECT, module: MODULE }, units: [create, fee, plan, enrollment, planPort, enrollmentPort, feePort, listPlan], read: async (ref: string) => files.get(ref) ?? null };
  try {
    const human = (await loadUsecaseContext(ctx as never, create)).human;
    const planSection = human.split('## Entity read by a dependency: Plan')[1]?.split('\n## ')[0] ?? '';
    assert.ok(planSection.length > 0, 'Plan is a read dependency and is not cited by a rule');
    assert.match(planSection, /dueDay/u);
    assert.match(planSection, /dia de vencimento do plano/u);
    assert.equal((human.match(/## Entity read by a dependency: Plan/gu) ?? []).length, 1, 'the port and the list usecase share one section');
    assert.equal(human.includes('## Entity read by a dependency: Enrollment'), false, 'an entity a rule already cites is not repeated');
    assert.equal(human.includes('## Entity read by a dependency: MonthlyFee'), false, 'the entity of this usecase is already in the context');
    assert.match(human, /## Entity cited by a rule: domainEntity enrollment/u);
    assert.match(human, /- dueDate \(date\): as the l4 description of the field says, with the data the usecase reads/u);
    assert.equal(human.includes('no read of another entity'), false);
  } finally {
    (globalThis as { mls: unknown }).mls = previous;
  }
});
