/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { bindStageRunner, sha256Hex, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { USECASE_STAGE_CALL_LIMIT, USECASE_STAGE_COST_LIMIT, openDecisionBodies, renderDef } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.js';
import type { MappedUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import type { StageUsecaseAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

const PROJECT = 102099;
const MODULE = 'shelf';
const PROMPT = readFileSync(fileURLToPath(new URL('./promptStageUsecase.md', import.meta.url)), 'utf8');

const DECISIONS = [
  { key: 'desk.ping#list:Item', kind: 'new', usecase: 'ping', calls: ['seeOwn', 'earlyRule', 'lateRule'], reason: 'One use case for the ping.' },
];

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
        deleteFile: async (file: StoredFile) => {
          file.status = 'deleted';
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

function wrap(object: string): string {
  return `export const definition = ${object} as const;\n`;
}

const ERRORS = wrap(`{
  "artifactType": "l1DomainErrors",
  "artifactId": "errors",
  "data": { "errors": [ { "code": "NOT_FOUND", "category": "notFound", "defaultTextEn": "Not found." } ] }
}`);

const PORTS = wrap(`{
  "artifactType": "l1Ports",
  "artifactId": "Ports",
  "data": { "events": [] }
}`);

const CONTRACT = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/desk.defs.ts" enhancement="_blank"/>

export interface DeskContracts {
  'shelf.desk.ping': {
    kind: 'qry';
    input: { id: string };
    output: { id: string };
    rules: ['earlyRule', 'lateRule'];
    access: { actors: ['clerk']; grants: []; scope: 'full' };
  };
  'shelf.yard.ping': {
    kind: 'qry';
    input: { id: string };
    output: { id: string };
    rules: ['earlyRule', 'lateRule'];
    access: { actors: ['clerk']; grants: []; scope: 'full' };
  };
}
`;

function l4(files: Record<string, StoredFile>): void {
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'desk', extension: '.defs.ts' }, CONTRACT);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Item', extension: '.defs.ts' }, wrap(`{
    "entityId": "Item", "title": "Item", "description": "An item", "kind": "record", "class": "Item", "roleTag": "shelf.Item", "rules": [],
    "record": { "fields": { "id": { "type": "string", "required": true } } }, "capabilities": {}
  }`));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, wrap(`{ "rules": { "earlyRule": "Early check.", "lateRule": "Late check." } }`));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, wrap(`{
    "actors": [{ "actorId": "clerk", "kind": "internal", "origin": "named", "title": "Clerk", "description": "A clerk", "personEntity": "" }],
    "grants": [{ "grantId": "seeOwn", "actorRef": "clerk", "title": "See own", "description": "Own rows.", "entityRefs": ["Item"], "dataScope": { "mode": "custom", "description": "Rows of the session." }, "disclosure": { "mode": "fullRecord", "description": "" } }]
  }`));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'errors', extension: '.defs.ts' }, ERRORS);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'Ports', extension: '.defs.ts' }, PORTS);
  seed(files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/usecases', shortName: 'promptStageUsecase', extension: '.md' }, PROMPT);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, wrap(JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: [{
      route: 'shelf.desk.ping', kind: 'qry', gaps: [],
      needs: [{ needId: 'desk.ping#list:Item', entity: 'Item', slice: 'list', rules: ['earlyRule', 'lateRule'], mustCall: ['seeOwn'], wants: [], params: [] }],
    }],
  })));
}

function context(): mls.msg.ExecutionContext {
  const root: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 1,
    interaction: null,
    stepTitle: 'defs',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: '',
    rags: [],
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

function stagesDoc(files: Record<string, StoredFile>): StagesDocument {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })];
  return JSON.parse(file.content) as StagesDocument;
}

function report(files: Record<string, StoredFile>): { cost: number; calls: number; notes: string[]; units: Array<{ name: string; gate: string; calls: number; ms?: number; errors: string[]; attempts?: Array<{ n: number; errors: string[]; cost: number; model: string }> }> } {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })];
  return JSON.parse(file.content) as { cost: number; calls: number; notes: string[]; units: Array<{ name: string; gate: string; calls: number; ms?: number; errors: string[]; attempts?: Array<{ n: number; errors: string[]; cost: number; model: string }> }> };
}

async function recorded(files: Record<string, StoredFile>, stage1: string, stage2: string, stage3?: { unitsDone: string[]; complete: boolean }): Promise<void> {
  const doc = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: 'layer_3_domain/errors.defs.ts', sha256: await sha256Hex(stage1) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: 'layer_2_application/ports/Ports.defs.ts', sha256: await sha256Hex(stage2) }], finishedAt: 't', complete: true },
      { n: 3, files: [], finishedAt: 't', complete: true },
      ...(stage3 ? [{ n: 4, files: [], finishedAt: 't', unitsDone: stage3.unitsDone, complete: stage3.complete }] : []),
    ],
  };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc, null, 2)}\n`);
}

function parentOf(ctx: mls.msg.ExecutionContext): mls.msg.AIAgentStep {
  return ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
}

function seedDecisions(files: Record<string, StoredFile>, extra: Record<string, unknown> = {}): void {
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, stage: 'usecases', units: [], cost: 0, calls: 0, notes: [], decisions: DECISIONS,
    task: 'task-1', taskCalls: 0, queue: [], deferred: [], ...extra,
  }, null, 2)}\n`);
}

async function openStage(files: Record<string, StoredFile>): Promise<mls.msg.AIAgentStep> {
  const doc = stagesDoc(files);
  if (!doc.stages.some(item => item.n === 4)) {
    doc.stages.push({ n: 4, files: [], finishedAt: 't', unitsDone: ['Item'], complete: false });
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc, null, 2)}\n`);
  }
  seedDecisions(files);
  const agent = createAgent();
  const ctx = context();
  const command = `@@agentDefsL1 ${MODULE} /stage 4`;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stepIntent);
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent.step as mls.msg.AIAgentStep, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage3-usecase');
  if (!planted) throw new Error(status?.traceMsg || 'no use-case step');
  return planted.step as mls.msg.AIAgentStep;
}

function scopeBody(): StageUsecaseAnswer {
  return {
    input: [{ name: 'records', type: 'ItemRow[]', required: true }],
    output: [{ name: 'visible', type: 'ItemRow[]', required: true }],
    reads: [],
    writes: [],
    calls: [],
    checks: [],
    computes: [{ field: 'visible', from: 'default:visible', formula: 'rows of actor.mdmId in records' }],
    errors: [],
    transaction: false,
  };
}

function emptyAnswer(): StageUsecaseAnswer {
  return {
    input: [],
    output: [],
    reads: [],
    writes: [],
    calls: [],
    checks: [],
    computes: [],
    errors: [],
    transaction: false,
  };
}

async function acceptMap(files: Record<string, StoredFile>): Promise<mls.msg.AIAgentStep> {
  return openStage(files);
}

function withAnswer(step: mls.msg.AIAgentStep, answer: StageUsecaseAnswer, cost = 0.01): mls.msg.AIAgentStep {
  return {
    ...step,
    interaction: {
      model: 'test-model',
      cost,
      payload: [{ type: 'function', function: { name: 'writeStageUsecase', arguments: answer } }],
    },
  } as mls.msg.AIAgentStep;
}

function jobOf(step: mls.msg.AIAgentStep): { unit: string; attempt: number; queue: string[] } {
  return JSON.parse(step.prompt || '{}') as { unit: string; attempt: number; queue: string[] };
}

test('d1_482 s3: units open in order and a good answer stores the def and its hash', async () => {
  const host = installStudio();
  l4(host.files);
  await recorded(host.files, ERRORS, PORTS);
  const first = await acceptMap(host.files);
  assert.deepEqual(jobOf(first).queue, ['scope:seeOwn', 'earlyRule', 'lateRule', 'ping']);
  const agent = createAgent();
  const ctx = context();
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), first, 2);
  assert.equal(prepared.some(intent => intent.type === 'prompt_ready'), true);
  const done = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(first, scopeBody()), 3);
  assert.equal(done.find(intent => intent.type === 'update-status')?.status, 'completed');
  const file = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases/scopes`, shortName: 'seeOwn', extension: '.defs.ts' })];
  assert.match(file.content, /"artifactType": "l1ScopeUsecase"/);
  assert.match(file.content, /"grant": "seeOwn"/);
  assert.match(file.content, /"name": "seeOwn"/);
  const stage = stagesDoc(host.files).stages.find(item => item.n === 4);
  assert.deepEqual(stage?.unitsDone, ['Item', 'scope:seeOwn']);
  assert.equal(stage?.files[0]?.sha256, await sha256Hex(file.content));
  assert.equal(stage?.complete, false);
  const next = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(jobOf(next!.step as mls.msg.AIAgentStep).unit, 'earlyRule');
  assert.equal(report(host.files).units[0]?.gate, 'accepted');
});

test('d1_482 s3: a refusal is repaired once', async () => {
  const host = installStudio();
  l4(host.files);
  await recorded(host.files, ERRORS, PORTS);
  const seeOwn = await acceptMap(host.files);
  const agent = createAgent();
  const ctx = context();
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), seeOwn, 2);
  const bad = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(seeOwn, { ...emptyAnswer(), note: 'x' } as StageUsecaseAnswer), 3);
  const repair = bad.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(jobOf(repair!.step as mls.msg.AIAgentStep).attempt, 2);
  assert.match(jobOf(repair!.step as mls.msg.AIAgentStep).queue.join(','), /seeOwn/);
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), repair!.step as mls.msg.AIAgentStep, 4);
  const fixed = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(repair!.step as mls.msg.AIAgentStep, scopeBody()), 5);
  assert.equal(fixed.find(intent => intent.type === 'update-status')?.status, 'completed');
  const seeOwnRow = report(host.files).units.find(unit => unit.name === 'scope:seeOwn');
  assert.equal(seeOwnRow?.calls, 2);
  assert.equal(seeOwnRow?.attempts?.length, 2);
  assert.equal(seeOwnRow?.attempts?.[0]?.n, 1);
  assert.equal((seeOwnRow?.attempts?.[0]?.errors.length ?? 0) > 0, true);
  assert.deepEqual(seeOwnRow?.attempts?.[1]?.errors, []);
  assert.equal(seeOwnRow?.attempts?.[0]?.errors.join('\n') === seeOwnRow?.attempts?.[1]?.errors.join('\n'), false);
  assert.ok(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases/scopes`, shortName: 'seeOwn', extension: '.defs.ts' })]);
});

test('d1_482 s3: two refusals stop the stage and keep what was already written', async () => {
  const host = installStudio();
  l4(host.files);
  await recorded(host.files, ERRORS, PORTS);
  const seeOwn = await acceptMap(host.files);
  const agent = createAgent();
  const ctx = context();
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), seeOwn, 2);
  const accepted = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(seeOwn, scopeBody()), 3);
  const planted = accepted.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  const badAnswer = { ...emptyAnswer(), note: 'x' } as StageUsecaseAnswer;
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), planted, 4);
  const once = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(planted, badAnswer), 5);
  const repair = once.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), repair, 6);
  const stopped = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(repair, badAnswer), 7);
  const status = stopped.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg || '', /failed:/);
  assert.equal(stopped.some(intent => intent.type === 'add-step'), false);
  assert.equal(stagesDoc(host.files).stages.find(item => item.n === 4)?.complete, false);
  assert.equal(stagesDoc(host.files).stages.find(item => item.n === 4)?.unitsDone?.includes('scope:seeOwn'), true);
  assert.equal(report(host.files).units.find(unit => unit.name === 'earlyRule')?.gate, 'refused');
});

test('d1_482 s3: the cost ceiling stops before the model call', async () => {
  assert.equal(USECASE_STAGE_COST_LIMIT, 5.5);
  assert.equal(USECASE_STAGE_CALL_LIMIT, 60);
  const host = installStudio();
  l4(host.files);
  await recorded(host.files, ERRORS, PORTS);
  const first = await openStage(host.files);
  assert.equal(first.planning?.planId, 'stage3-usecase');
  seedDecisions(host.files, { cost: USECASE_STAGE_COST_LIMIT, calls: 1, taskCalls: 1, queue: jobOf(first).queue });
  const agent = createAgent();
  const ctx = context();
  const stopped = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), first, 2);
  const status = stopped.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg || '', /before the call/);
  assert.match(status?.traceMsg || '', /cost/);
  assert.equal(stopped.some(intent => intent.type === 'prompt_ready'), false);
  assert.equal(USECASE_STAGE_CALL_LIMIT, 60);
});

test('s1c: /stage 4 and redo refuse prose endpoint defs before any model call or write', async () => {
  const prose = wrap(JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: [{
      route: 'shelf.desk.ping',
      function: 'shelf_desk_ping',
      contract: 'desk.defs.ts',
      needs: ['From the item identified by input.parentId, I need id.'],
      usecases: [],
    }],
  }));
  const host = installStudio();
  l4(host.files);
  const endpoint = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' })];
  endpoint.content = prose;
  await recorded(host.files, ERRORS, PORTS);
  const before = JSON.stringify(host.files);
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 4`);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent!.step as mls.msg.AIAgentStep, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.equal(status?.traceMsg, 'endpoint defs are in the prose format (needs as text); stage 4 for this format is not built yet');
  assert.equal(prepared.some(intent => intent.type === 'add-step'), false);
  assert.equal(JSON.stringify(host.files), before);

  await recorded(host.files, ERRORS, PORTS, { unitsDone: ['Item'], complete: true });
  const beforeRedo = JSON.stringify(host.files);
  const redoOpen = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 4 redo Item`);
  const redoStep = redoOpen.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const redoPrepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), redoStep!.step as mls.msg.AIAgentStep, 1);
  const redoStatus = redoPrepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(redoStatus?.status, 'failed');
  assert.equal(redoStatus?.traceMsg, 'endpoint defs are in the prose format (needs as text); stage 4 for this format is not built yet');
  assert.equal(redoPrepared.some(intent => intent.type === 'add-step'), false);
  assert.equal(endpoint.content, prose);
  assert.equal(JSON.stringify(host.files), beforeRedo);
});

test('d1_489 s0: /stage 4 without a finished stage 3 is refused', async () => {
  const host = installStudio();
  l4(host.files);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: MODULE,
    stages: [{ n: 1, files: [{ path: 'layer_3_domain/errors.defs.ts', sha256: await sha256Hex(ERRORS) }], finishedAt: 't', complete: true }],
  }, null, 2)}\n`);
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 4`);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent!.step as mls.msg.AIAgentStep, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg || '', /stage 3 is not recorded/);
});

test('d1_482 s3: a changed stage 2 file is refused', async () => {
  const host = installStudio();
  l4(host.files);
  await recorded(host.files, ERRORS, PORTS);
  const ports = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'Ports', extension: '.defs.ts' })];
  ports.content = `${PORTS}\n`;
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 4`);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent!.step as mls.msg.AIAgentStep, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg || '', /stage 2 file changed: layer_2_application\/ports\/Ports\.defs\.ts/);
});

test('d1_482 s3: a rule use case that calls one not written yet moves to the end once', async () => {
  const host = installStudio();
  l4(host.files);
  await recorded(host.files, ERRORS, PORTS);
  const seeOwn = await acceptMap(host.files);
  const agent = createAgent();
  const ctx = context();
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), seeOwn, 2);
  const afterSee = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(seeOwn, scopeBody()), 3);
  const early = afterSee.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), early, 4);
  const deferred = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), withAnswer(early, {
    ...emptyAnswer(),
    calls: [{ usecase: 'lateRule', args: [] }],
    checks: [{ code: 'earlyRule', category: 'ruleViolation', when: 'the row fails the early check' }],
    errors: [{ code: 'earlyRule', category: 'ruleViolation', defaultTextEn: 'The row fails the early check.' }],
  }), 5);
  const status = deferred.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.match(status?.traceMsg || '', /call lateRule after it is written/);
  const next = deferred.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  assert.equal(jobOf(next).unit, 'lateRule');
  assert.deepEqual(jobOf(next).queue, ['lateRule', 'ping', 'earlyRule']);
  assert.equal(jobOf(next).attempt, 1);
  assert.equal(report(host.files).units.find(unit => unit.name === 'earlyRule')?.gate, 'deferred');
});

test('d1_484 s10 item 8: redo drops only the named units, refresh rewrites code fields, and a kept def the gate refuses joins the list', async () => {
  const host = installStudio();
  l4(host.files);
  seed(host.files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'desk', extension: '.defs.ts' }, CONTRACT.replaceAll('grants: []', "grants: ['seeOwn']"));
  await recorded(host.files, ERRORS, PORTS, { unitsDone: ['decisions', 'scope:seeOwn', 'earlyRule', 'lateRule', 'ping'], complete: true });
  const seeded = stagesDoc(host.files);
  const stage = seeded.stages.find(item => item.n === 4)!;
  stage.files = [
    { path: 'layer_2_application/usecases/scopes/seeOwn.defs.ts', sha256: 'old' },
    { path: 'layer_2_application/usecases/earlyRule.defs.ts', sha256: 'old' },
    { path: 'layer_2_application/usecases/lateRule.defs.ts', sha256: 'old' },
    { path: 'layer_2_application/usecases/ping.defs.ts', sha256: 'old' },
  ];
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(seeded, null, 2)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, stage: 'usecases', units: [], cost: 0, calls: 0, notes: ['kept note'], decisions: DECISIONS, task: 'task-1', taskCalls: 0, queue: [], deferred: [],
  }, null, 2)}\n`);
  const formula = 'rows of actor.mdmId in records';
  const when = 'the row fails the early check';
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases/scopes`, shortName: 'seeOwn', extension: '.defs.ts' }, defText({
    artifactType: 'l1ScopeUsecase', name: 'seeOwn', rules: { applies: [], calls: [] }, scopes: [], events: [{ on: 'Item.stale' }], dependencies: [],
    grant: 'seeOwn', entity: 'Item', appliesTo: ['old'], passThroughFor: ['old'],
    input: [{ name: 'records', type: 'ItemRow[]', required: true }], output: [{ name: 'visible', type: 'ItemRow[]', required: true }],
    reads: [], writes: [], calls: [], checks: [], computes: [{ field: 'visible', from: 'default:visible', formula }], errors: [], transaction: false,
  }));
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'earlyRule', extension: '.defs.ts' }, defText({
    artifactType: 'l1Usecase', name: 'earlyRule', rules: { applies: [], calls: [] }, scopes: [], events: [{ on: 'Item.stale' }], dependencies: ['stale'],
    input: [], output: [], reads: [], writes: [], calls: [], checks: [{ code: 'earlyRule', category: 'ruleViolation', when }],
    computes: [], errors: [{ code: 'earlyRule', category: 'ruleViolation', i18nKey: 'wrong.key', defaultTextEn: 'The row fails the early check.' }], transaction: false,
  }));
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'lateRule', extension: '.defs.ts' }, defText({ name: 'lateRule' }));
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'ping', extension: '.defs.ts' }, defText({
    artifactType: 'l1Usecase', name: 'ping', rules: { applies: [], calls: [] }, scopes: ['scope:seeOwn'], events: [], dependencies: [],
    input: [{ name: 'label', type: 'string', required: true }], output: [], reads: [], writes: [],
    calls: [{ usecase: 'scope:seeOwn', args: [] }], checks: [], computes: [], errors: [], transaction: false,
  }));
  const agent = createAgent();
  const ctx = context();
  const command = `@@agentDefsL1 ${MODULE} /stage 4 redo lateRule`;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent!.step as mls.msg.AIAgentStep, 1);
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed', status?.traceMsg);
  assert.equal(planted?.step.planning?.planId, 'stage3-usecase');
  const job = jobOf(planted!.step as mls.msg.AIAgentStep);
  assert.equal(job.unit, 'lateRule');
  assert.deepEqual(job.queue, ['lateRule', 'ping']);
  const doc = stagesDoc(host.files);
  const stage3 = doc.stages.find(item => item.n === 4)!;
  assert.equal(stage3.complete, false);
  assert.deepEqual(stage3.unitsDone, ['decisions', 'earlyRule', 'scope:seeOwn']);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'lateRule', extension: '.defs.ts' })].status, 'deleted');
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'ping', extension: '.defs.ts' })].status, 'deleted');
  const kept = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases/scopes`, shortName: 'seeOwn', extension: '.defs.ts' })].content;
  assert.match(kept, /"appliesTo": \[\s*"clerk"\s*\]/);
  assert.match(kept, /"passThroughFor": \[\]/);
  assert.match(kept, /"events": \[\]/);
  assert.match(kept, new RegExp(formula));
  const rule = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'earlyRule', extension: '.defs.ts' })].content;
  assert.match(rule, /"artifactType": "l1RuleUsecase"/);
  assert.match(rule, /"applies": \[\s*"earlyRule"\s*\]/);
  assert.match(rule, /"events": \[\]/);
  assert.match(rule, /"i18nKey": "shelf\.errors\.earlyRule"/);
  assert.match(rule, new RegExp(when));
  assert.match(report(host.files).notes.join('\n'), /refresh: ping refused: input label is not used/);
  assert.match(report(host.files).notes.join('\n'), /kept note/);
  assert.equal(stage3.files.some(file => file.path.endsWith('lateRule.defs.ts') || file.path.endsWith('ping.defs.ts')), false);
  assert.equal(stage3.files.find(file => file.path.endsWith('earlyRule.defs.ts'))?.sha256, await sha256Hex(rule));
});

test('d1_484 s10 r2: a business prompt lists the signature of a written module rule it does not call', async () => {
  const host = installStudio();
  l4(host.files);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, wrap(JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: [
      { route: 'shelf.desk.ping', kind: 'qry', gaps: [], needs: [{ needId: 'desk.ping#list:Item', entity: 'Item', slice: 'list', rules: ['earlyRule'], mustCall: ['seeOwn'], wants: [], params: [] }] },
      { route: 'shelf.yard.ping', kind: 'qry', gaps: [], needs: [{ needId: 'yard.ping#list:Item', entity: 'Item', slice: 'list', rules: ['earlyRule', 'lateRule'], mustCall: [], wants: [], params: [] }] },
      { route: 'shelf.desk.ping', kind: 'qry', gaps: [], needs: [{ needId: 'desk.other#list:Item', entity: 'Item', slice: 'list', rules: ['lateRule'], mustCall: [], wants: [], params: [] }] },
    ],
  })));
  const decisions = [
    { key: 'desk.ping#list:Item', kind: 'new', usecase: 'ping', calls: ['seeOwn'], reason: 'Ping.' },
    { key: 'yard.ping#list:Item', kind: 'new', usecase: 'glance', calls: ['seeOwn'], reason: 'Glance.' },
    { key: 'desk.other#list:Item', kind: 'new', usecase: 'other', calls: [], reason: 'Other.' },
  ];
  await recorded(host.files, ERRORS, PORTS, {
    unitsDone: ['scope:seeOwn', 'earlyRule', 'lateRule', 'glance', 'other'],
    complete: false,
  });
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, stage: 'usecases', units: [], cost: 0, calls: 0, notes: [], decisions, task: 'task-1', taskCalls: 0, queue: ['ping'], deferred: [],
  }, null, 2)}\n`);
  const earlyInput = [{ name: 'rowId', type: 'string', required: true }];
  const earlyOutput = [{ name: 'passed', type: 'boolean', required: true }];
  const lateInput = [{ name: 'km', type: 'number', required: true }];
  const lateOutput = [{ name: 'ok', type: 'boolean', required: true }];
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'earlyRule', extension: '.defs.ts' }, defText({
    name: 'earlyRule', input: earlyInput, output: earlyOutput,
  }));
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'lateRule', extension: '.defs.ts' }, defText({
    name: 'lateRule', input: lateInput, output: lateOutput,
  }));
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 4`);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent!.step as mls.msg.AIAgentStep, 1);
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(jobOf(planted!.step as mls.msg.AIAgentStep).unit, 'ping');
  const ready = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), planted!.step as mls.msg.AIAgentStep, 2);
  const prompt = ready.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  const human = prompt?.humanPrompt ?? '';
  const lines = human.split('\n');
  assert.equal(lines.includes(`earlyRule input: ${JSON.stringify(earlyInput)} output: ${JSON.stringify(earlyOutput)} returns passed (boolean, always present)`), true);
  assert.equal(lines.filter(line => line.startsWith('earlyRule ')).length, 1);
  assert.equal(lines.includes(`lateRule input: ${JSON.stringify(lateInput)} output: ${JSON.stringify(lateOutput)} returns ok (boolean, always present)`), true);
  assert.equal(lines.filter(line => line.startsWith('lateRule ')).length, 1);
});

test('renderDef writes serves as endpoint, needId and args', () => {
  const unit: MappedUsecaseUnit = {
    name: 'saveItem',
    artifactType: 'l1Usecase',
    rules: { applies: [], calls: [] },
    scopes: [],
    events: [],
    dependencies: [],
    package: '',
    routes: ['desk.saveItem'],
    serves: ['desk.saveItem#write:Item'],
    serveRoutes: { 'desk.saveItem#write:Item': 'desk.saveItem' },
  };
  const answer: StageUsecaseAnswer = {
    ...emptyAnswer(),
    serves: [{ key: 'desk.saveItem#write:Item', args: [{ param: 'title', input: 'title' }] }],
  };
  const text = renderDef(PROJECT, MODULE, unit, answer, []);
  assert.match(text, /"endpoint": "desk\.saveItem"/);
  assert.match(text, /"needId": "desk\.saveItem#write:Item"/);
  assert.match(text, /"title": "title"/);
  const internal: MappedUsecaseUnit = { ...unit, artifactType: 'l1RuleUsecase', name: 'keepLabel' };
  assert.equal(renderDef(PROJECT, MODULE, internal, answer, []).includes('"serves"'), false);
});

function defText(body: unknown): string {
  return `export const definition = ${JSON.stringify(body, null, 2)} as const;\n`;
}

test('s15 r2: renderDef keeps in rules.calls only the rules the answer calls', () => {
  const unit: MappedUsecaseUnit = {
    name: 'listItems',
    artifactType: 'l1Usecase',
    rules: { applies: [], calls: ['earlyRule', 'lateRule'] },
    scopes: [],
    events: [],
    dependencies: [],
    package: '',
    routes: ['desk.ping'],
    serves: ['desk.ping#list:Item'],
    serveRoutes: { 'desk.ping#list:Item': 'desk.ping' },
  };
  const answer: StageUsecaseAnswer = { ...emptyAnswer(), calls: [{ usecase: 'earlyRule', args: ['id'] }] };
  const text = renderDef(PROJECT, MODULE, unit, answer, []);
  assert.match(text, /"calls": \[\s*"earlyRule"\s*\]/u);
  assert.doesNotMatch(text, /"lateRule"/u);
});

function bodyFile(name: string, needIds: string[]): string {
  return defText({
    artifactType: 'l1Usecase',
    name,
    serves: needIds.map(needId => ({ endpoint: 'desk.ping', needId, args: {} })),
    input: [], output: [], reads: [], writes: [], calls: [], checks: [], computes: [], errors: [], transaction: false,
  });
}

function twoNeeds(): string {
  return wrap(JSON.stringify({
    artifactType: 'l1Endpoint',
    routes: [{
      route: 'shelf.desk.ping', kind: 'qry', gaps: [],
      needs: [
        { needId: 'desk.ping#list:Item', entity: 'Item', slice: 'list', rules: [], mustCall: [], wants: [], params: [] },
        { needId: 'desk.ping#record:Item', entity: 'Item', slice: 'record', rules: [], mustCall: [], wants: [], params: [] },
      ],
    }],
  }));
}

test('s15b: /stage 4 redo accepts an entity and refuses an unknown name', async () => {
  const host = installStudio();
  l4(host.files);
  await recorded(host.files, ERRORS, PORTS, { unitsDone: ['Bin', 'Item', 'decisions', 'ping'], complete: true });
  const kept = 'kept-body';
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'ping', extension: '.defs.ts' }, kept);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, stage: 'usecases', units: [], cost: 1.25, calls: 3, notes: [],
    decisions: [
      { key: 'desk.ping#list:Item~2', kind: 'new', usecase: 'ping', calls: [], reason: 'item' },
      { key: 'desk.ping#record:Bin', kind: 'new', usecase: 'other', calls: [], reason: 'bin' },
    ],
    task: 'task-1', taskCalls: 0, queue: [], deferred: [],
  })}\n`);
  const seen: string[][] = [];
  const restore = bindStageRunner(4, async request => {
    seen.push([...request.unitsDone]);
    return { files: [], units: ['Bin', 'Item'], finishedUnits: ['Bin'] };
  });
  try {
    const agent = createAgent();
    const ctx = context();
    const command = `@@agentDefsL1 ${MODULE} /stage 4 redo Item`;
    const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
    const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
    assert.ok(stepIntent);
    const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent.step as mls.msg.AIAgentStep, 1);
    assert.equal(prepared.find(intent => intent.type === 'update-status')?.status, 'completed');
    assert.deepEqual(seen[0], ['Bin', 'ping']);
    const decisions = (report(host.files) as { decisions?: Array<{ key: string }>; cost: number }).decisions ?? [];
    assert.deepEqual(decisions.map(row => row.key), ['desk.ping#record:Bin']);
    assert.equal((report(host.files) as { cost: number }).cost, 1.25);
    const pingFile = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'ping', extension: '.defs.ts' })];
    assert.equal(pingFile.status, 'changed');
    assert.equal(pingFile.content, kept);
    const unknown = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 4 redo NoSuch`);
    const unknownStep = unknown.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
    assert.ok(unknownStep);
    const refused = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), unknownStep.step as mls.msg.AIAgentStep, 2);
    assert.match(refused.find(intent => intent.type === 'update-status')?.traceMsg || '', /redo names a unit that is not in the map: NoSuch/u);
  } finally {
    restore();
  }
});

test('s15b: a renamed body leaves and a body whose serves changed returns to the queue', async () => {
  const host = installStudio();
  l4(host.files);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, twoNeeds());
  const showOne = bodyFile('showOne', ['desk.ping#list:Item']);
  const showTwo = bodyFile('showTwo', ['desk.ping#record:Item']);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'showOne', extension: '.defs.ts' }, showOne);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'showTwo', extension: '.defs.ts' }, showTwo);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'goneRule', extension: '.defs.ts' }, defText({ artifactType: 'l1RuleUsecase', name: 'goneRule' }));
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases/scopes`, shortName: 'oldGrant', extension: '.defs.ts' }, defText({ artifactType: 'l1ScopeUsecase', name: 'oldGrant' }));
  const doc = {
    module: MODULE,
    stages: [{
      n: 4,
      files: [
        { path: 'layer_2_application/usecases/showOne.defs.ts', sha256: 'a' },
        { path: 'layer_2_application/usecases/showTwo.defs.ts', sha256: 'b' },
        { path: 'layer_2_application/usecases/goneRule.defs.ts', sha256: 'c' },
        { path: 'layer_2_application/usecases/scopes/oldGrant.defs.ts', sha256: 'd' },
      ],
      finishedAt: 't',
      unitsDone: ['Item', 'decisions', 'goneRule', 'scope:oldGrant', 'showOne', 'showTwo'],
      complete: true,
    }],
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  const renamed = [
    { key: 'desk.ping#list:Item', kind: 'new', usecase: 'showOne', calls: [], reason: 'same' },
    { key: 'desk.ping#record:Item', kind: 'new', usecase: 'showThree', calls: [], reason: 'renamed' },
  ];
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, stage: 'usecases', units: [], cost: 2, calls: 4, notes: ['kept'], decisions: renamed,
    task: 'task-1', taskCalls: 0, queue: [], deferred: [],
  })}\n`);
  const step = await openDecisionBodies(PROJECT, MODULE);
  assert.equal(JSON.parse(step?.prompt || '{}').unit, 'showThree');
  assert.deepEqual(JSON.parse(step?.prompt || '{}').queue, ['showThree']);
  const showOneFile = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'showOne', extension: '.defs.ts' })];
  assert.equal(showOneFile.status, 'changed');
  assert.equal(showOneFile.content, showOne);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'showTwo', extension: '.defs.ts' })].status, 'deleted');
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'goneRule', extension: '.defs.ts' })].status, 'deleted');
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases/scopes`, shortName: 'oldGrant', extension: '.defs.ts' })].status, 'deleted');
  const stage = stagesDoc(host.files).stages.find(item => item.n === 4);
  assert.deepEqual(stage?.unitsDone, ['Item', 'decisions', 'showOne'].sort((a, b) => a.localeCompare(b, 'en')));
  assert.deepEqual(stage?.files.map(file => file.path), ['layer_2_application/usecases/showOne.defs.ts']);
  const notes = (report(host.files) as { notes: string[] }).notes;
  assert.equal(notes.includes('stale body removed: showTwo'), true);
  assert.equal(notes.includes('stale body removed: goneRule'), true);
  assert.equal(notes.includes('stale body removed: scope:oldGrant'), true);
  assert.equal((report(host.files) as { cost: number }).cost, 2);

  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, stage: 'usecases', units: [], cost: 2, calls: 4, notes: [],
    decisions: [{ key: 'desk.ping#list:Item', kind: 'new', usecase: 'showOne', calls: [], reason: 'both' }, { key: 'desk.ping#record:Item', kind: 'new', usecase: 'showOne', calls: [], reason: 'both' }],
    task: 'task-1', taskCalls: 0, queue: [], deferred: [],
  })}\n`);
  const again = await openDecisionBodies(PROJECT, MODULE);
  assert.deepEqual(JSON.parse(again?.prompt || '{}').queue, ['showOne']);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'showOne', extension: '.defs.ts' })].status, 'deleted');
  assert.equal(stagesDoc(host.files).stages.find(item => item.n === 4)?.unitsDone?.includes('showOne'), false);
});
