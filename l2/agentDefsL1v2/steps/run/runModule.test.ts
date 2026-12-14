/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/run/runModule.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1v2/agentDefsL1v2.js';
import { openRunState, readRunState } from '/_102021_/l2/agentDefsL1v2/steps/run/callLimit.js';
import { BLIND_TOOL } from '/_102021_/l2/agentDefsL1v2/steps/blind/runBlind.js';
import { ROUTE_TOOL } from '/_102021_/l2/agentDefsL1v2/steps/design/runRoute.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INPUT = fileURLToPath(new URL('../../fixtures/manutencaoFrota/input/', import.meta.url));
const TARGET = fileURLToPath(new URL('../../fixtures/manutencaoFrota/target/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';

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
    events: { addEventListener() {}, removeEventListener() {}, dispatch() {} },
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

function seedInput(files: Record<string, StoredFile>, dir: string, rel: string): void {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    const next = rel ? `${rel}/${name.name}` : name.name;
    if (name.isDirectory()) {
      seedInput(files, full, next);
      continue;
    }
    if (!name.name.endsWith('.defs.ts')) continue;
    const match = /^l(\d+)\/(.+)\/([^/]+)\.defs\.ts$/u.exec(next);
    if (!match) throw new Error(next);
    seed(files, { project: PROJECT, level: Number(match[1]), folder: match[2], shortName: match[3], extension: '.defs.ts' }, readFileSync(full, 'utf8'));
  }
}

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function targetAnswers(): Map<string, Record<string, unknown>> {
  const usecases = new Map<string, Record<string, unknown>>();
  for (const name of readdirSync(path.join(TARGET, 'usecases'))) {
    usecases.set(name.replace(/\.defs\.ts$/u, ''), parseDefinition(readFileSync(path.join(TARGET, 'usecases', name), 'utf8')));
  }
  const answers = new Map<string, Record<string, unknown>>();
  for (const name of readdirSync(path.join(TARGET, 'endpoints'))) {
    const definition = parseDefinition(readFileSync(path.join(TARGET, 'endpoints', name), 'utf8'));
    for (const endpoint of definition.routes as Array<Record<string, unknown>>) {
      const ids = [...new Set(((endpoint.calls as Array<Record<string, unknown>>) ?? []).map(call => String((call.usecase as { nome?: string }).nome)))];
      const routeId = String(endpoint.route);
      answers.set(routeId, { route: routeId, endpoint, usecases: ids.map(id => usecases.get(id)), contractIssues: [] });
    }
  }
  return answers;
}

function withoutCauses<T>(def: T): T {
  const copy = structuredClone(def) as Record<string, unknown>;
  for (const key of ['checks', 'computes']) {
    for (const item of (copy[key] as Array<Record<string, unknown>> | undefined) ?? []) {
      const interpretation = item.interpretation as Record<string, unknown> | undefined;
      if (interpretation) delete interpretation.improve;
    }
  }
  return copy as T;
}

function readyHost(): { files: Record<string, StoredFile> } {
  const host = installStudio();
  seedInput(host.files, INPUT, '');
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/steps/design', shortName: 'prompt', extension: '.md' }, readFileSync(path.join(HERE, '../design/prompt.md'), 'utf8'));
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/steps/blind', shortName: 'prompt', extension: '.md' }, readFileSync(path.join(HERE, '../blind/prompt.md'), 'utf8'));
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'answerShape', extension: '.md' }, readFileSync(path.join(HERE, '../../docs/answerShape.md'), 'utf8'));
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'conventions', extension: '.md' }, readFileSync(path.join(HERE, '../../docs/conventions.md'), 'utf8'));
  return host;
}

function context(content: string): mls.msg.ExecutionContext {
  const root: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 1,
    interaction: null,
    stepTitle: 'defs',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1v2',
    prompt: '',
    rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  return {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content, senderId: 'u' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1v2', agentProject: 102021, agentFolder: 'agentDefsL1v2', agentDescription: 'test', visibility: 'public' };
}

function reply(step: mls.msg.AIAgentStep, tool: string, answer: unknown): void {
  step.interaction = {
    input: [],
    cost: 0.01,
    trace: ["provider: openai model:gpt-6.2-sol alias:reasoning_high stage:primary user:'x' inputTokens:1 outputTokens:1 cost:$0.0100 llmTime: 00:00:01.000"],
    payload: [{ type: 'function', function: { name: tool, arguments: JSON.stringify({ answer: JSON.stringify(answer) }) } }],
  } as unknown as mls.msg.AIAgentStep['interaction'];
}

interface LiveStep {
  stepId: number;
  status: string;
  parentStepId: number;
}

/**
 * The real host refuses add-step once the parent is completed.
 * A step becomes completed on update-status completed. The parent becomes completed when every child is.
 */
function applyHost(steps: Map<number, LiveStep>, children: Map<number, number[]>, intents: mls.msg.AgentIntent[], assign: (intent: mls.msg.AgentIntentAddStep) => void): void {
  for (const intent of intents) {
    if (intent.type === 'add-step') {
      const parent = steps.get(intent.parentStepId);
      if (parent?.status === 'completed') {
        throw new Error(`HTTP 409 Parent step cannot be modified, parentStepId=${intent.parentStepId}, status=completed`);
      }
      assign(intent);
      const step = intent.step as mls.msg.AIAgentStep;
      steps.set(step.stepId, { stepId: step.stepId, status: 'waiting_human_input', parentStepId: intent.parentStepId });
      const list = children.get(intent.parentStepId) ?? [];
      list.push(step.stepId);
      children.set(intent.parentStepId, list);
      continue;
    }
    if (intent.type !== 'update-status' || intent.status !== 'completed') continue;
    const step = steps.get(intent.stepId);
    if (step) step.status = 'completed';
    const ids = children.get(intent.parentStepId) ?? [];
    if (ids.length && ids.every(id => steps.get(id)?.status === 'completed')) {
      const parent = steps.get(intent.parentStepId);
      if (parent) parent.status = 'completed';
    }
  }
}

/** Drives the steps the host would run. Counts every prompt sent to the model. */
async function drive(ctx: mls.msg.ExecutionContext, parent: mls.msg.AIAgentStep, opened: mls.msg.AgentIntent[], answers: Map<string, Record<string, unknown>>, blindPoints?: (pageId: string) => unknown[], limit = 400): Promise<{ modelCalls: number; catalogFed: boolean; stopped?: string }> {
  const agent = createAgent();
  const queue: mls.msg.AIAgentStep[] = [];
  const steps = new Map<number, LiveStep>();
  const children = new Map<number, number[]>();
  parent.status = 'waiting_human_input';
  steps.set(parent.stepId, { stepId: parent.stepId, status: parent.status, parentStepId: 0 });
  let nextId = 2;
  let modelCalls = 0;
  let catalogFed = false;
  const apply = (intents: mls.msg.AgentIntent[]) => {
    applyHost(steps, children, intents, intent => {
      const plan = intent.step.planning?.planId;
      if (plan !== 'route' && plan !== 'blind' && plan !== 'publish') return;
      const step = intent.step as mls.msg.AIAgentStep;
      step.stepId = nextId;
      nextId += 1;
      queue.push(step);
    });
  };
  apply(opened);
  let seq = 1;
  while (queue.length) {
    const step = queue.shift();
    if (!step) break;
    const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, seq);
    seq += 1;
    apply(prepared);
    const refused = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status' && intent.status === 'failed');
    if (refused && step.planning?.planId !== 'publish') return { modelCalls, catalogFed, stopped: refused.traceMsg };
    const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
    if (step.planning?.planId === 'publish') {
      assert.equal(ready, undefined);
      const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
      assert.equal(status?.status, 'completed', status?.traceMsg);
      continue;
    }
    assert.ok(ready, step.planning?.planId);
    modelCalls += 1;
    assert.ok(modelCalls <= limit, `the run did not stop: ${modelCalls} model calls`);
    if (step.planning?.planId === 'route') {
      const job = JSON.parse(step.prompt || '') as { routeId: string };
      if (!ready.humanPrompt.includes('# Catalog\n(none)')) catalogFed = true;
      const answer = answers.get(job.routeId);
      assert.ok(answer, job.routeId);
      reply(step, ROUTE_TOOL, answer);
    } else {
      const page = (JSON.parse(step.prompt || '') as { pageId: string }).pageId;
      reply(step, BLIND_TOOL, { points: blindPoints ? blindPoints(page) : [] });
    }
    const done = await agent.afterPromptStep!(meta(), ctx, parent, step, seq);
    seq += 1;
    const status = done.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    assert.notEqual(status?.status, 'failed', status?.traceMsg);
    apply(done);
  }
  return { modelCalls, catalogFed };
}

test('d1_469 s3: /run writes the 15 target files and the report, and the second run calls no model', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const first = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(first?.parentStepId, 1);
  assert.equal(first?.messageId, '');
  assert.equal(first?.step.planning?.planId, 'route');
  const run = await drive(ctx, parent, opened, answers);
  assert.equal(run.catalogFed, true);
  assert.ok(run.modelCalls > 0);

  const endpointDir = path.join(TARGET, 'endpoints');
  const usecaseDir = path.join(TARGET, 'usecases');
  assert.equal(readdirSync(endpointDir).length + readdirSync(usecaseDir).length, 15);
  for (const name of readdirSync(endpointDir)) {
    const expected = parseDefinition(readFileSync(path.join(endpointDir, name), 'utf8'));
    const file = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: name.replace(/\.defs\.ts$/u, ''), extension: '.defs.ts' })];
    assert.ok(file, name);
    assert.deepEqual(parseDefinition(file.content), expected);
  }
  for (const name of readdirSync(usecaseDir)) {
    const expected = parseDefinition(readFileSync(path.join(usecaseDir, name), 'utf8'));
    const file = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: name.replace(/\.defs\.ts$/u, ''), extension: '.defs.ts' })];
    assert.ok(file, name);
    // The target names five causes by hand; the agent writes the cause convention 39 calculates. The rest is compared.
    assert.deepEqual(withoutCauses(parseDefinition(file.content)), withoutCauses(expected));
  }
  const report = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'report', extension: '.json' })];
  assert.ok(report);
  const body = JSON.parse(report.content) as { generatedBy: string; routes: unknown[] };
  assert.equal(body.generatedBy, 'agentDefsL1v2');
  assert.equal(body.routes.length, answers.size);

  const again = await agent.beforePromptImplicit!(meta(), ctx, command);
  const second = await drive(ctx, parent, again, answers);
  assert.equal(second.modelCalls, 0);
});

test('d1_469 s3: /run with an extra argument is refused, and /route is not a run', async () => {
  readyHost();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run extra`;
  const ctx = context(command);
  const intents = await agent.beforePromptImplicit!(meta(), ctx, command);
  assert.equal(intents.some(intent => intent.type === 'add-step' && intent.step.planning?.planId === 'route'), false);
  const result = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.match(String((result?.step as { result?: string }).result || ''), /extra argument/u);

  const route = `@@agentDefsL1v2 ${MODULE} /route ${MODULE}.veiculo_atribuido.carregarVeiculoAtribuido`;
  const opened = await agent.beforePromptImplicit!(meta(), context(route), route);
  assert.equal(opened.some(intent => intent.type === 'add-step' && intent.step.planning?.planId === 'route'), true);
  const prompt = String((opened.find(intent => intent.type === 'add-step') as mls.msg.AgentIntentAddStep).step.prompt || '');
  assert.equal(prompt.includes('"run":true'), false);
});

test('d1_469 s4: a blind read that always sends a route back does not start the run again (round 3 looped)', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const firstOfPage = (pageId: string) => [...answers.keys()].find(route => route.split('.')[1] === pageId) ?? '';
  const run = await drive(ctx, parent, opened, answers, pageId => [{ where: firstOfPage(pageId), question: 'Is this what the business wants?', kind: 'business' }], 120);
  assert.ok(run.modelCalls <= 15 + 8 + 16, `${run.modelCalls} model calls: each route returns once and each page is read twice at most`);
  const logged = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'calls', extension: '.json' })].content) as { calls: unknown[] };
  assert.equal(logged.calls.length, run.modelCalls, 'every call is logged, the routes sent back by a blind read included');
});

test('d1_469 s4: the run stops at the call limit, writes the reason in report.json and publishes nothing (round 3 had no limit)', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const state = await readRunState(PROJECT, MODULE);
  assert.equal(state?.limit, 6 * 15 + 2 * 8, 'the limit is 6 per route and 2 per page');
  assert.equal(state?.calls, 0);
  assert.equal(state?.taskId, 'task-1');
  await openRunState(PROJECT, MODULE, '', 10);
  const run = await drive(ctx, parent, opened, answers);
  assert.equal(run.modelCalls, 10, 'ten calls went to the model, the eleventh was refused');
  assert.match(run.stopped ?? '', /^RUN_CALL_LIMIT: .*Limit 10, calls 10, last step \d+\./u);
  const report = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'report', extension: '.json' })];
  assert.ok(report);
  const body = JSON.parse(report.content) as { stoppedBy: string; limit: number; calls: number; lastStep: number };
  assert.deepEqual({ stoppedBy: body.stoppedBy, limit: body.limit, calls: body.calls }, { stoppedBy: 'callLimit', limit: 10, calls: 10 });
  assert.ok(body.lastStep > 0);
  const written = Object.values(host.files).filter(file => file.content && file.content.includes('"artifactType"') && file.content.includes('l1Endpoint'));
  assert.equal(written.length, 0, 'no endpoint def was published');
  const last = await readRunState(PROJECT, MODULE);
  assert.equal(last?.active, false);
  assert.equal(last?.taskId, 'task-1', 'the run claimed the task id of its first counted step');
});

test('d1_469 s4: a run whose task id was empty at the start counts, claims the id, and the publish closes it', async () => {
  readyHost();
  const answers = targetAnswers();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  await openRunState(PROJECT, MODULE, '', 6 * 15 + 2 * 8);
  const run = await drive(ctx, parent, opened, answers);
  assert.equal(run.stopped, undefined);
  const state = await readRunState(PROJECT, MODULE);
  assert.equal(state?.taskId, 'task-1');
  assert.equal(state?.calls, run.modelCalls);
  assert.equal(state?.active, false, 'the publish closed the run');
});

test('d1_469 s4: a changed convention or blind prompt redoes what used it; an unchanged run calls no model', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const first = await drive(ctx, parent, await agent.beforePromptImplicit!(meta(), ctx, command), answers);
  assert.ok(first.modelCalls > 0);
  const unchanged = await drive(ctx, parent, await agent.beforePromptImplicit!(meta(), ctx, command), answers);
  assert.equal(unchanged.modelCalls, 0, 'same prompts, same packages: nothing is asked again');

  const blindPrompt = readFileSync(path.join(HERE, '../blind/prompt.md'), 'utf8');
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/steps/blind', shortName: 'prompt', extension: '.md' }, `${blindPrompt}\nA changed line.\n`);
  const blindOnly = await drive(ctx, parent, await agent.beforePromptImplicit!(meta(), ctx, command), answers);
  assert.equal(blindOnly.modelCalls, 8, 'a new blind prompt redoes the 8 blind reads and no route');

  const conventions = readFileSync(path.join(HERE, '../../docs/conventions.md'), 'utf8');
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'conventions', extension: '.md' }, `${conventions}\nA changed line.\n`);
  const everything = await drive(ctx, parent, await agent.beforePromptImplicit!(meta(), ctx, command), answers);
  assert.ok(everything.modelCalls >= 15 + 8, `a new convention redoes the 15 routes and the 8 blind reads, got ${everything.modelCalls}`);
});

function seedAccepted(files: Record<string, StoredFile>, answers: Map<string, Record<string, unknown>>, skipRoute = ''): void {
  const pages = new Set<string>();
  for (const [routeId, answer] of answers) {
    const bare = routeId.startsWith(`${MODULE}.`) ? routeId.slice(MODULE.length + 1) : routeId;
    pages.add(bare.split('.')[0] ?? '');
    if (routeId === skipRoute) continue;
    seed(files, {
      project: PROJECT,
      level: 1,
      folder: `${MODULE}/pipeline/agentDefsL1v2/routes`,
      shortName: bare.replaceAll('.', '--'),
      extension: '.json',
    }, `${JSON.stringify({ answer, attempts: 1, cost: 0, packageHash: 'not-checked' }, null, 2)}\n`);
  }
  for (const pageId of pages) {
    if (!pageId) continue;
    seed(files, {
      project: PROJECT,
      level: 1,
      folder: `${MODULE}/pipeline/agentDefsL1v2/blind`,
      shortName: pageId,
      extension: '.json',
    }, `${JSON.stringify({ pageId, reported: [] })}\n`);
  }
}

test('d1_469 s5a: /publish writes the defs from accepted routes, holds l4Gap, and calls no model', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  seedAccepted(host.files, answers);
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /publish`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const steps = opened.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(steps.length, 1);
  assert.equal(steps[0].step.planning?.planId, 'publish');
  const step = steps[0].step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  assert.equal(prepared.some(intent => intent.type === 'prompt_ready'), false);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed', status?.traceMsg);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'run', extension: '.json' })], undefined);

  const endpointDir = path.join(TARGET, 'endpoints');
  const usecaseDir = path.join(TARGET, 'usecases');
  assert.equal(readdirSync(endpointDir).length + readdirSync(usecaseDir).length, 15);
  for (const name of readdirSync(endpointDir)) {
    const expected = parseDefinition(readFileSync(path.join(endpointDir, name), 'utf8'));
    const file = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/endpoints`, shortName: name.replace(/\.defs\.ts$/u, ''), extension: '.defs.ts' })];
    assert.ok(file, name);
    assert.deepEqual(parseDefinition(file.content), expected);
  }
  for (const name of readdirSync(usecaseDir)) {
    const expected = parseDefinition(readFileSync(path.join(usecaseDir, name), 'utf8'));
    const file = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: name.replace(/\.defs\.ts$/u, ''), extension: '.defs.ts' })];
    assert.ok(file, name);
    // The target names five causes by hand; the agent writes the cause convention 39 calculates. The rest is compared.
    assert.deepEqual(withoutCauses(parseDefinition(file.content)), withoutCauses(expected));
  }
  const report = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'report', extension: '.json' })].content) as {
    heldGapReports: Array<{ cause: string }>;
    improve: Array<{ cause: string }>;
  };
  assert.ok(report.heldGapReports.some(item => item.cause === 'l4Gap.situacaoDoPlano'));
  assert.equal(report.improve.some(item => item.cause.startsWith('l4Gap.')), false);
  const improve = Object.values(host.files).find(file => file.level === 4 && file.shortName === 'improve');
  assert.ok(improve, 'ambiguity causes still go to Improve');
  assert.equal(improve.content.includes('l4Gap.'), false);
  assert.equal(improve.content.includes('moduleGap'), false);

  const extra = `@@agentDefsL1v2 ${MODULE} /publish extra`;
  const refused = await agent.beforePromptImplicit!(meta(), context(extra), extra);
  assert.equal(refused.some(intent => intent.type === 'add-step' && intent.step.planning?.planId === 'publish'), false);
});

test('d1_469 s5a: /publish with one route missing fails and writes no def', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const missing = [...answers.keys()][0];
  seedAccepted(host.files, answers, missing);
  const before = new Set(Object.keys(host.files));
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /publish`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const step = (opened.find(intent => intent.type === 'add-step') as mls.msg.AgentIntentAddStep).step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg ?? '', new RegExp(`No accepted route: ${missing.replace(/[.]/gu, '\\.')}`));
  const written = Object.values(host.files).filter(file => !before.has(fileKey(file)) && file.folder.includes('layer_2_application'));
  assert.equal(written.length, 0);
});

test('d1_469 s5: the accepted routes carry the calculated interpretation cause, so the publish sends ambiguity reports to Improve (round 4 sent none)', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const stripped = new Map<string, Record<string, unknown>>();
  for (const [routeId, answer] of answers) {
    const copy = structuredClone(answer);
    for (const usecase of (copy.usecases as Array<Record<string, unknown>>)) {
      for (const key of ['checks', 'computes']) {
        for (const item of (usecase[key] as Array<Record<string, unknown>> | undefined) ?? []) {
          const interpretation = item.interpretation as Record<string, unknown> | undefined;
          if (interpretation) delete interpretation.improve;
        }
      }
    }
    stripped.set(routeId, copy);
  }
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const run = await drive(ctx, parent, await agent.beforePromptImplicit!(meta(), ctx, command), stripped);
  assert.equal(run.stopped, undefined);
  const stored = Object.values(host.files).filter(file => file.content && file.content.includes('"packageHash"'));
  assert.ok(stored.length >= 15);
  assert.ok(stored.some(file => file.content.includes('"improve": "ambiguity.')), 'the accepted answers carry the stamped cause');
  const report = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'report', extension: '.json' })];
  const body = JSON.parse(report.content) as { improve: Array<{ cause: string }> };
  assert.ok(body.improve.some(item => item.cause.startsWith('ambiguity.')), 'Improve gets the ambiguity causes');
});

test('d1_469 s5: /publish on routes stored without the cause (round 4 files) still sends the ambiguity reports', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const agent = createAgent();
  const run = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(run);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  await drive(ctx, parent, await agent.beforePromptImplicit!(meta(), ctx, run), answers);
  for (const file of Object.values(host.files)) {
    if (file.content && file.content.includes('"packageHash"')) file.content = file.content.replace(/"improve": "ambiguity\.[^"]*",?\s*/gu, '');
  }
  const report = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'report', extension: '.json' });
  delete host.files[report];
  const command = `@@agentDefsL1v2 ${MODULE} /publish`;
  const publishCtx = context(command);
  const publishParent = publishCtx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const done = await drive(publishCtx, publishParent, await agent.beforePromptImplicit!(meta(), publishCtx, command), answers);
  assert.equal(done.modelCalls, 0);
  const body = JSON.parse(host.files[report].content) as { improve: Array<{ cause: string }> };
  assert.ok(body.improve.some(item => item.cause.startsWith('ambiguity.')));
});

test('d1_470: the routes a blind read sends back run one after another and the page is read again after the last one (round 4 proof: the re-read ran with the repairs)', async () => {
  const host = readyHost();
  const answers = targetAnswers();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /run`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const page = 'veiculo_atribuido';
  const routesOfPage = [...answers.keys()].filter(route => route.split('.')[1] === page);
  assert.ok(routesOfPage.length >= 2);
  const reads: Record<string, number> = {};
  const run = await drive(ctx, parent, await agent.beforePromptImplicit!(meta(), ctx, command), answers, pageId => {
    reads[pageId] = (reads[pageId] ?? 0) + 1;
    if (pageId !== page || reads[pageId] > 1) return [];
    return routesOfPage.slice(0, 2).map(where => ({ where, question: 'Is this what the business wants?', kind: 'business' }));
  });
  assert.equal(run.stopped, undefined);
  const logged = (JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2`, shortName: 'calls', extension: '.json' })].content) as { calls: Array<{ plan: string; route?: string; page?: string }> }).calls;
  const reread = logged.map((call, index) => ({ call, index })).filter(item => item.call.plan === 'blind' && item.call.page === page);
  assert.equal(reread.length, 2, 'the page is read twice');
  const repairs = logged.map((call, index) => ({ call, index })).filter(item => item.call.plan === 'route' && item.index > reread[0].index && routesOfPage.slice(0, 2).includes(item.call.route ?? ''));
  assert.equal(repairs.length, 2, 'both routes are sent back once');
  assert.ok(repairs.every(item => item.index < reread[1].index), 'the second read of the page comes after both repairs');
  assert.ok(repairs[0].index < repairs[1].index);
});
