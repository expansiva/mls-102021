/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/joinAgain.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('usecases08', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));

import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecases.js';
import { createAgent as createFn } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecaseFn.js';
import { createAgent as createJoin } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecaseJoin.js';

interface FakeFile extends M12FileInfo {
  status: string;
  content: string;
  getContent(): Promise<string>;
  getValueInfo(): Promise<{ content: string }>;
}

const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(project: number, moduleName: string): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const add = (folder: string, shortName: string, extension: string, content: string): void => {
    const info = { project, level: 1, folder, shortName, extension };
    const stored: FakeFile = {
      ...info, status: 'changed', content,
      getContent: async () => stored.content,
      getValueInfo: async () => ({ content: stored.content }),
    };
    files[keyOf(info)] = stored;
  };
  const def = (usecaseId: string): string => `export const definition = ${JSON.stringify({
    artifactType: 'l1Usecase', schemaVersion: '2026-12-15-d1v3', generatedBy: 'agentDefsL1', usecaseId, purpose: usecaseId,
    input: { actor: { type: 'SessionActor', required: true } },
    output: { ok: { type: 'boolean', required: true } },
    actor: { from: 'input.actor' },
    reads: [], checks: [], computes: [], writes: [], events: [], transaction: 'none', authority: [], serves: [],
  })} as const;\n`;
  add(`${moduleName}/layer_2_application/usecases`, 'CountBins', '.defs.ts', def('CountBins'));
  add(`${moduleName}/layer_2_application/usecases`, 'SumBins', '.defs.ts', def('SumBins'));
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

function context(): mls.msg.ExecutionContext {
  return { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-usecase' } } as mls.msg.ExecutionContext;
}

function step(id: number, prompt: string, planId: string): mls.msg.AIAgentStep {
  return { type: 'agent', stepId: id, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
}

const plans = (items: mls.msg.AgentIntent[]): string[] => items.filter(item => item.type === 'add-step').map(item => (item as { step?: mls.msg.AIAgentStep }).step?.planning?.planId ?? '');

async function repairOf(project: number, moduleName: string, order: 'late' | 'normal'): Promise<string[]> {
  const files = install(project, moduleName);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false });
  const phaseStep = step(4, run, 'usecases08-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const names = [...(fan.executionMode?.args ?? [])];
  assert.deepEqual([...names].sort(), ['CountBins', 'SumBins']);
  const children = names.map((name, index) => step(20 + index, name, `fn-${index}`));
  for (const [index, child] of children.entries()) {
    const sent = await worker.beforePromptStep!(worker, ctx, parent, child, index, names[index]);
    assert.equal(sent.some(item => item.type === 'prompt_ready'), true);
  }
  const runKey = keyOf({ project, level: 1, folder: `${moduleName}/pipeline/agentMaterializeL1/usecases`, shortName: '_run', extension: '.json' });
  const mark = (): number | undefined => (JSON.parse(files[runKey].content) as { joinWaited?: number }).joinWaited;
  const read = async (child: mls.msg.AIAgentStep, hook: number): Promise<mls.msg.AgentIntent[]> => {
    child.interaction = { payload: [], trace: [], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    return worker.afterPromptStep!(worker, ctx, parent, child, hook);
  };
  if (order === 'late') {
    const early = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, `usecases08-join-${moduleName}-1`), 3);
    assert.equal(early.some(item => item.type === 'add-step'), false);
    assert.equal(mark(), 1);
    const first = await read(children[0]!, 4);
    assert.deepEqual(plans(first), []);
    assert.equal(mark(), 1);
    const second = await read(children[1]!, 5);
    assert.deepEqual(plans(second), [`usecases08-join-${moduleName}-1-again`]);
    assert.equal(mark(), undefined);
    const again = second.find(item => item.type === 'add-step');
    assert.ok(again && again.type === 'add-step');
    const closed = await join.beforePromptStep!(join, ctx, phaseStep, again.step, 6);
    const repair = closed.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    return (repair as { executionMode?: { args?: string[] } } | undefined)?.executionMode?.args ?? [];
  }
  const first = await read(children[0]!, 4);
  const second = await read(children[1]!, 5);
  assert.deepEqual([...plans(first), ...plans(second)], []);
  assert.equal(mark(), undefined);
  const closed = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, `usecases08-join-${moduleName}-1`), 6);
  assert.equal(plans(closed).length, 2);
  const repair = closed.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  return (repair as { executionMode?: { args?: string[] } } | undefined)?.executionMode?.args ?? [];
}

void test('d1_477 s1kbc: the use case loop schedules one join when the last late answer arrives, and the normal order adds none', async () => {
  const late = await repairOf(9031, 'bins', 'late');
  const normal = await repairOf(9032, 'crates', 'normal');
  assert.deepEqual([...late].sort(), ['CountBins', 'SumBins']);
  assert.deepEqual([...normal].sort(), [...late].sort());
});
