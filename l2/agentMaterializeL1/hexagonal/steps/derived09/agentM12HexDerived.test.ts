/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerived.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildDerivedDef, renderDerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { M12_HEX_DERIVED_AGENT_NAME } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerived.js';
import { createAgent as createFn } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerivedFn.js';
import { createAgent as createJoin } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerivedJoin.js';
import { derivedFileRef, useRealDerivedCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.js';

interface FakeFile extends M12FileInfo {
  status: string;
  content: string;
  getContent(): Promise<string>;
  getValueInfo(): Promise<{ content: string }>;
}

const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

const portOf = (entity: string, fn: string): string => [
  `export interface ${entity}Record { id: string; details: { amount: number; total: number; openCount: number } }`,
  `export interface ${entity}Port { ${fn}(id: string): Promise<${entity}Record[]>; }`,
  '',
].join('\n');

const portDefOf = (moduleName: string, entity: string, fn: string): string => `export const definition = ${JSON.stringify({
  artifactType: 'l1Port',
  artifactId: `${entity}Port`,
  moduleName,
  data: {
    entityId: entity,
    family: 'tdm',
    record: { fields: [
      { name: 'id', type: 'string', required: true },
      { name: 'details', type: 'object', required: true },
      { name: 'details.amount', type: 'number', required: true },
      { name: 'details.openCount', type: 'number', required: true },
    ] },
    functions: [{ capability: fn, function: fn, description: `Calls ${fn}.`, params: [{ name: 'id', type: 'string' }], returns: 'Row[]' }],
  },
})} as const;\n`;

const SHELF_BODY = [
  'for (const row of next) {',
  '  const bins = await ports.bin.listOpen(row.id);',
  '  row.details.openCount = bins.length;',
  '}',
].join('\n');

function add(files: Record<string, FakeFile>, project: number, level: number, folder: string, shortName: string, extension: string, content: string): void {
  const info = { project, level, folder, shortName, extension };
  const stored: FakeFile = {
    ...info, status: 'changed', content,
    getContent: async () => stored.content,
    getValueInfo: async () => ({ content: stored.content }),
  };
  files[keyOf(info)] = stored;
}

function install(project: number, moduleName: string): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const order = buildDerivedDef('Order', [
    { field: 'details.total', answer: 'computed', rules: ['sumOfLines'], from: ['Line.details.amount'], how: 'Sum the amount of the lines of the order.', list: 'One read of the lines of each order.', ports: ['LinePort.listByOrder'] },
  ]);
  const shelf = buildDerivedDef('Shelf', [
    { field: 'details.openCount', answer: 'computed', rules: ['countOpenBins'], from: ['Bin.details.amount'], how: 'Count the open bins of the shelf.', list: 'One read of the bins of each shelf.', ports: ['BinPort.listOpen'] },
  ]);
  add(files, project, 1, `${moduleName}/layer_2_application/derived`, 'OrderDerived', '.defs.ts', renderDerivedDef(order));
  add(files, project, 1, `${moduleName}/layer_2_application/derived`, 'ShelfDerived', '.defs.ts', renderDerivedDef(shelf));
  add(files, project, 1, `${moduleName}/layer_2_application/derived`, 'OrderDerived', '.ts', 'export const already = true;\n');
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'OrderPort', '.defs.ts', portDefOf(moduleName, 'Order', 'read_byId'));
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'OrderPort', '.ts', portOf('Order', 'read_byId'));
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'ShelfPort', '.defs.ts', portDefOf(moduleName, 'Shelf', 'read_byId'));
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'ShelfPort', '.ts', portOf('Shelf', 'read_byId'));
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'LinePort', '.defs.ts', portDefOf(moduleName, 'Line', 'listByOrder'));
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'LinePort', '.ts', portOf('Line', 'listByOrder'));
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'BinPort', '.defs.ts', portDefOf(moduleName, 'Bin', 'listOpen'));
  add(files, project, 1, `${moduleName}/layer_2_application/ports`, 'BinPort', '.ts', portOf('Bin', 'listOpen'));
  add(files, project, 4, moduleName, 'rules', '.defs.ts', 'export const definition = { "rules": { "sumOfLines": "The total is the sum of the lines.", "countOpenBins": "An open bin counts." } } as const;\n');
  (globalThis as { mls: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        add(files, info.project, info.level, info.folder, info.shortName, info.extension, info.source ?? '');
        return files[keyOf(info)];
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

function context(): mls.msg.ExecutionContext {
  return { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-derived' } } as mls.msg.ExecutionContext;
}

function step(id: number, prompt: string, planId: string): mls.msg.AIAgentStep {
  return { type: 'agent', stepId: id, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
}

const textOf = (items: mls.msg.AgentIntent[]): string => items.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');

test('the derived prompt file carries modelType', () => {
  const source = readFileSync(fileURLToPath(new URL('./agentM12HexDerivedFn.ts', import.meta.url)), 'utf8');
  assert.match(source, /const PROMPT = `<!-- modelType: code -->/);
});

async function dispatch(project: number, moduleName: string, order: 'answer-then-join' | 'join-then-answer'): Promise<void> {
  useRealDerivedCompiler();
  const files = install(project, moduleName);
  const member = buildDerivedDef('Member', [
    { field: 'details.ownerEmail', answer: 'platform', portFunction: 'readOwner', basis: 'The owner email comes from the person record.' },
    { field: 'details.rank', answer: 'gap', gap: { what: 'the rank is not defined', basedOn: ['rank rule'] } },
  ]);
  add(files, project, 1, `${moduleName}/layer_2_application/derived`, 'MemberDerived', '.defs.ts', renderDerivedDef(member));
  const phase = createPhase();
  const worker = createFn();
  const join = createJoin();
  assert.equal(phase.agentName, M12_HEX_DERIVED_AGENT_NAME);
  const ctx = context();
  const run = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false });
  const phaseStep = step(4, run, 'derived09-alpha');
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step');
  assert.deepEqual(fan.executionMode?.args, ['Shelf']);
  const listed = textOf(opened);
  assert.match(listed, new RegExp(`${moduleName}/layer_2_application/derived/OrderDerived.ts kept: file exists`));
  assert.match(listed, new RegExp(`${moduleName}/layer_2_application/derived/ShelfDerived.ts pending`));
  assert.match(listed, /MemberDerived\.ts kept: no computed field/);
  assert.match(listed, /derived calls: 1/);
  assert.equal((fan.executionMode?.args ?? []).includes('Member'), false);

  const parent = fan.step as mls.msg.AIAgentStep;
  parent.stepId = 8;
  const child = step(9, 'Shelf', 'fn-shelf');
  const before = await worker.beforePromptStep!(worker, ctx, parent, child, 2, 'Shelf');
  const ready = before.find(item => item.type === 'prompt_ready');
  assert.ok(ready && ready.type === 'prompt_ready', textOf(before));
  assert.match(ready.systemPrompt, /<!-- modelType: code -->/);

  const answer = async (): Promise<void> => {
    child.interaction = { payload: [{ body: SHELF_BODY, helpers: '', unexplained: [] }], trace: [], cost: 0 } as mls.msg.AIAgentStep['interaction'];
    const after = await worker.afterPromptStep!(worker, ctx, parent, child, 3);
    assert.match(textOf(after), /accepted/);
  };
  const joinNow = async (id: number): Promise<string> => textOf(await join.beforePromptStep!(join, ctx, phaseStep, step(id, run, 'derived09-join-alpha-1'), id));

  if (order === 'join-then-answer') {
    const early = await joinNow(10);
    assert.match(early, /waiting for the answer of: Shelf/);
    assert.equal(files[keyOf({ project, level: 1, folder: `${moduleName}/layer_2_application/derived`, shortName: 'ShelfDerived', extension: '.ts' })], undefined);
    await answer();
  } else {
    await answer();
  }
  const closed = await joinNow(11);
  assert.doesNotMatch(closed, /Repair:/);
  const written = files[keyOf({ project, level: 1, folder: `${moduleName}/layer_2_application/derived`, shortName: 'ShelfDerived', extension: '.ts' })];
  assert.match(written?.content ?? '', /export async function fillShelfDerived/);
  assert.equal(files[keyOf({ project, level: 1, folder: `${moduleName}/layer_2_application/derived`, shortName: 'OrderDerived', extension: '.ts' })].content, 'export const already = true;\n');
  assert.equal(files[keyOf({ project, level: 1, folder: `${moduleName}/layer_2_application/derived`, shortName: 'MemberDerived', extension: '.ts' })], undefined);

  const again = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 12);
  assert.equal(again.some(item => item.type === 'add-step'), false);
  assert.match(textOf(again), /derived calls: 0/);
  assert.match(textOf(again), new RegExp(derivedFileRef(moduleName, 'Order').replace(/[.]/g, '\\.')));
  assert.match(textOf(again), new RegExp(derivedFileRef(moduleName, 'Shelf').replace(/[.]/g, '\\.')));
}

function memberOnly(project: number, moduleName: string): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const member = buildDerivedDef('Member', [
    { field: 'details.ownerEmail', answer: 'platform', portFunction: 'readOwner', basis: 'The owner email comes from the person record.' },
    { field: 'details.rank', answer: 'gap', gap: { what: 'the rank is not defined', basedOn: ['rank rule'] } },
  ]);
  add(files, project, 1, `${moduleName}/layer_2_application/derived`, 'MemberDerived', '.defs.ts', renderDerivedDef(member));
  (globalThis as { mls: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        add(files, info.project, info.level, info.folder, info.shortName, info.extension, info.source ?? '');
        return files[keyOf(info)];
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

void test('d1_477 s4e: a module whose derived defs have no computed field completes with zero calls', async () => {
  const project = 9016;
  const moduleName = 'archive';
  const files = memberOnly(project, moduleName);
  const phase = createPhase();
  const ctx = context();
  const run = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: true });
  const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, run, 'derived09-none'), 1);
  assert.equal(opened.some(item => item.type === 'add-step'), false);
  assert.equal(opened.some(item => item.type === 'update-status' && item.status === 'completed'), true);
  assert.match(textOf(opened), /derived calls: 0/);
  assert.match(textOf(opened), /kept: no computed field/);
  assert.equal([...Object.keys(files)].some(key => key.endsWith('MemberDerived.ts')), false);
});

void test('d1_477 s2cb2: the step dispatches for real, answer then join', async () => {
  await dispatch(9012, 'ledger', 'answer-then-join');
});

void test('d1_477 s2cb2: the step dispatches for real, join then answer', async () => {
  await dispatch(9013, 'pantry', 'join-then-answer');
});

void test('d1_477 s1kbc: the derived loop schedules one join when the last late answer arrives, and the normal order adds none', async () => {
  const repairOf = async (project: number, moduleName: string, order: 'late' | 'normal'): Promise<string[]> => {
    useRealDerivedCompiler();
    const files = install(project, moduleName);
    delete files[keyOf({ project, level: 1, folder: `${moduleName}/layer_2_application/derived`, shortName: 'OrderDerived', extension: '.ts' })];
    const phase = createPhase();
    const worker = createFn();
    const join = createJoin();
    const ctx = context();
    const run = JSON.stringify({ project, module: moduleName, scope: moduleName, target: '', force: false });
    const phaseStep = step(4, run, 'derived09-alpha');
    const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
    const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: unknown }).executionMode);
    assert.ok(fan && fan.type === 'add-step');
    const parent = fan.step as mls.msg.AIAgentStep;
    parent.stepId = 8;
    const names = [...(fan.executionMode?.args ?? [])];
    assert.deepEqual(names.sort(), ['Order', 'Shelf']);
    const children = names.map((name, index) => step(20 + index, name, `fn-${index}`));
    for (const [index, child] of children.entries()) {
      const sent = await worker.beforePromptStep!(worker, ctx, parent, child, index, names[index]);
      assert.equal(sent.some(item => item.type === 'prompt_ready'), true, textOf(sent));
    }
    const runKey = keyOf({ project, level: 1, folder: `${moduleName}/pipeline/agentMaterializeL1/derived`, shortName: '_run', extension: '.json' });
    const mark = (): number | undefined => (JSON.parse(files[runKey].content) as { joinWaited?: number }).joinWaited;
    const read = async (child: mls.msg.AIAgentStep, hook: number): Promise<mls.msg.AgentIntent[]> => {
      child.interaction = { payload: [], trace: [], cost: 0 } as mls.msg.AIAgentStep['interaction'];
      return worker.afterPromptStep!(worker, ctx, parent, child, hook);
    };
    const plans = (items: mls.msg.AgentIntent[]): string[] => items.filter(item => item.type === 'add-step').map(item => (item as { step?: mls.msg.AIAgentStep }).step?.planning?.planId ?? '');
    if (order === 'late') {
      const early = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, `derived09-join-${moduleName}-1`), 3);
      assert.equal(early.some(item => item.type === 'add-step'), false);
      assert.equal(mark(), 1);
      const first = await read(children[0]!, 4);
      assert.deepEqual(plans(first), []);
      assert.equal(mark(), 1);
      const second = await read(children[1]!, 5);
      assert.deepEqual(plans(second), [`derived09-join-${moduleName}-1-again`]);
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
    const closed = await join.beforePromptStep!(join, ctx, phaseStep, step(11, run, `derived09-join-${moduleName}-1`), 6);
    assert.equal(plans(closed).length, 2);
    const repair = closed.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    return (repair as { executionMode?: { args?: string[] } } | undefined)?.executionMode?.args ?? [];
  };
  const late = await repairOf(9021, 'ledger', 'late');
  const normal = await repairOf(9022, 'pantry', 'normal');
  assert.deepEqual([...late].sort(), ['Order', 'Shelf']);
  assert.deepEqual([...normal].sort(), [...late].sort());
});
