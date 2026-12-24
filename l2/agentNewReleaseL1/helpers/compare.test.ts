/// <mls fileReference="_102021_/l2/agentNewReleaseL1/helpers/compare.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createAgent } from '/_102021_/l2/agentNewReleaseL1/agentNewReleaseL1.js';
import { structureOf } from '/_102021_/l2/agentNewReleaseL1/helpers/compare.js';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';

const PROJECT = 102047;

interface MemFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  content: string;
  getContent: () => Promise<string>;
  getValueInfo: () => Promise<{ content: string }>;
}

function keyOf(file: { project?: number; level?: number; folder?: string; shortName?: string; extension?: string }): string {
  return `${file.project}|${file.level}|${file.folder}|${file.shortName}|${file.extension}`;
}

function installStor(hooks?: {
  onSetContent?: (file: MemFile) => void;
  onDelete?: (file: MemFile) => void;
}): { texts: () => Record<string, string>; add: (level: number, folder: string, shortName: string, extension: string, content: string) => void; restore: () => void } {
  const host = (globalThis as { mls: { actualProject: number; events?: { fireFileAction?: (...args: unknown[]) => void }; stor: { files: Record<string, MemFile>; getKeyToFile: typeof keyOf; addOrUpdateFile: (params: MemFile) => Promise<MemFile>; localStor: { setContent: (file: MemFile, info: { content: string }) => Promise<void>; deleteFile: (file: MemFile) => Promise<void> } } } }).mls;
  const hadEvents = !!host.events;
  const previousAction = host.events?.fireFileAction;
  if (!host.events) host.events = { fireFileAction() {} };
  else if (typeof host.events.fireFileAction !== 'function') host.events.fireFileAction = () => {};
  const previousFiles = host.stor.files;
  const previousProject = host.actualProject;
  const previousKey = host.stor.getKeyToFile;
  const previousAdd = host.stor.addOrUpdateFile;
  const previousLocal = host.stor.localStor;
  const files: Record<string, MemFile> = {};
  host.actualProject = PROJECT;
  host.stor.files = files;
  host.stor.getKeyToFile = keyOf;
  host.stor.addOrUpdateFile = async (params: MemFile) => {
    const key = keyOf(params);
    if (!files[key]) {
      const file: MemFile = {
        ...params, status: 'new', content: '',
        getContent() { return Promise.resolve(this.content); },
        getValueInfo() { return Promise.resolve({ content: this.content }); },
      };
      files[key] = file;
    }
    return files[key];
  };
  host.stor.localStor = {
    setContent: async (file: MemFile, info: { content: string }) => {
      hooks?.onSetContent?.(file);
      file.content = info.content;
      if (file.status === 'new') file.status = 'changed';
    },
    deleteFile: async (file: MemFile) => {
      hooks?.onDelete?.(file);
      file.status = 'deleted';
    },
  };
  const add = (level: number, folder: string, shortName: string, extension: string, content: string) => {
    const file: MemFile = {
      project: PROJECT, level, folder, shortName, extension, status: 'published', content,
      getContent() { return Promise.resolve(this.content); },
      getValueInfo() { return Promise.resolve({ content: this.content }); },
    };
    files[keyOf(file)] = file;
  };
  return {
    add,
    texts: () => Object.fromEntries(Object.values(files).filter(file => file.status !== 'deleted').map(file => [`l${file.level}/${file.folder}/${file.shortName}${file.extension}`, file.content])),
    restore() {
      if (!hadEvents) delete host.events;
      else if (host.events) host.events.fireFileAction = previousAction;
      host.stor.files = previousFiles;
      host.stor.getKeyToFile = previousKey;
      host.stor.addOrUpdateFile = previousAdd;
      host.stor.localStor = previousLocal;
      host.actualProject = previousProject;
    },
  };
}

function defText(body: unknown): string {
  return `/// <mls fileReference="_102047_/l1/tarefas/copied.defs.ts" enhancement="_blank"/>\n\nexport const definition = ${JSON.stringify(body, null, 2)} as const;\n\nexport default definition;\n`;
}

/** Copied from mls-102047 `l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts`. */
const createTarefa = {
  schemaVersion: '2026-09-24-d1-definition-v2',
  artifactType: 'usecase',
  artifactId: 'createTarefa',
  moduleName: 'tarefas',
  status: 'pending',
  dependencies: [
    '_102047_/l1/tarefas/layer_2_application/ports/tarefaRepository.defs.ts',
    '_102047_/l1/tarefas/layer_3_domain/entities/tarefa.defs.ts',
    '_102047_/l4/tarefas/rules.defs.ts',
  ],
  data: {
    usecaseId: 'createTarefa',
    entityId: 'Tarefa',
    operation: 'create',
    rulesApplied: [
      'avisoNaoSobrepostoPorPessoa',
      'edicaoNaoMudaSituacao',
      'escolhaResponsavelPeloNome',
    ],
    effects: [] as string[],
  },
};

/** One route copied from `l1/tarefas/layer_2_application/requests/inicio.defs.ts` (`carregarInicio`). */
const inicio = {
  schemaVersion: '2026-09-24-d1-definition-v2',
  artifactType: 'requestService',
  artifactId: 'inicio',
  moduleName: 'tarefas',
  status: 'pending',
  dependencies: ['_102047_/l1/tarefas/layer_2_application/usecases/listTarefa.defs.ts'],
  data: {
    pageId: 'inicio',
    requests: [{
      route: 'tarefas.inicio.carregarInicio',
      kind: 'qry',
      uses: ['listTarefa', 'getParticipante'],
      rules: ['membroVeResponsavelOuCriador', 'quemAgeAgoraPorSituacao'],
      input: [],
      output: [{ kind: 'list', path: 'pendencias', entity: 'Tarefa', fields: [{ field: 'id', path: 'id' }, { field: 'status', path: 'status' }] }],
      doc: { raw: 'Carrega a tela.', purpose: 'Carrega a tela.', input: 'Nenhuma.', processing: 'Restringe.', output: 'Lista.' },
    }],
  },
};

const ORIGINAL_BACKEND = '{"usecases":[{"usecaseId":"a","status":"done"}]}\n';
const ORIGINAL_EFFORT = '{"usecases":[{"usecaseId":"a","status":"done"}],"totals":{}}\n';
const ORIGINAL_PLANNER = '{"thread":"kept"}\n';
const CREATION_BACKEND = '{"usecases":[{"usecaseId":"a","status":"toCreate","existing":""}]}\n';

function seedPlan(add: ReturnType<typeof installStor>['add'], plannerAbsent = false, kept: Array<{ id: string; routes: string[] }> = []): void {
  add(4, 'tarefas/pool/l2/web', 'backend', '.json', CREATION_BACKEND);
  add(4, 'tarefas/pool/l2/web', 'effort', '.json', CREATION_BACKEND);
  add(1, 'tarefas_old/pipeline/agentNewReleaseL1/saved/l4/tarefas/pool/l2/web', 'backend', '.json', ORIGINAL_BACKEND);
  add(1, 'tarefas_old/pipeline/agentNewReleaseL1/saved/l4/tarefas/pool/l2/web', 'effort', '.json', ORIGINAL_EFFORT);
  const record = { at: '2026-10-26T00:00:00.000Z', moved: [], saved: [], plannerAbsent, kept };
  add(1, 'tarefas_old/pipeline/agentNewReleaseL1', 'prepared', '.json', `${JSON.stringify(record)}\n`);
  if (plannerAbsent) {
    add(4, 'tarefas/pool/l1', 'pipeline', '.json', '{"thread":"created"}\n');
    add(1, 'tarefas_old/pipeline/agentNewReleaseL1/saved', 'plannerAbsent', '.json', '{}\n');
  } else {
    add(4, 'tarefas/pool/l1', 'pipeline', '.json', '{"thread":"created"}\n');
    add(1, 'tarefas_old/pipeline/agentNewReleaseL1/saved/l4/tarefas/pool/l1', 'pipeline', '.json', ORIGINAL_PLANNER);
  }
}

function completeReport(add: ReturnType<typeof installStor>['add']): void {
  add(1, 'tarefas/pipeline/agentDefsL1', 'report', '.json', '{"outcome":"complete","defsStatus":"complete","blocking":""}\n');
}

const meta: IAgentMeta = {
  agentName: 'agentNewReleaseL1',
  agentProject: 102021,
  agentFolder: 'agentNewReleaseL1',
  agentDescription: 'test',
  visibility: 'public',
};
const context = {
  message: { orderAt: 'msg-1', threadId: 'thread-1', content: '@@agentNewReleaseL1 tarefas /compare', senderId: 'u' },
  task: { PK: 'task-1', iaCompressed: { nextSteps: [], longMemory: {} } },
} as mls.msg.ExecutionContext;

function assertRootClosed(intents: mls.msg.AgentIntent[]): void {
  const step = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const close = intents[intents.length - 1];
  assert.equal(intents[intents.length - 2]?.type, 'add-step');
  assert.equal(close?.type, 'update-status');
  if (close?.type !== 'update-status') return;
  assert.equal(close.hookSequential, 0);
  assert.equal(close.messageId, '');
  assert.equal(close.threadId, 'thread-1');
  assert.equal(close.taskId, '');
  assert.equal(close.parentStepId, 1);
  assert.equal(close.stepId, 1);
  assert.equal(close.status, 'completed');
  assert.equal(close.traceMsg, step?.step.result);
}

async function run(): Promise<string> {
  const intents = await createAgent().beforePromptImplicit!(meta, context, '@@agentNewReleaseL1 tarefas /compare');
  assertRootClosed(intents);
  const step = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  return String(step?.step.result || '');
}

describe('compare', { concurrency: 1 }, () => {

test('structureOf ignores doc and status and keeps derived fields', () => {
  const withDoc = structuredClone(createTarefa) as typeof createTarefa & { data: { doc?: { plan: string } } };
  withDoc.status = 'approved';
  withDoc.data.doc = { plan: 'model prose that must not count' };
  assert.deepEqual(structureOf(defText(withDoc)), structureOf(defText(createTarefa)));
  const rules = structuredClone(createTarefa);
  rules.data.rulesApplied = ['onlyOne'];
  assert.notDeepEqual(structureOf(defText(rules)), structureOf(defText(createTarefa)));
  const route = structuredClone(inicio);
  route.data.requests[0].route = 'tarefas.inicio.other';
  const prose = structuredClone(inicio);
  prose.data.requests[0].doc = { raw: 'other', purpose: 'other', input: 'other', processing: 'other', output: 'other' };
  assert.deepEqual(structureOf(defText(prose)), structureOf(defText(inicio)));
  assert.notDeepEqual(structureOf(defText(route)), structureOf(defText(inicio)));
  const shaped = structureOf(defText(inicio)) as { data: { requests: Array<{ route: string; doc?: unknown; output: unknown }> } };
  assert.equal(shaped.data.requests[0].route, 'tarefas.inicio.carregarInicio');
  assert.equal(shaped.data.requests[0].doc, undefined);
});

test('doc-only change is igual and restores the old bytes', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const oldDef = defText(createTarefa);
  const next = structuredClone(createTarefa) as typeof createTarefa & { data: { doc?: { plan: string } } };
  next.data.doc = { plan: 'prose' };
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', oldDef);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', 'OLD_TS\n');
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', defText(next));
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/usecases', 'createTarefa', '.json', '{"receipt":"old"}\n');
  const page = defText({ ...inicio, artifactType: 'controller', artifactId: 'inicio' });
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'inicio', '.defs.ts', page);
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'inicio', '.test.ts', 'OLD_TEST\n');
  const pageNext = structuredClone(inicio) as typeof inicio & { data: { requests: Array<{ doc: { raw: string } }> } };
  pageNext.artifactType = 'controller';
  pageNext.artifactId = 'inicio';
  pageNext.data.requests[0].doc = { ...pageNext.data.requests[0].doc, raw: 'other prose' };
  stor.add(1, 'tarefas/layer_1_interface/controllers', 'inicio', '.defs.ts', defText(pageNext));
  stor.add(1, 'tarefas/layer_1_interface/controllers', 'inicio', '.test.ts', 'NEW_TEST\n');
  const result = await run();
  assert.match(result, /usecase createTarefa: igual l1\/tarefas\/layer_2_application\/usecases\/createTarefa\.defs\.ts/);
  assert.match(result, /@@agentMaterializeL1 \{"scope":"tarefas"\}$/);
  const texts = stor.texts();
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts'], oldDef);
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], 'OLD_TS\n');
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/usecases/createTarefa.json'], '{"receipt":"old"}\n');
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/inicio.defs.ts'], page);
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/inicio.test.ts'], 'OLD_TEST\n');
  assert.equal(Object.keys(texts).some(path => path.includes('tarefas_old')), false);
  assert.equal(texts['l4/tarefas/pool/l2/web/backend.json'], ORIGINAL_BACKEND);
  assert.equal(texts['l4/tarefas/pool/l1/pipeline.json'], ORIGINAL_PLANNER);
});

test('a changed rule drops the source, a new def stays, a removed def leaves', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const changed = structuredClone(createTarefa);
  changed.data.rulesApplied = ['other'];
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', defText(createTarefa));
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', 'OLD_TS\n');
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', defText(changed));
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  const added = structuredClone(inicio);
  added.artifactId = 'novaPagina';
  stor.add(1, 'tarefas/layer_2_application/requests', 'novaPagina', '.defs.ts', defText(added));
  stor.add(1, 'tarefas/layer_2_application/requests', 'novaPagina', '.ts', 'NEW_PAGE\n');
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'antiga', '.defs.ts', defText({ ...createTarefa, artifactType: 'controller', artifactId: 'antiga' }));
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'antiga', '.ts', 'OLD_CTRL\n');
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'antiga', '.test.ts', 'OLD_TEST\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/controllers', 'antiga', '.json', '{"gone":true}\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1', 'registration', '.json', '{"all":true}\n');
  stor.add(1, 'tarefas_old/materialization/agentMaterializeL1', 'outbound', '.json', '{"out":1}\n');
  const result = await run();
  assert.match(result, /usecase createTarefa: mudou /);
  assert.match(result, /requestService novaPagina: nova /);
  assert.match(result, /controller antiga: removida /);
  const texts = stor.texts();
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts'], defText(changed));
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], undefined);
  assert.equal(texts['l1/tarefas/layer_2_application/requests/novaPagina.defs.ts'], defText(added));
  assert.equal(texts['l1/tarefas/layer_2_application/requests/novaPagina.ts'], undefined);
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/antiga.defs.ts'], undefined);
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/antiga.ts'], undefined);
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/antiga.test.ts'], undefined);
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/registration.json'], undefined);
  assert.equal(texts['l1/tarefas/materialization/agentMaterializeL1/outbound.json'], undefined);
  assert.equal(Object.keys(texts).some(path => path.includes('_old')), false);
});

/** A system outside the app (d1_208): its def writes the declaration and the adapter. */
const repoHost = {
  schemaVersion: '2026-09-24-d1-definition-v2',
  artifactType: 'externalConnection',
  artifactId: 'repoHost',
  moduleName: 'tarefas',
  status: 'pending',
  dependencies: ['_102047_/l4/tarefas/integration.defs.ts'],
  data: {
    systemId: 'repoHost',
    title: 'Repository host',
    description: 'Where the code lives.',
    settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads it.', secret: true }],
    operations: [{ operationId: 'listChanges', direction: 'call', description: 'The latest changes.' }],
  },
};

test('d1_210: an equal system def brings back the declaration, the adapter and both receipts', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const next = structuredClone(repoHost) as typeof repoHost & { data: { doc?: { plan: string } } };
  next.data.doc = { plan: 'prose' };
  const folder = 'layer_1_external/connections';
  stor.add(1, `tarefas_old/${folder}`, 'repoHost', '.defs.ts', defText(repoHost));
  stor.add(1, `tarefas_old/${folder}`, 'repoHost', '.ts', 'OLD_DECLARATION\n');
  stor.add(1, `tarefas_old/${folder}`, 'repoHostAdapter', '.ts', 'OLD_ADAPTER\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/external', 'repoHost', '.json', '{"receipt":"declaration"}\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/adapter', 'repoHostAdapter', '.json', '{"receipt":"adapter"}\n');
  stor.add(1, `tarefas/${folder}`, 'repoHost', '.defs.ts', defText(next));
  stor.add(1, `tarefas/${folder}`, 'repoHost', '.ts', 'NEW_DECLARATION\n');
  stor.add(1, `tarefas/${folder}`, 'repoHostAdapter', '.ts', 'NEW_ADAPTER\n');
  const result = await run();
  assert.match(result, /externalConnection repoHost: igual /);
  const texts = stor.texts();
  assert.equal(texts[`l1/tarefas/${folder}/repoHost.ts`], 'OLD_DECLARATION\n');
  assert.equal(texts[`l1/tarefas/${folder}/repoHostAdapter.ts`], 'OLD_ADAPTER\n');
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/external/repoHost.json'], '{"receipt":"declaration"}\n');
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/adapter/repoHostAdapter.json'], '{"receipt":"adapter"}\n');
  assert.equal(Object.keys(texts).some(path => path.includes('_old')), false);
});

test('d1_210: a system def that changed the direction of an operation drops the declaration and the adapter so both are generated again', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const changed = structuredClone(repoHost);
  changed.data.operations = [{ ...changed.data.operations[0], direction: 'serve' }];
  const folder = 'layer_1_external/connections';
  stor.add(1, `tarefas_old/${folder}`, 'repoHost', '.defs.ts', defText(repoHost));
  stor.add(1, `tarefas_old/${folder}`, 'repoHost', '.ts', 'OLD_DECLARATION\n');
  stor.add(1, `tarefas_old/${folder}`, 'repoHostAdapter', '.ts', 'OLD_ADAPTER\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/adapter', 'repoHostAdapter', '.json', '{"receipt":"adapter"}\n');
  stor.add(1, `tarefas/${folder}`, 'repoHost', '.defs.ts', defText(changed));
  stor.add(1, `tarefas/${folder}`, 'repoHost', '.ts', 'NEW_DECLARATION\n');
  stor.add(1, `tarefas/${folder}`, 'repoHostAdapter', '.ts', 'NEW_ADAPTER\n');
  const result = await run();
  assert.match(result, /externalConnection repoHost: mudou /);
  const texts = stor.texts();
  assert.equal(texts[`l1/tarefas/${folder}/repoHost.defs.ts`], defText(changed));
  assert.equal(texts[`l1/tarefas/${folder}/repoHost.ts`], undefined);
  assert.equal(texts[`l1/tarefas/${folder}/repoHostAdapter.ts`], undefined);
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/adapter/repoHostAdapter.json'], undefined);
});

test('when every def is equal, registration and materialization come back', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const body = defText(createTarefa);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1', 'registration', '.json', '{"all":true}\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1', 'report', '.json', '{"m12":1}\n');
  stor.add(1, 'tarefas_old/materialization/agentMaterializeL1', 'outbound', '.json', '{"out":1}\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/seedRows', 'tarefa', '.json', '{"rows":1}\n');
  const result = await run();
  assert.match(result, /creation plan: written and undone/);
  assert.match(result, /planner run: written and undone/);
  const texts = stor.texts();
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/registration.json'], '{"all":true}\n');
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/report.json'], '{"m12":1}\n');
  assert.equal(texts['l1/tarefas/materialization/agentMaterializeL1/outbound.json'], '{"out":1}\n');
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/seedRows/tarefa.json'], '{"rows":1}\n');
  assert.equal(texts['l4/tarefas/pool/l2/web/effort.json'], ORIGINAL_EFFORT);
});

test('an incomplete report undoes the module and the plan', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add, true);
  stor.add(1, 'tarefas/pipeline/agentDefsL1', 'report', '.json', '{"outcome":"held","defsStatus":"incomplete","blocking":"DONE_ABSENT:2"}\n');
  stor.add(1, 'tarefas/pipeline/agentDefsL1', 'pipeline', '.json', '{"awaitingStep":"input20","error":"PLANNER_RUN_DIVERGENT"}\n');
  stor.add(1, 'tarefas_old/note', 'keep', '.md', 'OLD_NOTE\n');
  stor.add(1, 'tarefas/note', 'junk', '.md', 'NEW\n');
  const beforeOld = stor.texts()['l1/tarefas_old/note/keep.md'];
  const result = await run();
  assert.equal(result, 'failed: DONE_ABSENT:2');
  const texts = stor.texts();
  assert.equal(beforeOld, 'OLD_NOTE\n');
  assert.equal(texts['l1/tarefas/note/keep.md'], 'OLD_NOTE\n');
  assert.equal(texts['l1/tarefas/note/junk.md'], undefined);
  assert.equal(texts['l4/tarefas/pool/l2/web/backend.json'], ORIGINAL_BACKEND);
  assert.equal(texts['l4/tarefas/pool/l1/pipeline.json'], undefined);
  assert.equal(Object.keys(texts).some(path => path.includes('_old')), false);
});

test('a missing report uses the pipeline and still undoes', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  stor.add(1, 'tarefas/pipeline/agentDefsL1', 'pipeline', '.json', '{"awaitingStep":"finalize80","error":"stopped"}\n');
  stor.add(1, 'tarefas_old/note', 'keep', '.md', 'OLD\n');
  const result = await run();
  assert.equal(result, 'failed: awaitingStep finalize80; stopped');
  assert.equal(Object.keys(stor.texts()).some(path => path.includes('_old')), false);
});

function effortFile(
  units: { create?: unknown[]; regenerateDefs?: unknown[]; remove?: unknown[]; materialize?: unknown[] },
  project = '102021',
): string {
  return `${JSON.stringify({
    perItem: [{
      answers: [{
        master: { project, kind: 'l1' },
        create: units.create || [],
        regenerateDefs: units.regenerateDefs || [],
        remove: units.remove || [],
        materialize: units.materialize || [],
      }],
    }],
  })}\n`;
}

function workflowDef(id: string): string {
  return defText({ ...createTarefa, artifactType: 'workflowProcess', artifactId: id, data: { workflowId: id } });
}

test('the close names effort gaps, a recorded cost, and restores the workflow engine only when every workflow is unchanged', async (t) => {
  const changedPath = 'l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts';
  const samePath = 'l1/tarefas/layer_2_application/requests/inicio.defs.ts';
  const changed = structuredClone(createTarefa);
  changed.data.rulesApplied = ['other'];
  const same = defText(inicio);
  const flow = workflowDef('avisar');

  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  stor.add(1, 'tarefas/pipeline/agentDefsL1', 'report', '.json', '{"outcome":"complete","defsStatus":"complete","cost":{"total":1.25,"byPhase":{"usecases50":{"calls":2,"cost":0.5},"resolve25":{"calls":3,"cost":0.75}}}}\n');
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', defText(createTarefa));
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', defText(changed));
  stor.add(1, 'tarefas_old/layer_2_application/requests', 'inicio', '.defs.ts', same);
  stor.add(1, 'tarefas/layer_2_application/requests', 'inicio', '.defs.ts', same);
  stor.add(1, 'tarefas_old/layer_2_application/workflows', 'avisar', '.defs.ts', flow);
  stor.add(1, 'tarefas/layer_2_application/workflows', 'avisar', '.defs.ts', flow);
  stor.add(1, 'tarefas_old/layer_1_external/adapters/workflow', 'engine', '.ts', 'OLD_ENGINE\n');
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'moduleTick', '.ts', 'OLD_TICK\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/workflow', 'engine', '.ts', 'NEW_ENGINE\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'moduleTick', '.ts', 'NEW_TICK\n');
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', effortFile({
    regenerateDefs: [{ kind: 'request', id: 'inicio', path: samePath }],
  }));
  const gaps = await run();
  assert.match(gaps, new RegExp(`effort missing: usecase createTarefa ${changedPath}: changed and not in the effort \\(defect\\)`));
  assert.match(gaps, new RegExp(`effort extra: request inicio ${samePath}: in the effort and unchanged \\(inefficiency\\)`));
  assert.match(gaps, /run cost: 1\.25/);
  assert.match(gaps, /model calls: resolve25 3 \$0\.75; usecases50 2 \$0\.5/);
  assert.ok(gaps.indexOf('effort missing:') < gaps.indexOf('creation plan:'));
  assert.equal(stor.texts()['l1/tarefas/layer_1_external/adapters/workflow/engine.ts'], 'OLD_ENGINE\n');
  assert.equal(stor.texts()['l1/tarefas/layer_1_external/adapters/persistence/moduleTick.ts'], 'OLD_TICK\n');
  stor.restore();

  const matched = installStor();
  t.after(() => matched.restore());
  seedPlan(matched.add);
  completeReport(matched.add);
  const body = defText(createTarefa);
  matched.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  matched.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  matched.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', effortFile({
    remove: [{ kind: 'usecase', id: 'ausente', path: 'l1/tarefas/missing.defs.ts' }],
  }));
  const even = await run();
  assert.match(even, /effort check: matches/);
  assert.match(even, /run cost: not recorded by the defs generator; read it from the \/run task/);
  matched.restore();

  const broken = installStor();
  t.after(() => broken.restore());
  seedPlan(broken.add);
  completeReport(broken.add);
  broken.add(1, 'tarefas_old/layer_2_application/workflows', 'avisar', '.defs.ts', flow);
  broken.add(1, 'tarefas/layer_2_application/workflows', 'avisar', '.defs.ts', defText({
    ...createTarefa, artifactType: 'workflowProcess', artifactId: 'avisar', data: { workflowId: 'other' },
  }));
  broken.add(1, 'tarefas_old/layer_1_external/adapters/workflow', 'engine', '.ts', 'OLD_ENGINE\n');
  broken.add(1, 'tarefas/layer_1_external/adapters/workflow', 'engine', '.ts', 'NEW_ENGINE\n');
  broken.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'moduleTick', '.ts', 'OLD_TICK\n');
  broken.add(1, 'tarefas/layer_1_external/adapters/persistence', 'moduleTick', '.ts', 'NEW_TICK\n');
  broken.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', '{');
  const unread = await run();
  assert.match(unread, /effort check: not available \(Expected property name or '}' in JSON at position 1/);
  assert.match(unread, /run cost: not recorded by the defs generator; read it from the \/run task/);
  assert.equal(broken.texts()['l1/tarefas/layer_1_external/adapters/workflow/engine.ts'], undefined);
  assert.equal(broken.texts()['l1/tarefas/layer_1_external/adapters/persistence/moduleTick.ts'], undefined);
});

test('the compare close repeats a usecase kept for creation', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add, false, [{ id: 'getParticipante', routes: ['tarefas.minhas.listar', 'tarefas.minhas.abrir'] }]);
  completeReport(stor.add);
  const body = defText(createTarefa);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  const result = await run();
  assert.match(result, /postprocess missed: usecase getParticipante \(toRemove, used by 2 routes: tarefas\.minhas\.listar…\)/);
  assert.equal(stor.texts()['l4/tarefas/pool/l1/web/postprocess.json'], undefined);
  assert.equal(stor.texts()['l4/tarefas/pool/l2/web/backend.json'], ORIGINAL_BACKEND);
});

test('without a prepared tree the compare refuses and writes nothing', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  stor.add(1, 'tarefas/usecases', 'criar', '.defs.ts', 'export const definition = {} as const;\n');
  const before = stor.texts();
  const result = await run();
  assert.equal(result, 'refused: no prepared run');
  assert.deepEqual(stor.texts(), before);
});

function fieldEffort(op: 'removed' | 'changed', fieldId: string, before: Record<string, unknown>, after?: Record<string, unknown>): string {
  return `${JSON.stringify({
    request: { items: [{ changeId: `field:${fieldId}`, kind: 'field', op, before, after }] },
    perItem: [{ answers: [{ master: { project: '102021', kind: 'l1' }, create: [], regenerateDefs: [], remove: [] }] }],
  })}\n`;
}

test('a removed field cited in old source marks the equal def as mudou and restores only the def', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const body = defText(createTarefa);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', 'const tags = row.etiquetas;\n');
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/usecases', 'createTarefa', '.json', '{"receipt":"old"}\n');
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', fieldEffort('removed', 'details.etiquetas', { fieldId: 'details.etiquetas' }));
  const result = await run();
  assert.match(result, /usecase createTarefa: mudou \(code cites removed field etiquetas\) l1\/tarefas\/layer_2_application\/usecases\/createTarefa\.defs\.ts/);
  const texts = stor.texts();
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts'], body);
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], undefined);
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/usecases/createTarefa.json'], undefined);
  assert.equal(Object.keys(texts).some(path => path.includes('_old')), false);
});

test('an equal def listed in master 102021 materialize is mudou and restores only the def', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const body = defText(createTarefa);
  const defPath = 'l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts';
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', 'OLD_TS\n');
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  stor.add(1, 'tarefas_old/pipeline/agentMaterializeL1/usecases', 'createTarefa', '.json', '{"receipt":"old"}\n');
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', effortFile({
    materialize: [{ kind: 'usecase', id: 'createTarefa', path: defPath }],
  }));
  const result = await run();
  assert.match(result, new RegExp(`usecase createTarefa: mudou \\(effort materialize\\) ${defPath}`));
  assert.match(result, /effort check: matches/);
  const texts = stor.texts();
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts'], body);
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], undefined);
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/usecases/createTarefa.json'], undefined);
});

test('the same unit in another master materialize bucket stays igual and the ts comes back', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const body = defText(createTarefa);
  const defPath = 'l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts';
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', 'OLD_TS\n');
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', effortFile({
    materialize: [{ kind: 'usecase', id: 'createTarefa', path: defPath }],
  }, '102020'));
  const result = await run();
  assert.match(result, /usecase createTarefa: igual /);
  assert.equal(result.includes('effort materialize'), false);
  assert.equal(stor.texts()['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], 'OLD_TS\n');
});

test('a request in materialize also drops the page controller sources', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const request = defText(inicio);
  const page = defText({ ...inicio, artifactType: 'controller', artifactId: 'inicio' });
  stor.add(1, 'tarefas_old/layer_2_application/requests', 'inicio', '.defs.ts', request);
  stor.add(1, 'tarefas_old/layer_2_application/requests', 'inicio', '.ts', 'OLD_REQ\n');
  stor.add(1, 'tarefas/layer_2_application/requests', 'inicio', '.defs.ts', request);
  stor.add(1, 'tarefas/layer_2_application/requests', 'inicio', '.ts', 'NEW_REQ\n');
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'inicio', '.defs.ts', page);
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'inicio', '.ts', 'OLD_CTRL\n');
  stor.add(1, 'tarefas_old/layer_1_interface/controllers', 'inicio', '.test.ts', 'OLD_TEST\n');
  stor.add(1, 'tarefas/layer_1_interface/controllers', 'inicio', '.defs.ts', page);
  stor.add(1, 'tarefas/layer_1_interface/controllers', 'inicio', '.ts', 'NEW_CTRL\n');
  stor.add(1, 'tarefas/layer_1_interface/controllers', 'inicio', '.test.ts', 'NEW_TEST\n');
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', effortFile({
    materialize: [{ kind: 'request', id: 'inicio', path: 'l1/tarefas/layer_2_application/requests/inicio.defs.ts' }],
  }));
  const result = await run();
  assert.match(result, /requestService inicio: mudou \(effort materialize\) l1\/tarefas\/layer_2_application\/requests\/inicio\.defs\.ts/);
  assert.match(result, /controller inicio: mudou \(effort materialize\) l1\/tarefas\/layer_1_interface\/controllers\/inicio\.defs\.ts/);
  assert.match(result, /effort check: matches/);
  const texts = stor.texts();
  assert.equal(texts['l1/tarefas/layer_2_application/requests/inicio.defs.ts'], request);
  assert.equal(texts['l1/tarefas/layer_2_application/requests/inicio.ts'], undefined);
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/inicio.defs.ts'], page);
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/inicio.ts'], undefined);
  assert.equal(texts['l1/tarefas/layer_1_interface/controllers/inicio.test.ts'], undefined);
});

test('etiquetasX in old source does not count as a cite of etiquetas', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const body = defText(createTarefa);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', 'const tags = row.etiquetasX + metiquetas;\n');
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', fieldEffort('removed', 'details.etiquetas', { fieldId: 'details.etiquetas' }));
  const result = await run();
  assert.match(result, /usecase createTarefa: igual /);
  assert.equal(stor.texts()['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], 'const tags = row.etiquetasX + metiquetas;\n');
});

/** Files under `l1/<mod>/` as they were before prepare: `_old`, without the release bookkeeping. */
function moduleBeforePrepare(texts: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, text] of Object.entries(texts)) {
    if (!path.startsWith('l1/tarefas_old/')) continue;
    if (path.includes('/pipeline/agentNewReleaseL1/')) continue;
    out[path.replace('l1/tarefas_old/', 'l1/tarefas/')] = text;
  }
  return out;
}

function seedEqualPair(add: ReturnType<typeof installStor>['add']): { body: string; source: string } {
  const body = defText(createTarefa);
  const source = 'OLD_TS\n';
  add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', source);
  add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  return { body, source };
}

test('d1_551 s3: the notebook at the root of the module is not compared as a def', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  seedEqualPair(stor.add);
  stor.add(1, 'tarefas_old', 'improve', '.defs.ts', 'export const definition = { "notes": [] } as const;\n');
  const result = await run();
  assert.match(result, /usecase createTarefa: igual /);
  assert.doesNotMatch(result, /improve\.defs\.ts/);
});

test('a failure halfway through the copies restores the module and then drops _old', async (t) => {
  let moduleWrites = 0;
  const stor = installStor({
    onSetContent(file) {
      if (file.level !== 1 || file.folder.startsWith('tarefas_old') || !file.folder.startsWith('tarefas')) return;
      moduleWrites += 1;
      if (moduleWrites === 2) throw new Error('copy broke');
    },
  });
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  seedEqualPair(stor.add);
  const expected = moduleBeforePrepare(stor.texts());
  const result = await run();
  assert.ok(moduleWrites > 2);
  assert.equal(result, 'failed: restored after copy broke; creation plan: undone');
  const texts = stor.texts();
  const moduleNow = Object.fromEntries(Object.entries(texts).filter(([path]) => path.startsWith('l1/tarefas/')));
  assert.deepEqual(moduleNow, expected);
  assert.equal(texts['l4/tarefas/pool/l2/web/backend.json'], ORIGINAL_BACKEND);
  assert.equal(texts['l4/tarefas/pool/l2/web/effort.json'], ORIGINAL_EFFORT);
  assert.equal(texts['l4/tarefas/pool/l1/pipeline.json'], ORIGINAL_PLANNER);
  assert.equal(Object.keys(texts).some(path => path.includes('_old')), false);
});

test('a copy failure whose restore also fails keeps _old', async (t) => {
  let copyFailed = false;
  let moduleWrites = 0;
  const stor = installStor({
    onSetContent(file) {
      if (file.level !== 1 || file.folder.startsWith('tarefas_old') || !file.folder.startsWith('tarefas')) return;
      if (!copyFailed) {
        moduleWrites += 1;
        if (moduleWrites === 2) {
          copyFailed = true;
          throw new Error('copy broke');
        }
        return;
      }
      if (file.extension === '.ts') {
        throw new Error('write failed at l1/tarefas/layer_2_application/usecases/createTarefa.ts');
      }
    },
  });
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  seedEqualPair(stor.add);
  const result = await run();
  assert.match(result, /copy broke/);
  assert.match(result, /kept tarefas_old: restore failed at l1\/tarefas\/layer_2_application\/usecases\/createTarefa\.ts/);
  assert.equal(Object.keys(stor.texts()).some(path => path.includes('tarefas_old')), true);
});

test('a failure while deleting _old leaves the final module and keeps _old', async (t) => {
  const stor = installStor({
    onDelete(file) {
      if (file.folder.includes('_old')) {
        throw new Error('unlink at l1/tarefas_old/layer_2_application/usecases/createTarefa.defs.ts');
      }
    },
  });
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const changed = structuredClone(createTarefa);
  changed.data.rulesApplied = ['other'];
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', defText(createTarefa));
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', defText(changed));
  stor.add(1, 'tarefas/note', 'junk', '.md', 'STAYS\n');
  const result = await run();
  assert.match(result, /kept tarefas_old: delete failed at l1\/tarefas_old\/layer_2_application\/usecases\/createTarefa\.defs\.ts/);
  const texts = stor.texts();
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts'], defText(changed));
  assert.equal(texts['l1/tarefas/note/junk.md'], 'STAYS\n');
  assert.equal(texts['l1/tarefas_old/layer_2_application/usecases/createTarefa.defs.ts'], defText(createTarefa));
  assert.equal(texts['l4/tarefas/pool/l2/web/backend.json'], ORIGINAL_BACKEND);
  assert.equal(texts['l4/tarefas/pool/l1/pipeline.json'], ORIGINAL_PLANNER);
});

test('a failed restore keeps _old and names the path', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const body = defText(createTarefa);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  const files = (globalThis as { mls: { stor: { files: Record<string, unknown> } } }).mls.stor.files;
  delete files['102047|1|tarefas_old/pipeline/agentNewReleaseL1/saved/l4/tarefas/pool/l2/web|backend|.json'];
  const result = await run();
  assert.match(result, /kept tarefas_old: restore failed at l1\/tarefas_old\/pipeline\/agentNewReleaseL1\/saved\/l4\/tarefas\/pool\/l2\/web\/backend\.json/);
  assert.equal(Object.keys(stor.texts()).some(path => path.includes('tarefas_old')), true);
});

test('a controller of a page whose request is in the effort is not missing', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const req = defText(inicio);
  const changedCtrl = defText({ ...inicio, artifactType: 'controller', artifactId: 'inicio', data: { ...inicio.data, pageId: 'inicio' } });
  const oldCtrl = defText({ ...inicio, artifactType: 'controller', artifactId: 'inicio', data: { ...inicio.data, pageId: 'inicio', requests: [] } });
  stor.add(1, 'tarefas_old/layer_2_application/requests', 'inicio', '.defs.ts', req);
  stor.add(1, 'tarefas/layer_2_application/requests', 'inicio', '.defs.ts', req);
  stor.add(1, 'tarefas_old/layer_1_external/adapters/http/controllers', 'inicio', '.defs.ts', oldCtrl);
  stor.add(1, 'tarefas/layer_1_external/adapters/http/controllers', 'inicio', '.defs.ts', changedCtrl);
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', effortFile({
    regenerateDefs: [{ kind: 'request', id: 'inicio', path: 'l1/tarefas/layer_2_application/requests/inicio.defs.ts' }],
  }));
  const result = await run();
  assert.match(result, /controller inicio: mudou /);
  assert.equal(result.includes('effort missing: controller inicio'), false);
  assert.match(result, /effort extra: request inicio /);
});

function domainDraft(
  fields: Array<{ name: string; type: string; derived?: boolean; filledBy?: 'system' }>,
  transitions: Array<{ transitionId: string; payload: string[] }> = [],
): string {
  return `${JSON.stringify({
    entities: [{
      entityId: 'Tarefa',
      definition: { data: { entityId: 'Tarefa', fields, transitions } },
    }],
  })}\n`;
}

function usecaseDef(id: string, operation: string, transitionRef?: string): string {
  return defText({
    ...createTarefa,
    artifactId: id,
    data: {
      ...createTarefa.data,
      usecaseId: id,
      operation,
      ...(transitionRef ? { transitionRef } : {}),
    },
  });
}

const refreshProcess = {
  schemaVersion: '2026-09-24-d1-definition-v2',
  artifactType: 'workflowProcess',
  artifactId: 'toolCatalogRefresh',
  moduleName: 'tarefas',
  status: 'pending',
  data: { processId: 'toolCatalogRefresh' },
};

test('a new domain field marks write usecases and old code that calls them', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const create = usecaseDef('createTarefa', 'create');
  const update = usecaseDef('updateTarefa', 'update');
  const list = usecaseDef('listTarefa', 'list');
  const flow = defText(refreshProcess);
  const oldFields = [{ name: 'title', type: 'string' }];
  const nextFields = [...oldFields, { name: 'details.catalogItem', type: 'json' }];
  stor.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(oldFields));
  stor.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(nextFields));
  for (const [id, body] of [['createTarefa', create], ['updateTarefa', update], ['listTarefa', list]] as const) {
    stor.add(1, 'tarefas_old/layer_2_application/usecases', id, '.defs.ts', body);
    stor.add(1, 'tarefas/layer_2_application/usecases', id, '.defs.ts', body);
  }
  stor.add(1, 'tarefas_old/layer_2_application/workflows', 'toolCatalogRefresh', '.defs.ts', flow);
  stor.add(1, 'tarefas_old/layer_2_application/workflows', 'toolCatalogRefresh', '.ts', 'await updateTarefa(row);\n');
  stor.add(1, 'tarefas/layer_2_application/workflows', 'toolCatalogRefresh', '.defs.ts', flow);
  stor.add(1, 'tarefas/layer_2_application/workflows', 'toolCatalogRefresh', '.ts', 'NEW\n');
  const result = await run();
  assert.match(result, /usecase createTarefa: mudou \(new field Tarefa\.details\.catalogItem\)/);
  assert.match(result, /usecase updateTarefa: mudou \(new field Tarefa\.details\.catalogItem\)/);
  assert.match(result, /usecase listTarefa: igual /);
  assert.match(result, /workflowProcess toolCatalogRefresh: mudou \(calls updateTarefa\)/);
});

test('a derived field and a transition with an empty payload stay igual', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const create = usecaseDef('createTarefa', 'create');
  const move = usecaseDef('moveTarefa', 'transition', 'moveTarefa');
  const oldFields = [{ name: 'title', type: 'string' }];
  const nextFields = [...oldFields, { name: 'rank', type: 'number', derived: true }];
  const transitions = [{ transitionId: 'moveTarefa', payload: [] as string[] }];
  stor.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(oldFields, transitions));
  stor.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(nextFields, transitions));
  for (const [id, body] of [['createTarefa', create], ['moveTarefa', move]] as const) {
    stor.add(1, 'tarefas_old/layer_2_application/usecases', id, '.defs.ts', body);
    stor.add(1, 'tarefas/layer_2_application/usecases', id, '.defs.ts', body);
  }
  const result = await run();
  assert.match(result, /usecase createTarefa: igual /);
  assert.match(result, /usecase moveTarefa: igual /);
});

async function createStaysIgual(
  t: { after(fn: () => void): void },
  oldFields: Array<{ name: string; type: string; derived?: boolean; filledBy?: 'system' }>,
  nextFields: Array<{ name: string; type: string; derived?: boolean; filledBy?: 'system' }>,
): Promise<void> {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const create = usecaseDef('createTarefa', 'create');
  stor.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(oldFields));
  stor.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(nextFields));
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  assert.match(await run(), /usecase createTarefa: igual /);
}

test('d1_398 s1: trading derived for filledBy system on a field the server does not fill is a change', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const create = usecaseDef('createTarefa', 'create');
  stor.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(
    [{ name: 'title', type: 'string' }, { name: 'rank', type: 'number', derived: true }],
  ));
  stor.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(
    [{ name: 'title', type: 'string' }, { name: 'rank', type: 'number', filledBy: 'system' }],
  ));
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  assert.match(await run(), /usecase createTarefa: mudou \(changed field Tarefa\.rank\)/);
});

test('d1_413 s1: the same l4 before and after does not diff a platform reference the system fills, and a shape change on it is a change', async (t) => {
  const ref = { name: 'ownerId', type: 'record', ref: 'Person', filledBy: 'system' as const };
  const body = (fields: Array<Record<string, unknown>>) => `${JSON.stringify({
    entities: [
      { entityId: 'Person', definition: { data: { entityId: 'Person', storageTarget: 'mdm', fields: [] } } },
      { entityId: 'Tarefa', definition: { data: { entityId: 'Tarefa', fields, transitions: [] } } },
    ],
  })}\n`;
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const create = usecaseDef('createTarefa', 'create');
  const same = body([{ name: 'title', type: 'string' }, ref]);
  stor.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', same);
  stor.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', same);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  assert.match(await run(), /usecase createTarefa: igual /);

  const changed = installStor();
  t.after(() => changed.restore());
  seedPlan(changed.add);
  completeReport(changed.add);
  changed.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', same);
  changed.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', body([
    { name: 'title', type: 'string' },
    { ...ref, type: 'text' },
  ]));
  changed.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  changed.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  assert.match(await run(), /usecase createTarefa: mudou \(changed field Tarefa\.ownerId\)/);
});

test('d1_398 s1: a new timestamp the system fills stays igual; a new datetime the system fills is a new field', async (t) => {
  await createStaysIgual(
    t,
    [{ name: 'title', type: 'string' }],
    [{ name: 'title', type: 'string' }, { name: 'openedAt', type: 'timestamp', filledBy: 'system' }],
  );
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const create = usecaseDef('createTarefa', 'create');
  stor.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft([{ name: 'title', type: 'string' }]));
  stor.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', domainDraft(
    [{ name: 'title', type: 'string' }, { name: 'notedAt', type: 'datetime', filledBy: 'system' }],
  ));
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', create);
  assert.match(await run(), /usecase createTarefa: mudou \(new field Tarefa\.notedAt\)/);
});

test('a reshaped field marks a transition that carries a payload', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const move = usecaseDef('moveTarefa', 'transition', 'moveTarefa');
  const list = usecaseDef('listTarefa', 'list');
  const before = domainDraft(
    [{ name: 'title', type: 'string' }],
    [{ transitionId: 'moveTarefa', payload: ['title'] }],
  );
  const after = domainDraft(
    [{ name: 'title', type: 'text' }],
    [{ transitionId: 'moveTarefa', payload: ['title'] }],
  );
  stor.add(1, 'tarefas_old/pipeline/agentDefsL1/drafts', 'domain30', '.json', before);
  stor.add(1, 'tarefas/pipeline/agentDefsL1/drafts', 'domain30', '.json', after);
  for (const [id, body] of [['moveTarefa', move], ['listTarefa', list]] as const) {
    stor.add(1, 'tarefas_old/layer_2_application/usecases', id, '.defs.ts', body);
    stor.add(1, 'tarefas/layer_2_application/usecases', id, '.defs.ts', body);
  }
  const result = await run();
  assert.match(result, /usecase moveTarefa: mudou \(changed field Tarefa\.title\)/);
  assert.match(result, /usecase listTarefa: igual /);
});

test('d1_294: /compare names the table when the series mark changes', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const plain = {
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'table',
    artifactId: 'message',
    moduleName: 'tarefas',
    status: 'pending',
    dependencies: [] as string[],
    data: {
      tableId: 'message',
      entityId: 'Message',
      physicalName: 'telegram_message',
      primaryKey: ['id'],
      uniqueKeys: [] as string[][],
      indexes: [] as unknown[],
    },
  };
  const series = structuredClone(plain);
  series.data = { ...plain.data, timeSeries: true, primaryKey: ['id', 'occurredAt'] };
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(plain));
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.ts', 'OLD\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(series));
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.ts', 'NEW\n');
  const result = await run();
  assert.match(result, /table message: mudou l1\/tarefas\/layer_1_external\/adapters\/persistence\/message\.defs\.ts/);
});

test('d1_293: /compare names only the table whose retentionDays changed', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const series = {
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'table',
    artifactId: 'message',
    moduleName: 'tarefas',
    status: 'pending',
    dependencies: [] as string[],
    data: {
      tableId: 'message',
      entityId: 'Message',
      physicalName: 'telegram_message',
      primaryKey: ['id', 'occurredAt'],
      uniqueKeys: [] as string[][],
      indexes: [] as unknown[],
      timeSeries: true,
      retentionDays: 90,
    },
  };
  const kept = {
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'table',
    artifactId: 'channel',
    moduleName: 'tarefas',
    status: 'pending',
    dependencies: [] as string[],
    data: {
      tableId: 'channel',
      entityId: 'Channel',
      physicalName: 'telegram_channel',
      primaryKey: ['id'],
      uniqueKeys: [] as string[][],
      indexes: [] as unknown[],
    },
  };
  const next = structuredClone(series);
  next.data = { ...series.data, retentionDays: 30 };
  const keptText = defText(kept);
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(series));
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.ts', 'OLD\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(next));
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.ts', 'NEW\n');
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'channel', '.defs.ts', keptText);
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'channel', '.ts', 'SAME\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'channel', '.defs.ts', keptText);
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'channel', '.ts', 'SAME\n');
  const result = await run();
  assert.match(result, /table message: mudou l1\/tarefas\/layer_1_external\/adapters\/persistence\/message\.defs\.ts/);
  assert.match(result, /table channel: igual /);
  assert.equal(result.match(/: mudou /g)?.length ?? 0, 1);
});

test('d1_295: /compare names the table whose timeField changed, and only that table', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const series = {
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'table',
    artifactId: 'message',
    moduleName: 'tarefas',
    status: 'pending',
    dependencies: [] as string[],
    data: {
      tableId: 'message',
      entityId: 'Message',
      physicalName: 'telegram_message',
      primaryKey: ['id', 'sentAt'],
      uniqueKeys: [['botId', 'telegramMessageId', 'sentAt']],
      indexes: [] as unknown[],
      timeSeries: true,
      timeField: 'sentAt',
    },
  };
  const kept = {
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'table',
    artifactId: 'channel',
    moduleName: 'tarefas',
    status: 'pending',
    dependencies: [] as string[],
    data: {
      tableId: 'channel',
      entityId: 'Channel',
      physicalName: 'telegram_channel',
      primaryKey: ['id'],
      uniqueKeys: [] as string[][],
      indexes: [] as unknown[],
    },
  };
  const next = structuredClone(series);
  next.data = { ...series.data, timeField: 'editedAt', primaryKey: ['id', 'editedAt'] };
  const keptText = defText(kept);
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(series));
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.ts', 'OLD\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(next));
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.ts', 'NEW\n');
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'channel', '.defs.ts', keptText);
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'channel', '.ts', 'SAME\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'channel', '.defs.ts', keptText);
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'channel', '.ts', 'SAME\n');
  const result = await run();
  assert.match(result, /table message: mudou l1\/tarefas\/layer_1_external\/adapters\/persistence\/message\.defs\.ts/);
  assert.match(result, /table channel: igual /);
  assert.equal(result.match(/: mudou /g)?.length ?? 0, 1);
});

test('d1_295: /compare names the table whose unique key changed, and only that table', async (t) => {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const series = {
    schemaVersion: '2026-09-24-d1-definition-v2',
    artifactType: 'table',
    artifactId: 'message',
    moduleName: 'tarefas',
    status: 'pending',
    dependencies: [] as string[],
    data: {
      tableId: 'message',
      entityId: 'Message',
      physicalName: 'telegram_message',
      primaryKey: ['id', 'sentAt'],
      uniqueKeys: [['botId', 'telegramMessageId', 'sentAt']],
      indexes: [] as unknown[],
      timeSeries: true,
      timeField: 'sentAt',
    },
  };
  const next = structuredClone(series);
  next.data = { ...series.data, uniqueKeys: [['botId', 'chatId', 'telegramMessageId', 'sentAt']] };
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(series));
  stor.add(1, 'tarefas_old/layer_1_external/adapters/persistence', 'message', '.ts', 'OLD\n');
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.defs.ts', defText(next));
  stor.add(1, 'tarefas/layer_1_external/adapters/persistence', 'message', '.ts', 'NEW\n');
  const result = await run();
  assert.match(result, /table message: mudou l1\/tarefas\/layer_1_external\/adapters\/persistence\/message\.defs\.ts/);
  assert.equal(result.match(/: mudou /g)?.length ?? 0, 1);
});

// d1_356: a system def that kept every operation (it gained some, or only its settings moved): the declaration and the adapter the materialize made for the new def stay.
async function connectionRun(t: { after(fn: () => void): void }, mutate: (def: typeof repoHost) => void): Promise<{ result: string; texts: Record<string, string> }> {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const changed = structuredClone(repoHost);
  mutate(changed);
  const folder = 'layer_1_external/connections';
  stor.add(1, `tarefas_old/${folder}`, 'repoHost', '.defs.ts', defText(repoHost));
  stor.add(1, `tarefas_old/${folder}`, 'repoHost', '.ts', 'OLD_DECLARATION\n');
  stor.add(1, `tarefas_old/${folder}`, 'repoHostAdapter', '.ts', 'OLD_ADAPTER\n');
  stor.add(1, `tarefas/${folder}`, 'repoHost', '.defs.ts', defText(changed));
  stor.add(1, `tarefas/${folder}`, 'repoHost', '.ts', 'NEW_DECLARATION\n');
  stor.add(1, `tarefas/${folder}`, 'repoHostAdapter', '.ts', 'NEW_ADAPTER\n');
  stor.add(1, 'tarefas/pipeline/agentMaterializeL1/external', 'repoHost', '.json', '{"receipt":"fresh declaration"}\n');
  return { result: await run(), texts: stor.texts() };
}

test('d1_356: a system def that moved only in its settings keeps the declaration and the adapter made for it', async (t) => {
  const { result, texts } = await connectionRun(t, def => { def.data.settings = [{ ...def.data.settings[0], generated: true } as never]; });
  assert.match(result, /externalConnection repoHost: mudou \(operations kept: the declaration and the adapter stay\) /);
  const folder = 'layer_1_external/connections';
  assert.equal(texts[`l1/tarefas/${folder}/repoHost.ts`], 'NEW_DECLARATION\n');
  assert.equal(texts[`l1/tarefas/${folder}/repoHostAdapter.ts`], 'NEW_ADAPTER\n');
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/external/repoHost.json'], '{"receipt":"fresh declaration"}\n');
  assert.equal(Object.keys(texts).some(path => path.includes('_old')), false);
});

test('d1_357: a system def that moved only the description of an operation keeps the declaration and the adapter too (the declaration gets the L4 text by code)', async (t) => {
  const { texts } = await connectionRun(t, def => { def.data.operations = [{ ...def.data.operations[0], description: 'The changes since the last push.' }]; });
  assert.equal(texts['l1/tarefas/layer_1_external/connections/repoHost.ts'], 'NEW_DECLARATION\n');
  assert.equal(texts['l1/tarefas/layer_1_external/connections/repoHostAdapter.ts'], 'NEW_ADAPTER\n');
});

test('d1_356: a system def that gained an operation keeps them too (the materialize repaired them from the old files); one that lost an operation does not', async (t) => {
  const added = await connectionRun(t, def => { def.data.operations = [...def.data.operations, { operationId: 'getStatus', direction: 'call', description: 'Reads the status.' }]; });
  assert.equal(added.texts['l1/tarefas/layer_1_external/connections/repoHost.ts'], 'NEW_DECLARATION\n');
  assert.equal(added.texts['l1/tarefas/layer_1_external/connections/repoHostAdapter.ts'], 'NEW_ADAPTER\n');
  const lost = await connectionRun(t, def => { def.data.operations = [{ operationId: 'other', direction: 'call', description: 'Other.' }]; });
  assert.equal(lost.texts['l1/tarefas/layer_1_external/connections/repoHost.ts'], undefined);
  assert.equal(lost.texts['l1/tarefas/layer_1_external/connections/repoHostAdapter.ts'], undefined);
  const retitled = await connectionRun(t, def => { def.data.title = 'Another title'; });
  assert.equal(retitled.texts['l1/tarefas/layer_1_external/connections/repoHost.ts'], undefined);
});

// d1_379: the description of the system is prose of the L4, like the description of an operation: a def that moved it and nothing else keeps the declaration and the adapter the materialize made
// (they carry the types the other files import, fixed by d1_257); dropping them left the scope run nothing to fix the types from (the `_old` is gone after the compare).
test('d1_379: a system def that moved only the description of the system keeps the declaration and the adapter made for it; an operation that left the def still drops them', async (t) => {
  const { result, texts } = await connectionRun(t, def => { def.data.description = 'Where the code lives, and how it is reached.'; });
  assert.match(result, /externalConnection repoHost: mudou \(operations kept: the declaration and the adapter stay\) /);
  assert.equal(texts['l1/tarefas/layer_1_external/connections/repoHost.ts'], 'NEW_DECLARATION\n');
  assert.equal(texts['l1/tarefas/layer_1_external/connections/repoHostAdapter.ts'], 'NEW_ADAPTER\n');
  assert.equal(texts['l1/tarefas/pipeline/agentMaterializeL1/external/repoHost.json'], '{"receipt":"fresh declaration"}\n');
  const moved = await connectionRun(t, def => { def.data.description = 'Other prose.'; def.data.operations = [{ operationId: 'other', direction: 'call', description: 'Other.' }]; });
  assert.equal(moved.texts['l1/tarefas/layer_1_external/connections/repoHost.ts'], undefined, 'an operation that left the def still drops the declaration');
});

// d1_356: the effort of a change already implemented keeps its `perItem` for good. What the effort asks as a whole is its `merged`: a unit whose def regenerates is listed there as such, and not as `materialize`.
function mergedEffort(perItemMaterialize: unknown[], merged: { regenerateDefs?: unknown[]; materialize?: unknown[] }): string {
  return `${JSON.stringify({
    masters: [{ project: '102021', kind: 'l1', device: 'web' }],
    perItem: [{ answers: [{ master: { project: '102021', kind: 'l1' }, create: [], regenerateDefs: [], remove: [], materialize: perItemMaterialize }] }],
    merged: { create: [], regenerateDefs: merged.regenerateDefs || [], materialize: merged.materialize || [], remove: [] },
  })}\n`;
}

async function effortRun(t: { after(fn: () => void): void }, effort: string): Promise<{ result: string; texts: Record<string, string> }> {
  const stor = installStor();
  t.after(() => stor.restore());
  seedPlan(stor.add);
  completeReport(stor.add);
  const body = defText(createTarefa);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas_old/layer_2_application/usecases', 'createTarefa', '.ts', 'OLD_TS\n');
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.defs.ts', body);
  stor.add(1, 'tarefas/layer_2_application/usecases', 'createTarefa', '.ts', 'NEW_TS\n');
  stor.add(4, 'tarefas/pool/l4', 'changeEffort', '.json', effort);
  return { result: await run(), texts: stor.texts() };
}

test('d1_356: the effort reads its merged: a unit that only the per-item answer lists as materialize (the merged regenerates it) does not make an equal def mudou', async (t) => {
  const path = 'l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts';
  const unit = { kind: 'usecase', id: 'createTarefa', path };
  const { result, texts } = await effortRun(t, mergedEffort([unit], { regenerateDefs: [{ project: '102021', ...unit }] }));
  assert.match(result, /usecase createTarefa: igual /);
  assert.equal(result.includes('effort materialize'), false);
  assert.equal(texts['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], 'OLD_TS\n');
});

test('d1_356: a unit the merged lists as materialize still comes out mudou (effort materialize); a merged of another master does not; a file with no merged is read per item as before', async (t) => {
  const path = 'l1/tarefas/layer_2_application/usecases/createTarefa.defs.ts';
  const unit = { kind: 'usecase', id: 'createTarefa', path };
  const listed = await effortRun(t, mergedEffort([], { materialize: [{ project: '102021', ...unit }] }));
  assert.match(listed.result, /usecase createTarefa: mudou \(effort materialize\) /);
  assert.equal(listed.texts['l1/tarefas/layer_2_application/usecases/createTarefa.ts'], undefined);
  const other = await effortRun(t, mergedEffort([], { materialize: [{ project: '102020', ...unit }] }));
  assert.match(other.result, /usecase createTarefa: igual /);
  const old = await effortRun(t, effortFile({ materialize: [unit] }));
  assert.match(old.result, /usecase createTarefa: mudou \(effort materialize\) /);
});

});
