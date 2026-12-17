/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/dry.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('usecases08', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));

import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/agentM12HexUsecases.js';

interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
const defs = (body: Record<string, unknown>): string => `export const definition = ${JSON.stringify(body)} as const;\n`;

void test('d1_477 s4f: use case dry lists the cases and the files that are not there, and does not fail', async () => {
  const project = 102095;
  const moduleName = 'loans';
  const files: Record<string, FakeFile> = {};
  for (const name of ['OpenLoan', 'CloseLoan']) {
    const info = { project, level: 1, folder: `${moduleName}/layer_2_application/usecases`, shortName: name, extension: '.defs.ts' };
    const stored: FakeFile = { ...info, status: 'changed', content: defs({ artifactType: 'l1Usecase', usecaseId: name }), getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
    files[keyOf(info)] = stored;
  }
  (globalThis as { mls: unknown }).mls = { actualProject: project, stor: { files, getKeyToFile: keyOf, server: { loadProjectInfoIfNeeded: async () => undefined } } };
  const before = JSON.stringify(files);
  const phase = createPhase();
  const ctx = { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-usecase-dry' } } as mls.msg.ExecutionContext;
  const prompt = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false, dry: true });
  const step = { type: 'agent', stepId: 4, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId: 'usecases08-loans', dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
  const opened = await phase.beforePromptStep!(phase, ctx, step, step, 1);
  const text = opened.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.equal(opened.some(item => item.type === 'add-step'), false);
  assert.match(text, /use case calls: 2/u);
  assert.match(text, /OpenLoan pending/u);
  assert.match(text, /CloseLoan pending/u);
  assert.match(text, /missing, listed only:/u);
  assert.match(text, /call ceiling: 4/u);
  assert.equal(opened.find(item => item.type === 'update-status')?.status, 'completed');
  assert.equal(JSON.stringify(files), before);
  const named = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false, refresh: true, dry: true, onlyUnits: ['CloseLoan'] });
  const listed = await phase.beforePromptStep!(phase, ctx, step, { ...step, prompt: named }, 2);
  const listedText = listed.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(listedText, /use case calls: 2/u);
  assert.match(listedText, /CloseLoan would reopen: named in only/u);
  assert.match(listedText, /OpenLoan pending/u);
  assert.equal(listed.some(item => item.type === 'add-step'), false);
  assert.equal(JSON.stringify(files), before);
});
