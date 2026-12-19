/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/inflight.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerived.js';
import { resetDerivedRound } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.js';

const MODULE = 'loans';
const NAME = 'Shelf';
const defText = renderDerivedDef(buildDerivedDef(NAME, [
  { field: 'details.openCount', answer: 'computed', rules: ['countOpenBins'], from: ['Bin.details.amount'], how: 'Count the open bins.', list: 'One read.', ports: ['BinPort.listOpen'] },
]));
const hash = packageHash(JSON.stringify(parseDefsText(defText)));

interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(project: number, taskId: string): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const add = (folder: string, shortName: string, extension: string, content: string): void => {
    const info = { project, level: 1, folder, shortName, extension };
    const stored: FakeFile = { ...info, status: 'changed', content, getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
    files[keyOf(info)] = stored;
  };
  add(`${MODULE}/layer_2_application/derived`, `${NAME}Derived`, '.defs.ts', defText);
  add(`${MODULE}/pipeline/agentMaterializeL1/derived`, NAME, '.json', `${JSON.stringify({ defHash: hash, calls: 1, attempts: 0, status: 'pending', problems: [], body: '', helpers: '', unexplained: [], cost: 0, model: '' })}\n`);
  add(`${MODULE}/pipeline/agentMaterializeL1/derived`, '_run', '.json', `${JSON.stringify({ taskId, active: true, limit: 4, calls: 0, cost: 0, maxCost: 3, stoppedBy: '' })}\n`);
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
  return { type: 'agent', stepId: 4, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId: 'derived09-loans', dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
}

const textOf = (items: mls.msg.AgentIntent[]): string => items.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');

void test('d1_508 s2: a derived call left by another task is pending, and the same task still waits', async () => {
  const phase = createPhase();
  install(102183, 'task-old');
  const prompt = JSON.stringify({ project: 102183, module: MODULE, scope: MODULE, target: '', force: false });
  const ctx = { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-now' } } as mls.msg.ExecutionContext;
  const opened = await phase.beforePromptStep!(phase, ctx, step(prompt), step(prompt), 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step', textOf(opened));
  assert.deepEqual(fan.executionMode?.args, [NAME]);

  install(102184, 'task-now');
  const again = prompt.replace('102183', '102184');
  const waiting = await phase.beforePromptStep!(phase, ctx, step(again), step(again), 2);
  assert.equal(waiting.some(item => item.type === 'add-step'), false);
  assert.match(textOf(waiting), /waiting for the answer of: Shelf/);
});

void test('d1_508 s2: reopen does not skip a derived call left by another task', async () => {
  const files = new Map<string, string>();
  files.set(`${MODULE}/layer_2_application/derived/${NAME}Derived.defs.ts`, defText);
  files.set(`${MODULE}/pipeline/agentMaterializeL1/derived/${NAME}.json`, `${JSON.stringify({ defHash: hash, calls: 1, attempts: 0, status: 'pending', problems: [], body: '', helpers: '', unexplained: [], cost: 0, model: '' })}\n`);
  files.set(`${MODULE}/pipeline/agentMaterializeL1/derived/_run.json`, `${JSON.stringify({ taskId: 'task-old', active: true, limit: 4, calls: 0, cost: 0, maxCost: 3, stoppedBy: '' })}\n`);
  const io: EndpointsIo = {
    read: async (ref) => files.get(ref) ?? null,
    list: async (folder) => [...files.keys()].filter(ref => ref.startsWith(`${folder}/`)),
    write: async (ref, text) => { files.set(ref, text); },
  };
  await resetDerivedRound(io, MODULE, NAME, true, 'task-now');
  const now = JSON.parse(files.get(`${MODULE}/pipeline/agentMaterializeL1/derived/${NAME}.json`) ?? '{}') as { calls: number };
  assert.equal(now.calls, 0);
});
