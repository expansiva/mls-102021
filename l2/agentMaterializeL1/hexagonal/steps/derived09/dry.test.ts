/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/dry.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerived.js';

interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

void test('d1_477 s4f: derived dry lists the one computed def and writes nothing', async () => {
  const project = 102096;
  const moduleName = 'bins';
  const files: Record<string, FakeFile> = {};
  const add = (folder: string, shortName: string, content: string): void => {
    const info = { project, level: 1, folder, shortName, extension: '.defs.ts' };
    const stored: FakeFile = { ...info, status: 'changed', content, getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
    files[keyOf(info)] = stored;
  };
  add(`${moduleName}/layer_2_application/derived`, 'BinDerived', renderDerivedDef(buildDerivedDef('Bin', [
    { field: 'details.total', answer: 'computed', rules: ['sumLines'], from: ['Line.amount'], how: 'Sum the lines.', list: 'One read.', ports: ['LinePort.list'] },
  ])));
  add(`${moduleName}/layer_2_application/derived`, 'ShelfDerived', renderDerivedDef(buildDerivedDef('Shelf', [
    { field: 'details.rank', answer: 'platform', portFunction: 'readRank', basis: 'The rank comes from the platform.' },
  ])));
  (globalThis as { mls: unknown }).mls = { actualProject: project, stor: { files, getKeyToFile: keyOf, server: { loadProjectInfoIfNeeded: async () => undefined } } };
  const before = JSON.stringify(files);
  const phase = createPhase();
  const ctx = { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-derived-dry' } } as mls.msg.ExecutionContext;
  const prompt = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false, dry: true });
  const step = { type: 'agent', stepId: 4, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId: 'derived09-bins', dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
  const opened = await phase.beforePromptStep!(phase, ctx, step, step, 1);
  const text = opened.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.equal(opened.some(item => item.type === 'add-step'), false);
  assert.match(text, /derived calls: 1/u);
  assert.match(text, /kept: no computed field/u);
  assert.match(text, /call ceiling: 2/u);
  assert.equal(opened.find(item => item.type === 'update-status')?.status, 'completed');
  assert.equal(JSON.stringify(files), before);
  const named = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false, refresh: true, dry: true, onlyUnits: ['Bin'] });
  const listed = await phase.beforePromptStep!(phase, ctx, step, { ...step, prompt: named }, 2);
  const listedText = listed.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(listedText, /derived calls: 1/u);
  assert.match(listedText, /would reopen: named in only/u);
  assert.equal(listed.some(item => item.type === 'add-step'), false);
  assert.equal(JSON.stringify(files), before);
});
