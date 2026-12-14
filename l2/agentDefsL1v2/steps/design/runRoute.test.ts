/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/design/runRoute.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1v2/agentDefsL1v2.js';
import { ROUTE_TOOL } from '/_102021_/l2/agentDefsL1v2/steps/design/runRoute.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INPUT = fileURLToPath(new URL('../../fixtures/manutencaoFrota/input/', import.meta.url));
const TARGET = fileURLToPath(new URL('../../fixtures/manutencaoFrota/target/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const ROUTE = 'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido';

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

function blankFile(params: { project: number; level: number; folder: string; shortName: string; extension: string; status?: string }): StoredFile {
  const file: StoredFile = {
    project: params.project,
    level: params.level,
    folder: params.folder,
    shortName: params.shortName,
    extension: params.extension,
    status: params.status || 'new',
    content: '',
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  return file;
}

/** Minimum of the old studio host: files in memory, no network. */
function installStudio(project: number): { files: Record<string, StoredFile>; writes: string[] } {
  const files: Record<string, StoredFile> = {};
  const writes: string[] = [];
  (globalThis as { mls: unknown }).mls = {
    actualProject: project,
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
          writes.push(fileKey(file));
          return true;
        },
      },
    },
  };
  return { files, writes };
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

function targetAnswer(): Record<string, unknown> {
  const endpointFile = parseDefinition(readFileSync(path.join(TARGET, 'endpoints/veiculo_atribuido.defs.ts'), 'utf8'));
  const routes = endpointFile.routes as Array<Record<string, unknown>>;
  const route = routes.find(item => item.route === ROUTE);
  if (!route) throw new Error(ROUTE);
  const calls = route.calls as Array<Record<string, unknown>>;
  const usecases = calls.map(call => {
    const nome = String((call.usecase as { nome?: string }).nome);
    return parseDefinition(readFileSync(path.join(TARGET, `usecases/${nome}.defs.ts`), 'utf8'));
  });
  return { route: ROUTE, endpoint: route, usecases, contractIssues: [] };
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

function readyHost(): { files: Record<string, StoredFile>; writes: string[] } {
  const host = installStudio(PROJECT);
  seedInput(host.files, INPUT, '');
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/steps/design', shortName: 'prompt', extension: '.md' }, readFileSync(path.join(HERE, 'prompt.md'), 'utf8'));
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'answerShape', extension: '.md' }, readFileSync(path.join(HERE, '../../docs/answerShape.md'), 'utf8'));
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'conventions', extension: '.md' }, readFileSync(path.join(HERE, '../../docs/conventions.md'), 'utf8'));
  return host;
}

/** Studio host: add-message-ai creates root step 1; add-step whose parent is missing is refused. */
function stepHost(): { apply: (intents: mls.msg.AgentIntent[]) => void } {
  const steps = new Set<number>();
  return {
    apply(intents) {
      for (const intent of intents) {
        if (intent.type === 'add-message-ai') steps.add(1);
        if (intent.type !== 'add-step') continue;
        assert.ok(steps.has(intent.parentStepId), `Parent Step not found: ${intent.parentStepId}`);
        const assigned = intent.step.stepId > 0 ? intent.step.stepId : steps.size + 1;
        steps.add(assigned);
      }
    },
  };
}

function reply(step: mls.msg.AIAgentStep, answer: unknown, cost: number): void {
  step.interaction = {
    input: [],
    cost,
    trace: [],
    payload: [{ type: 'function', function: { name: ROUTE_TOOL, arguments: JSON.stringify({ answer: JSON.stringify(answer) }) } }],
  } as unknown as mls.msg.AIAgentStep['interaction'];
}

async function openRoute(command: string): Promise<{ ctx: mls.msg.ExecutionContext; parent: mls.msg.AIAgentStep; step: mls.msg.AIAgentStep; host: ReturnType<typeof stepHost> }> {
  const agent = createAgent();
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const host = stepHost();
  host.apply(opened);
  const added = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'route');
  assert.ok(added, opened.map(intent => intent.type).join(','));
  assert.equal(added.parentStepId, 1);
  assert.equal(added.messageId, '');
  assert.equal(added.taskId, '');
  const step = added.step as mls.msg.AIAgentStep;
  step.stepId = 2;
  return { ctx, parent, step, host };
}

void test('d1_468 s4: /route accepts the recorded target answer and writes routes/<page>--<route>.json', async () => {
  const host = readyHost();
  const agent = createAgent();
  const { ctx, parent, step } = await openRoute(`@@agentDefsL1v2 ${MODULE} /route ${ROUTE}`);
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready);
  assert.match(ready.systemPrompt, /modelType: reasoning/u);
  assert.match(ready.systemPrompt, /"\$schema": "https:\/\/json-schema.org\/draft\/2020-12\/schema"/u);
  assert.match(ready.systemPrompt, /# The shape of the answer/u);
  assert.match(ready.systemPrompt, /## How an origin is written/u);
  assert.match(ready.systemPrompt, /l4\/<module>\//u);
  assert.match(ready.humanPrompt, new RegExp(`^module: ${MODULE}\\nproject: ${PROJECT}\\n`));
  assert.equal(ready.tools?.[0]?.function.name, ROUTE_TOOL);
  assert.equal(ready.tools?.[0]?.function.parameters.properties.answer.type, 'string');
  assert.equal(Object.keys(ready.tools?.[0]?.function.parameters.properties ?? {}).length, 1);
  reply(step, targetAnswer(), 0.02);
  const done = await agent.afterPromptStep!(meta(), ctx, parent, step, 2);
  assert.equal(done.some(intent => intent.type === 'add-step'), false);
  const status = done.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed');
  const written = host.files[`${PROJECT}_1_${MODULE}/pipeline/agentDefsL1v2/routes/veiculo_atribuido--carregarVeiculoAtribuido.json`];
  assert.ok(written, Object.keys(host.files).filter(key => key.includes('pipeline')).join(','));
  assert.equal(written.shortName.includes('.'), false);
  const saved = JSON.parse(written.content) as { attempts: number; cost: number; answer: { route: string } };
  assert.equal(saved.attempts, 1);
  assert.equal(saved.cost, 0.02);
  assert.equal(saved.answer.route, ROUTE);
  assert.equal(host.writes.length, 1);
});

void test('d1_468 s4: a broken recorded answer is repaired twice and then failed, with no route file', async () => {
  const host = readyHost();
  const agent = createAgent();
  const broken = targetAnswer();
  delete broken.route;
  const opened = await openRoute(`@@agentDefsL1v2 ${MODULE} /route ${ROUTE}`);
  let current = opened.step;
  const ctx = context('');
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const repairs: string[] = [];
  for (let seq = 1; seq <= 3; seq += 1) {
    const prepared = await agent.beforePromptStep!(meta(), ctx, parent, current, seq);
    const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
    assert.ok(ready);
    assert.match(ready.humanPrompt, new RegExp(`^module: ${MODULE}\\nproject: ${PROJECT}\\n`));
    if (seq > 1) {
      const previous = ready.humanPrompt.indexOf('# Previous answer (refused)');
      const answerAt = ready.humanPrompt.indexOf(JSON.stringify(broken));
      const errorAt = ready.humanPrompt.indexOf('- schema: / missing route');
      assert.ok(previous >= 0 && answerAt > previous && errorAt > answerAt, 'repair human prompt must keep the refused answer before the errors');
    }
    reply(current, broken, 0.01);
    const done = await agent.afterPromptStep!(meta(), ctx, parent, current, seq + 10);
    opened.host.apply(done);
    const next = done.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
    const status = done.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    if (seq < 3) {
      assert.ok(next, `repair ${seq} was not scheduled: ${status?.traceMsg}`);
      assert.match(status?.traceMsg || '', /Repair/u);
      repairs.push(status?.traceMsg || '');
      current = next.step as mls.msg.AIAgentStep;
      current.stepId = seq + 2;
      continue;
    }
    assert.equal(next, undefined);
    assert.equal(status?.status, 'failed');
    assert.match(status?.traceMsg || '', /^failed:/u);
  }
  assert.equal(repairs.length, 2);
  assert.equal(host.writes.length, 0);
});

void test('d1_468 s4: missing module, unknown route and an extra argument are refused in English', async () => {
  readyHost();
  const agent = createAgent();
  const parent = context('').task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const cases = [
    '@@agentDefsL1v2',
    `@@agentDefsL1v2 ${MODULE} /route no.such.route`,
    `@@agentDefsL1v2 ${MODULE} /route ${ROUTE} extra`,
  ];
  for (const command of cases) {
    const ctx = context(command);
    const intents = await agent.beforePromptImplicit!(meta(), ctx, command);
    stepHost().apply(intents);
    assert.equal(intents.some(intent => intent.type === 'add-step' && intent.step.planning?.planId === 'route'), false, command);
    const result = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
    assert.equal(result?.parentStepId, 1, command);
    assert.equal(result?.messageId, '', command);
    assert.equal(result?.taskId, '', command);
    const text = String((result?.step as { result?: string }).result || '');
    assert.match(text, /missing|Unknown route|extra argument/u, `${command}: ${text}`);
  }
  void parent;
});
