/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agents.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('routes10', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));

import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12Routes.js';
import { createAgent as createFn } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12RouteFn.js';
import { createAgent as createJoin } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12RouteJoin.js';
import { countRouteCall, useDeclarationBuilder, useRealDeclarationBuilder, useRealRouteCompiler, useRouteCompiler } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

interface FakeFile extends M12FileInfo {
  status: string;
  content: string;
  getContent(): Promise<string>;
  getValueInfo(): Promise<{ content: string }>;
}

const MODULE = 'ticketDesk';
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

const READ_BODY = `const id = pick(input.request.params, 'id') as string;
const data = await callRead(input.ctx, readTicket, { id });
return { ok: true, data, error: null };`;

const CONTRACT = `export const deskContracts = {
  'desk.readTicket': { access: { actors: ['clerk'], grants: ['readTickets'], scope: 'organization' } },
  'board.readTicket': { access: { actors: ['clerk'], grants: ['readTickets'], scope: 'organization' } }
} as const;
export interface DeskRoutes {
  'desk.readTicket': { input: { id: string } };
  'board.readTicket': { input: { id: string } };
}
`;

function install(project: number, withUsecaseTs: boolean): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const add = (folder: string, shortName: string, extension: string, content: string, level = 1): void => {
    const info = { project, level, folder, shortName, extension };
    const stored: FakeFile = {
      ...info, status: 'changed', content,
      getContent: async () => stored.content,
      getValueInfo: async () => ({ content: stored.content }),
    };
    files[keyOf(info)] = stored;
  };
  const page = (name: string, fn: string, route: string): string => `export const definition = ${JSON.stringify({
    artifactType: 'l1Endpoint', page: name,
    routes: [{ route, function: fn, contract: `l2/${MODULE}/web/contracts/desk.ts`, needs: ['The page asks for the ticket.'], usecases: ['ReadTicket'] }],
  })} as const;\n`;
  add(`${MODULE}/layer_1_external/http_controllers`, 'desk', '.defs.ts', page('desk', 'desk_readTicket', 'desk.readTicket'));
  add(`${MODULE}/layer_1_external/http_controllers`, 'board', '.defs.ts', page('board', 'board_readTicket', 'board.readTicket'));
  add(`${MODULE}/layer_3_domain`, 'errors', '.defs.ts', 'export const definition = { "data": { "errors": [{ "code": "NOT_FOUND" }] } } as const;\n');
  add(`${MODULE}/layer_1_external/auth`, 'authorityMap', '.defs.ts', 'export const entries = [{ "grantId": "readTickets", "actorRef": "clerk" }] as const;\n');
  add(`${MODULE}/layer_2_application/usecases`, 'ReadTicket', '.defs.ts', 'export const definition = { "schemaVersion": "2026-12-17-l1-usecase-v2", "artifactType": "l1Usecase", "name": "ReadTicket", "transaction": false } as const;\n');
  if (withUsecaseTs) {
    add(`${MODULE}/layer_2_application/usecases`, 'ReadTicket', '.ts', `export async function readTicket(input: { id: string }): Promise<{ id: string }> {\n  void input;\n  return { id: '' };\n}\n`);
  }
  add(`${MODULE}/web/contracts`, 'desk', '.ts', CONTRACT, 2);
  add(`${MODULE}/layer_1_external`, 'assembly', '.ts', 'export function authorizeRoute(): string[] { return []; }\n');
  (globalThis as { mls: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        add(info.folder, info.shortName, info.extension, info.source ?? '', info.level);
        return files[keyOf(info)];
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

function context(): mls.msg.ExecutionContext {
  return { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-route' } } as mls.msg.ExecutionContext;
}

function step(id: number, prompt: string, planId: string): mls.msg.AIAgentStep {
  return { type: 'agent', stepId: id, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
}

const plans = (items: mls.msg.AgentIntent[]): string[] => items.filter(item => item.type === 'add-step').map(item => (item as { step?: mls.msg.AIAgentStep }).step?.planning?.planId ?? '');

function recorded(body: string, note = ''): mls.msg.AIAgentStep['interaction'] {
  return { payload: [{ type: 'flexible', result: { toolName: 'writeRoute', arguments: { body, note } } }], trace: [], cost: 0 } as mls.msg.AIAgentStep['interaction'];
}

void test('d1_495 s3b: two routes of two pages become two files, the next round asks nothing, a refusal returns, and an early join waits', async () => {
  useRouteCompiler(() => '');
  let built = 0;
  useDeclarationBuilder(input => {
    built += 1;
    return input.usecases.map(file => ({ rel: file.rel, dts: 'export {};\n' }));
  });
  try {
    const project = 9041;
    const files = install(project, true);
    const phase = createPhase();
    const worker = createFn();
    const join = createJoin();
    const ctx = context();
    const run = JSON.stringify({ project, module: MODULE, scope: MODULE, target: '', force: false });
    const phaseStep = step(4, run, 'routes10-alpha');
    const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
    const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    assert.ok(fan && fan.type === 'add-step');
    const parent = fan.step as mls.msg.AIAgentStep;
    parent.stepId = 8;
    const names = [...(fan.executionMode?.args ?? [])];
    assert.deepEqual([...names].sort(), ['board.board_readTicket', 'desk.desk_readTicket']);
    assert.equal(built, 1);
    const dts = files[keyOf({ project, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/declarations`, shortName: 'ReadTicket', extension: '.d.ts' })];
    assert.equal(dts?.content.includes('export {};'), true);

    const children = names.map((name, index) => step(20 + index, name, `fn-${index}`));
    for (const [index, child] of children.entries()) {
      const sent = await worker.beforePromptStep!(worker, ctx, parent, child, index, names[index]);
      assert.equal(sent.some(item => item.type === 'prompt_ready'), true);
    }
    const runKey = keyOf({ project, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/routes`, shortName: '_run', extension: '.json' });
    const mark = (): number | undefined => (JSON.parse(files[runKey].content) as { joinWaited?: number }).joinWaited;
    const early = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, `routes10-join-${MODULE}-1`), 3);
    assert.equal(early.some(item => item.type === 'add-step'), false);
    assert.equal(mark(), 1);

    const answers: mls.msg.AgentIntent[][] = [];
    for (const [index, child] of children.entries()) {
      child.interaction = recorded(READ_BODY);
      answers.push(await worker.afterPromptStep!(worker, ctx, parent, child, 4 + index));
    }
    assert.ok(answers.flatMap(plans).includes(`routes10-join-${MODULE}-1-again`));
    assert.equal(mark(), undefined);
    const pageOf = (shortName: string): string => files[keyOf({ project, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName, extension: '.ts' })]?.content ?? '';
    assert.match(pageOf('desk'), /function desk_readTicket/);
    assert.match(pageOf('board'), /function board_readTicket/);

    const second = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(30, run, 'routes10-again'), 9);
    assert.equal(second.some(item => item.type === 'add-step'), false);
    assert.equal(built, 1);

    const repairProject = 9043;
    install(repairProject, true);
    const repairRun = JSON.stringify({ project: repairProject, module: MODULE, scope: MODULE, target: '', force: false });
    const repairPhase = step(40, repairRun, 'routes10-repair');
    const repairOpened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), repairPhase, 10);
    const repairFan = repairOpened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    assert.ok(repairFan && repairFan.type === 'add-step');
    const repairParent = repairFan.step as mls.msg.AIAgentStep;
    repairParent.stepId = 41;
    const repairNames = [...(repairFan.executionMode?.args ?? [])];
    const repairChildren = repairNames.map((name, index) => step(50 + index, name, `repair-fn-${index}`));
    for (const [index, child] of repairChildren.entries()) {
      await worker.beforePromptStep!(worker, ctx, repairParent, child, 11 + index, repairNames[index]);
      child.interaction = repairNames[index] === 'board.board_readTicket'
        ? recorded('authorizeRoute(input, { actors: [], grants: [] });')
        : recorded(READ_BODY);
      await worker.afterPromptStep!(worker, ctx, repairParent, child, 13 + index);
    }
    const repairClosed = await join.beforePromptStep!(join, ctx, repairPhase, step(60, repairRun, `routes10-join-${MODULE}-1`), 16);
    const repair = repairClosed.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    assert.deepEqual((repair as { executionMode?: { args?: string[] } }).executionMode?.args, ['board.board_readTicket']);

    const bare = install(9042, false);
    void bare;
    const missing = await createPhase().beforePromptStep!(createPhase(), context(), step(1, '', 'root'), step(4, JSON.stringify({ project: 9042, module: MODULE, scope: MODULE, target: '', force: false }), 'routes10-miss'), 1);
    assert.equal(missing.some(item => item.type === 'add-step'), false);
    // d1_495 s6 D4: a module whose use cases have no .ts does not refuse the step; each route is notGenerated and the step completes.
    assert.match(JSON.stringify(missing), /notGenerated: [A-Za-z._]+: use case [A-Za-z]+ not generated/);
  } finally {
    useRealRouteCompiler();
    useRealDeclarationBuilder();
  }
});

void test('d1_548 s3: refresh joins the pages from the stored bodies through the step, with no model call', async () => {
  useRouteCompiler(() => '');
  let built = 0;
  useDeclarationBuilder(input => {
    built += 1;
    return input.usecases.map(file => ({ rel: file.rel, dts: 'export {};\n' }));
  });
  try {
    const project = 9060;
    const files = install(project, true);
    const phase = createPhase();
    const worker = createFn();
    const ctx = context();
    const plain = JSON.stringify({ project, module: MODULE, scope: MODULE, target: '', force: false });
    const refresh = JSON.stringify({ project, module: MODULE, scope: MODULE, target: '', force: false, refresh: true });
    const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(4, plain, 'routes10-548'), 1);
    const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    assert.ok(fan && fan.type === 'add-step');
    const parent = fan.step as mls.msg.AIAgentStep;
    parent.stepId = 8;
    for (const [index, name] of [...(fan.executionMode?.args ?? [])].entries()) {
      const child = step(20 + index, name, `548-fn-${index}`);
      await worker.beforePromptStep!(worker, ctx, parent, child, index, name);
      child.interaction = recorded(READ_BODY);
      await worker.afterPromptStep!(worker, ctx, parent, child, 4 + index);
    }
    const fileOf = (shortName: string): FakeFile => files[keyOf({ project, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName, extension: '.ts' })]!;
    const fresh = fileOf('desk').content;
    assert.match(fresh, /checkRouteInput\(input\.request\.params, desk_readTicketInput\);/u);
    const stale = fresh.replace('  checkRouteInput(input.request.params, desk_readTicketInput);\n', '');
    const run = async (args: string, id: number): Promise<string> => {
      const intents = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), step(id, args, `routes10-548-${id}`), id);
      assert.equal(intents.some(item => item.type === 'add-step' || item.type === 'prompt_ready'), false);
      return (intents.find(item => item.type === 'update-status') as { traceMsg?: string }).traceMsg ?? '';
    };
    const calls = built;
    // The step serves the bytes of its own writes: a change on disk goes through the same io.
    const io = storEndpointsIo(project);
    const deskRef = `${MODULE}/layer_1_external/http_controllers/desk.ts`;
    const unitRef = `${MODULE}/pipeline/agentMaterializeL1/routes/desk--desk_readTicket.json`;

    await io.write(deskRef, stale);
    await run(plain, 30);
    assert.equal(fileOf('desk').content, stale);

    const first = await run(refresh, 31);
    assert.match(first, /route calls: 0/u);
    assert.match(first, /desk\.ts: written/u);
    assert.match(first, /board\.ts: kept/u);
    assert.equal(fileOf('desk').content, fresh);
    assert.match(await run(refresh, 32), /desk\.ts: kept/u);

    await io.write(unitRef, ((await io.read(unitRef)) ?? '').replace(/"defHash": "[^"]*"/u, '"defHash": "moved"'));
    await io.write(deskRef, stale);
    const missing = await run(refresh, 33);
    assert.match(missing, /desk\.ts: not touched: no stored body for desk\.desk_readTicket/u);
    assert.equal(fileOf('desk').content, stale);
    assert.equal(built, calls);
  } finally {
    useRealRouteCompiler();
    useRealDeclarationBuilder();
  }
});

void test('d1_497 s12: a route join with no room does not open an empty parallel wave', async () => {
  useRouteCompiler(() => '');
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel, dts: 'export {};\n' })));
  try {
    const project = 9050;
    install(project, true);
    const phase = createPhase();
    const worker = createFn();
    const join = createJoin();
    const ctx = context();
    const run = JSON.stringify({ project, module: MODULE, scope: MODULE, target: '', force: false });
    const phaseStep = step(4, run, 'routes10-s12');
    const opened = await phase.beforePromptStep!(phase, ctx, step(1, '', 'root'), phaseStep, 1);
    const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
    assert.ok(fan && fan.type === 'add-step');
    const parent = fan.step as mls.msg.AIAgentStep;
    parent.stepId = 8;
    const names = [...(fan.executionMode?.args ?? [])];
    for (const [index, name] of names.entries()) {
      const child = step(20 + index, name, `s12-fn-${index}`);
      await worker.beforePromptStep!(worker, ctx, parent, child, index, name);
      child.interaction = name === 'board.board_readTicket'
        ? recorded('authorizeRoute(input, { actors: [], grants: [] });')
        : recorded(READ_BODY);
      await worker.afterPromptStep!(worker, ctx, parent, child, 4 + index);
    }
    const io = storEndpointsIo(project);
    const runRef = `${MODULE}/pipeline/agentMaterializeL1/routes/_run.json`;
    const runFile = JSON.parse((await io.read(runRef)) ?? '{}') as { limit: number; calls: number };
    runFile.limit = runFile.calls;
    await io.write(runRef, `${JSON.stringify(runFile, null, 2)}\n`);
    const closed = await join.beforePromptStep!(join, ctx, phaseStep, step(10, run, `routes10-join-${MODULE}-1`), 6);
    const parallel = closed.filter(item => item.type === 'add-step' && (item as { executionMode?: { type?: string; args?: unknown[] } }).executionMode?.type === 'parallel');
    assert.equal(parallel.length, 0);
    assert.match(JSON.stringify(closed), /Wave ceiling/);
  } finally {
    useRealRouteCompiler();
    useRealDeclarationBuilder();
  }
});

void test('d1_497 s7c: a missing contract fails the route unit and the step text carries the message', async () => {
  const project = 9044;
  const files = install(project, true);
  delete files[keyOf({ project, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'desk', extension: '.ts' })];
  const name = 'desk.desk_readTicket';
  const io = storEndpointsIo(project);
  await countRouteCall(io, MODULE, name);
  const worker = createFn();
  const parent = step(8, JSON.stringify({ project, module: MODULE, scope: MODULE, target: '', force: false }), 'routes10-s7c');
  const child = step(20, name, 'fn-s7c');
  child.interaction = recorded(READ_BODY);
  const closed = await worker.afterPromptStep!(worker, context(), parent, child, 4);
  const message = 'the contract l2/ticketDesk/web/contracts/desk.ts is absent';
  const status = closed.find(item => item.type === 'update-status') as { traceMsg?: string } | undefined;
  assert.match(status?.traceMsg ?? '', new RegExp(message));
  const unit = JSON.parse(files[keyOf({ project, level: 1, folder: `${MODULE}/pipeline/agentMaterializeL1/routes`, shortName: 'desk--desk_readTicket', extension: '.json' })].content) as { status: string; problems: string[]; calls: number; attempts: number };
  assert.equal(unit.status, 'failed');
  assert.deepEqual(unit.problems, [message]);
  assert.equal(unit.calls, 1);
  assert.equal(unit.attempts, 1);
});

void test('d1_552 s1: the step asks a route that failed again only in the next task', async () => {
  useRouteCompiler(() => '');
  useDeclarationBuilder(input => input.usecases.map(file => ({ rel: file.rel, dts: 'export {};\n' })));
  try {
    const project = 9070;
    install(project, true);
    const phase = createPhase();
    const worker = createFn();
    const join = createJoin();
    const run = JSON.stringify({ project, module: MODULE, scope: MODULE, target: '', force: false });
    const phaseStep = step(4, run, 'routes10-552');
    const asked = (intents: mls.msg.AgentIntent[]): string[] => (intents.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode) as { executionMode?: { args?: string[] } } | undefined)?.executionMode?.args ?? [];
    const opened = await phase.beforePromptStep!(phase, context(), step(1, '', 'root'), phaseStep, 1);
    const parent = (opened.find(item => item.type === 'add-step') as { step: mls.msg.AIAgentStep }).step;
    parent.stepId = 8;
    for (let wave = 0; wave < 2; wave += 1) {
      for (const [index, name] of (wave === 0 ? asked(opened) : ['board.board_readTicket']).entries()) {
        const child = step(20 + wave * 10 + index, name, `552-fn-${wave}-${index}`);
        await worker.beforePromptStep!(worker, context(), parent, child, index, name);
        child.interaction = recorded(name === 'board.board_readTicket' ? 'authorizeRoute(input, { actors: [], grants: [] });' : READ_BODY);
        await worker.afterPromptStep!(worker, context(), parent, child, 4 + index);
      }
      await join.beforePromptStep!(join, context(), phaseStep, step(40 + wave, run, `routes10-join-${MODULE}-${wave + 1}`), 9 + wave);
    }
    const same = await phase.beforePromptStep!(phase, context(), step(1, '', 'root'), step(50, run, 'routes10-552-same'), 20);
    assert.deepEqual(asked(same), []);
    const nextTask = { ...context(), task: { PK: 'task-next' } } as mls.msg.ExecutionContext;
    const next = await phase.beforePromptStep!(phase, nextTask, step(1, '', 'root'), step(51, run, 'routes10-552-next'), 21);
    assert.deepEqual(asked(next), ['board.board_readTicket']);
    const child = step(60, 'board.board_readTicket', '552-next-fn');
    const sent = await worker.beforePromptStep!(worker, nextTask, parent, child, 0, 'board.board_readTicket');
    assert.equal(sent.some(item => item.type === 'prompt_ready'), true);
  } finally {
    useRealRouteCompiler();
    useRealDeclarationBuilder();
  }
});
