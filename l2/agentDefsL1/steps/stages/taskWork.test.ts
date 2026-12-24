/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/taskWork.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { writeImproveContribution, writeImproveDecision } from '/_102035_/l2/solution/improve/store.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import type { InventoryRoute } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { routesOfOperation } from '/_102021_/l2/agentDefsL1/steps/stages/taskWork.js';

const PROJECT = 102099;
const MODULE = 'shelf';
const AGENT = `${MODULE}/pipeline/agentDefsL1`;
const ROUTES = [`${MODULE}.bins.listBins`, `${MODULE}.bins.saveBin`];

interface StoredFile {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
  status: string;
  content: string;
  getValueInfo: () => Promise<{ content: string }>;
  getContent: () => Promise<string>;
}

type FileInfo = Pick<StoredFile, 'project' | 'level' | 'folder' | 'shortName' | 'extension'>;
type Files = Record<string, StoredFile>;

function fileKey(info: FileInfo): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function blankFile(params: FileInfo): StoredFile {
  const file: StoredFile = {
    ...params,
    status: 'new',
    content: '',
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  return file;
}

function seed(files: Files, info: FileInfo, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

/** Makes `files` the stor of the host. */
function install(files: Files): Files {
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    events: { fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: FileInfo) => {
        const file = blankFile(params);
        files[fileKey(file)] = file;
        return file;
      },
      localStor: {
        setContent: async (file: StoredFile, value: { content?: string | null }) => {
          file.content = value.content ?? '';
          file.status = 'changed';
          return true;
        },
        deleteFile: async (file: StoredFile) => {
          file.status = 'deleted';
        },
      },
    },
  };
  return files;
}

function copyOf(files: Files): Files {
  const copy: Files = {};
  for (const file of Object.values(files)) {
    if (file.status !== 'deleted') seed(copy, { project: file.project, level: file.level, folder: file.folder, shortName: file.shortName, extension: file.extension }, file.content);
  }
  return copy;
}

function live(files: Files): string[] {
  return Object.values(files).filter(file => file.status !== 'deleted' && file.level === 1)
    .map(file => `${file.folder}/${file.shortName}${file.extension}`).sort();
}

function read(files: Files, folder: string, shortName: string, extension = '.json'): string {
  const file = files[fileKey({ project: PROJECT, level: 1, folder, shortName, extension })];
  assert.ok(file && file.status !== 'deleted', `${folder}/${shortName}${extension}`);
  return file.content;
}

function json<T>(files: Files, shortName: string): T {
  return JSON.parse(read(files, AGENT, shortName)) as T;
}

function defs(value: unknown): string {
  return `/// <mls fileReference="_${PROJECT}_/l4/${MODULE}/x.defs.ts" enhancement="_blank"/>\nexport const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
}

const CONTRACT = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/bins.defs.ts" enhancement="_blank"/>

export interface BinRow { id: string; code: string }

export interface BinsContracts {
  /**
   * Purpose: List bins.
   * Input: The code.
   * Processing: Pages the rows.
   * Output: The page of bins.
   */
  '${MODULE}.bins.listBins': {
    kind: 'qry';
    input: { page: number; pageSize: number; code: string };
    output: { items: BinRow[]; page: number; pageSize: number; hasMore: boolean };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
  /**
   * Purpose: Save a bin.
   * Input: The code.
   * Processing: Writes the code.
   * Output: Whether the write finished.
   */
  '${MODULE}.bins.saveBin': {
    kind: 'cmd';
    writes: 'Bin.create';
    input: { code: string };
    output: { ok: boolean };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['keep']; scope: 'organization' };
  };
}
`;

function ontology(extra: Record<string, unknown> = {}): string {
  return defs({
    entityId: 'Bin', title: 'Bin', description: 'A bin', kind: 'record', class: 'Bin', roleTag: `${MODULE}.Bin`, rules: ['codeUnique'],
    record: { fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' }, ...extra } }, capabilities: { create: 'Adds a bin.' },
  });
}

function l4Files(): Array<[folder: string, shortName: string, content: string]> {
  const grant = (grantId: string) => ({ grantId, actorRef: 'clerk', title: grantId, description: grantId, entityRefs: ['Bin'], dataScope: { mode: 'organization', description: 'All' }, disclosure: { mode: 'fullRecord', description: 'All' } });
  return [
    [`${MODULE}/ontology`, 'Bin', ontology()],
    [`${MODULE}/ontology`, 'index', defs({ entities: ['Bin'] })],
    [MODULE, 'module', defs({ moduleName: MODULE, sourcePrompt: 'Keep the shelf stocked.' })],
    [MODULE, 'rules', defs({ rules: { codeUnique: 'The code is unique.' } })],
    [MODULE, 'access', defs({ actors: [{ actorId: 'clerk', title: 'Clerk', description: 'A clerk', personEntity: '' }], grants: [grant('see'), grant('keep')] })],
    [MODULE, 'integration', defs({ outbound: [] })],
  ];
}

function seedL4(files: Files): void {
  for (const [folder, shortName, content] of l4Files()) seed(files, { project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' }, content);
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bins', extension: '.defs.ts' }, CONTRACT);
  for (const [folder, shortName] of [['endpoints', 'promptStageEndpoint'], ['usecases', 'promptStageBusinessCases'], ['usecases', 'promptStageUsecaseBody']] as const) {
    seed(files, { project: 102021, level: 2, folder: `agentDefsL1/steps/stages/${folder}`, shortName, extension: '.md' }, readFileSync(fileURLToPath(new URL(`./${folder}/${shortName}.md`, import.meta.url)), 'utf8'));
  }
}

function context(): mls.msg.ExecutionContext {
  const root: mls.msg.AIAgentStep = {
    type: 'agent', stepId: 1, interaction: null, stepTitle: 'defs', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  return {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '', senderId: 'u' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
}

const meta: IAgentMeta = { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
const parentOf = (ctx: mls.msg.ExecutionContext): mls.msg.AIAgentStep => ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
const statusOf = (intents: readonly mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus | undefined =>
  intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
const added = (intents: readonly mls.msg.AgentIntent[]): mls.msg.AIAgentStep[] =>
  intents.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step').map(intent => intent.step as mls.msg.AIAgentStep);

async function command(text: string): Promise<{ status: string; trace: string; planted: mls.msg.AIAgentStep[] }> {
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta, ctx, `@@agentDefsL1 ${MODULE} ${text}`);
  const [step] = added(opened);
  assert.ok(step, text);
  const prepared = await agent.beforePromptStep!(meta, ctx, parentOf(ctx), step, 1);
  const status = statusOf(prepared);
  return { status: status?.status ?? '', trace: status?.traceMsg ?? '', planted: added(prepared) };
}


const OUTBOUND = (carries: string[], event = 'binAdded'): string => defs({ outbound: [{ id: 'announceBin', kind: 'event', event, on: 'Bin.create', entityRefs: ['Bin'], description: 'A bin was added', carries }] });

function operation(operationId: string, kind: 'see' | 'do', writes: string[]) {
  return { operationId, kind, basis: [], does: `Does ${operationId}.`, refuses: [], reads: [], writes };
}

/** Names that do not match the routes, as a plan may bring them: `findBins` and `addBin`. */
const OPERATIONS = [operation('web.bins.findBins', 'see', []), operation('web.bins.saveBin', 'do', ['Bin']), operation('event.announceBin', 'do', [])];

function seedRootJson(files: Files, shortName: string, value: unknown): void {
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName, extension: '.json' }, JSON.stringify(value));
}

function seedTasks(files: Files, items: readonly string[]): void {
  seedRootJson(files, 'tobe_backend', { schemaVersion: '2026-12-23-tobe-v1', moduleName: MODULE, tasks: items.map(item => ({ item, do: 'change', why: 'the L4 changed' })), notes: [] });
}

function answered(step: mls.msg.AIAgentStep, tool: string, answer: unknown): mls.msg.AIAgentStep {
  step.interaction = { model: 'test', cost: 0.01, payload: [{ type: 'function', function: { name: tool, arguments: answer } }] } as mls.msg.AIAgentStep['interaction'];
  return step;
}

interface ListAnswer {
  create: Array<{ name: string; description: string }>;
  candidates: Array<{ route: string | undefined; usecases: string[] }>;
}

const FIRST_LIST: ListAnswer = {
  create: [{ name: 'browseStock', description: 'The clerk lists bins.' }, { name: 'fileStock', description: 'The clerk files a bin.' }],
  candidates: [{ route: ROUTES[0], usecases: ['browseStock'] }, { route: ROUTES[1], usecases: ['fileStock'] }],
};
/** What the model answers to the next list calls. */
let listAnswer = FIRST_LIST;
/** `rules` of the next body answer. The repair that follows a refusal answers with none. */
let bodyRules: Array<{ rule: string; how: string }> = [];

/** Answers every model step a command planted and returns what was asked: route ids and use case names. */
async function answer(planted: readonly mls.msg.AIAgentStep[], prose: string): Promise<string[]> {
  const agent = createAgent();
  const ctx = context();
  const [first, ...rest] = planted;
  const asked: string[] = [];
  if (!first) return asked;
  if (first.planning?.planId === 'stage3-endpoint') {
    for (const unit of (first as { executionMode?: { args: string[] } }).executionMode?.args ?? []) {
      asked.push(unit);
      const child = { ...first, prompt: unit } as mls.msg.AIAgentStep;
      await agent.beforePromptStep!(meta, ctx, first, child, 2, unit);
      await agent.afterPromptStep!(meta, ctx, first, answered(child, 'writeEndpointNeeds', { needs: [prose] }), 3);
    }
    for (const join of rest) await agent.beforePromptStep!(meta, ctx, parentOf(ctx), join, 4);
    return asked;
  }
  let step: mls.msg.AIAgentStep | undefined = first;
  while (step) {
    const job = JSON.parse(String(step.prompt)) as { kind: 'list' | 'body'; unit: string };
    asked.push(job.unit);
    await agent.beforePromptStep!(meta, ctx, parentOf(ctx), step, 1);
    const writes = job.unit === 'fileStock' ? [{ port: 'BinPort', function: 'create', args: ['{ code: input.code }'], fields: ['code'] }] : [];
    const reply = job.kind === 'list'
      ? answered(step, 'writeBusinessCases', listAnswer)
      : answered(step, 'writeStageUsecase', {
        input: [{ name: 'code', type: 'string', required: true }],
        output: `export interface ${job.unit}Output {\n  ok: boolean;\n}`,
        reads: [], writes, rules: bodyRules.splice(0), gaps: [], errors: [], notes: [],
        access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }],
      });
    const after = await agent.afterPromptStep!(meta, ctx, parentOf(ctx), reply, 2);
    assert.equal(statusOf(after)?.status, 'completed', statusOf(after)?.traceMsg);
    step = added(after)[0];
  }
  return asked;
}

async function run(text: string, prose = 'From input.code, I need the record with that code.'): Promise<{ trace: string; asked: string[] }> {
  const ran = await command(text);
  assert.equal(ran.status, 'completed', `${text}: ${ran.trace}`);
  return { trace: ran.trace, asked: await answer(ran.planted, prose) };
}

/** The finished module, built once: six stages, the agent folder gone, a `.ts` beside each def. */
let built: Files | undefined;
async function finishedModule(): Promise<Files> {
  if (!built) {
    const files = install({});
    seedL4(files);
    seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' }, OUTBOUND(['code']));
    seedRootJson(files, 'backend', { schemaVersion: '2026-12-23-backend-v2', moduleName: MODULE, operations: OPERATIONS, tables: [{ entity: 'Bin' }] });
    seedTasks(files, []);
    await run('/rebuild');
    for (const stage of [2, 3, 4, 5, 6]) await run(`/stage ${stage}`);
    assert.deepEqual(live(files).filter(path => path.startsWith(`${AGENT}/`)), []);
    for (const file of Object.values(files)) {
      if (file.status !== 'deleted' && file.level === 1 && file.extension === '.defs.ts') {
        seed(files, { project: PROJECT, level: 1, folder: file.folder, shortName: file.shortName, extension: '.ts' }, `code of ${file.shortName}`);
      }
    }
    for (const [folder, shortName, content] of l4Files()) {
      const text = shortName === 'integration' ? OUTBOUND(['code']) : content;
      seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/pipeline/releases/base1/l4${folder.slice(MODULE.length)}`, shortName, extension: '.defs.ts' }, text);
    }
    seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' },
      JSON.stringify({ schemaVersion: '2026-09-21-p4-l4diff-v1', moduleName: MODULE, revision: { baseId: 'base1' }, items: [] }));
    built = files;
  }
  return install(copyOf(built));
}

/** Every file of `l1/<module>` outside the pipeline, by path. */
function layer(files: Files): Map<string, string> {
  return new Map(Object.values(files)
    .filter(file => file.status !== 'deleted' && file.level === 1 && !file.folder.startsWith(`${MODULE}/pipeline`))
    .map(file => [`${file.folder.slice(MODULE.length + 1)}/${file.shortName}${file.extension}`, file.content]));
}

function changedPaths(before: Map<string, string>, after: Map<string, string>): string[] {
  return [...new Set([...before.keys(), ...after.keys()])].filter(path => before.get(path) !== after.get(path)).sort();
}

/** `newRelease` until `done`, then stages 5 and 6. Returns the calls, the changed files and the traces. */
async function release(files: Files, prose?: string): Promise<{ asked: string[][]; changed: string[]; traces: string }> {
  const before = layer(files);
  const asked: string[][] = [];
  let traces = '';
  for (let turn = 0; turn < 5; turn += 1) {
    const ran = await run('/stage newRelease', prose);
    traces += `${ran.trace}\n`;
    // Done comes only after the last body: a turn that asked the model is never the done one.
    if (ran.asked.length) assert.match(ran.trace, /newRelease: repeat$/u, ran.trace);
    if (ran.asked.length) asked.push(ran.asked);
    if (ran.trace.includes('newRelease: done')) break;
  }
  assert.match(traces, /newRelease: done\n$/u, traces);
  await run('/stage 5');
  await run('/stage 6');
  assert.deepEqual(live(files).filter(path => path.startsWith(`${AGENT}/`)), [], traces);
  return { asked, changed: changedPaths(before, layer(files)), traces };
}

async function suggestion(where: string, layerNumber: 1 | 2 | null, select: boolean): Promise<void> {
  const written = await writeImproveContribution(PROJECT, MODULE, [{
    moduleName: MODULE, seenAt: '2026-12-24T00:00:00.000Z', baseRevision: 'base1', ideaKey: `${where}-${layerNumber}-${select}`,
    title: where, motivation: 'm', ...(layerNumber ? { origins: [{ layer: layerNumber, where }] } : {}),
  }]);
  assert.deepEqual(written.reasons, []);
  if (!select) return;
  const id = written.artifact.suggestions.find(item => item.title === where)!.id;
  await writeImproveDecision(PROJECT, MODULE, {
    id: `h-${id}`, suggestionId: id, action: 'selected', occurredAt: '2026-12-24T00:00:00.000Z', actorId: 'u', revisionRef: 'base1', origin: 'user',
  });
}

test('d1_553 s2: each of the four rules finds the routes of an operation, and the first one that does stops', () => {
  const route = (name: string, kind: 'qry' | 'cmd', writes?: string): InventoryRoute =>
    ({ pageId: 'bins', routeId: `${MODULE}.bins.${name}`, route: { kind, ...(writes ? { writes } : {}) }, projections: [] }) as unknown as InventoryRoute;
  const routes = [
    route('listBins', 'qry'), route('getBin', 'qry'), route('saveBin', 'cmd', 'Bin.update+renameBin'),
    route('dropBin', 'cmd', 'Bin.delete'), route('openCrate', 'cmd', 'Crate.open'),
  ];
  const of = (name: string, kind: 'see' | 'do', writes: string[]) => {
    const found = routesOfOperation(operation(`web.bins.${name}`, kind, writes), routes);
    return [found.rule, found.routes.map(id => id.split('.').pop())];
  };
  assert.deepEqual(of('saveBin', 'do', ['Bin']), ['same name', ['saveBin']]);
  assert.deepEqual(of('renameBin', 'do', ['Bin']), ['writes the action', ['saveBin']]);
  assert.deepEqual(of('findBins', 'see', []), ['same kind', ['getBin', 'listBins']]);
  assert.deepEqual(of('addBin', 'do', ['Bin']), ['same kind', ['dropBin', 'saveBin']]);
  assert.deepEqual(of('label', 'do', ['Label']), ['whole screen', ['dropBin', 'getBin', 'listBins', 'openCrate', 'saveBin']]);
  assert.deepEqual(routesOfOperation(operation('web.gone.x', 'see', []), routes), { rule: 'no route', routes: [] });
});

test('d1_553 s2: a change that reaches one operation asks its route and its case only, and the rest stays byte for byte', async () => {
  const files = await finishedModule();
  // The entity changed, so the signature of both routes moved: only the one of the task goes back.
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, ontology({ label: { type: 'string' } }));
  seedTasks(files, ['operation:web.bins.findBins', 'table:Bin']);
  const result = await release(files, 'From input.code, I need the record with that code and its label.');
  assert.deepEqual(result.asked, [[ROUTES[0]], ['browseStock']]);
  assert.match(result.traces, /operation:web\.bins\.findBins: same kind -> shelf\.bins\.listBins\./u);
  // The new field moves the defs of the entity (code of stages 1, 2 and 5); of the rest, only the asked route and its case.
  // The closed page def changed, so its own .ts left with it (d1_552 s2).
  assert.equal(layer(files).has('layer_1_external/http_controllers/bins.ts'), false);
  assert.deepEqual(result.changed, [
    'layer_1_external/http_controllers/bins.defs.ts', 'layer_1_external/http_controllers/bins.ts',
    ...['BinAdapter', 'BinTable'].flatMap(name => [`layer_1_external/persistence/${name}.defs.ts`, `layer_1_external/persistence/${name}.ts`]),
    'layer_2_application/ports/BinPort.defs.ts', 'layer_2_application/ports/BinPort.ts',
    'layer_2_application/usecases/browseStock.defs.ts', 'layer_2_application/usecases/browseStock.ts',
    'layer_3_domain/entities/Bin.defs.ts', 'layer_3_domain/entities/Bin.ts',
  ]);
});

for (const [cited, calls] of [['retiredRule', 2], ['oldDecision', 1]] as const) {
  test(`d1_553 s5: a body that cites ${cited} from its current def takes ${calls} call(s) in a release that retires retiredRule`, async () => {
    const files = await finishedModule();
    const def = Object.values(files).find(file => file.shortName === 'browseStock' && file.extension === '.defs.ts' && file.level === 1)!;
    const rules = ['oldDecision', 'retiredRule'].map(rule => ({ rule, how: 'Applied before.' }));
    const edited = def.content.replace(/"?rules"?: \[\]/u, `"rules": ${JSON.stringify(rules)}`);
    assert.notEqual(edited, def.content, def.content);
    seed(files, { project: PROJECT, level: 1, folder: def.folder, shortName: def.shortName, extension: '.defs.ts' }, edited);
    seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, JSON.stringify({
      schemaVersion: '2026-09-21-p4-l4diff-v1', moduleName: MODULE, revision: { baseId: 'base1' },
      items: [{ changeId: 'rule:retiredRule', kind: 'rule', op: 'removed', entity: '', source: 'rules.defs.ts' }],
    }));
    seedTasks(files, ['operation:web.bins.findBins']);
    bodyRules = [{ rule: cited, how: 'Kept.' }];
    const result = await release(files, 'From input.code, I need the record with that code and its label.');
    assert.deepEqual(result.asked, [[ROUTES[0]], Array<string>(calls).fill('browseStock')], result.traces);
  });
}

test('d1_553 s2: tasks that reach no operation make no call and the module stays byte for byte; the same tasks again redo nothing', async () => {
  const files = await finishedModule();
  seedTasks(files, ['table:Bin']);
  const result = await release(files);
  assert.deepEqual(result.asked, []);
  assert.deepEqual(result.changed, []);

  const again = await finishedModule();
  seedTasks(again, ['operation:web.bins.saveBin']);
  const first = [await run('/stage newRelease', 'New prose.'), await run('/stage newRelease'), await run('/stage newRelease')];
  assert.deepEqual(first.map(item => item.asked), [[ROUTES[1]], ['fileStock'], []]);
  assert.match(first[2]!.trace, /0 unit\(s\)\. The same tasks are already recorded/u);
});

test('d1_553 s2: a changed notice redoes the case that publishes it, and only it', async () => {
  const files = await finishedModule();
  assert.match(layer(files).get('layer_2_application/usecases/fileStock.defs.ts') ?? '', /"binAdded"/u);
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' }, OUTBOUND(['code', 'id']));
  seedTasks(files, ['operation:event.announceBin']);
  const result = await release(files);
  assert.deepEqual(result.asked, [['fileStock']]);
  assert.deepEqual(result.changed, ['layer_2_application/usecases/fileStock.defs.ts', 'layer_2_application/usecases/fileStock.ts']);
});

test('d1_553 s2: a notice that left is found by its id in the L4 of before, and only its publisher is redone', async () => {
  const files = await finishedModule();
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' }, defs({ outbound: [] }));
  seedRootJson(files, 'tobe_backend', { schemaVersion: '2026-12-23-tobe-v1', moduleName: MODULE, tasks: [{ item: 'operation:event.announceBin', do: 'remove', why: 'the L4 dropped it' }], notes: [] });
  const result = await release(files);
  assert.deepEqual(result.asked, [['fileStock']]);
  assert.ok(result.changed.includes('layer_2_application/usecases/fileStock.defs.ts'));
  assert.ok(!result.changed.some(path => path.includes('browseStock')));
});

test('d1_553 s2: a selected suggestion redoes the case of its layer 1 origin', async () => {
  const files = await finishedModule();
  await suggestion('browseStock', 1, true);
  const result = await release(files);
  assert.deepEqual(result.asked, [['browseStock']]);
  // The redone body answered the same, so the layer is the same.
  assert.deepEqual(result.changed, []);
});

test('d1_553 s2: an origin on a table, a suggestion not selected, one of layer 2 and one with no origins choose nothing', async () => {
  const files = await finishedModule();
  await suggestion('table:Bin', 1, true);
  await suggestion('fileStock', 1, false);
  await suggestion('browseStock', 2, true);
  await suggestion('noOrigin', null, true);
  const result = await release(files);
  assert.deepEqual(result.asked, []);
  assert.deepEqual(result.changed, []);
});

test('d1_553 s2: a route with no prose goes back with no task, and its case is redone', async () => {
  const files = await finishedModule();
  const page = read(files, `${MODULE}/layer_1_external/http_controllers`, 'bins', '.defs.ts');
  const def = JSON.parse(page.slice(page.indexOf('= {') + 2, page.lastIndexOf(' as const'))) as { routes: Array<{ route: string; needs: string[] }> };
  def.routes.find(row => row.route === ROUTES[1])!.needs = [];
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'bins', extension: '.defs.ts' },
    `${page.slice(0, page.indexOf('= {') + 2)}${JSON.stringify(def, null, 2)} as const;\n`);
  const result = await release(files);
  assert.deepEqual(result.asked, [[ROUTES[1]], ['fileStock']]);
});

interface AddedRoute {
  page: string;
  action: string;
  kind: 'qry' | 'cmd';
}

const COUNT: AddedRoute = { page: 'bins', action: 'countBins', kind: 'qry' };
const LABEL: AddedRoute = { page: 'bins', action: 'labelBin', kind: 'cmd' };
const OPEN: AddedRoute = { page: 'crates', action: 'openCrate', kind: 'qry' };
const idOf = (route: AddedRoute): string => `${MODULE}.${route.page}.${route.action}`;
const caseFile = (name: string): string => `layer_2_application/usecases/${name}.defs.ts`;

function routeText(route: AddedRoute): string {
  const cmd = route.kind === 'cmd';
  return `  /**
   * Purpose: ${route.action}.
   * Input: The code.
   * Processing: By the code.
   * Output: Whether it finished.
   */
  '${idOf(route)}': {
    kind: '${route.kind}';${cmd ? "\n    writes: 'Bin.create';" : ''}
    input: { code: string };
    output: { ok: boolean };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['${cmd ? 'keep' : 'see'}']; scope: 'organization' };
  };
`;
}

/** The contracts, the approved operations and the tasks of the module after the L2 added or dropped routes. */
function plan(files: Files, added: readonly AddedRoute[], tasks: ReadonlyArray<[AddedRoute, 'create' | 'remove']>, drop: readonly string[] = []): void {
  const bins = added.filter(route => route.page === 'bins');
  const kept = drop.includes('saveBin') ? CONTRACT.slice(0, CONTRACT.indexOf('  /**\n   * Purpose: Save a bin.')) + '}\n' : CONTRACT;
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bins', extension: '.defs.ts' }, `${kept.slice(0, kept.lastIndexOf('}'))}${bins.map(routeText).join('')}}\n`);
  for (const route of added.filter(item => item.page !== 'bins')) {
    seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: route.page, extension: '.defs.ts' },
      `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/${route.page}.defs.ts" enhancement="_blank"/>\n\nexport interface CratesContracts {\n${routeText(route)}}\n`);
  }
  const operations = [
    ...OPERATIONS.filter(item => !drop.includes(item.operationId.split('.').pop()!)),
    ...added.map(route => operation(`web.${route.page}.${route.action}`, route.kind === 'qry' ? 'see' : 'do', route.kind === 'cmd' ? ['Bin'] : [])),
  ];
  seedRootJson(files, 'backend', { schemaVersion: '2026-12-23-backend-v2', moduleName: MODULE, operations, tables: [{ entity: 'Bin' }] });
  seedRootJson(files, 'tobe_backend', {
    schemaVersion: '2026-12-23-tobe-v1', moduleName: MODULE, notes: [],
    tasks: tasks.map(([route, task]) => ({ item: `operation:web.${route.page}.${route.action}`, do: task, why: 'the L4 changed' })),
  });
}

/** The candidates each page def records, by route. */
function served(files: Files): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [path, text] of layer(files)) {
    if (!path.startsWith('layer_1_external/http_controllers/') || !path.endsWith('.defs.ts')) continue;
    const def = JSON.parse(text.slice(text.indexOf('= {') + 2, text.lastIndexOf(' as const'))) as { routes: Array<{ route: string; usecases: string[] }> };
    for (const row of def.routes) out[row.route.slice(MODULE.length + 1)] = row.usecases;
  }
  return out;
}

/** An answer that also moves the candidates of the old routes: only the rows of the new routes and their new cases may enter. */
function listFor(rows: ReadonlyArray<[AddedRoute, string]>, create: readonly string[] = []): void {
  listAnswer = {
    create: [...create, 'straySweep'].map(name => ({ name, description: `The clerk does ${name}.` })),
    candidates: [
      { route: ROUTES[0], usecases: ['straySweep'] }, { route: ROUTES[1], usecases: ['browseStock'] },
      ...rows.map(([route, name]) => ({ route: idOf(route), usecases: [name] })),
    ],
  };
}

function seedTs(files: Files, path: string): void {
  const [folder, shortName] = [path.slice(0, path.lastIndexOf('/')), path.slice(path.lastIndexOf('/') + 1, -'.defs.ts'.length)];
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/${folder}`, shortName, extension: '.ts' }, `code of ${shortName}`);
}

const OLD = { 'bins.listBins': ['browseStock'], 'bins.saveBin': ['fileStock'] };

test('d1_553 s3: a new operation that takes an existing case asks the list once and keeps every other candidate', async () => {
  const files = await finishedModule();
  plan(files, [COUNT], [[COUNT, 'create']]);
  listFor([[COUNT, 'browseStock']]);
  const before = layer(files);
  const result = await release(files);
  assert.deepEqual(result.asked, [[idOf(COUNT)], ['list'], ['browseStock']]);
  assert.deepEqual(served(files), { ...OLD, 'bins.countBins': ['browseStock'] });
  assert.equal(layer(files).get(caseFile('fileStock')), before.get(caseFile('fileStock')));
  assert.ok(!layer(files).has(caseFile('straySweep')), result.traces);
});

test('d1_553 s3: a new operation that asks a new case writes it and no other', async () => {
  const files = await finishedModule();
  plan(files, [LABEL], [[LABEL, 'create']]);
  listFor([[LABEL, 'labelStock']], ['labelStock']);
  const before = layer(files);
  const result = await release(files);
  assert.deepEqual(result.asked, [[idOf(LABEL)], ['list'], ['labelStock']]);
  assert.deepEqual(served(files), { ...OLD, 'bins.labelBin': ['labelStock'] });
  assert.ok(layer(files).has(caseFile('labelStock')), result.traces);
  assert.ok(!layer(files).has(caseFile('straySweep')), result.traces);
  for (const name of ['browseStock', 'fileStock']) assert.equal(layer(files).get(caseFile(name)), before.get(caseFile(name)), name);
});

test('d1_553 s3: a retired route keeps the case that serves another and takes the one that serves no other, with its .ts', async () => {
  const files = await finishedModule();
  plan(files, [COUNT], [[COUNT, 'create']]);
  listFor([[COUNT, 'browseStock']]);
  await release(files);
  seedTs(files, caseFile('browseStock'));

  // The case of the retired route serves another one: it stays, byte for byte.
  plan(files, [], [[COUNT, 'remove']]);
  const shared = await release(files);
  assert.deepEqual(shared.asked, []);
  assert.deepEqual(shared.changed, ['layer_1_external/http_controllers/bins.defs.ts'], shared.traces);
  assert.deepEqual(served(files), OLD);

  plan(files, [], [[{ page: 'bins', action: 'saveBin', kind: 'cmd' }, 'remove']], ['saveBin']);
  const alone = await release(files);
  assert.deepEqual(alone.asked, []);
  assert.deepEqual(served(files), { 'bins.listBins': ['browseStock'] });
  assert.deepEqual(alone.changed.filter(path => path.includes('usecases/')), [caseFile('fileStock'), 'layer_2_application/usecases/fileStock.ts']);
  assert.ok(!layer(files).has(caseFile('fileStock')) && !layer(files).has('layer_2_application/usecases/fileStock.ts'), alone.traces);
  assert.match(alone.traces, /Removed use case\(s\): fileStock; page\(s\): none\./u);
});

test('d1_553 s3: a page left with no route leaves with its .ts, and the case only it served', async () => {
  const files = await finishedModule();
  plan(files, [OPEN], [[OPEN, 'create']]);
  listFor([[OPEN, 'peekCrate']], ['peekCrate']);
  const added = await release(files);
  assert.deepEqual(added.asked, [[idOf(OPEN)], ['list'], ['peekCrate']]);
  const page = 'layer_1_external/http_controllers/crates.defs.ts';
  seedTs(files, page);
  seedTs(files, caseFile('peekCrate'));

  files[fileKey({ project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'crates', extension: '.defs.ts' })]!.status = 'deleted';
  plan(files, [], [[OPEN, 'remove']]);
  const gone = await release(files);
  assert.deepEqual(gone.asked, []);
  assert.deepEqual([...layer(files).keys()].filter(path => /crates|peekCrate/u.test(path)), [], gone.traces);
  assert.deepEqual(served(files), OLD);
});

test('d1_553: a renamed event still finds the case that publishes the old name, and only it', async () => {
  const files = await finishedModule();
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' }, OUTBOUND(['code'], 'binStored'));
  seedTasks(files, ['operation:event.announceBin']);
  const result = await release(files);
  assert.deepEqual(result.asked, [['fileStock']]);
  // The port index names the events of the L4, so it moves too, by code.
  assert.deepEqual(result.changed, [
    'layer_2_application/ports/Ports.defs.ts', 'layer_2_application/ports/Ports.ts',
    'layer_2_application/usecases/fileStock.defs.ts', 'layer_2_application/usecases/fileStock.ts',
  ]);
  assert.match(layer(files).get(caseFile('fileStock')) ?? '', /"binStored"/u);
});

test('d1_553: with no backend.json, a New Release with no body to redo leaves the pages with their cases, and the same diff again deletes no .ts', async () => {
  const files = await finishedModule();
  delete files[fileKey({ project: PROJECT, level: 4, folder: MODULE, shortName: 'backend', extension: '.json' })];
  const before = layer(files);
  const page = 'layer_1_external/http_controllers/bins';
  assert.match(before.get(`${page}.defs.ts`) ?? '', /"browseStock"/u);

  // Twice: no body is touched the first time, and the diff is already recorded the second.
  for (const expected of [/has no touched body/u, /The same diff is already recorded/u]) {
    const ran = await run('/stage newRelease');
    assert.match(ran.trace, expected);
    assert.match(ran.trace, /newRelease: done$/u);
    assert.deepEqual(ran.asked, []);
    assert.deepEqual(changedPaths(before, layer(files)), [], ran.trace);
  }
});
