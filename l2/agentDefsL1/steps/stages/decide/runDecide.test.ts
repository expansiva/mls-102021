/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/runDecide.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { readEndpointRequests, type EndpointRequest4 } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { unitsFromDecisions, type KeptDecision } from '/_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { legacyEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/decide/fixtures/legacyEndpointFiles.js';
import { catalogBuildOf, buildUsecaseCatalog } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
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

test('the last accepted entity plants the first body, scopes and rules first', async () => {
  const host = installStudio();
  base(host.files, false);
  const itemNeed = { needId: 'desk.listItems#list:Item', routeId: 'listItems', entity: 'Item', slice: 'list', purpose: 'list rows', wants: ['id'], params: [], rules: [], mustCall: ['seeOwn'] };
  const binNeed = { needId: 'desk.listBins#list:Bin', routeId: 'listBins', entity: 'Bin', slice: 'list', purpose: 'list rows', wants: ['id'], params: [], rules: [], mustCall: [] };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, endpoint([itemNeed, binNeed]));
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'errors', extension: '.defs.ts' }, 'export const definition = { "artifactType": "l1DomainErrors", "artifactId": "errors", "data": { "errors": [] } } as const;\n');
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'Ports', extension: '.defs.ts' }, 'export const definition = { "artifactType": "l1Ports", "artifactId": "Ports", "data": { "events": [] } } as const;\n');
  const agent = createAgent();
  const ctx = context();
  const first = await open(host.files);
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), first, 2);
  const mid = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), decision(first, [{
    key: 'desk.listBins#list:Bin', kind: 'new', usecase: 'showBins', calls: [], reason: 'A new list.',
  }]), 3);
  const item = mid.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(item?.step.planning?.planId, 'stage4-decide');
  const stageMid = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })].content) as { stages: Array<{ n: number; unitsDone?: string[] }> };
  assert.deepEqual(stageMid.stages.find(row => row.n === 4)?.unitsDone, ['Bin']);
  await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), item!.step as mls.msg.AIAgentStep, 4);
  const done = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), decision(item!.step as mls.msg.AIAgentStep, [{
    key: 'desk.listItems#list:Item', kind: 'new', usecase: 'showItems', calls: ['seeOwn'], reason: 'A new list.', scopeRules: [], scopeRulesNone: 'no chosen rule is the data scope',
  }]), 5);
  const body = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const refused = done.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(body?.step.planning?.planId, 'stage3-usecase', refused?.traceMsg);
  const job = JSON.parse(body?.step.prompt || '{}') as { unit: string; queue: string[] };
  assert.equal(job.unit, 'scope:seeOwn');
  assert.deepEqual(job.queue, ['scope:seeOwn', 'showBins', 'showItems']);
  const stage = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })].content) as { stages: Array<{ n: number; unitsDone?: string[] }> };
  assert.deepEqual(stage.stages.find(row => row.n === 4)?.unitsDone, ['Bin', 'decisions', 'Item']);
});

test('an empty unitsDone starts a new round and a resume keeps the decisions', async () => {
  const host = installStudio();
  base(host.files, false);
  const kept = {
    generatedBy: 'agentDefsL1', stage: 'usecases', module: MODULE, units: [{ name: 'Item', model: 'm', cost: 0.09, calls: 2, ms: 0, gate: 'refused', errors: ['e1'], attempts: [{ n: 1, errors: ['e1'], cost: 0.07, model: 'm' }, { n: 2, errors: ['e1'], cost: 0.02, model: 'm' }] }], cost: 3.4, calls: 4, notes: [],
    decisions: [{ key: 'desk.listBins#list:Bin', kind: 'new', usecase: 'showBins', calls: [], reason: 'kept' }],
    task: 'task-1', taskCalls: 4, queue: ['Item'], deferred: [],
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(kept, null, 2)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: MODULE,
    stages: [
      { n: 1, files: [], finishedAt: 't', complete: true },
      { n: 2, files: [], finishedAt: 't', complete: true },
      { n: 3, files: [], finishedAt: 't', complete: true },
      { n: 4, files: [], finishedAt: 't', unitsDone: [], complete: false },
    ],
  }, null, 2)}\n`);
  const fresh = await open(host.files);
  assert.equal(report(host.files).cost, 0);
  assert.equal(report(host.files).decisions, undefined);
  assert.deepEqual(JSON.parse(fresh.prompt || '{}').queue, ['Bin', 'Item']);

  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(kept, null, 2)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: MODULE,
    stages: [
      { n: 1, files: [], finishedAt: 't', complete: true },
      { n: 2, files: [], finishedAt: 't', complete: true },
      { n: 3, files: [], finishedAt: 't', complete: true },
      { n: 4, files: [], finishedAt: 't', unitsDone: ['Bin'], complete: false },
    ],
  }, null, 2)}\n`);
  const resumed = await open(host.files);
  assert.equal(report(host.files).cost, 3.4);
  assert.equal(report(host.files).decisions?.[0]?.key, 'desk.listBins#list:Bin');
  assert.deepEqual(JSON.parse(resumed.prompt || '{}').queue, ['Item']);
  const row = report(host.files).units.find(unit => unit.name === 'Item');
  assert.equal(row?.calls, 0, 'the tries of the refused run do not count against the resume');
  assert.deepEqual(row?.attempts, []);
  assert.ok(Math.abs((row?.cost ?? 0) - 0.09) < 1e-9, 'the cost of that run stays');
});

test('d1_489 s3c: /stage 4 on the endpoint fixture reaches the first body in unit order', async () => {
  const host = installStudio();
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../endpoints/fixtures/frota');
  const tree = readDefs(root);
  const moduleName = 'manutencaoFrota';
  for (const file of tree) {
    const match = /^l([124])\/manutencaoFrota\/(?:(.+)\/)?([^/]+)\.defs\.ts$/u.exec(file.path);
    if (!match?.[1] || !match[3]) continue;
    seed(host.files, {
      project: PROJECT,
      level: Number(match[1]),
      folder: match[2] ? `${moduleName}/${match[2]}` : moduleName,
      shortName: match[3],
      extension: '.defs.ts',
    }, file.text);
  }
  const stage1 = tree.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = tree.filter(file => file.path.includes('/ports/'));
  const inventory = inventoryFromFiles(tree);
  const written = legacyEndpointFiles(moduleName, buildEndpointRequests(inventory, stage1, stage2), inventory.grants, stage1, stage2);
  for (const file of written) {
    const slash = file.path.lastIndexOf('/');
    seed(host.files, {
      project: PROJECT,
      level: 1,
      folder: `${moduleName}/${file.path.slice(0, slash)}`,
      shortName: file.path.slice(slash + 1, -'.defs.ts'.length),
      extension: '.defs.ts',
    }, file.content);
  }
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/decide', shortName: 'promptStageDecide', extension: '.md' }, PROMPT);
  seed(host.files, { project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: moduleName,
    stages: [
      { n: 1, files: [], finishedAt: 't', complete: true },
      { n: 2, files: [], finishedAt: 't', complete: true },
      { n: 3, files: [], finishedAt: 't', complete: true },
    ],
  }, null, 2)}\n`);
  const requests = readEndpointRequests(written.map(file => ({ path: file.path, text: file.content })));
  const picked = soleScopeRule(requests);
  assert.ok(picked, 'the fixture has a rule chosen only by must-call requests');
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${moduleName} /stage 4`);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stepIntent);
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent.step as mls.msg.AIAgentStep, 1);
  let current = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(current?.step.planning?.planId, 'stage4-decide');
  const accepted: KeptDecision[] = [];
  let serial = 1;
  for (let guard = 0; guard < 40 && current?.step.planning?.planId === 'stage4-decide'; guard += 1) {
    const step = current.step as mls.msg.AIAgentStep;
    const job = JSON.parse(step.prompt || '{}') as { unit: string };
    const rows = requests.filter(item => item.entity === job.unit).map(item => {
      const row: KeptDecision = {
        key: item.key,
        kind: 'new',
        usecase: `serveRequest${serial}`,
        calls: [...item.mustCall],
        reason: 'One use case for this request.',
        ...scopeDeclaration(item, picked),
      };
      serial += 1;
      return row;
    });
    accepted.push(...rows);
    await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), step, guard + 2);
    const done = await agent.afterPromptStep!(meta(), ctx, parentOf(ctx), decision(step, rows), guard + 3);
    const status = done.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    current = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
    if (!current) throw new Error(status?.traceMsg || 'no next step');
  }
  assert.equal(current?.step.planning?.planId, 'stage3-usecase');
  const catalog = buildUsecaseCatalog(inventory, stage1, stage2);
  const stored = catalogBuildOf(catalog);
  const expected = unitsFromDecisions({
    moduleName: stored.moduleName,
    facts: stored.facts,
    grants: stored.grants,
    routes: catalog.routes,
    rules: catalog.rules,
    scopes: catalog.scopes,
    derivedRuleIds: [],
  }, requests, accepted).map(unit => unit.name);
  const job = JSON.parse(current?.step.prompt || '{}') as { unit: string; queue: string[] };
  assert.deepEqual(job.queue, expected);
  assert.equal(job.unit, expected[0]);
  assert.equal(job.queue[0]?.startsWith('scope:'), true);
  const rank: Record<string, number> = { l1ScopeUsecase: 0, l1RuleUsecase: 1, l1Usecase: 2 };
  let previous = 0;
  const built = unitsFromDecisions({
    moduleName: stored.moduleName,
    facts: stored.facts,
    grants: stored.grants,
    routes: catalog.routes,
    rules: catalog.rules,
    scopes: catalog.scopes,
    derivedRuleIds: [],
  }, requests, accepted);
  for (const name of job.queue) {
    const kind = built.find(unit => unit.name === name)?.artifactType ?? '';
    const order = rank[kind] ?? -1;
    assert.ok(order >= previous, name);
    previous = order;
  }
  const scope = built.find(unit => unit.artifactType === 'l1ScopeUsecase' && unit.rules.applies.includes(picked.ruleId));
  assert.ok(scope);
  assert.equal(job.queue[0], built.find(unit => unit.artifactType === 'l1ScopeUsecase')?.name);
  for (const unit of built.filter(unit => unit.artifactType === 'l1Usecase')) {
    assert.equal(unit.rules.applies.includes(picked.ruleId), false);
    assert.equal(unit.rules.calls.includes(picked.ruleId), false);
  }
});

function soleScopeRule(requests: EndpointRequest4[]): { ruleId: string; keys: ReadonlySet<string> } | null {
  const users = new Map<string, EndpointRequest4[]>();
  for (const item of requests) {
    for (const ruleId of item.rules) {
      const rows = users.get(ruleId) ?? [];
      rows.push(item);
      users.set(ruleId, rows);
    }
  }
  for (const [ruleId, rows] of users) {
    if (rows.length > 0 && rows.every(item => item.mustCall.length > 0)) return { ruleId, keys: new Set(rows.map(item => item.key)) };
  }
  return null;
}

function scopeDeclaration(item: EndpointRequest4, picked: { ruleId: string; keys: ReadonlySet<string> } | null): { scopeRules: string[]; scopeRulesNone: string } {
  if (item.mustCall.length === 0) return { scopeRules: [], scopeRulesNone: '' };
  if (picked && picked.keys.has(item.key)) return { scopeRules: [picked.ruleId], scopeRulesNone: '' };
  return { scopeRules: [], scopeRulesNone: 'no chosen rule is the data scope of the actor' };
}

function readDefs(root: string): DefsFile[] {
  const out: DefsFile[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!name.endsWith('.defs.ts')) continue;
      out.push({ path: path.relative(root, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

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
