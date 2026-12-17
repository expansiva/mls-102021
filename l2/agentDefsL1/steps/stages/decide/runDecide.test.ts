/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/runDecide.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { USECASE_STAGE_COST_LIMIT } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.js';

const PROJECT = 102099;
const MODULE = 'shelf';
const PROMPT = readFileSync(fileURLToPath(new URL('./promptStageDecide.md', import.meta.url)), 'utf8');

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

function fileKey(info: { project: number; level: number; folder: string; shortName: string; extension: string }): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function blankFile(params: { project: number; level: number; folder: string; shortName: string; extension: string }): StoredFile {
  const file: StoredFile = {
    ...params,
    status: 'new',
    content: '',
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  return file;
}

function installStudio(): { files: Record<string, StoredFile> } {
  const files: Record<string, StoredFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    events: { fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: StoredFile) => {
        const file = blankFile(params);
        files[fileKey(file)] = file;
        return file;
      },
      localStor: {
        setContent: async (file: StoredFile, value: { content?: string | null }) => {
          file.content = value.content || '';
          file.status = 'changed';
          return true;
        },
      },
    },
  };
  return { files };
}

function seed(files: Record<string, StoredFile>, info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

function wrap(body: string): string {
  return `/// <mls fileReference="_${PROJECT}_/l4/${MODULE}/x.defs.ts" enhancement="_blank"/>\n\nexport const definition = ${body} as const;\n`;
}

function endpoint(needs: Array<Record<string, unknown>>): string {
  return `/// <mls fileReference="_${PROJECT}_/l1/${MODULE}/layer_1_external/http_controllers/desk.defs.ts" enhancement="_blank"/>\n\nexport const definition = ${JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: needs.map(need => ({ route: String(need.routeId), kind: 'qry', needs: [need] })),
  }, null, 2)} as const;\n`;
}

function need(key: string, entity: string): Record<string, unknown> {
  const routeId = key.split('.')[1]?.split('#')[0] ?? 'list';
  return { needId: key, routeId, entity, slice: 'list', purpose: 'list rows', wants: ['id'], params: [], rules: [], mustCall: [] };
}

function usecase(name: string): string {
  return wrap(JSON.stringify({ artifactType: 'l1Usecase', usecaseId: name, purpose: `${name} rows.`, entity: 'Item', serves: [], input: [], output: [] }));
}

function base(files: Record<string, StoredFile>, withCatalog: boolean): void {
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'desk', extension: '.defs.ts' }, `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/desk.defs.ts" enhancement="_blank"/>

export interface DeskContracts {
  'shelf.desk.listItems': {
    kind: 'qry';
    input: { id: string };
    output: { id: string };
    rules: [];
    access: { actors: ['clerk']; grants: []; scope: 'full' };
  };
}
`);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Item', extension: '.defs.ts' }, wrap(`{
    "entityId": "Item", "title": "Item", "description": "An item", "kind": "record", "class": "Item", "roleTag": "shelf.Item", "rules": [],
    "record": { "fields": { "id": { "type": "string", "required": true } } }, "capabilities": {}
  }`));
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, wrap(`{
    "entityId": "Bin", "title": "Bin", "description": "A bin", "kind": "record", "class": "Bin", "roleTag": "shelf.Bin", "rules": [],
    "record": { "fields": { "id": { "type": "string", "required": true } } }, "capabilities": {}
  }`));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, wrap(`{
    "actors": [{ "actorId": "clerk", "kind": "internal", "origin": "named", "title": "Clerk", "description": "A clerk", "personEntity": "" }],
    "grants": [{ "grantId": "seeOwn", "actorRef": "clerk", "title": "See own", "description": "Own rows.", "entityRefs": ["Item"], "dataScope": { "mode": "custom", "description": "Rows of the session." }, "disclosure": { "mode": "fullRecord", "description": "" } }]
  }`));
  const item = need('desk.listItems#list:Item', 'Item');
  const bin = need('desk.listBins#list:Bin', 'Bin');
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, endpoint([item, bin]));
  seed(files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/decide', shortName: 'promptStageDecide', extension: '.md' }, PROMPT);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: MODULE,
    stages: [
      { n: 1, files: [], finishedAt: 't', complete: true },
      { n: 2, files: [], finishedAt: 't', complete: true },
      { n: 3, files: [], finishedAt: 't', complete: true },
    ],
  }, null, 2)}\n`);
  if (!withCatalog) return;
  for (const name of ['alpha', 'beta', 'gamma']) {
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: name, extension: '.defs.ts' }, usecase(name));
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

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
}

function parentOf(ctx: mls.msg.ExecutionContext): mls.msg.AIAgentStep {
  return ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
}

async function open(files: Record<string, StoredFile>): Promise<mls.msg.AIAgentStep> {
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 4`);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stepIntent);
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent.step as mls.msg.AIAgentStep, 1);
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  if (!planted) {
    const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    throw new Error(status?.traceMsg || 'no step');
  }
  void files;
  return planted.step as mls.msg.AIAgentStep;
}

function report(files: Record<string, StoredFile>): { stage?: string; cost: number; candidates?: Record<string, string[]>; decisions?: Array<{ key: string }>; notes: string[] } {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })];
  return JSON.parse(file.content) as { stage?: string; cost: number; candidates?: Record<string, string[]>; decisions?: Array<{ key: string }>; notes: string[] };
}

function answers(step: mls.msg.AIAgentStep): mls.msg.AIAgentStep {
  return {
    ...step,
    interaction: {
      model: 'test-model',
      cost: 0.01,
      payload: [{ answers: [
        { id: 'desk.listItems#list:Item', index: 2, probabilities: [0.2, 0.5, 0.9, 0.01] },
        { id: 'desk.listBins#list:Bin', index: 2, probabilities: [0.2, 0.5, 0.9, 0.01] },
      ] }],
    },
  } as mls.msg.AIAgentStep;
}

function decision(step: mls.msg.AIAgentStep, rows: Array<Record<string, unknown>>): mls.msg.AIAgentStep {
  return {
    ...step,
    interaction: {
      model: 'test-model',
      cost: 0.02,
      payload: [{ arguments: { decisions: rows } }],
    },
  } as mls.msg.AIAgentStep;
}

test('no business catalog skips the filter and opens the decision', async () => {
  const host = installStudio();
  base(host.files, false);
  const first = await open(host.files);
  assert.equal(first.planning?.planId, 'stage4-decide');
  assert.equal(report(host.files).stage, 'usecases');
  const job = JSON.parse(first.prompt || '{}') as { unit: string; queue: string[] };
  assert.deepEqual(job.queue, ['Bin', 'Item']);
  assert.equal(job.unit, 'Bin');
});

test('a catalog plants the filter, and the answer keeps three candidates', async () => {
  const host = installStudio();
  base(host.files, true);
  const agent = createAgent();
  const ctx = context();
  const first = await open(host.files);
  assert.equal(first.planning?.planId, 'stage4-filter');
  const ready = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), first, 2);
  const prompt = ready.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(prompt);
  assert.match(prompt.systemPrompt, /<!-- modelType: decision -->/);
  const body = JSON.parse(prompt.humanPrompt) as { questions: Array<{ id: string; options: string[] }> };
  assert.equal(body.questions.length, 2);
  assert.deepEqual(body.questions[0]?.options, ['alpha', 'beta', 'gamma', 'none']);
  const done = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), answers(first), 3);
  const next = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(next?.step.planning?.planId, 'stage4-decide');
  assert.deepEqual(report(host.files).candidates?.['desk.listItems#list:Item'], ['gamma', 'beta', 'alpha']);
  assert.equal(report(host.files).candidates?.['desk.listBins#list:Bin']?.length, 3);
});

test('a good decision is stored and the next entity is planted', async () => {
  const host = installStudio();
  base(host.files, false);
  const agent = createAgent();
  const ctx = context();
  const first = await open(host.files);
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), first, 2);
  const done = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), decision(first, [{
    key: 'desk.listBins#list:Bin', kind: 'new', usecase: 'showBins', calls: [], reason: 'A new list.',
  }]), 3);
  const next = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(next?.step.planning?.planId, 'stage4-decide');
  assert.equal(JSON.parse(next?.step.prompt || '{}').unit, 'Item');
  assert.equal(report(host.files).decisions?.[0]?.key, 'desk.listBins#list:Bin');
});

test('reuse of an internal asks for the exact repair, and the second refusal fails', async () => {
  const host = installStudio();
  base(host.files, false);
  const agent = createAgent();
  const ctx = context();
  const opened = await open(host.files);
  const job = JSON.parse(opened.prompt || '{}') as { queue: string[] };
  const item = { ...opened, prompt: JSON.stringify({ ...job, unit: 'Item', queue: ['Item'] }) } as mls.msg.AIAgentStep;
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), item, 2);
  const bad = decision(item, [{ key: 'desk.listItems#list:Item', kind: 'reuse', usecase: 'seeOwn', calls: [], reason: 'Call the scope.' }]);
  const once = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), bad, 3);
  const repair = once.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const status = once.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.match(status?.traceMsg || '', /reuse names the internal seeOwn/);
  assert.equal(JSON.parse(repair?.step.prompt || '{}').attempt, 2);
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), repair!.step as mls.msg.AIAgentStep, 4);
  const stopped = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), decision(repair!.step as mls.msg.AIAgentStep, [{
    key: 'desk.listItems#list:Item', kind: 'reuse', usecase: 'seeOwn', calls: [], reason: 'Call the scope.',
  }]), 5);
  assert.equal(stopped.find(intent => intent.type === 'update-status')?.status, 'failed');
  assert.equal(stopped.some(intent => intent.type === 'add-step'), false);
});

test('the cost ceiling stops before the call', async () => {
  const host = installStudio();
  base(host.files, false);
  const first = await open(host.files);
  const current = report(host.files);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    ...current, cost: USECASE_STAGE_COST_LIMIT,
  }, null, 2)}\n`);
  const agent = createAgent();
  const ctx = context();
  const stopped = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), first, 2);
  const status = stopped.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg || '', /before the call/);
  assert.equal(stopped.some(intent => intent.type === 'prompt_ready'), false);
});

test('a stage4 report without stage usecases is ignored', async () => {
  const host = installStudio();
  base(host.files, false);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, units: [], cost: USECASE_STAGE_COST_LIMIT, calls: 9, notes: ['old'], task: 'task-1', taskCalls: 9, queue: ['nowhere'], deferred: [],
  }, null, 2)}\n`);
  const first = await open(host.files);
  assert.equal(first.planning?.planId, 'stage4-decide');
  assert.equal(report(host.files).stage, 'usecases');
  assert.equal(report(host.files).cost, 0);
  assert.deepEqual(JSON.parse(first.prompt || '{}').queue, ['Bin', 'Item']);
});
