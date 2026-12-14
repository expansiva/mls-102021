/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/blind/runBlind.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRouteJob } from '/_102021_/l2/agentDefsL1v2/steps/design/runRoute.js';
import { BLIND_TOOL, finishBlindAttempt, parseBlindJob, prepareBlindPrompt, type BlindJob } from '/_102021_/l2/agentDefsL1v2/steps/blind/runBlind.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TARGET = fileURLToPath(new URL('../../fixtures/manutencaoFrota/target/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const PAGE = 'veiculo_atribuido';
const ROUTE = 'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido';
const SENTINEL = 'SENTINEL_STAGE3_ONLY';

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

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function recordedAnswer(): Record<string, unknown> {
  const endpointFile = parseDefinition(readFileSync(path.join(TARGET, 'endpoints/veiculo_atribuido.defs.ts'), 'utf8'));
  const routes = endpointFile.routes as Array<Record<string, unknown>>;
  const route = routes.find(item => item.route === ROUTE);
  if (!route) throw new Error(ROUTE);
  const calls = route.calls as Array<Record<string, unknown>>;
  const usecases = calls.map(call => {
    const nome = String((call.usecase as { nome?: string }).nome);
    return parseDefinition(readFileSync(path.join(TARGET, `usecases/${nome}.defs.ts`), 'utf8'));
  });
  return { route: ROUTE, endpoint: route, usecases, contractIssues: [SENTINEL] };
}

function host(): { files: Record<string, StoredFile> } {
  const studio = installStudio();
  seed(studio.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/steps/blind', shortName: 'prompt', extension: '.md' }, readFileSync(path.join(HERE, 'prompt.md'), 'utf8'));
  seed(studio.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'conventions', extension: '.md' }, readFileSync(path.join(HERE, '../../docs/conventions.md'), 'utf8'));
  seed(studio.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'answerShape', extension: '.md' }, `# The shape of the answer\n${SENTINEL}\n`);
  seed(studio.files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, `export const definition = { rules: { ${SENTINEL}: "x" } } as const;\n`);
  const body = { answer: recordedAnswer(), attempts: 1, cost: 0.1 };
  seed(studio.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2/routes`, shortName: 'veiculo_atribuido--carregarVeiculoAtribuido', extension: '.json' }, `${JSON.stringify(body)}\n`);
  return studio;
}

function context(): { ctx: mls.msg.ExecutionContext; parent: mls.msg.AIAgentStep } {
  const parent: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 2,
    interaction: null,
    stepTitle: 'run',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1v2',
    prompt: '',
    rags: [],
    planning: { planId: 'run', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  const ctx = {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '', senderId: 'u' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [parent], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
  return { ctx, parent };
}

function job(over: Partial<BlindJob> = {}): BlindJob {
  return { moduleName: MODULE, pageId: PAGE, project: PROJECT, cost: 0, returned: [], reported: [], ...over };
}

function stepFor(value: BlindJob): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 3,
    interaction: null,
    stepTitle: 'blind',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1v2',
    prompt: JSON.stringify(value),
    rags: [],
    planning: { planId: 'blind', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function reply(step: mls.msg.AIAgentStep, points: unknown): void {
  step.interaction = {
    input: [],
    cost: 0.02,
    trace: [],
    payload: [{ type: 'function', function: { name: BLIND_TOOL, arguments: JSON.stringify({ answer: JSON.stringify({ points }) }) } }],
  } as unknown as mls.msg.AIAgentStep['interaction'];
}

function reportOf(files: Record<string, StoredFile>): { reported: Array<{ kind: string; where: string }>; sentBack: string[] } {
  const key = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1v2/blind`, shortName: PAGE, extension: '.json' });
  return JSON.parse(files[key].content) as { reported: Array<{ kind: string; where: string }>; sentBack: string[] };
}

void test('d1_469 s1: the blind prompt is the page defs and the conventions', async () => {
  host();
  const { ctx, parent } = context();
  const step = stepFor(job());
  const ready = (await prepareBlindPrompt(ctx, parent, step, 1))[0] as mls.msg.AgentIntentPromptReady;
  assert.match(ready.systemPrompt, /modelType: reasoning/u);
  assert.match(ready.systemPrompt, /# Conventions/u);
  assert.equal(ready.systemPrompt.includes(SENTINEL), false);
  assert.equal(ready.systemPrompt.includes('writeRouteDefs'), false);
  assert.equal(ready.humanPrompt.includes(SENTINEL), false);
  assert.match(ready.humanPrompt, new RegExp(ROUTE, 'u'));
  assert.match(ready.humanPrompt, /consultarVeiculo/u);
  assert.equal(ready.tools?.[0]?.function.name, BLIND_TOOL);
  assert.deepEqual(Object.keys(ready.tools?.[0]?.function.parameters.properties ?? {}), ['answer']);
});

void test('d1_469 s1: zero points sends nothing back', async () => {
  const studio = host();
  const { ctx, parent } = context();
  const step = stepFor(job());
  reply(step, []);
  const intents = await finishBlindAttempt(ctx, parent, step, 1);
  assert.equal(intents.some(item => item.type === 'add-step'), false);
  assert.equal(intents.find(item => item.type === 'update-status')?.status, 'completed');
  assert.deepEqual(reportOf(studio.files).reported, []);
});

void test('d1_469 s1: one business point sends the route back once, then stops', async () => {
  const studio = host();
  const { ctx, parent } = context();
  const step = stepFor(job());
  const point = { where: ROUTE, question: 'Which record is the current one?', kind: 'business' };
  reply(step, [point]);
  const first = await finishBlindAttempt(ctx, parent, step, 1);
  const added = first.filter(item => item.type === 'add-step') as mls.msg.AgentIntentAddStep[];
  assert.equal(added.length, 2);
  const route = added.find(item => item.step.planning?.planId === 'route');
  const again = added.find(item => item.step.planning?.planId === 'blind');
  if (!route || !again || again.step.type !== 'agent') throw new Error('missing steps');
  assert.deepEqual(again.step.planning?.dependsOn, ['route']);
  const repair = parseRouteJob(route.step.type === 'agent' ? route.step.prompt : '');
  assert.equal(repair.routeId, ROUTE);
  assert.deepEqual(repair.errors, ['Blind read: Which record is the current one?']);
  assert.match(repair.previousAnswer, new RegExp(ROUTE, 'u'));
  const secondJob = parseBlindJob(again.step.prompt);
  assert.deepEqual(secondJob.returned, [ROUTE]);
  const second = stepFor(secondJob);
  reply(second, [point]);
  const done = await finishBlindAttempt(ctx, parent, second, 2);
  assert.equal(done.some(item => item.type === 'add-step'), false);
  assert.equal(done.find(item => item.type === 'update-status')?.status, 'completed');
  assert.equal(reportOf(studio.files).reported.length, 1);
  assert.equal(reportOf(studio.files).reported[0].kind, 'business');
  assert.deepEqual(reportOf(studio.files).sentBack, [ROUTE]);
});

void test('d1_469 s1: one format point is only a report', async () => {
  const studio = host();
  const { ctx, parent } = context();
  const step = stepFor(job());
  reply(step, [{ where: ROUTE, question: 'No convention says where this tag goes.', kind: 'format' }]);
  const intents = await finishBlindAttempt(ctx, parent, step, 1);
  assert.equal(intents.some(item => item.type === 'add-step'), false);
  assert.equal(reportOf(studio.files).reported.length, 1);
  assert.equal(reportOf(studio.files).reported[0].kind, 'format');
  assert.deepEqual(reportOf(studio.files).sentBack, []);
});
