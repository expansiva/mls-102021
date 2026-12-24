/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { AppError } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import ts from 'typescript';

import { planModules, planReport } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import { parseM12MessageInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { loadModuleUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { infoOfRef } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { layerUnits } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { pendingModelWork, pendingText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Pending.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { allowedCalls, defHash, defSlice } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import type { AdapterFunction, L1AdapterDef, L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import { writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1Adapters.js';
import { createAgent as createFn } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1AdapterFn.js';
import { createAgent as createJoin } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/agentM12L1AdapterJoin.js';
import { compileAdapterTree, typecheckStrict } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { emitTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import { answeredTrace, MAX_PARALLEL, MAX_WAVES, PROGRESS_TITLE, adapterTestDryLines, askFunction, countFunctionCall, declaredGap, functionCounts, functionWork, hashOf, planJoin, promptText, refusalCleanedByOldJoin, useAdapterCompiler, useRealAdapterCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('l1adapters06', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));
import { emitMdmAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmAdapterTestEmitter.js';

const PROJECT = 1;
const MODULE = 'alpha';
const PORTS = `${MODULE}/layer_2_application/ports`;
const PERSIST = `${MODULE}/layer_1_external/persistence`;
const ADAPTERS = `${MODULE}/layer_1_external/adapters`;

interface FakeFile extends M12FileInfo {
  status: string;
  content: string;
  getContent(): Promise<string>;
  getValueInfo(): Promise<{ content: string }>;
}

const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function add(files: Record<string, FakeFile>, folder: string, shortName: string, extension: string, content: string): FakeFile {
  const info = { project: PROJECT, level: 1, folder, shortName, extension };
  const stored: FakeFile = {
    ...info, status: 'changed', content,
    getContent: async () => stored.content,
    getValueInfo: async () => ({ content: stored.content }),
  };
  files[keyOf(info)] = stored;
  return stored;
}

function render(definition: M1Definition, folder: string): string {
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${folder}/${definition.artifactId}.defs.ts`);
  if (!('source' in rendered)) throw new Error(JSON.stringify(rendered));
  return rendered.source;
}

function adapter(functions: Array<{ function: string; writes?: string[] }>, moduleName = MODULE): M1Definition {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'BoxAdapter',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Box',
      family: 'tdm',
      source: `l4/${moduleName}/ontology/Box.defs.ts`,
      binding: { kind: 'table', artifactId: 'BoxTable' },
      functions: functions.map(fn => ({
        capability: 'read.byId',
        function: fn.function,
        params: [{ name: 'id', type: 'string', optional: false }],
        returns: 'Row | null',
        catalog: 'Read one row by its id.',
        ...(fn.writes ? { writes: fn.writes } : {}),
      })),
    },
  };
}

function table(moduleName = MODULE): M1Definition {
  return {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Table',
    artifactId: 'BoxTable',
    moduleName,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Box',
      source: `l4/${moduleName}/ontology/Box.defs.ts`,
      tableName: 'box',
      columns: [{ name: 'id', type: 'string', required: true }],
      primaryKey: ['id'],
      foreignKeys: [],
      indexes: [],
      uniqueKeys: [],
    },
  };
}

function install(fns: Array<{ function: string; writes?: string[] }>, moduleName = MODULE): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const adapters = `${moduleName}/layer_1_external/adapters`;
  const persist = `${moduleName}/layer_1_external/persistence`;
  add(files, adapters, 'BoxAdapter', '.defs.ts', render(adapter(fns, moduleName), adapters));
  add(files, persist, 'BoxTable', '.defs.ts', render(table(moduleName), persist));
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        return add(files, info.folder, info.shortName, info.extension, info.source ?? '');
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

const GOOD = 'async read_byId(id: string): Promise<BoxRecord | null> {\n  return this.repo.findOne({ where: { id } });\n}';
const TYPE_BAD = 'async read_byId(id: string): Promise<BoxRecord | null> {\n  const row: { id: string } = { id };\n  return row as number;\n}';
const BAD = 'async read_byId(id: string): Promise<BoxRecord | null> {\n  return this.repo.notAMethod({ where: { id } });\n}';
const TRACE = "provider: openai model:gpt-test alias:code stage:primary user:'x' inputTokens:11 outputTokens:7 cost:$0.0200 llmTime: 00:00:02.000";
const RESERVE = [
  "provider: openai model:gpt-test alias:code stage:primary user:'x' inputTokens:1 outputTokens:1 cost:$0.0100 llmTime: 00:00:01.000 ERROR(down)",
  "provider: openai model:reserve-test alias:code user:'x' inputTokens:3 outputTokens:4 cost:$0.0300 llmTime: 00:00:03.000",
];

function context(): mls.msg.ExecutionContext {
  return { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-1' } } as mls.msg.ExecutionContext;
}

function step(id: number, prompt: string, planId: string): mls.msg.AIAgentStep {
  return { type: 'agent', stepId: id, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
}

test('prompt files of the layer carry modelType', () => {
  const dir = fileURLToPath(new URL('./', import.meta.url));
  const prompts = readdirSync(dir).filter(name => name.endsWith('.md'));
  assert.ok(prompts.length >= 1);
  for (const name of prompts) assert.match(readFileSync(`${dir}${name}`, 'utf8'), /<!-- modelType: code -->/);
  assert.match(promptText(), /<!-- modelType: code -->/);
});

test('the plan names the table and each adapter function', async () => {
  install([{ function: 'read_byId' }]);
  const request = { scope: MODULE, target: '', force: false };
  const plan = await planModules(PROJECT, request);
  const report = planReport(request, plan.modules);
  assert.match(report, /- l1adapters: BoxTable \(LLM: BoxAdapter\.read_byId\)/);
  const work = await pendingModelWork(PROJECT, MODULE, request);
  const text = pendingText([work]).join('\n');
  assert.match(text, /Adapter function calls: 1/);
  assert.match(text, /l1adapters\/BoxAdapter\.read_byId/);
});

test('a recorded host repairs one call, refuses the second failure, and calls nothing the next time', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { maxParallel?: number } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.equal(fan.executionMode?.maxParallel, MAX_PARALLEL);
  assert.equal(fan.step.stepTitle, PROGRESS_TITLE);
  assert.deepEqual(fan.executionMode?.args, ['BoxAdapter.read_byId', 'BoxAdapter.count']);
  assert.equal(fan.step.planning && (fan.step as mls.msg.AIAgentStep).planning?.executionMode, 'parallel_dynamic');

  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  async function answer(arg: string, body: string, trace: string[]): Promise<string> {
    const child = step(9, arg, `fn-${arg}`);
    const before = await worker.beforePromptStep!(worker, ctx, parent, child, 2, arg);
    assert.equal(before.some(item => item.type === 'update-status' && (item as { status?: string }).status === 'failed'), false);
    assert.equal(before.some(item => item.type === 'add-step'), false);
    if (!before.some(item => item.type === 'prompt_ready')) return 'no-call';
    child.interaction = { payload: [{ answer: body }], trace, cost: 0 } as mls.msg.AIAgentStep['interaction'];
    const after = await worker.afterPromptStep!(worker, ctx, parent, child, 3);
    assert.equal(after.some(item => item.type === 'update-status' && (item as { status?: string }).status === 'failed'), false);
    return after.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  }

  const repaired = await answer('BoxAdapter.read_byId', BAD, [TRACE]);
  assert.match(repaired, /repair/);
  assert.match(repaired, /not in the runtime extract/);
  const joined = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })], undefined);
  const repairFan = joined.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(repairFan && repairFan.type === 'add-step');
  assert.deepEqual(repairFan.executionMode?.args, ['BoxAdapter.read_byId']);

  const accepted = await answer('BoxAdapter.read_byId', GOOD, RESERVE);
  assert.match(accepted, /accepted/);
  const written = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, 'l1adapters06-join-alpha-2'), 5);
  const file = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })];
  assert.equal(file, undefined, 'count is still missing, so the adapter is not written');
  const report = written.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(report, /BoxAdapter\.count/);
  assert.match(report, /Reserve/);
  assert.match(report, /reserve-test/);
  assert.match(report, /Repaired: BoxAdapter\.read_byId/);

  const refused = await answer('BoxAdapter.count', BAD.replaceAll('read_byId', 'count'), [TRACE]);
  assert.match(refused, /repair|signature/);
  await join.beforePromptStep!(join, ctx, phaseStep, step(12, run, 'l1adapters06-join-alpha-2'), 6);
  const refusedAgain = await answer('BoxAdapter.count', BAD.replaceAll('read_byId', 'count'), [TRACE]);
  assert.match(refusedAgain, /refused/);
  const blocked = await join.beforePromptStep!(join, ctx, phaseStep, step(13, run, 'l1adapters06-join-alpha-3'), 7);
  const blockedText = blocked.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(blockedText, /BoxAdapter\.count: declared error:/);
  const closed = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })];
  assert.match(closed?.content ?? '', /findOne/);
  assert.match(closed?.content ?? '', /BoxAdapter\.count was not generated/);

  const second = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 8);
  assert.match(second.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /adapter calls: 0/);
});

test('a finished adapter is not called again and its file is not rewritten', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const child = step(9, 'BoxAdapter.read_byId', 'fn');
  await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
  child.interaction = { payload: [{ answer: GOOD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
  await worker.afterPromptStep!(worker, ctx, parent, child, 3);
  await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  const key = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' });
  const first = files[key].content;
  const again = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 5);
  assert.equal(again.some(item => item.type === 'add-step'), false);
  assert.match(again.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /adapter calls: 0/);
  assert.equal(files[key].content, first);
  assert.equal(first, files[key].content);
  // d1_473 s4: every function accepted, the `.ts` removed: the join runs at once, with no model call, and writes the same file.
  delete files[key];
  const rejoined = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 6);
  assert.equal(rejoined.some(item => item.type === 'add-step'), false);
  assert.equal(files[key]?.content, first);
});

test('only, the call limit and the cost ceiling cut the fan-out', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const onlyRun = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, onlyFunction: 'BoxAdapter.read_byId' });
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, onlyRun, 'l1adapters06-alpha'), 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.deepEqual(fan.executionMode?.args, ['BoxAdapter.read_byId']);
  const dry = pendingText([await pendingModelWork(PROJECT, MODULE, { scope: MODULE, target: '', force: false, onlyFunction: 'BoxAdapter.count' })]).join('\n');
  assert.match(dry, /Adapter function calls: 1/);
  assert.match(dry, /BoxAdapter\.count/);
  assert.doesNotMatch(dry, /BoxAdapter\.read_byId/);

  install([{ function: 'read_byId' }]);
  // `calls: 1`: one call for the round. The first prompt goes; the repair would be the second and stops at the gate (the limit of the state).
  const limited = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, calls: 1 });
  const limitOpen = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, limited, 'l1adapters06-alpha'), 2);
  const limitFan = limitOpen.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(limitFan && limitFan.type === 'add-step');
  const parent = limitFan.step as mls.msg.AIAgentStep;
  parent.stepId = 3;
  const firstChild = step(20, 'BoxAdapter.read_byId', 'fn-0');
  const firstBefore = await worker.beforePromptStep!(worker, ctx, parent, firstChild, 10, 'BoxAdapter.read_byId');
  assert.equal(firstBefore.some(item => item.type === 'prompt_ready'), true);
  // The answer is not read yet: the function is in flight and is not asked again (the host may start the next wave before the answer).
  const waiting = await worker.beforePromptStep!(worker, ctx, parent, step(21, 'BoxAdapter.read_byId', 'fn-w'), 11, 'BoxAdapter.read_byId');
  assert.equal(waiting.some(item => item.type === 'prompt_ready'), false);
  assert.match(waiting.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /waiting for the answer of: BoxAdapter\.read_byId/);
  firstChild.interaction = { payload: [{ answer: BAD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
  await worker.afterPromptStep!(worker, ctx, parent, firstChild, 30);
  const blocked = await worker.beforePromptStep!(worker, ctx, parent, step(9, 'BoxAdapter.read_byId', 'fn'), 40, 'BoxAdapter.read_byId');
  assert.match(blocked.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /limit/);
  assert.equal(blocked.some(item => item.type === 'prompt_ready'), false);

  // The cap of the round (`calls: 0`) is the agent's own limit: it stops before any prompt and says why.
  install([{ function: 'read_byId' }]);
  const none = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, calls: 0 });
  const capped = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, none, 'l1adapters06-alpha'), 3);
  assert.equal(capped.some(item => item.type === 'add-step' || item.type === 'prompt_ready'), false);
  assert.match(capped.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /call cap reached: BoxAdapter\.read_byId needed a model call \(cap 0, round needs 1\)/);

  install([{ function: 'read_byId' }, { function: 'count' }]);
  const costRun = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, maxCost: 0.02 });
  const costOpen = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, costRun, 'l1adapters06-alpha'), 4);
  const costFan = costOpen.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(costFan && costFan.type === 'add-step');
  const costParent = costFan.step as mls.msg.AIAgentStep;
  costParent.stepId = 6;
  const first = step(9, 'BoxAdapter.read_byId', 'fn');
  await worker.beforePromptStep!(worker, ctx, costParent, first, 5, 'BoxAdapter.read_byId');
  first.interaction = { payload: [{ answer: GOOD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
  await worker.afterPromptStep!(worker, ctx, costParent, first, 6);
  const second = await worker.beforePromptStep!(worker, ctx, costParent, step(9, 'BoxAdapter.count', 'fn2'), 7, 'BoxAdapter.count');
  assert.match(second.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /cost/);
  assert.equal(second.some(item => item.type === 'prompt_ready'), false);
});

void test('d1_473 s3: the real host trace line (with totalTokens) is read, as a line and wrapped in JSON', () => {
  const line = "provider: openai model:gpt-6.1-terra alias:code user:'u@x' inputTokens:2810 outputTokens:48 totalTokens:2858 cost:$0.0037 llmTime: 00:00:02.762";
  const expected = { model: 'gpt-6.1-terra', fallback: false, inputTokens: 2810, outputTokens: 48, cost: 0.0037, seconds: 2.762 };
  assert.deepEqual(answeredTrace(['starting', line, 'finished']), expected);
  assert.deepEqual(answeredTrace([JSON.stringify({ title: 'Processing', ok: true, trace: ['starting', line] })]), expected);
  assert.equal(answeredTrace(['no provider line here']), null);
});

function installRuntime(): Record<string, FakeFile> {
  const files = install([{ function: 'read_byId' }]);
  add(files, PORTS, 'BoxPort', '.ts', [
    'export interface BoxRecord { id: string }',
    'export interface BoxPort {',
    '  read_byId(id: string): Promise<BoxRecord | null>;',
    '}',
    '',
  ].join('\n'));
  add(files, PERSIST, 'BoxTable', '.ts', emitTable(table() as unknown as L1TableDef, PROJECT).source);
  return files;
}

test('the adapter tree compiles a valid body and reports TS2352 for a bad cast', () => {
  const port = [
    'export interface VeiculoRecord { id: string }',
    'export interface VeiculoPort {',
    '  read_mdmRecord(id: string): Promise<VeiculoRecord | null>;',
    '}',
    '',
  ].join('\n');
  const valid = [
    "import type { VeiculoPort, VeiculoRecord } from '../../layer_2_application/ports/VeiculoPort.js';",
    "import type { MdmEntityReadResult } from '/_102034_/l1/mdm/layer_3_usecases/mdmFacade.js';",
    '',
    'export class VeiculoAdapter implements VeiculoPort {',
    '  async read_mdmRecord(id: string): Promise<VeiculoRecord | null> {',
    '    const found = await Promise.resolve(id);',
    '    return found ? { id: found } : null;',
    '  }',
    '}',
    '',
  ].join('\n');
  const clean = compileAdapterTree({
    moduleName: 'castcheck',
    adapterRel: 'layer_1_external/adapters/VeiculoAdapter.ts',
    source: valid,
    siblings: [{ rel: 'layer_2_application/ports/VeiculoPort.ts', text: port }],
  });
  assert.equal(clean, '', clean);
  const bad = valid.replace(
    '    return found ? { id: found } : null;',
    '    const value = { mdmId: found } as MdmEntityReadResult;\n    return value as VeiculoRecord;',
  );
  const failed = compileAdapterTree({
    moduleName: 'castcheck',
    adapterRel: 'layer_1_external/adapters/VeiculoAdapter.ts',
    source: bad,
    siblings: [{ rel: 'layer_2_application/ports/VeiculoPort.ts', text: port }],
  });
  assert.match(failed, /error TS2352/);
  assert.match(failed, /MdmEntityReadResult/);
  assert.doesNotMatch(failed, /\/var\/|\/tmp\/|l1-adapter-/);
});

test('a type error is returned to the function, and a second valid body is written', async () => {
  useRealAdapterCompiler();
  const files = installRuntime();
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  async function answer(body: string): Promise<string> {
    const child = step(9, 'BoxAdapter.read_byId', 'fn');
    await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
    child.interaction = { payload: [{ answer: body }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    const after = await worker.afterPromptStep!(worker, ctx, parent, child, 3);
    return after.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  }
  const key = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' });
  await answer(TYPE_BAD);
  const repaired = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  const repairText = repaired.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(repairText, /error TS2352/);
  assert.match(repairText, /Repair: BoxAdapter\.read_byId/);
  assert.match(files[key]?.content ?? '', /BoxAdapter\.read_byId was not generated/);
  assert.equal((files[key]?.content ?? '').includes('error TS'), false);
  const repairFan = repaired.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(repairFan && repairFan.type === 'add-step');
  assert.deepEqual(repairFan.executionMode?.args, ['BoxAdapter.read_byId']);
  await answer(GOOD);
  const written = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, 'l1adapters06-join-alpha-2'), 5);
  assert.equal(written.some(item => item.type === 'add-step'), false);
  assert.ok(files[key]?.content.includes('findOne'));
  const first = files[key].content;
  const again = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 6);
  assert.equal(again.some(item => item.type === 'add-step'), false);
  assert.match(again.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /adapter calls: 0/);
  assert.equal(files[key].content, first);
});

test('two type errors stay in repair and leave the adapter unwritten', async () => {
  useRealAdapterCompiler();
  const files = installRuntime();
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step');
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  async function answer(body: string): Promise<void> {
    const child = step(9, 'BoxAdapter.read_byId', 'fn');
    await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
    child.interaction = { payload: [{ answer: body }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    await worker.afterPromptStep!(worker, ctx, parent, child, 3);
  }
  await answer(TYPE_BAD);
  await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  await answer(TYPE_BAD);
  const blocked = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, 'l1adapters06-join-alpha-2'), 5);
  const text = blocked.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /error TS2352/);
  assert.match(text, /Repair: BoxAdapter\.read_byId/);
  assert.equal(blocked.some(item => item.type === 'add-step'), true);
  const stub = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })]?.content ?? '';
  assert.match(stub, /BoxAdapter\.read_byId was not generated/);
  assert.equal(stub.includes('error TS'), false);
});

test('a compile error outside a method stops the step and names the generator defect', async () => {
  useAdapterCompiler(async () => 'adapter.ts(1,1): error TS2307: Cannot find module \'./missing\'.');
  install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step');
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const child = step(9, 'BoxAdapter.read_byId', 'fn');
  await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
  child.interaction = { payload: [{ answer: GOOD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
  await worker.afterPromptStep!(worker, ctx, parent, child, 3);
  const stopped = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  const text = stopped.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /outside a method/);
  assert.match(text, /generator defect/);
  assert.match(text, /TS2307/);
  assert.equal(stopped.some(item => item.type === 'add-step'), false);
});

void test('d1_473 s3: the call input gives the exact signature, with the record name and not the placeholder Row', () => {
  const source = readFileSync(fileURLToPath(new URL('loop.ts', import.meta.url)), 'utf8');
  assert.match(source, /Signature \(the first line of the answer, exactly as given, then the body\): \$\{methodHead\(fn, row\)\}/u);
  assert.match(promptText(), /never `Row`/u);
});

void test('d1_473 s4c: attempts of another input do not count toward the two failures', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'listAll' }]);
  add(files, `${MODULE}/pipeline/agentMaterializeL1/adapters/Box/attempts`, 'listAll', '.json', JSON.stringify({ attempts: 1, problems: ['old input'], inputHash: 'another-input' }));
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const child = step(9, 'BoxAdapter.listAll', 'fn');
  const before = await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.listAll');
  assert.equal(before.some(item => item.type === 'prompt_ready'), true);
  child.interaction = { payload: [{ answer: BAD.replace('read_byId', 'listAll') }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
  const after = await worker.afterPromptStep!(worker, ctx, parent, child, 3);
  const text = after.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /\(1\)/u, 'the first failure of this input, not the second');
  assert.match(text, /repair/u);
});

test('d1_473 s4g: a translator compile error stops on the first join', async () => {
  useAdapterCompiler(async (source) => {
    const line = source.split('\n').findIndex(row => row.includes('fromMdm')) + 1;
    return `adapter.ts(${line},9): error TS2322: Type 'string | null' is not assignable to type 'string | undefined'.`;
  });
  const files = installWithTarget([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step');
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const child = step(9, 'BoxAdapter.read_byId', 'fn');
  await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
  child.interaction = { payload: [{ answer: GOOD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
  await worker.afterPromptStep!(worker, ctx, parent, child, 3);
  const stopped = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  const text = stopped.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /COMPILE_IN_TRANSLATOR/);
  assert.match(text, /fromMdm/);
  assert.match(text, /TS2322/);
  assert.equal(stopped.some(item => item.type === 'add-step'), false);
  const attemptKey = keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters/Box/attempts`, shortName: 'fromMdmVeiculo', extension: '.json' });
  assert.equal(files[attemptKey], undefined);
});

test('d1_473 s4g: two compile failures stay inside three waves and a refused cost is stored', async () => {
  useAdapterCompiler(async () => 'adapter.ts(12,3): error TS2322: Type \'number\' is not assignable to type \'string\'.');
  const files = install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step');
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  let waves = 1;
  async function answer(): Promise<void> {
    const child = step(9, 'BoxAdapter.read_byId', 'fn');
    const before = await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
    if (!before.some(item => item.type === 'prompt_ready')) return;
    child.interaction = { payload: [{ answer: TYPE_BAD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    await worker.afterPromptStep!(worker, ctx, parent, child, 3);
  }
  await answer();
  const first = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  const next = first.find(item => item.type === 'add-step' && (item as { step?: mls.msg.AIAgentStep }).step?.planning?.planId?.includes('-fns-'));
  if (next) waves += 1;
  const ceiling = await join.beforePromptStep!(join, ctx, phaseStep, step(12, run, 'l1adapters06-join-alpha-4'), 6);
  const ceilingText = ceiling.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(ceilingText, /Wave ceiling 4/);
  assert.match(ceilingText, /BoxAdapter\.read_byId/);
  assert.equal(ceiling.some(item => item.type === 'add-step'), false);
  await answer();
  const second = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, 'l1adapters06-join-alpha-2'), 5);
  assert.equal(second.some(item => item.type === 'add-step'), true);
  const text = second.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /Refused: BoxAdapter\.read_byId/);
  assert.ok(waves <= MAX_WAVES);
  const stub = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })]?.content ?? '';
  assert.match(stub, /BoxAdapter\.read_byId was not generated/);
  assert.equal(stub.includes('error TS'), false);
  const state = JSON.parse(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' })].content) as { calls: number; cost: number; limit: number };
  assert.equal(state.cost, 0.04);
  assert.ok(state.calls <= 1 * 3);
  assert.ok(state.calls <= state.limit);
});

test('d1_473 s4g: an unknown function does not call the gate', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
  const fan = opened.find(item => item.type === 'add-step');
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const before = files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' })].content;
  const child = step(9, 'BoxAdapter.fromMdm', 'fn');
  const skipped = await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.fromMdm');
  const text = skipped.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /not a function of this adapter/);
  assert.equal(skipped.some(item => item.type === 'prompt_ready'), false);
  assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' })].content, before);
});

function installWithTarget(fns: Array<{ function: string; writes?: string[] }>): Record<string, FakeFile> {
  const files = install(fns);
  const definition = adapter(fns);
  const data = definition.data as { mdmTargets?: unknown[] };
  data.mdmTargets = [{ entityId: 'Veiculo', roleTag: 'alpha.Veiculo', subtype: 'AssetVehicle', fieldMap: [{ from: 'identification.name', to: 'name', required: true, type: 'string' }], missingFromRuntime: [] }];
  add(files, ADAPTERS, 'BoxAdapter', '.defs.ts', render(definition, ADAPTERS));
  return files;
}

void test('d1_473 s4f: the call input names the translators of the class (fromMdm, toMdmDetails, toMdmPatch, fromMdm<Target>)', () => {
  const source = readFileSync(fileURLToPath(new URL('loop.ts', import.meta.url)), 'utf8');
  assert.match(source, /this\.fromMdm\$\{target\.entityId\}\(read: MdmEntityReadResult\)/u);
  assert.match(source, /this\.toMdmDetails\(input: \$\{row\}\)/u);
  assert.match(source, /translatorsText\(adapter, row, stage\)/u);
});

void test('d1_473 s4g: a paid answer with no usable method costs and counts as a failed attempt; the run cost is the sum of the paid trace lines', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'size' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const paid = "provider: openai model:gpt-6.1-terra alias:code user:'u@x' inputTokens:1000 outputTokens:5 totalTokens:1005 cost:$0.0123 llmTime: 00:00:01.000";
  let total = 0;
  for (let round = 0; round < 2; round += 1) {
    const child = step(9 + round, 'BoxAdapter.size', `fn${round}`);
    const before = await worker.beforePromptStep!(worker, ctx, parent, child, 2 + round, 'BoxAdapter.size');
    if (!before.some(item => item.type === 'prompt_ready')) break;
    // The model was paid but the tool payload has no method (an empty answer).
    child.interaction = { payload: [{}], trace: [paid], cost: 0.0123 } as mls.msg.AIAgentStep['interaction'];
    await worker.afterPromptStep!(worker, ctx, parent, child, 3 + round);
    total += 0.0123;
  }
  const stateText = Object.entries(files).find(([key]) => key.includes('adapters/run'))?.[1].content ?? '{}';
  const state = JSON.parse(stateText) as { cost: number; calls: number };
  assert.ok(Math.abs(state.cost - total) < 1e-9, `run cost ${state.cost} vs paid ${total}`);
  const note = Object.entries(files).find(([key]) => key.includes('attempts/size'))?.[1].content ?? '';
  assert.match(note, /one async method|no usable method/u, note);
  assert.match(note, /"attempts": 2/u, 'the second paid failure takes the function out');
});

test('d1_473 s4i: a stale prompt hash is kept, a missing body is new, and a changed param redoes only that function', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const folder = `${MODULE}/pipeline/agentMaterializeL1/adapters/Box`;
  const countBody = 'async count(id: string): Promise<BoxRecord | null> {\n  return this.repo.findOne({ where: { id } });\n}';
  add(files, folder, 'read_byId', '.json', JSON.stringify({ body: GOOD, inputHash: 'stale-prompt-and-extract', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
  const phase = createPhase();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const missing = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
  const missingText = missing.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(missingText, /adapter calls: 1/);
  assert.match(missingText, /BoxAdapter\.count new: no accepted body/);
  assert.match(missingText, /BoxAdapter\.read_byId kept: no def record/);
  const stamped = JSON.parse(files[keyOf({ project: PROJECT, level: 1, folder, shortName: 'read_byId', extension: '.json' })].content) as { body: string; defHash?: string };
  assert.equal(stamped.body, GOOD);
  assert.equal(typeof stamped.defHash, 'string');
  const state = JSON.parse(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' })].content) as { functions?: { arg: string; reason: string }[] };
  assert.ok(state.functions?.some(row => row.arg === 'BoxAdapter.read_byId' && row.reason === 'kept: no def record'));

  add(files, folder, 'count', '.json', JSON.stringify({ body: countBody, inputHash: 'stale-prompt-and-extract', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
  delete files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })];
  const kept = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 2);
  assert.match(kept.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /adapter calls: 0/);
  assert.match(kept.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /BoxAdapter\.count kept: no def record/);
  const stampedRun = JSON.parse(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' })].content) as { functions?: { arg: string; reason: string }[] };
  assert.ok(stampedRun.functions?.some(row => row.arg === 'BoxAdapter.read_byId' && row.reason === 'kept: no def record'));

  const defsKey = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.defs.ts' });
  const tsKey = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' });
  delete files[tsKey];
  const changed = adapter([{ function: 'read_byId' }, { function: 'count' }]);
  const data = changed.data as { functions: { function: string; params: { type: string }[] }[] };
  const countFn = data.functions.find(item => item.function === 'count');
  if (!countFn) throw new Error('count missing');
  countFn.params[0].type = 'number';
  files[defsKey].content = render(changed, ADAPTERS);
  const again = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 3);
  const againText = again.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  const fan = again.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.deepEqual(fan.executionMode?.args, ['BoxAdapter.count']);
  assert.match(againText, /BoxAdapter\.count redo: def changed \(params\)/);
  assert.match(againText, /BoxAdapter\.read_byId kept/);
});

test('d1_473 s4j: a .ts on disk with a changed def is attention, not a silent kept', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const folder = `${MODULE}/pipeline/agentMaterializeL1/adapters/Box`;
  const readSlice = { body: GOOD, inputHash: 'older', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 };
  add(files, folder, 'read_byId', '.json', JSON.stringify(readSlice));
  add(files, folder, 'count', '.json', JSON.stringify({ ...readSlice, body: 'async count(id: string): Promise<BoxRecord | null> { return null; }' }));
  add(files, ADAPTERS, 'BoxAdapter', '.ts', 'export class BoxAdapter {}\n');
  const phase = createPhase();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
  const defsKey = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.defs.ts' });
  const changed = adapter([{ function: 'read_byId' }, { function: 'count' }]);
  const data = changed.data as { functions: { function: string; params: { type: string }[] }[] };
  const countFn = data.functions.find(item => item.function === 'count');
  if (!countFn) throw new Error('count missing');
  countFn.params[0].type = 'number';
  files[defsKey].content = render(changed, ADAPTERS);
  const again = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(5, run, 'l1adapters06-alpha'), 2);
  const text = again.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /BoxAdapter\.count kept: file exists \(def changed: params\)/);
  assert.match(text, /ATTENTION: BoxAdapter\.count kept: file exists \(def changed: params\)/);
  assert.equal(again.some(item => item.type === 'update-status' && item.status === 'completed'), true);
  assert.equal(again.some(item => item.type === 'add-step'), false);
});

test('d1_473 s4i: a changed mdm target role redoes only read_mdmRecord', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'read_mdmRecord' }]);
  const definition = adapter([{ function: 'read_byId' }, { function: 'read_mdmRecord' }]);
  const data = definition.data as { functions: { function: string; capability: string }[]; mdmTargets?: unknown[] };
  const read = data.functions.find(item => item.function === 'read_mdmRecord');
  if (!read) throw new Error('read_mdmRecord missing');
  read.capability = 'read.mdmRecord';
  data.mdmTargets = [{ entityId: 'Veiculo', roleTag: 'alpha.Veiculo', subtype: 'AssetVehicle', fieldMap: [], missingFromRuntime: [] }];
  add(files, ADAPTERS, 'BoxAdapter', '.defs.ts', render(definition, ADAPTERS));
  const folder = `${MODULE}/pipeline/agentMaterializeL1/adapters/Box`;
  const readBody = 'async read_mdmRecord(id: string): Promise<BoxRecord | null> {\n  const rows = await this.ctx.mdm.collection.getMany({ mdmIds: [id] });\n  const found = rows[0] ?? null;\n  if (!found || !this.hasRoleVeiculo(found)) return null;\n  return this.fromMdmVeiculo(found);\n}';
  add(files, folder, 'read_byId', '.json', JSON.stringify({ body: GOOD, inputHash: 'stale', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
  add(files, folder, 'read_mdmRecord', '.json', JSON.stringify({ body: readBody, inputHash: 'stale', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
  const phase = createPhase();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const first = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
  assert.match(first.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /adapter calls: 0/);
  const moved = adapter([{ function: 'read_byId' }, { function: 'read_mdmRecord' }]);
  const movedData = moved.data as { functions: { function: string; capability: string }[]; mdmTargets?: { roleTag: string }[] };
  const movedRead = movedData.functions.find(item => item.function === 'read_mdmRecord');
  if (!movedRead) throw new Error('read_mdmRecord missing');
  movedRead.capability = 'read.mdmRecord';
  movedData.mdmTargets = [{ entityId: 'Veiculo', roleTag: 'alpha.Veiculo.other', subtype: 'AssetVehicle', fieldMap: [], missingFromRuntime: [] }];
  files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.defs.ts' })].content = render(moved, ADAPTERS);
  delete files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })];
  const second = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 2);
  const fan = second.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.deepEqual(fan.executionMode?.args, ['BoxAdapter.read_mdmRecord']);
  assert.match(second.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /BoxAdapter\.read_mdmRecord redo: def changed \(mdmTargets\)/);
});

test('d1_473 s4l: a kept body that fails the current check is redo: check, with no call and no write', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const folder = `${MODULE}/pipeline/agentMaterializeL1/adapters/Box`;
  const body = 'async read_byId(id: string): Promise<BoxRecord | null> {\n  throw new AppError(\'PLATFORM_NO_TAG_LOOKUP\', \'gap\', 400);\n}';
  const original = JSON.stringify({ body, inputHash: 'stale', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 });
  await writeText({ project: PROJECT, level: 1, folder, shortName: 'read_byId', extension: '.json' }, original);
  const phase = createPhase();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
  const text = opened.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /BoxAdapter\.read_byId redo: check \(AppError PLATFORM_NO_TAG_LOOKUP is a platform gap and throws 501, not 400\)/);
  const saved = files[keyOf({ project: PROJECT, level: 1, folder, shortName: 'read_byId', extension: '.json' })].content;
  assert.equal(saved, original);
  const state = JSON.parse(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' })].content) as { calls?: number };
  assert.equal(state.calls ?? 0, 0);
});

void test('d1_473 s5a: the adapter test file is named with the double extension, never a dot in the short name (the real stor refuses it)', () => {
  const source = readFileSync(fileURLToPath(new URL('loop.ts', import.meta.url)), 'utf8');
  assert.match(source, /shortName: `\$\{adapter\.data\.entityId\}Adapter`, extension: '\.test\.ts'/u);
  assert.match(source, /shortName: `\$\{adapter\.data\.entityId\}AdapterMdmRecord`, extension: '\.test\.ts'/u);
  assert.equal(/shortName: `[^`]*\.test`/u.test(source), false);
});

test('d1_475 s3: a join that runs before the answers waits, in the first wave and in the repair wave, and asks nothing again', async () => {
  useAdapterCompiler(async () => '');
  install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const text = (items: mls.msg.AgentIntent[]): string => items.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  const child = step(9, 'BoxAdapter.read_byId', 'fn-1');
  const sent = await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
  assert.equal(sent.some(item => item.type === 'prompt_ready'), true);
  // The host runs the join of the first wave before the answer is read: no repair wave, no compile, the round stays open.
  const early = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 3);
  assert.equal(early.some(item => item.type === 'add-step'), false);
  assert.match(text(early), /waiting for the answer of: BoxAdapter\.read_byId/);
  // The answer is read (refused): the join schedules the repair of that function once.
  child.interaction = { payload: [{ answer: BAD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
  await worker.afterPromptStep!(worker, ctx, parent, child, 4);
  const wave = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, 'l1adapters06-join-alpha-1'), 5);
  const repair = wave.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.deepEqual((repair as { executionMode?: { args?: string[] } }).executionMode?.args, ['BoxAdapter.read_byId']);
  // The repair prompt is sent; the join of that wave runs before its answer: it waits instead of opening a third wave.
  const again = step(12, 'BoxAdapter.read_byId', 'fn-2');
  assert.equal((await worker.beforePromptStep!(worker, ctx, parent, again, 6, 'BoxAdapter.read_byId')).some(item => item.type === 'prompt_ready'), true);
  const waiting = await join.beforePromptStep!(join, ctx, phaseStep, step(13, run, 'l1adapters06-join-alpha-2'), 7);
  assert.equal(waiting.some(item => item.type === 'add-step'), false);
  assert.match(text(waiting), /waiting for the answer of: BoxAdapter\.read_byId/);
  // A run that starts now does not reset the function nor ask it again.
  const second = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 8);
  assert.equal(second.some(item => item.type === 'add-step' || item.type === 'prompt_ready'), false);
  assert.match(text(second), /waiting for the answer of: BoxAdapter\.read_byId/);
});

const PIPE = `${MODULE}/pipeline/agentMaterializeL1/adapters`;

async function runPhase(phase: ReturnType<typeof createPhase>, ctx: mls.msg.ExecutionContext, extra: Record<string, unknown> = {}): Promise<mls.msg.AgentIntent[]> {
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, ...extra });
  return phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'l1adapters06-alpha'), 1);
}

const textOf = (items: mls.msg.AgentIntent[]): string => items.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');

/** One answer of the function: the child prompts (or says why not) and the answer is read. */
async function ask(worker: ReturnType<typeof createFn>, ctx: mls.msg.ExecutionContext, parent: mls.msg.AIAgentStep, body: string | null, stepId: number): Promise<'prompted' | string> {
  const child = step(stepId, 'BoxAdapter.read_byId', `fn-${stepId}`);
  const before = await worker.beforePromptStep!(worker, ctx, parent, child, stepId, 'BoxAdapter.read_byId');
  if (!before.some(item => item.type === 'prompt_ready')) return textOf(before);
  if (body !== null) {
    child.interaction = { payload: [{ answer: body }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    await worker.afterPromptStep!(worker, ctx, parent, child, stepId + 100);
  }
  return 'prompted';
}

test('d1_475 s3b: a function accepted on the second answer and asked again starts from zero, with the right to a repair', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const fan = (await runPhase(phase, ctx)).find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  assert.equal(await ask(worker, ctx, parent, BAD, 20), 'prompted');
  assert.equal(await ask(worker, ctx, parent, GOOD, 21), 'prompted');
  // Redo (the accepted body is gone, as after `redo: check` or a def change that leaves the input alone): the history of this input is not the round's.
  delete files[keyOf({ project: PROJECT, level: 1, folder: `${PIPE}/Box`, shortName: 'read_byId', extension: '.json' })];
  const again = (await runPhase(phase, ctx)).find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(again && again.type === 'add-step', 'the function is asked again');
  const parent2 = again.step as mls.msg.AIAgentStep;
  parent2.stepId = 9;
  assert.equal(await ask(worker, ctx, parent2, BAD, 30), 'prompted');
  assert.equal(await ask(worker, ctx, parent2, GOOD, 31), 'prompted', 'a repair is allowed');
});

test('d1_475 s3b: a function that failed twice with the same input is not asked again, unless force opens it', async () => {
  useAdapterCompiler(async () => '');
  install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const fan = (await runPhase(phase, ctx)).find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  assert.equal(await ask(worker, ctx, parent, BAD, 20), 'prompted');
  assert.equal(await ask(worker, ctx, parent, BAD, 21), 'prompted');
  const next = (await runPhase(phase, ctx)).find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  if (next && next.type === 'add-step') {
    const parent2 = next.step as mls.msg.AIAgentStep;
    parent2.stepId = 9;
    assert.match(await ask(worker, ctx, parent2, null, 30), /exhausted/);
  }
  const forced = (await runPhase(phase, ctx, { force: true })).find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(forced && forced.type === 'add-step');
  const parent3 = forced.step as mls.msg.AIAgentStep;
  parent3.stepId = 10;
  assert.equal(await ask(worker, ctx, parent3, null, 40), 'prompted');
});

test('d1_475 s3b: lost frees a function whose answer was lost, only explicitly, and force does not', async () => {
  useAdapterCompiler(async () => '');
  install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const fan = (await runPhase(phase, ctx)).find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  // The prompt left and its answer never arrives.
  assert.equal(await ask(worker, ctx, parent, null, 20), 'prompted');
  const stuck = await runPhase(phase, ctx, { force: true });
  assert.equal(stuck.some(item => item.type === 'add-step' || item.type === 'prompt_ready'), false);
  assert.match(textOf(stuck), /waiting for the answer of: BoxAdapter\.read_byId/);
  assert.match(textOf(await runPhase(phase, ctx, { lost: 'BoxAdapter.nothing' })), /is not a function of this adapter/);
  const freed = (await runPhase(phase, ctx, { lost: 'BoxAdapter.read_byId' })).find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode) as { executionMode?: { args?: string[] }; step: mls.msg.AIAgentStep } | undefined;
  assert.deepEqual(freed?.executionMode?.args, ['BoxAdapter.read_byId']);
  const parent2 = freed!.step;
  parent2.stepId = 9;
  assert.equal(await ask(worker, ctx, parent2, GOOD, 30), 'prompted', 'the repair after a lost answer is asked');
  // No call in flight now: lost refuses.
  assert.match(textOf(await runPhase(phase, ctx, { lost: 'BoxAdapter.read_byId' })), /no call in flight/);
});

const attemptsKey = (): string => keyOf({ project: PROJECT, level: 1, folder: `${PIPE}/Box/attempts`, shortName: 'read_byId', extension: '.json' });
const callsKey = (): string => keyOf({ project: PROJECT, level: 1, folder: `${PIPE}/Box/calls`, shortName: 'read_byId', extension: '.json' });
const acceptedKey = (): string => keyOf({ project: PROJECT, level: 1, folder: `${PIPE}/Box`, shortName: 'read_byId', extension: '.json' });
const fanOf = (items: mls.msg.AgentIntent[]) => items.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode) as { step: mls.msg.AIAgentStep } | undefined;

test('d1_475 s3b: an accepted function asked again also starts with its compile attempts at zero', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const parent = fanOf(await runPhase(phase, ctx))!.step;
  parent.stepId = 8;
  assert.equal(await ask(worker, ctx, parent, GOOD, 20), 'prompted');
  const note = JSON.parse(files[attemptsKey()].content) as { compileAttempts?: number };
  note.compileAttempts = 1;
  files[attemptsKey()].content = JSON.stringify(note);
  delete files[acceptedKey()];
  assert.ok(fanOf(await runPhase(phase, ctx)), 'the function is asked again');
  assert.equal((JSON.parse(files[attemptsKey()].content) as { compileAttempts?: number }).compileAttempts, 0);
});

test('d1_475 s3b: a round that stops at the call cap writes no count', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const parent = fanOf(await runPhase(phase, ctx))!.step;
  parent.stepId = 8;
  assert.equal(await ask(worker, ctx, parent, GOOD, 20), 'prompted');
  delete files[acceptedKey()];
  const before = [files[attemptsKey()].content, files[callsKey()].content];
  const stopped = await runPhase(phase, ctx, { calls: 0 });
  assert.match(textOf(stopped), /call cap reached/);
  assert.deepEqual([files[attemptsKey()].content, files[callsKey()].content], before, 'nothing was rewritten');
  assert.ok(fanOf(await runPhase(phase, ctx)), 'without the cap the function is asked, and the round starts from zero');
  assert.equal((JSON.parse(files[attemptsKey()].content) as { attempts: number }).attempts, 0);
});

test('d1_475 s3b: a function in repair recorded before calls.json existed is seen in flight after its next prompt', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const ctx = context();
  const parent = fanOf(await runPhase(phase, ctx))!.step;
  parent.stepId = 8;
  assert.equal(await ask(worker, ctx, parent, BAD, 20), 'prompted');
  delete files[callsKey()];
  const parent2 = fanOf(await runPhase(phase, ctx))!.step;
  parent2.stepId = 9;
  assert.equal(await ask(worker, ctx, parent2, null, 30), 'prompted');
  assert.equal((JSON.parse(files[callsKey()].content) as { calls: number }).calls, 2, 'counted from the answers read');
  const waiting = await runPhase(phase, ctx);
  assert.equal(fanOf(waiting), undefined);
  assert.match(textOf(waiting), /waiting for the answer of: BoxAdapter\.read_byId/);
});

function runState(files: Record<string, FakeFile>): { joinWaited?: number } {
  return JSON.parse(files[keyOf({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' })].content) as { joinWaited?: number };
}

function joinPlans(items: mls.msg.AgentIntent[]): string[] {
  return items.filter(item => item.type === 'add-step').map(item => (item as { step?: mls.msg.AIAgentStep }).step?.planning?.planId ?? '');
}

/** Repair args the join opens after both answers were refused. */
async function adapterRepair(order: 'late' | 'normal'): Promise<string[]> {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'list' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const opened = await runPhase(phase, ctx);
  const fan = fanOf(opened);
  assert.ok(fan);
  const parent = fan.step;
  parent.stepId = 8;
  const names = ['BoxAdapter.read_byId', 'BoxAdapter.list'];
  const children = names.map((name, index) => step(20 + index, name, `fn-${index}`));
  for (const [index, child] of children.entries()) {
    const sent = await worker.beforePromptStep!(worker, ctx, parent, child, index, names[index]);
    assert.equal(sent.some(item => item.type === 'prompt_ready'), true, textOf(sent));
  }
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const read = async (child: mls.msg.AIAgentStep, hook: number): Promise<mls.msg.AgentIntent[]> => {
    child.interaction = { payload: [], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    return worker.afterPromptStep!(worker, ctx, parent, child, hook);
  };
  if (order === 'late') {
    const early = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 3);
    assert.equal(early.some(item => item.type === 'add-step'), false);
    assert.equal(runState(files).joinWaited, 1);
    const first = await read(children[0]!, 4);
    assert.equal(first.some(item => item.type === 'add-step'), false);
    assert.equal(runState(files).joinWaited, 1);
    const second = await read(children[1]!, 5);
    assert.deepEqual(joinPlans(second), ['l1adapters06-join-alpha-1-again']);
    assert.equal(runState(files).joinWaited, undefined);
    const again = second.find(item => item.type === 'add-step');
    assert.ok(again && again.type === 'add-step');
    const closed = await join.beforePromptStep!(join, ctx, phaseStep, again.step, 6);
    const repair = closed.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    return (repair as { executionMode?: { args?: string[] } }).executionMode?.args ?? [];
  }
  const beforeJoin = (await read(children[0]!, 4)).length + (await read(children[1]!, 5)).length;
  assert.equal(beforeJoin, 2);
  assert.equal(runState(files).joinWaited, undefined);
  const closed = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, 'l1adapters06-join-alpha-1'), 6);
  assert.equal(joinPlans(closed).length, 2);
  const repair = closed.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  return (repair as { executionMode?: { args?: string[] } }).executionMode?.args ?? [];
}

test('d1_477 s7e: refresh that names only units keeps every adapter and does not refuse', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  add(files, ADAPTERS, 'BoxAdapter', '.ts', 'export class BoxAdapter {}\n');
  const phase = createPhase();
  const ctx = context();
  const unitsOnly = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, onlyUnits: ['Crate'] });
  const kept = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(8, unitsOnly, 'l1adapters06-alpha'), 1);
  const text = kept.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.equal(kept.find(item => item.type === 'update-status')?.status, 'completed');
  assert.equal(kept.some(item => item.type === 'add-step'), false);
  assert.doesNotMatch(text, /name the adapters to redo with only/u);
  assert.match(text, /adapter calls: 0/u);
  const bare = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true });
  const plain = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(9, bare, 'l1adapters06-alpha'), 2);
  const plainText = plain.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.equal(plain.find(item => item.type === 'update-status')?.status, 'completed');
  assert.match(plainText, /adapter calls: 0/u);
  assert.doesNotMatch(plainText, /name the adapters to redo with only/u);
  assert.equal(plain.some(item => item.type === 'add-step'), false);
  useRealAdapterCompiler();
});

test('d1_477 s4b r1: refresh only names adapters; a matching defHash still redoes them', async () => {
  const parsed = parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"alpha","refresh":true,"only":"BoxAdapter,ShelfAdapter"}', PROJECT);
  assert.equal(parsed.kind, 'run');
  if (parsed.kind === 'run') assert.deepEqual(parsed.onlyAdapters, ['BoxAdapter', 'ShelfAdapter']);
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const shelf = adapter([{ function: 'read_byId' }]);
  shelf.artifactId = 'ShelfAdapter';
  const shelfData = shelf.data as { entityId: string; binding: { artifactId: string } };
  shelfData.entityId = 'Shelf';
  shelfData.binding.artifactId = 'ShelfTable';
  const shelfTable = table();
  shelfTable.artifactId = 'ShelfTable';
  const shelfTableData = shelfTable.data as { entityId: string; tableName: string };
  shelfTableData.entityId = 'Shelf';
  shelfTableData.tableName = 'shelf';
  add(files, ADAPTERS, 'ShelfAdapter', '.defs.ts', render(shelf, ADAPTERS));
  add(files, PERSIST, 'ShelfTable', '.defs.ts', render(shelfTable, PERSIST));
  const folder = `${MODULE}/pipeline/agentMaterializeL1/adapters/Box`;
  const shelfFolder = `${MODULE}/pipeline/agentMaterializeL1/adapters/Shelf`;
  const countBody = 'async count(id: string): Promise<BoxRecord | null> {\n  return null;\n}';
  const shelfBody = 'async read_byId(id: string): Promise<ShelfRecord | null> {\n  return null;\n}';
  add(files, folder, 'read_byId', '.json', JSON.stringify({ body: GOOD, inputHash: 'older', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
  add(files, folder, 'count', '.json', JSON.stringify({ body: countBody, inputHash: 'older', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
  add(files, shelfFolder, 'read_byId', '.json', JSON.stringify({ body: shelfBody, inputHash: 'older', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
  add(files, ADAPTERS, 'BoxAdapter', '.ts', 'export class BoxAdapter {}\n');
  add(files, ADAPTERS, 'ShelfAdapter', '.ts', 'export class ShelfAdapter {}\n');
  add(files, PORTS, 'BoxPort', '.defs.ts', `export const boxPort = ${JSON.stringify({ data: { record: { fields: [{ name: 'id', type: 'string', required: true }] } } })} as const;\n`);
  const testKey = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.test.ts' });
  add(files, ADAPTERS, 'BoxAdapter', '.test.ts', 'OLD\n');
  const phase = createPhase();
  const join = createJoin();
  const ctx = context();
  const plain = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(3, plain, 'l1adapters06-alpha'), 1);
  const defsKey = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.defs.ts' });
  const changed = adapter([{ function: 'read_byId' }, { function: 'count' }]);
  const data = changed.data as { functions: { function: string; capability: string }[] };
  const countFn = data.functions.find(item => item.function === 'count');
  if (!countFn) throw new Error('count missing');
  countFn.capability = 'count';
  files[defsKey].content = render(changed, ADAPTERS);
  const attention = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, plain, 'l1adapters06-alpha'), 1);
  const attentionText = attention.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(attentionText, /ATTENTION: BoxAdapter\.count kept: file exists \(def changed: capability\)/);
  assert.equal(attention.some(item => item.type === 'add-step'), false);
  const missing = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, onlyAdapters: ['NoAdapter'] });
  const unknown = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(6, missing, 'l1adapters06-alpha'), 3);
  assert.match(unknown.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /NoAdapter/);
  const countKey = keyOf({ project: PROJECT, level: 1, folder, shortName: 'count', extension: '.json' });
  const readKey = keyOf({ project: PROJECT, level: 1, folder, shortName: 'read_byId', extension: '.json' });
  const beforeDry = { count: files[countKey].content, read: files[readKey].content, test: files[testKey].content, shelf: files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'ShelfAdapter', extension: '.ts' })].content };
  const dryRun = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, dry: true, onlyAdapters: ['BoxAdapter'] });
  const dry = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(7, dryRun, 'l1adapters06-alpha'), 4);
  const dryText = dry.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(dryText, /adapter calls: 2/);
  assert.match(dryText, /adapter calls max: 4/);
  assert.match(dryText, /BoxAdapter\.count would redo: named in only/);
  assert.match(dryText, /BoxAdapter\.read_byId would redo: named in only/);
  assert.match(dryText, /ShelfAdapter\.read_byId kept/);
  assert.match(dryText, /BoxAdapter\.test\.ts: would redo: the def moved/);
  assert.equal(dry.some(item => item.type === 'add-step'), false);
  assert.equal(files[countKey].content, beforeDry.count);
  assert.equal(files[readKey].content, beforeDry.read);
  assert.equal(files[testKey].content, beforeDry.test);
  assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'ShelfAdapter', extension: '.ts' })].content, beforeDry.shelf);
  const loaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, onlyAdapters: ['BoxAdapter'] });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const loadedAdapter = units.find(unit => unit.unitId === 'BoxAdapter')?.definition as L1AdapterDef | undefined;
  const loadedTable = units.find(unit => unit.definition.artifactType === 'l1Table' && unit.unitId === 'BoxTable')?.definition as L1TableDef | undefined;
  const fn = loadedAdapter?.data.functions.find(item => item.function === 'count');
  if (!loadedAdapter || !loadedTable || !fn) throw new Error('loaded adapter missing');
  const slice = defSlice(fn as AdapterFunction, loadedAdapter, loadedTable);
  await writeText(
    { project: PROJECT, level: 1, folder, shortName: 'count', extension: '.json' },
    `${JSON.stringify({ body: countBody, inputHash: 'older', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1, defHash: defHash(slice), defSlice: slice }, null, 2)}\n`,
  );
  const refreshRun = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, onlyAdapters: ['BoxAdapter'] });
  const refreshed = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(8, refreshRun, 'l1adapters06-alpha'), 5);
  const fan = refreshed.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.deepEqual([...(fan.executionMode?.args ?? [])].sort(), ['BoxAdapter.count', 'BoxAdapter.read_byId']);
  const closed = await join.beforePromptStep!(join, ctx, step(8, refreshRun, 'l1adapters06-alpha'), step(9, refreshRun, 'l1adapters06-join-alpha-1'), 6);
  assert.equal(closed.some(item => item.type === 'update-status' && item.status === 'completed'), true);
  const ts = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })].content;
  assert.match(ts, /async count/);
  assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'ShelfAdapter', extension: '.ts' })].content, 'export class ShelfAdapter {}\n');
  assert.notEqual(files[testKey].content, 'OLD\n');
  assert.match(files[testKey].content, /Box\.count/);
  await writeText({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.test.ts' }, 'OLD\n');
  const boxTs = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })].content;
  const bare = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true });
  const moved = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(12, bare, 'l1adapters06-alpha'), 7);
  const movedText = moved.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.equal(moved.find(item => item.type === 'update-status')?.status, 'completed');
  assert.match(movedText, /adapter calls: 0/);
  assert.doesNotMatch(movedText, /name the adapters to redo with only/);
  assert.equal(moved.some(item => item.type === 'add-step'), false);
  assert.notEqual(files[testKey].content, 'OLD\n');
  assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })].content, boxTs);
});

test('d1_479 s7f: refresh only rewrites the named mdm adapter test and the named mdm record test', async () => {
  const files = install([{ function: 'read_byId' }]);
  const port = (entity: string): string => `export const ${entity.toLowerCase()}Port = ${JSON.stringify({ data: { record: { fields: [{ name: 'id', type: 'string', required: true }] } } })} as const;\n`;
  const crate = adapter([{ function: 'locate_byRole' }]);
  crate.artifactId = 'CrateAdapter';
  const crateData = crate.data as { entityId: string; family: string; binding: { kind: string }; roleTag: string };
  crateData.entityId = 'Crate';
  crateData.family = 'mdm';
  crateData.binding = { kind: 'mdm' };
  crateData.roleTag = 'alpha.Crate';
  const bin = adapter([{ function: 'read_mdmRecord' }]);
  bin.artifactId = 'BinAdapter';
  const binData = bin.data as {
    entityId: string; binding: { artifactId: string };
    functions: { capability: string; function: string }[];
    mdmTargets: { entityId: string; roleTag: string; subtype: string; fieldMap: []; missingFromRuntime: [] }[];
  };
  binData.entityId = 'Bin';
  binData.binding.artifactId = 'BinTable';
  binData.functions[0]!.capability = 'read.mdmRecord';
  binData.mdmTargets = [{ entityId: 'Crate', roleTag: 'alpha.Crate', subtype: 'Asset', fieldMap: [], missingFromRuntime: [] }];
  const binTable = table();
  binTable.artifactId = 'BinTable';
  const binTableData = binTable.data as { entityId: string; tableName: string };
  binTableData.entityId = 'Bin';
  binTableData.tableName = 'bin';
  const shelf = adapter([{ function: 'read_byId' }]);
  shelf.artifactId = 'ShelfAdapter';
  const shelfData = shelf.data as { entityId: string; binding: { artifactId: string } };
  shelfData.entityId = 'Shelf';
  shelfData.binding.artifactId = 'ShelfTable';
  const shelfTable = table();
  shelfTable.artifactId = 'ShelfTable';
  const shelfTableData = shelfTable.data as { entityId: string; tableName: string };
  shelfTableData.entityId = 'Shelf';
  shelfTableData.tableName = 'shelf';
  add(files, ADAPTERS, 'CrateAdapter', '.defs.ts', render(crate, ADAPTERS));
  add(files, ADAPTERS, 'BinAdapter', '.defs.ts', render(bin, ADAPTERS));
  add(files, ADAPTERS, 'ShelfAdapter', '.defs.ts', render(shelf, ADAPTERS));
  add(files, PERSIST, 'BinTable', '.defs.ts', render(binTable, PERSIST));
  add(files, PERSIST, 'ShelfTable', '.defs.ts', render(shelfTable, PERSIST));
  add(files, PORTS, 'CratePort', '.defs.ts', port('Crate'));
  add(files, PORTS, 'BinPort', '.defs.ts', port('Bin'));
  add(files, ADAPTERS, 'CrateAdapter', '.ts', 'export class CrateAdapter {}\n');
  add(files, ADAPTERS, 'BinAdapter', '.ts', 'export class BinAdapter {}\n');
  const crateTest = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'CrateAdapter', extension: '.test.ts' });
  const binTest = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BinAdapter', extension: '.test.ts' });
  const binRecord = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BinAdapterMdmRecord', extension: '.test.ts' });
  add(files, ADAPTERS, 'CrateAdapter', '.test.ts', 'old locate_byTag\n');
  add(files, ADAPTERS, 'BinAdapter', '.test.ts', 'old bin test\n');
  add(files, ADAPTERS, 'BinAdapterMdmRecord', '.test.ts', 'old record\n');
  const loaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const shelfUnit = units.find(unit => unit.unitId === 'ShelfAdapter');
  const shelfAdapter = shelfUnit?.definition as L1AdapterDef | undefined;
  const shelfTableDef = units.find(unit => unit.definition.artifactType === 'l1Table' && unit.unitId === 'ShelfTable')?.definition as L1TableDef | undefined;
  const shelfFn = shelfAdapter?.data.functions[0];
  if (!shelfAdapter || !shelfTableDef || !shelfFn) throw new Error('shelf missing');
  const slice = defSlice(shelfFn as AdapterFunction, shelfAdapter, shelfTableDef);
  await writeText(
    { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters/Shelf`, shortName: 'read_byId', extension: '.json' },
    `${JSON.stringify({ body: BAD, inputHash: 'older', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1, defHash: defHash(slice), defSlice: slice }, null, 2)}\n`,
  );
  const stateInfo = { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/adapters`, shortName: 'run', extension: '.json' };
  const putState = async (refreshRedo: string[], active: boolean): Promise<void> => {
    await writeText(stateInfo, `${JSON.stringify({
      generatedBy: 'agentMaterializeL1', moduleName: MODULE, taskId: '', active, limit: 0, calls: 0, cost: 0, maxCost: 0, stoppedBy: '', wave: 0, functions: [], refreshRedo,
    }, null, 2)}\n`);
  };
  await putState(['CrateAdapter.locate_byRole'], true);
  const repair = await planJoin(PROJECT, MODULE, units);
  assert.ok(repair.repair.includes('ShelfAdapter.read_byId'));
  assert.match(files[crateTest].content, /locate_byRole/);
  assert.doesNotMatch(files[crateTest].content, /locate_byTag/);
  assert.equal(files[binRecord].content, 'old record\n');
  assert.equal(files[binTest].content, 'old bin test\n');
  const crateAdapter = units.find(unit => unit.unitId === 'CrateAdapter')?.definition as L1AdapterDef;
  const same = emitMdmAdapterTest({ adapter: crateAdapter, fields: [{ name: 'id', type: 'string', required: true }], project: PROJECT }).source;
  files[crateTest].content = same;
  let crateWrites = 0;
  const stor = (globalThis as { mls: typeof mls }).mls.stor;
  const previous = stor.localStor.setContent.bind(stor.localStor);
  stor.localStor.setContent = async (file, value) => {
    if (file.shortName === 'CrateAdapter' && file.extension === '.test.ts') crateWrites += 1;
    return previous(file, value);
  };
  await putState(['CrateAdapter.locate_byRole'], false);
  await planJoin(PROJECT, MODULE, units);
  assert.equal(crateWrites, 0);
  assert.equal(files[crateTest].content, same);
  await putState([], false);
  const crateKept = files[crateTest].content;
  await planJoin(PROJECT, MODULE, units);
  assert.equal(files[crateTest].content, crateKept);
  assert.equal(files[binRecord].content, 'old record\n');
  const beforeDry = files[binRecord].content;
  const dry = await adapterTestDryLines(PROJECT, MODULE, units, ['BinAdapter.read_mdmRecord']);
  assert.ok(dry.some(line => line === 'BinAdapterMdmRecord.test.ts: would redo: named in only'));
  assert.ok(dry.some(line => line === 'CrateAdapter.test.ts: kept'));
  assert.equal(files[binRecord].content, beforeDry);
  assert.equal(files[crateTest].content, crateKept);
  await putState(['BinAdapter.read_mdmRecord'], false);
  await planJoin(PROJECT, MODULE, units);
  assert.match(files[binRecord].content, /read_mdmRecord/);
  assert.equal(files[crateTest].content, crateKept);
  assert.equal(files[binTest].content === 'old bin test\n', false);
});

test('d1_479 s8c: refresh without only rewrites adapter tests that moved and calls no model', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const port = (entity: string): string => `export const ${entity.toLowerCase()}Port = ${JSON.stringify({ data: { record: { fields: [{ name: 'id', type: 'string', required: true }] } } })} as const;\n`;
  const crate = adapter([{ function: 'locate_byRole' }]);
  crate.artifactId = 'CrateAdapter';
  const crateData = crate.data as { entityId: string; family: string; binding: { kind: string }; roleTag: string };
  crateData.entityId = 'Crate';
  crateData.family = 'mdm';
  crateData.binding = { kind: 'mdm' };
  crateData.roleTag = 'alpha.Crate';
  const bin = adapter([{ function: 'read_mdmRecord' }]);
  bin.artifactId = 'BinAdapter';
  const binData = bin.data as {
    entityId: string; binding: { artifactId: string };
    functions: { capability: string; function: string }[];
    mdmTargets: { entityId: string; roleTag: string; subtype: string; fieldMap: []; missingFromRuntime: [] }[];
  };
  binData.entityId = 'Bin';
  binData.binding.artifactId = 'BinTable';
  binData.functions[0]!.capability = 'read.mdmRecord';
  binData.mdmTargets = [{ entityId: 'Crate', roleTag: 'alpha.Crate', subtype: 'Asset', fieldMap: [], missingFromRuntime: [] }];
  const binTable = table();
  binTable.artifactId = 'BinTable';
  const binTableData = binTable.data as { entityId: string; tableName: string };
  binTableData.entityId = 'Bin';
  binTableData.tableName = 'bin';
  const shelf = adapter([{ function: 'read_byId' }]);
  shelf.artifactId = 'ShelfAdapter';
  const shelfData = shelf.data as { entityId: string; binding: { artifactId: string } };
  shelfData.entityId = 'Shelf';
  shelfData.binding.artifactId = 'ShelfTable';
  const shelfTable = table();
  shelfTable.artifactId = 'ShelfTable';
  const shelfTableData = shelfTable.data as { entityId: string; tableName: string };
  shelfTableData.entityId = 'Shelf';
  shelfTableData.tableName = 'shelf';
  add(files, ADAPTERS, 'CrateAdapter', '.defs.ts', render(crate, ADAPTERS));
  add(files, ADAPTERS, 'BinAdapter', '.defs.ts', render(bin, ADAPTERS));
  add(files, ADAPTERS, 'ShelfAdapter', '.defs.ts', render(shelf, ADAPTERS));
  add(files, PERSIST, 'BinTable', '.defs.ts', render(binTable, PERSIST));
  add(files, PERSIST, 'ShelfTable', '.defs.ts', render(shelfTable, PERSIST));
  add(files, PORTS, 'CratePort', '.defs.ts', port('Crate'));
  add(files, PORTS, 'BinPort', '.defs.ts', port('Bin'));
  add(files, PORTS, 'ShelfPort', '.defs.ts', port('Shelf'));
  const ts = (name: string): string => `export class ${name} {}\n`;
  add(files, ADAPTERS, 'BoxAdapter', '.ts', ts('BoxAdapter'));
  add(files, ADAPTERS, 'CrateAdapter', '.ts', ts('CrateAdapter'));
  add(files, ADAPTERS, 'BinAdapter', '.ts', ts('BinAdapter'));
  add(files, ADAPTERS, 'ShelfAdapter', '.ts', ts('ShelfAdapter'));
  const crateTest = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'CrateAdapter', extension: '.test.ts' });
  const binTest = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BinAdapter', extension: '.test.ts' });
  const binRecord = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BinAdapterMdmRecord', extension: '.test.ts' });
  const shelfTest = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'ShelfAdapter', extension: '.test.ts' });
  await writeText({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'CrateAdapter', extension: '.test.ts' }, 'old crate\n');
  await writeText({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BinAdapter', extension: '.test.ts' }, 'old bin\n');
  await writeText({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BinAdapterMdmRecord', extension: '.test.ts' }, 'old record\n');
  await writeText({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'ShelfAdapter', extension: '.test.ts' }, 'old shelf\n');
  const tsKey = (name: string): string => keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: name, extension: '.ts' });
  const beforeTs = { crate: files[tsKey('CrateAdapter')].content, bin: files[tsKey('BinAdapter')].content, shelf: files[tsKey('ShelfAdapter')].content };
  const phase = createPhase();
  const ctx = context();
  const unknown = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, onlyAdapters: ['NoAdapter'] });
  const refused = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(2, unknown, 'l1adapters06-alpha'), 1);
  assert.match(refused.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n'), /NoAdapter/);
  const dryRun = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, dry: true });
  const beforeDry = { crate: files[crateTest].content, bin: files[binTest].content, record: files[binRecord].content, shelf: files[shelfTest].content };
  const dry = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(3, dryRun, 'l1adapters06-alpha'), 2);
  const dryText = dry.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(dryText, /adapter calls: 0/);
  assert.match(dryText, /CrateAdapter\.test\.ts: would redo: the test moved/);
  assert.match(dryText, /BinAdapter\.test\.ts: would redo: the test moved/);
  assert.match(dryText, /BinAdapterMdmRecord\.test\.ts: would redo: the test moved/);
  assert.match(dryText, /ShelfAdapter\.test\.ts: would redo: the test moved/);
  assert.equal(dry.some(item => item.type === 'add-step'), false);
  assert.equal(files[crateTest].content, beforeDry.crate);
  assert.equal(files[binTest].content, beforeDry.bin);
  assert.equal(files[binRecord].content, beforeDry.record);
  assert.equal(files[shelfTest].content, beforeDry.shelf);
  const refresh = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true });
  const rewritten = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, refresh, 'l1adapters06-alpha'), 3);
  const rewrittenText = rewritten.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.equal(rewritten.find(item => item.type === 'update-status')?.status, 'completed');
  assert.match(rewrittenText, /adapter calls: 0/);
  assert.equal(rewritten.some(item => item.type === 'add-step'), false);
  assert.match(files[crateTest].content, /locate_byRole/);
  assert.notEqual(files[binTest].content, 'old bin\n');
  assert.match(files[binRecord].content, /read_mdmRecord/);
  assert.notEqual(files[shelfTest].content, 'old shelf\n');
  assert.equal(files[tsKey('CrateAdapter')].content, beforeTs.crate);
  assert.equal(files[tsKey('BinAdapter')].content, beforeTs.bin);
  assert.equal(files[tsKey('ShelfAdapter')].content, beforeTs.shelf);
  const same = {
    crate: files[crateTest].content,
    bin: files[binTest].content,
    record: files[binRecord].content,
    shelf: files[shelfTest].content,
  };
  let testWrites = 0;
  const stor = (globalThis as { mls: typeof mls }).mls.stor;
  const previous = stor.localStor.setContent.bind(stor.localStor);
  stor.localStor.setContent = async (file, value) => {
    if (file.extension === '.test.ts') testWrites += 1;
    return previous(file, value);
  };
  await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(5, refresh, 'l1adapters06-alpha'), 4);
  assert.equal(testWrites, 0);
  assert.equal(files[crateTest].content, same.crate);
  assert.equal(files[binTest].content, same.bin);
  assert.equal(files[binRecord].content, same.record);
  assert.equal(files[shelfTest].content, same.shelf);
  stor.localStor.setContent = previous;
  await writeText({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'ShelfAdapter', extension: '.test.ts' }, 'old shelf\n');
  const only = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, refresh: true, onlyAdapters: ['ShelfAdapter'] });
  const named = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(6, only, 'l1adapters06-alpha'), 5);
  const namedText = named.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(namedText, /adapter calls: 1/);
  const fan = named.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.deepEqual(fan.executionMode?.args, ['ShelfAdapter.read_byId']);
  const join = createJoin();
  const closed = await join.beforePromptStep!(join, ctx, step(6, only, 'l1adapters06-alpha'), step(7, only, 'l1adapters06-join-alpha-1'), 6);
  assert.equal(closed.some(item => item.type === 'update-status' && item.status === 'completed'), true);
  assert.notEqual(files[shelfTest].content, 'old shelf\n');
  assert.equal(files[crateTest].content, same.crate);
  useRealAdapterCompiler();
});

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

test('d1_497 s7b: a lost call is asked, the same body counts once, and the fleet functions go to repair', async () => {
  const files = install([{ function: 'read_byId' }]);
  const loaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const adapter = units.find(unit => unit.unitId === 'BoxAdapter')?.definition as L1AdapterDef | undefined;
  const fn = adapter?.data.functions[0];
  if (!adapter || !fn) throw new Error('box missing');
  const hash = hashOf(fn, 'tdm');
  const pipe = `${MODULE}/pipeline/agentMaterializeL1/adapters`;
  const run = { generatedBy: 'agentMaterializeL1', moduleName: MODULE, taskId: 'task-1', active: true, limit: 4, calls: 0, cost: 0, maxCost: 1, stoppedBy: '', wave: 1 };
  add(files, pipe, 'run', '.json', JSON.stringify(run));
  add(files, `${pipe}/Box/attempts`, 'read_byId', '.json', JSON.stringify({ attempts: 1, problems: ['tsc'], inputHash: hash, compileAttempts: 0 }));
  add(files, `${pipe}/Box/calls`, 'read_byId', '.json', JSON.stringify({ calls: 2, inputHash: hash }));
  assert.equal(await askFunction(PROJECT, MODULE, units, 'BoxAdapter.read_byId'), 'ask');
  const counts = await functionCounts(PROJECT, MODULE, units, 'BoxAdapter.read_byId');
  assert.equal(counts?.status, 'repair');
  assert.equal(counts?.calls, counts?.attempts);
  add(files, `${pipe}/Box/calls`, 'read_byId', '.json', JSON.stringify({ calls: 2, inputHash: hash, taskId: 'task-1' }));
  assert.equal(await askFunction(PROJECT, MODULE, units, 'BoxAdapter.read_byId'), 'waiting');

  useAdapterCompiler(async (source) => {
    const line = source.split('\n').findIndex(row => row.includes('async read_byId')) + 1;
    return `BoxAdapter.ts(${line},1): error TS2322: nope`;
  });
  // The suite shares one `mls.stor`. Another test can replace it while this join runs, so the writes miss this map. Run again until they land here.
  let joinedHash = '';
  for (let round = 0; round < 4; round += 1) {
    const joinedFiles = install([{ function: 'read_byId' }]);
    const joinedLoaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
    const joinedUnits = layerUnits(joinedLoaded.selected, 'l1adapters');
    const folder = `${MODULE}/pipeline/agentMaterializeL1/adapters`;
    add(joinedFiles, `${folder}/Box`, 'read_byId', '.json', JSON.stringify({ body: GOOD, inputHash: 'stale', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
    add(joinedFiles, folder, 'run', '.json', JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, taskId: 'task-1', active: true, limit: 4, calls: 0, cost: 0, maxCost: 1, stoppedBy: '', wave: 1 }));
    const attemptKey = keyOf({ project: PROJECT, level: 1, folder: `${folder}/Box/attempts`, shortName: 'read_byId', extension: '.json' });
    const acceptedKey = keyOf({ project: PROJECT, level: 1, folder: `${folder}/Box`, shortName: 'read_byId', extension: '.json' });
    const stor = (): { files?: Record<string, FakeFile> } => ((globalThis as { mls?: { stor?: { files?: Record<string, FakeFile> } } }).mls?.stor ?? {});
    await planJoin(PROJECT, MODULE, joinedUnits);
    if (stor().files !== joinedFiles) continue;
    const note = (): { compileAttempts: number; joinedHash?: string } => JSON.parse(joinedFiles[attemptKey].content) as { compileAttempts: number; joinedHash?: string };
    assert.equal(note().compileAttempts, 1);
    joinedHash = note().joinedHash ?? '';
    assert.equal(typeof note().joinedHash, 'string');
    await planJoin(PROJECT, MODULE, joinedUnits);
    if (stor().files !== joinedFiles) continue;
    assert.equal(note().compileAttempts, 1);
    assert.equal(note().joinedHash, joinedHash);
    if (!joinedFiles[acceptedKey]) add(joinedFiles, `${folder}/Box`, 'read_byId', '.json', JSON.stringify({ body: GOOD, inputHash: 'stale', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 }));
    const saved = JSON.parse(joinedFiles[acceptedKey].content) as { body: string };
    saved.body = `${GOOD}\n// again`;
    joinedFiles[acceptedKey].content = JSON.stringify(saved);
    await planJoin(PROJECT, MODULE, joinedUnits);
    if (stor().files !== joinedFiles) continue;
    assert.equal(note().compileAttempts, 2);
    joinedHash = note().joinedHash ?? joinedHash;
    break;
  }
  assert.notEqual(joinedHash, '');
  useRealAdapterCompiler();

  const LOST = new Set(['MotoristaAdapter.read_byId', 'MotoristaAdapter.edit_moduleNamespace', 'VeiculoAdapter.edit_moduleNamespace']);
  const fleet = 102047;
  const moduleName = 'manutencaoFrota';
  const fixture = fileURLToPath(new URL('../../emitters/fixtures/d1497s4', import.meta.url));
  const recorded = fileURLToPath(new URL('./fixtures/d1497s7b', import.meta.url));
  const fleetFiles: Record<string, FakeFile> = {};
  const put = (info: M12FileInfo, content: string): void => {
    const stored: FakeFile = { ...info, status: 'changed', content, getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
    fleetFiles[keyOf({ ...info, project: fleet })] = stored;
  };
  (globalThis as { mls: unknown }).mls = {
    actualProject: fleet,
    stor: {
      files: fleetFiles,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo) => {
        const existing = fleetFiles[keyOf(info)];
        if (existing) return existing;
        const stored: FakeFile = { ...info, status: 'new', content: '', getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
        fleetFiles[keyOf(info)] = stored;
        return stored;
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  for (const full of walkFiles(fixture)) {
    const rel = path.relative(fixture, full).split(path.sep).join('/');
    if (!/^l[124]\//u.test(rel)) continue;
    const info = infoOfRef(`_${fleet}_/${rel}`, fleet);
    if (!info) throw new Error(rel);
    put(info, readFileSync(full, 'utf8'));
  }
  for (const full of walkFiles(recorded)) {
    if (!full.endsWith('.json')) continue;
    const rel = path.relative(recorded, full).split(path.sep).join('/');
    const fileName = path.posix.basename(rel);
    const dot = fileName.indexOf('.');
    const shortName = fileName.slice(0, dot);
    const extension = fileName.slice(dot);
    const parent = path.posix.dirname(rel);
    const folder = `${moduleName}/pipeline/agentMaterializeL1/adapters${parent === '.' ? '' : `/${parent}`}`;
    put({ project: fleet, level: 1, folder, shortName, extension }, readFileSync(full, 'utf8'));
  }
  const sources = path.join(recorded, 'sources');
  for (const full of walkFiles(sources)) {
    const rel = path.relative(sources, full).split(path.sep).join('/');
    const fileName = path.posix.basename(rel);
    const dot = fileName.indexOf('.');
    put({
      project: fleet, level: 1, folder: `${moduleName}/${path.posix.dirname(rel)}`,
      shortName: fileName.slice(0, dot), extension: fileName.slice(dot),
    }, readFileSync(full, 'utf8'));
  }
  const fleetLoaded = await loadModuleUnits(fleet, moduleName, Object.values(fleetFiles));
  assert.equal(fleetLoaded.problems.length, 0, JSON.stringify(fleetLoaded.problems));
  for (const unit of fleetLoaded.units) {
    const adapter = unit.definition.artifactType === 'l1Adapter' ? unit.definition as unknown as L1AdapterDef : null;
    if (!adapter || (adapter.data.family !== 'tdm' && adapter.data.family !== 'mdm')) continue;
    for (const fn of adapter.data.functions) {
      const arg = `${adapter.artifactId}.${fn.function}`;
      if (!LOST.has(arg)) continue;
      const hash = hashOf(fn, adapter.data.family);
      const callsKey = keyOf({ project: fleet, level: 1, folder: `${moduleName}/pipeline/agentMaterializeL1/adapters/${adapter.data.entityId}/calls`, shortName: fn.function, extension: '.json' });
      const attemptKey = keyOf({ project: fleet, level: 1, folder: `${moduleName}/pipeline/agentMaterializeL1/adapters/${adapter.data.entityId}/attempts`, shortName: fn.function, extension: '.json' });
      const calls = JSON.parse(fleetFiles[callsKey].content) as { calls: number; taskId?: string; inputHash?: string };
      const attempt = JSON.parse(fleetFiles[attemptKey].content) as { attempts: number; compileAttempts: number; inputHash?: string };
      assert.equal(calls.calls, 2, arg);
      assert.equal(calls.taskId, undefined, arg);
      assert.equal(attempt.attempts, 1, arg);
      assert.equal(attempt.compileAttempts, 3, arg);
      calls.inputHash = hash;
      attempt.inputHash = hash;
      fleetFiles[callsKey].content = JSON.stringify(calls);
      fleetFiles[attemptKey].content = JSON.stringify(attempt);
    }
  }
  const work = await functionWork(fleet, moduleName, fleetLoaded.units);
  for (const arg of LOST) {
    assert.equal((await functionCounts(fleet, moduleName, fleetLoaded.units, arg))?.status, 'repair', arg);
    assert.equal(await askFunction(fleet, moduleName, fleetLoaded.units, arg), 'ask', arg);
  }
  const kept = work.filter(item => !LOST.has(item.arg));
  assert.ok(kept.length > 0);
  const notKept = kept.filter(item => !item.reason.startsWith('kept'));
  const derivedRedo = ['MotoristaAdapter.locate_users redo: check (derived field loginEmail must be at details.manutencaoFrota.loginEmail of the returned record, not at the top)'];
  assert.deepEqual(notKept.map(item => `${item.arg} ${item.reason}`), derivedRedo);

  const attemptOf = (entity: string, name: string): { compileAttempts: number; joinedHash?: string } => {
    const key = keyOf({ project: fleet, level: 1, folder: `${moduleName}/pipeline/agentMaterializeL1/adapters/${entity}/attempts`, shortName: name, extension: '.json' });
    return JSON.parse(fleetFiles[key].content) as { compileAttempts: number; joinedHash?: string };
  };
  const plan = await planJoin(fleet, moduleName, fleetLoaded.units);
  // The two Motorista reads put loginEmail at the top. The check refuses them, so the join has no body and they are missing. The edit never reaches tsc. Veiculo's lost call still repairs.
  const refused = ['MotoristaAdapter.read_byId', 'MotoristaAdapter.locate_users'];
  for (const arg of refused) {
    assert.equal(plan.missing.includes(arg), true, arg);
    assert.equal(plan.repair.includes(arg), false, arg);
    assert.equal(plan.report.includes(`notGenerated: ${arg}`), false, arg);
  }
  assert.equal(plan.repair.includes('VeiculoAdapter.edit_moduleNamespace'), true);
  assert.equal(plan.missing.includes('VeiculoAdapter.edit_moduleNamespace'), false);
  assert.equal(plan.repair.includes('MotoristaAdapter.edit_moduleNamespace'), false);
  assert.equal(plan.missing.includes('MotoristaAdapter.edit_moduleNamespace'), false);
  for (const [entity, name] of [['Motorista', 'read_byId'], ['Motorista', 'edit_moduleNamespace']] as const) {
    assert.equal(attemptOf(entity, name).compileAttempts, 3, `${entity}.${name}`);
  }
  const veiculo = attemptOf('Veiculo', 'edit_moduleNamespace');
  assert.equal(veiculo.compileAttempts, 3);
  assert.equal(typeof veiculo.joinedHash, 'string');
  assert.notEqual(veiculo.joinedHash, '');
  await planJoin(fleet, moduleName, fleetLoaded.units);
  for (const [entity, name] of [['Motorista', 'read_byId'], ['Motorista', 'edit_moduleNamespace']] as const) {
    assert.equal(attemptOf(entity, name).compileAttempts, 3, `${entity}.${name}`);
  }
  assert.equal(attemptOf('Veiculo', 'edit_moduleNamespace').joinedHash, veiculo.joinedHash);
  const after = await functionWork(fleet, moduleName, fleetLoaded.units);
  const stillKept = after.filter(item => !LOST.has(item.arg) && !item.reason.startsWith('kept'));
  assert.deepEqual(stillKept.map(item => `${item.arg} ${item.reason}`), derivedRedo);
});

test('d1_494 s4: two accepted methods join into one class that compiles, and the next round calls nothing', async () => {
  useRealAdapterCompiler();
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  add(files, PORTS, 'BoxPort', '.ts', [
    'export interface BoxRecord { id: string }',
    'export interface BoxPort {',
    '  read_byId(id: string): Promise<BoxRecord | null>;',
    '  count(id: string): Promise<BoxRecord | null>;',
    '}',
    '',
  ].join('\n'));
  add(files, PERSIST, 'BoxTable', '.ts', emitTable(table() as unknown as L1TableDef, PROJECT).source);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step');
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  async function answer(arg: string, body: string): Promise<void> {
    const child = step(9, arg, `fn-${arg}`);
    await worker.beforePromptStep!(worker, ctx, parent, child, 2, arg);
    child.interaction = { payload: [{ answer: body }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    await worker.afterPromptStep!(worker, ctx, parent, child, 3);
  }
  await answer('BoxAdapter.read_byId', GOOD);
  await answer('BoxAdapter.count', GOOD.replaceAll('read_byId', 'count'));
  const written = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, 'l1adapters06-join-alpha-1'), 4);
  assert.equal(written.some(item => item.type === 'add-step'), false);
  const key = keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' });
  const source = files[key]?.content ?? '';
  assert.match(source, /export class BoxAdapter/);
  assert.match(source, /async read_byId/);
  assert.match(source, /async count/);
  const again = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 5);
  const text = again.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /adapter calls: 0/);
  assert.equal(again.some(item => item.type === 'add-step'), false);
  assert.equal(files[key].content, source);
});

test('d1_494 s4: two tsc refusals make the third call use reasoning, and the fourth is notGenerated', async () => {
  useAdapterCompiler(async () => 'adapter.ts(12,3): error TS2322: Type \'number\' is not assignable to type \'string\'.');
  install([{ function: 'read_byId' }]);
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  const ctx = context();
  const run = JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const phaseStep = step(4, run, 'l1adapters06-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step');
  assert.ok(fan && fan.type === 'add-step');
  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const aliases: string[] = [];
  async function answer(wave: number): Promise<string> {
    const child = step(9, 'BoxAdapter.read_byId', 'fn');
    const before = await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'BoxAdapter.read_byId');
    const ready = before.find(item => item.type === 'prompt_ready') as { systemPrompt?: string } | undefined;
    assert.ok(ready, `call ${wave} sent a prompt`);
    aliases.push(ready.systemPrompt ?? '');
    child.interaction = { payload: [{ answer: TYPE_BAD }], trace: [TRACE], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    await worker.afterPromptStep!(worker, ctx, parent, child, 3);
    const joined = await join.beforePromptStep!(join, ctx, phaseStep, step(10 + wave, run, `l1adapters06-join-alpha-${wave}`), 4);
    return joined.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  }
  const first = await answer(1);
  assert.match(aliases[0] ?? '', /<!-- modelType: code -->/);
  assert.match(first, /Repair: BoxAdapter\.read_byId/);
  const second = await answer(2);
  assert.match(aliases[1] ?? '', /<!-- modelType: code -->/);
  assert.match(second, /Repair: BoxAdapter\.read_byId/);
  const third = await answer(3);
  assert.match(aliases[2] ?? '', /<!-- modelType: reasoning -->/);
  assert.match(third, /Repair: BoxAdapter\.read_byId/);
  const fourth = await answer(4);
  assert.match(aliases[3] ?? '', /<!-- modelType: reasoning -->/);
  assert.match(fourth, /notGenerated: BoxAdapter\.read_byId/);
  assert.match(fourth, /TS2322/);
  assert.equal(fourth.includes('Repair: BoxAdapter.read_byId'), false);
  const again = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 8);
  const text = again.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');
  assert.match(text, /adapter calls: 0/);
  assert.equal(again.some(item => item.type === 'add-step'), false);
});

test('d1_497 s8a: a blocked function is written as a declared error and the assembly compiles', async () => {
  useAdapterCompiler(async (source) => {
    if (!source.includes('as number')) return '';
    const line = source.split('\n').findIndex(row => row.includes('as number')) + 1;
    return `BoxAdapter.ts(${line},3): error TS2352: Conversion of type '{ id: string; }' to type 'number' may be a mistake.`;
  });
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  add(files, PORTS, 'BoxPort', '.ts', [
    'export interface BoxRecord { id: string }',
    'export interface BoxPort {',
    '  read_byId(id: string): Promise<BoxRecord | null>;',
    '  count(id: string): Promise<BoxRecord | null>;',
    '}',
    '',
  ].join('\n'));
  add(files, PERSIST, 'BoxTable', '.ts', emitTable(table() as unknown as L1TableDef, PROJECT).source);
  add(files, `${MODULE}/layer_3_domain`, 'errors', '.defs.ts', [
    'export const definition = {',
    '  "data": { "errors": [{ "code": "NOT_FOUND" }] }',
    '} as const;',
    '',
  ].join('\n'));
  const loaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const adapterDef = units.find(unit => unit.unitId === 'BoxAdapter')?.definition as L1AdapterDef | undefined;
  const readFn = adapterDef?.data.functions.find(fn => fn.function === 'read_byId');
  if (!adapterDef || !readFn) throw new Error('box missing');
  const hash = hashOf(readFn, 'tdm');
  const pipe = `${MODULE}/pipeline/agentMaterializeL1/adapters`;
  const saved = (body: string) => JSON.stringify({ body, inputHash: hash, attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 });
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'read_byId', extension: '.json' }, `${saved(TYPE_BAD)}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'count', extension: '.json' }, `${saved(GOOD.replaceAll('read_byId', 'count'))}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box/attempts`, shortName: 'read_byId', extension: '.json' }, `${JSON.stringify({ attempts: 1, problems: ['tsc'], inputHash: hash, compileAttempts: 3, joinedHash: '' })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'run', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, taskId: 'task-1', active: true, limit: 4, calls: 0, cost: 0, maxCost: 1, stoppedBy: '', wave: 1 })}\n`);
  const plan = await planJoin(PROJECT, MODULE, units);
  assert.match(plan.report, /notGenerated: BoxAdapter\.read_byId/);
  assert.match(plan.report, /TS2352/);
  assert.equal(plan.repair.includes('BoxAdapter.read_byId'), false);
  const source = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })]?.content ?? '';
  assert.match(source, /export class BoxAdapter/);
  assert.match(source, /async count\(id: string\)/);
  assert.match(source, /return this\.repo\.findOne\(\{ where: \{ id \} \}\)/);
  assert.match(source, /throw new AppError\("NOT_FOUND", "BoxAdapter\.read_byId was not generated", STATUS\.unavailable\)/);
  assert.equal(source.includes('error TS'), false);
  assert.equal(source.includes('as number'), false);
  const dir = mkdtempSync(path.join(tmpdir(), 'd1497-s8a-'));
  const write = (rel: string, text: string) => {
    const full = path.join(dir, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, text);
  };
  write('layer_2_application/ports/BoxPort.ts', files[keyOf({ project: PROJECT, level: 1, folder: PORTS, shortName: 'BoxPort', extension: '.ts' })].content);
  write('layer_1_external/persistence/BoxTable.ts', files[keyOf({ project: PROJECT, level: 1, folder: PERSIST, shortName: 'BoxTable', extension: '.ts' })].content);
  write('layer_1_external/adapters/BoxAdapter.ts', source);
  write('layer_1_external/assembly.ts', `import { BoxAdapter } from '/_${PROJECT}_/l1/${MODULE}/layer_1_external/adapters/BoxAdapter.js';\nexport const adapters = { box: BoxAdapter };\n`);
  assert.equal(typecheckStrict(dir), '');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const body = js.split('\n').filter(line => !line.startsWith('import ') && !line.startsWith('const STATUS')).join('\n').replace('export class', 'class');
  const factory = new Function('AppError', 'STATUS', 'tableDefinition', `${body}\nreturn BoxAdapter;`) as (error: typeof AppError, status: { unavailable: number }, table: unknown) => new (repo: unknown, ctx: unknown) => { read_byId(id: string): Promise<unknown> };
  const Adapter = factory(AppError, { unavailable: 501 }, {});
  await assert.rejects(() => new Adapter({}, {}).read_byId('a'), (error: unknown) => error instanceof AppError && error.code === 'NOT_FOUND' && error.message === 'BoxAdapter.read_byId was not generated' && error.statusCode === 501);
  rmSync(dir, { recursive: true, force: true });
  useRealAdapterCompiler();
});

test('d1_512 g5b: a refused function keeps its previous method and an accepted one is written', async () => {
  useAdapterCompiler(async () => '');
  const moduleName = 'gapkeep';
  const files = install([{ function: 'read_byId' }, { function: 'count' }], moduleName);
  const adapters = `${moduleName}/layer_1_external/adapters`;
  const loaded = await loadRun({ project: PROJECT, module: moduleName, scope: moduleName, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const box = units.find(unit => unit.unitId === 'BoxAdapter');
  const def = box?.definition as L1AdapterDef | undefined;
  const countFn = def?.data.functions.find(fn => fn.function === 'count');
  if (!box || !def || !countFn) throw new Error('box missing');
  const hash = hashOf(countFn, 'tdm');
  const pipe = `${moduleName}/pipeline/agentMaterializeL1/adapters`;
  const previous = 'async count(id: string): Promise<BoxRecord | null> {\n  return this.repo.findOne({ where: { id: `kept-${id}` } });\n}';
  add(files, adapters, 'BoxAdapter', '.ts', `export class BoxAdapter {\n  ${previous}\n}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'read_byId', extension: '.json' }, `${JSON.stringify({ body: GOOD, inputHash: 'h', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box/attempts`, shortName: 'count', extension: '.json' }, `${JSON.stringify({ attempts: 2, problems: ['leaf missing'], inputHash: hash, compileAttempts: 0 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'calls', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, calls: [{ arg: 'BoxAdapter.count', model: 'm', fallback: false, inputTokens: 1, outputTokens: 1, cost: 0, seconds: 1, attempts: 2, outcome: 'refused', problems: ['leaf missing'] }] })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'run', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName, taskId: 'task-1', active: true, limit: 8, calls: 2, cost: 0, maxCost: 1, stoppedBy: '', wave: 1, refreshRedo: ['BoxAdapter.read_byId', 'BoxAdapter.count'] })}\n`);
  const plan = await planJoin(PROJECT, moduleName, units);
  const source = files[keyOf({ project: PROJECT, level: 1, folder: adapters, shortName: 'BoxAdapter', extension: '.ts' })]?.content ?? '';
  assert.match(source, /return this\.repo\.findOne\(\{ where: \{ id \} \}\)/);
  assert.match(source, /kept-\$\{id\}/);
  assert.match(plan.report, /BoxAdapter\.count: kept the previous version: leaf missing/);
  assert.equal(plan.repair.includes('BoxAdapter.count'), false);
  useRealAdapterCompiler();
});

test('d1_512 g5b: a refused function with no previous method is a declared error', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const loaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const box = units.find(unit => unit.unitId === 'BoxAdapter');
  const def = box?.definition as L1AdapterDef | undefined;
  const countFn = def?.data.functions.find(fn => fn.function === 'count');
  if (!def || !countFn) throw new Error('box missing');
  const hash = hashOf(countFn, 'tdm');
  const pipe = `${MODULE}/pipeline/agentMaterializeL1/adapters`;
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'read_byId', extension: '.json' }, `${JSON.stringify({ body: GOOD, inputHash: 'h', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box/attempts`, shortName: 'count', extension: '.json' }, `${JSON.stringify({ attempts: 2, problems: ['leaf missing'], inputHash: hash, compileAttempts: 0 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'calls', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, calls: [{ arg: 'BoxAdapter.count', model: 'm', fallback: false, inputTokens: 1, outputTokens: 1, cost: 0, seconds: 1, attempts: 2, outcome: 'refused', problems: ['leaf missing'] }] })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'run', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, taskId: 'task-1', active: true, limit: 8, calls: 2, cost: 0, maxCost: 1, stoppedBy: '', wave: 1 })}\n`);
  const plan = await planJoin(PROJECT, MODULE, units);
  const source = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })]?.content ?? '';
  assert.match(source, /findOne/);
  assert.match(source, /BoxAdapter\.count was not generated/);
  assert.match(plan.report, /BoxAdapter\.count: declared error: leaf missing/);
  useRealAdapterCompiler();
});

async function refusedCountRound(moduleName: string): Promise<{ files: Record<string, FakeFile>; units: ReturnType<typeof layerUnits>; pipe: string; hash: string }> {
  const files = install([{ function: 'read_byId' }, { function: 'count' }], moduleName);
  const loaded = await loadRun({ project: PROJECT, module: moduleName, scope: moduleName, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const def = units.find(unit => unit.unitId === 'BoxAdapter')?.definition as L1AdapterDef | undefined;
  const countFn = def?.data.functions.find(fn => fn.function === 'count');
  if (!def || !countFn) throw new Error('box missing');
  const hash = hashOf(countFn, 'tdm');
  const pipe = `${moduleName}/pipeline/agentMaterializeL1/adapters`;
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'read_byId', extension: '.json' }, `${JSON.stringify({ body: GOOD, inputHash: 'h', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box/attempts`, shortName: 'count', extension: '.json' }, `${JSON.stringify({ attempts: 2, problems: ['leaf missing'], inputHash: hash, compileAttempts: 0 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'calls', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName, calls: [{ arg: 'BoxAdapter.count', model: 'm', fallback: false, inputTokens: 1, outputTokens: 1, cost: 0, seconds: 1, attempts: 2, outcome: 'refused', problems: ['leaf missing'] }] })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'run', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName, taskId: 'task-1', active: true, limit: 8, calls: 2, cost: 0, maxCost: 1, stoppedBy: '', wave: 1 })}\n`);
  return { files, units, pipe, hash };
}

test('d1_515 m0 b: a declared gap survives the join and the next round, which does not call the function and rewrites calls.json', async () => {
  useAdapterCompiler(async () => '');
  const moduleName = 'gaplast';
  const { files, units, pipe, hash } = await refusedCountRound(moduleName);
  const attemptKey = keyOf({ project: PROJECT, level: 1, folder: `${pipe}/Box/attempts`, shortName: 'count', extension: '.json' });
  const first = await planJoin(PROJECT, moduleName, units);
  assert.match(first.report, /BoxAdapter\.count: declared error: leaf missing/);
  const note = JSON.parse(files[attemptKey].content) as { problems: string[]; attempts: number; inputHash: string };
  assert.deepEqual(note.problems, ['leaf missing'], 'the join keeps the refusal of a function it did not join from an accepted answer');
  assert.equal(note.inputHash, hash);

  // The next round asks other functions only: it rewrites calls.json without the refused row, and the adapter file is joined again.
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'calls', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName, calls: [] })}\n`);
  delete files[keyOf({ project: PROJECT, level: 1, folder: `${moduleName}/layer_1_external/adapters`, shortName: 'BoxAdapter', extension: '.ts' })];
  const second = await planJoin(PROJECT, moduleName, units);
  assert.deepEqual(second.missing, [], 'FUNCTION_MISSING: the declared gap is gone with the calls.json row');
  assert.match(second.report, /BoxAdapter\.count: declared error: leaf missing/);
  useRealAdapterCompiler();
});

/** The note and the round log the join before d1_515 g1 left: two refusals, `problems: []`, a joined hash, and a calls.json without the refused row. */
async function legacyCleanedRound(moduleName: string, patch: Record<string, unknown> = {}): Promise<{ gap: () => Promise<{ decided: boolean; cause: string }>; units: ReturnType<typeof layerUnits>; pipe: string; hash: string }> {
  const { units, pipe, hash } = await refusedCountRound(moduleName);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box/attempts`, shortName: 'count', extension: '.json' }, `${JSON.stringify({ attempts: 2, problems: [], inputHash: hash, compileAttempts: 0, joinedHash: 'sha256:old', ...patch })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'calls', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName, calls: [] })}\n`);
  const adapter = units.find(unit => unit.unitId === 'BoxAdapter')?.definition as L1AdapterDef;
  const fn = adapter.data.functions.find(item => item.function === 'count') as AdapterFunction;
  return { gap: () => declaredGap(PROJECT, moduleName, units, adapter, fn), units, pipe, hash };
}

test('d1_515 g2: a note the old join cleaned (two refusals, no problem, no accepted answer) is a declared gap', async () => {
  useAdapterCompiler(async () => '');
  const { gap, units } = await legacyCleanedRound('gaplegacy');
  assert.deepEqual(await gap(), { decided: true, cause: 'refused' });
  const plan = await planJoin(PROJECT, 'gaplegacy', units);
  assert.deepEqual(plan.missing, []);
  assert.match(plan.report, /BoxAdapter\.count: declared error: refused/);
  useRealAdapterCompiler();
});

test('d1_515 g2: the legacy reading does not match a function in flight', async () => {
  useAdapterCompiler(async () => '');
  const { gap, units } = await legacyCleanedRound('gapflight');
  for (let n = 0; n < 3; n += 1) await countFunctionCall(PROJECT, 'gapflight', units, 'BoxAdapter.count');
  assert.equal((await gap()).decided, false);
  useRealAdapterCompiler();
});

test('d1_515 g2: the legacy reading does not match a function with an accepted answer for the current input', async () => {
  useAdapterCompiler(async () => '');
  const { gap, pipe, hash } = await legacyCleanedRound('gapaccepted');
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'count', extension: '.json' }, `${JSON.stringify({ body: GOOD.replaceAll('read_byId', 'count'), inputHash: hash, attempts: 2, model: 'm', fallback: false, cost: 0, seconds: 1 })}\n`);
  assert.equal((await gap()).decided, false);
  useRealAdapterCompiler();
});

test('d1_515 g2: the legacy reading does not match a note of another input', async () => {
  useAdapterCompiler(async () => '');
  const { gap } = await legacyCleanedRound('gapotherhash', { inputHash: 'another-input' });
  assert.equal((await gap()).decided, false);
  useRealAdapterCompiler();
});

test('d1_515 g2: the legacy reading does not match a compile repair', async () => {
  useAdapterCompiler(async () => '');
  const { gap } = await legacyCleanedRound('gapcompile', { compileAttempts: 1 });
  assert.equal((await gap()).decided, false);
  assert.equal(refusalCleanedByOldJoin({ attempts: 2, problems: [], inputHash: 'h', compileAttempts: 1 }, null, 'h', false), false);
  useRealAdapterCompiler();
});

test('d1_512 g5b: a function with attempts left still blocks the file', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const loaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const box = units.find(unit => unit.unitId === 'BoxAdapter');
  const def = box?.definition as L1AdapterDef | undefined;
  const countFn = def?.data.functions.find(fn => fn.function === 'count');
  if (!def || !countFn) throw new Error('box missing');
  const hash = hashOf(countFn, 'tdm');
  const pipe = `${MODULE}/pipeline/agentMaterializeL1/adapters`;
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'read_byId', extension: '.json' }, `${JSON.stringify({ body: GOOD, inputHash: 'h', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box/attempts`, shortName: 'count', extension: '.json' }, `${JSON.stringify({ attempts: 1, problems: ['leaf missing'], inputHash: hash, compileAttempts: 0 })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'calls', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, calls: [{ arg: 'BoxAdapter.count', model: 'm', fallback: false, inputTokens: 1, outputTokens: 1, cost: 0, seconds: 1, attempts: 1, outcome: 'repair', problems: ['leaf missing'] }] })}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'run', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, taskId: 'task-1', active: true, limit: 8, calls: 1, cost: 0, maxCost: 1, stoppedBy: '', wave: 1 })}\n`);
  const plan = await planJoin(PROJECT, MODULE, units);
  assert.equal(plan.repair.includes('BoxAdapter.count'), true);
  assert.equal(files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })], undefined);
  assert.equal(plan.report.includes('declared error'), false);
  assert.equal(plan.report.includes('kept the previous version'), false);
  useRealAdapterCompiler();
});

test('d1_512 g5b: an adapter whose functions all pass has no gap line', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }, { function: 'count' }]);
  const loaded = await loadRun({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false });
  const units = layerUnits(loaded.selected, 'l1adapters');
  const pipe = `${MODULE}/pipeline/agentMaterializeL1/adapters`;
  const saved = (body: string) => JSON.stringify({ body, inputHash: 'h', attempts: 1, model: 'm', fallback: false, cost: 0, seconds: 1 });
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'read_byId', extension: '.json' }, `${saved(GOOD)}\n`);
  await writeText({ project: PROJECT, level: 1, folder: `${pipe}/Box`, shortName: 'count', extension: '.json' }, `${saved(GOOD.replaceAll('read_byId', 'count'))}\n`);
  await writeText({ project: PROJECT, level: 1, folder: pipe, shortName: 'run', extension: '.json' }, `${JSON.stringify({ generatedBy: 'agentMaterializeL1', moduleName: MODULE, taskId: 'task-1', active: true, limit: 8, calls: 2, cost: 0, maxCost: 1, stoppedBy: '', wave: 1 })}\n`);
  const plan = await planJoin(PROJECT, MODULE, units);
  const source = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })]?.content ?? '';
  assert.match(source, /async read_byId\(id: string\)/);
  assert.match(source, /async count\(id: string\)/);
  assert.equal(plan.report.includes('declared error'), false);
  assert.equal(plan.report.includes('kept the previous version'), false);
  assert.equal(plan.missing.length, 0);
  useRealAdapterCompiler();
});

test('d1_477 s1kbc: the adapter loop schedules one join when the last late answer arrives, and the normal order adds none', async () => {
  const late = await adapterRepair('late');
  const normal = await adapterRepair('normal');
  assert.deepEqual(late.sort(), ['BoxAdapter.list', 'BoxAdapter.read_byId']);
  assert.deepEqual(normal.sort(), late.sort());
});

test('d1_559 s2: a code-written function is not a model call and the join writes it', async () => {
  useAdapterCompiler(async () => '');
  const files = install([{ function: 'read_byId' }]);
  const folder = `${MODULE}/layer_1_external/adapters`;
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA,
    artifactType: 'l1Adapter',
    artifactId: 'BoxAdapter',
    moduleName: MODULE,
    status: 'pending',
    dependencies: [],
    data: {
      generatedBy: 'agentDefsL1',
      entityId: 'Box',
      family: 'mdm',
      source: `l4/${MODULE}/ontology/Box.defs.ts`,
      binding: { kind: 'mdm' },
      roleTag: `${MODULE}.Box`,
      subtype: 'AssetGeneric',
      fieldMap: [{ from: 'identification.name', to: 'name', required: true, type: 'string' }],
      functions: [{ capability: 'unlink', function: 'unlink', params: [{ name: 'from', type: 'string' }, { name: 'to', type: 'string' }], returns: 'void', catalog: 'Closes a relationship.' }],
    },
  };
  files[keyOf({ project: PROJECT, level: 1, folder, shortName: 'BoxAdapter', extension: '.defs.ts' })].content = render(definition, folder);
  const phase = createPhase();
  const out = await runPhase(phase, context());
  assert.equal(out.some(item => item.type === 'add-step'), false);
  assert.match(textOf(out), /adapter calls: 0/u);
  assert.match(textOf(out), /BoxAdapter\.unlink code: written by the join/u);
  const written = files[keyOf({ project: PROJECT, level: 1, folder: ADAPTERS, shortName: 'BoxAdapter', extension: '.ts' })];
  assert.match(written.content, /async unlink\(from: string, to: string\): Promise<void> \{\s+const read = await this\.ctx\.mdm\.entity\.get\(\{ mdmId: from \}\);\s+this\.assertRole\(read\);/u);
});
