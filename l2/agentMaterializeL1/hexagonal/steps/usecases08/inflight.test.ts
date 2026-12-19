/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/inflight.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('usecases08', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));

import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecases.js';
import { resetUsecaseRound } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.js';

const MODULE = 'loans';
const NAME = 'OpenLoan';
const defText = `export const definition = ${JSON.stringify({ artifactType: 'l1Usecase', usecaseId: NAME })} as const;\n`;
const hash = packageHash(JSON.stringify(parseDefsText(defText)));

interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(project: number, taskId: string, active: boolean): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const add = (folder: string, shortName: string, extension: string, content: string): void => {
    const info = { project, level: 1, folder, shortName, extension };
    const stored: FakeFile = { ...info, status: 'changed', content, getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
    files[keyOf(info)] = stored;
  };
  add(`${MODULE}/layer_2_application/usecases`, NAME, '.defs.ts', defText);
  add(`${MODULE}/pipeline/agentMaterializeL1/usecases`, NAME, '.json', `${JSON.stringify({ defHash: hash, calls: 1, attempts: 0, status: 'pending', problems: [], body: '', helpers: '', unexplained: [], cost: 0, model: '' })}\n`);
  add(`${MODULE}/pipeline/agentMaterializeL1/usecases`, '_run', '.json', `${JSON.stringify({ taskId, active, limit: 4, calls: 0, cost: 0, maxCost: 3, stoppedBy: '' })}\n`);
  (globalThis as { mls: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        add(info.folder, info.shortName, info.extension, info.source ?? '');
        return files[keyOf(info)];
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

function step(prompt: string): mls.msg.AIAgentStep {
  return { type: 'agent', stepId: 4, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId: 'usecases08-loans', dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
}

const textOf = (items: mls.msg.AgentIntent[]): string => items.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');

void test('d1_508 s2: a use case call left by another task is pending, and the same task still waits', async () => {
  const phase = createPhase();
  const other = install(102181, 'task-old', true);
  const prompt = JSON.stringify({ project: 102181, module: MODULE, scope: MODULE, target: '', force: false });
  const ctx = { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-now' } } as mls.msg.ExecutionContext;
  const opened = await phase.beforePromptStep!(phase, ctx, step(prompt), step(prompt), 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.deepEqual(fan.executionMode?.args, [NAME]);
  const recorded = JSON.parse(other[keyOf({ project: 102181, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/usecases`, shortName: NAME, extension: '.json' })].content) as { calls: number };
  assert.equal(recorded.calls, 0);

  const same = install(102182, 'task-now', true);
  const waiting = await phase.beforePromptStep!(phase, ctx, step(prompt.replace('102181', '102182')), step(prompt.replace('102181', '102182')), 2);
  assert.equal(waiting.some(item => item.type === 'add-step'), false);
  assert.match(textOf(waiting), /waiting for the answer of: OpenLoan/);
  const kept = JSON.parse(same[keyOf({ project: 102182, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/usecases`, shortName: NAME, extension: '.json' })].content) as { calls: number };
  assert.equal(kept.calls, 1);
});

void test('d1_508 s2: reopen does not skip a use case call left by another task', async () => {
  const files = new Map<string, string>();
  files.set(`${MODULE}/layer_2_application/usecases/${NAME}.defs.ts`, defText);
  files.set(`${MODULE}/pipeline/agentMaterializeL1/usecases/${NAME}.json`, `${JSON.stringify({ defHash: hash, calls: 1, attempts: 0, status: 'pending', problems: [], body: '', helpers: '', unexplained: [], cost: 0, model: '' })}\n`);
  files.set(`${MODULE}/pipeline/agentMaterializeL1/usecases/_run.json`, `${JSON.stringify({ taskId: 'task-old', active: true, limit: 4, calls: 0, cost: 0, maxCost: 3, stoppedBy: '' })}\n`);
  const io: EndpointsIo = {
    read: async (ref) => files.get(ref) ?? null,
    list: async (folder) => [...files.keys()].filter(ref => ref.startsWith(`${folder}/`)),
    write: async (ref, text) => { files.set(ref, text); },
  };
  await resetUsecaseRound(io, MODULE, NAME, true, 'task-now');
  const now = JSON.parse(files.get(`${MODULE}/pipeline/agentMaterializeL1/usecases/${NAME}.json`) ?? '{}') as { calls: number };
  assert.equal(now.calls, 0);
});
