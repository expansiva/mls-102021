/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/mdmArgumentWorker.test.ts" enhancement="_blank"/>

// d1_414 s2f: an mdmArgument unit has no contract route. The worker sends it to the model with the closed enum.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import type { D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { createD1AgentStep, createEntryPipeline, pipelineFile } from '/_102021_/l2/agentDefsL1/helpers/d1Core.js';
import { installStudio, seed, type TestHost } from '/_102021_/l2/agentDefsL1/helpers/d1TestHost.js';
import { readText, writeJson } from '/_102021_/l2/agentDefsL1/helpers/d1Stor.js';
import { seedD1Fixture } from '/_102021_/l2/agentDefsL1/fixtures/readFixture.js';
import { RESOLVE_FANOUT } from '/_102021_/l2/agentDefsL1/steps/resolve25/agentD1Resolve.js';
import type { D1ResolveGap } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';
import { readResolveReceipt, readResolveWork } from '/_102021_/l2/agentDefsL1/steps/resolve25/io.js';
import { parseFanoutWorkerArg } from '/_102021_/l2/agentDefsL1/helpers/d1Fanout.js';
import { metaResolver } from '/_102021_/l2/agentDefsL1/helpers/d1TestResolver.js';
import { readContractV2 } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import { readD1Input, readD1InputArtifacts } from '/_102021_/l2/agentDefsL1/steps/input20/io.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_ID = 'controleEstoque-39a5166';
const MODULE = 'controleEstoque';
const PROJECT = 102047;
const RESOLVE = 'resolve:register.createOrAttach';
const SAVE = 'controleEstoque.movimentacoes.registrarMovimentacao';

function context(): mls.msg.ExecutionContext {
  const root: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 1,
    interaction: null,
    stepTitle: 'defs',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: '',
    rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  return {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '', senderId: 'u' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: { project: String(PROJECT), moduleName: MODULE } } },
  } as unknown as mls.msg.ExecutionContext;
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
}

function fileOf(host: TestHost, shortName: string): { content: string } {
  const found = Object.values(host.files).find(file => file.project === PROJECT && file.shortName === shortName && file.extension === '.defs.ts');
  assert.ok(found, shortName);
  return found;
}

async function readyHost(): Promise<void> {
  const host = installStudio(PROJECT);
  seedD1Fixture(host, FIXTURE_ID, PROJECT);
  const produto = fileOf(host, 'Produto');
  produto.content = produto.content.replace(
    '"register.createOrAttach":',
    '"locate.byContact": "Locate by contact.", "link.contact": "Link the contact.", "register.createOrAttach":',
  );
  const move = fileOf(host, 'MovimentacaoEstoque');
  move.content = move.content.replace('"produtoId": {\n        "type": "record",', '"produtoId": {\n        "filledBy": "system",\n        "type": "record",');
  const contract = fileOf(host, 'movimentacoes');
  contract.content = contract.content.replace(
    'input: { produtoId: string; movimentadoEm: string; details: { tipo: \'entrada\' | \'saida\'; quantidade: number } };',
    'input: { event: { id: string }; name: string; email: string };',
  );
  seed(host, { project: 102021, level: 2, folder: 'agentDefsL1/steps/resolve25', shortName: 'prompt', extension: '.md' }, readFileSync(path.join(HERE, 'prompt.md'), 'utf8'), 'prompt');
  await writeJson(pipelineFile(PROJECT, MODULE), createEntryPipeline(PROJECT, MODULE, new Date('2026-09-21T12:00:00.000Z')));
}

interface Run {
  ctx: mls.msg.ExecutionContext;
  parent: mls.msg.AIAgentStep;
  agent: ReturnType<typeof createAgent>;
  seq: number;
}

function agentStep(stepId: number, prompt: string, planId = ''): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId,
    interaction: null,
    stepTitle: 'worker',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
}

async function answer(run: Run, worker: mls.msg.AIAgentStep, pick: (gap: D1ResolveGap) => string): Promise<mls.msg.AgentIntentPromptReady> {
  const prepared = await run.agent.beforePromptStep!(meta(), run.ctx, run.parent, worker, run.seq++);
  const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready, prepared.map(item => item.type === 'update-status' ? item.traceMsg : item.type).join(' | '));
  assert.doesNotMatch(ready.humanPrompt, /any more/);
  const arg = parseFanoutWorkerArg(RESOLVE_FANOUT, worker.prompt);
  const work = await readResolveWork(PROJECT, MODULE);
  const unit = work?.units.find(item => item.unitId === arg?.unitId);
  assert.ok(unit);
  const reply = { answers: Object.fromEntries(unit.gaps.map(gap => [gap.gapId, pick(gap)])) };
  worker.interaction = { input: [], cost: 0, trace: [], payload: [{ type: 'function', function: { name: 'resolveRouteGaps', arguments: JSON.stringify(reply) } }] } as unknown as mls.msg.AIAgentStep['interaction'];
  await run.agent.afterPromptStep!(meta(), run.ctx, run.parent, worker, run.seq++);
  return ready;
}

async function routeOf(unitRoute: string): Promise<D2ContractV2Route | null> {
  const artifacts = await readD1InputArtifacts(PROJECT, MODULE);
  for (const definition of readContractV2(artifacts.contractTexts).values()) {
    const found = definition.routes.find(item => item.route === unitRoute);
    if (found) return found;
  }
  return null;
}

function choiceFor(route: string, gap: D1ResolveGap, contract: D2ContractV2Route | null): string {
  if (route.startsWith('mdmArgument:')) {
    if (route.endsWith('.email')) return 'contact:email';
    if (route.endsWith('.name')) return 'name';
    return 'none';
  }
  if (route.startsWith('fieldOrigin:')) return gap.candidates.includes(RESOLVE) ? RESOLVE : gap.candidates[0];
  if (route.startsWith('requestSources:') || route.startsWith('requestValue:') || route.startsWith('usecase:') || route.startsWith('derivedRead:')) return gap.candidates[gap.candidates.length - 1];
  return contract ? metaResolver(contract, gap) : gap.candidates[0];
}

void test('an mdmArgument worker is sent to the model and the receipt keeps the earlier answers', async () => {
  await readyHost();
  const agent = createAgent();
  const ctx = context();
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const run: Run = { ctx, parent, agent, seq: 2 };
  const input = createD1AgentStep('input20', MODULE, PROJECT, 'run');
  input.stepId = 20;
  const released = await agent.beforePromptStep!(meta(), ctx, parent, input, 1);
  assert.equal(released.some(intent => intent.type === 'update-status' && intent.status === 'failed'), false, released.map(item => item.type === 'update-status' ? item.traceMsg : item.type).join(' | '));

  const step = createD1AgentStep('resolve25', MODULE, PROJECT, 'run');
  step.stepId = 25;
  const opened = await agent.beforePromptStep!(meta(), ctx, parent, step, run.seq++);
  const fanout = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'resolve25-fanout');
  assert.ok(fanout, opened.map(item => item.type === 'update-status' ? item.traceMsg : item.type).join(' | '));
  const args = fanout.executionMode?.type === 'parallel' ? fanout.executionMode.args : [];
  const work = await readResolveWork(PROJECT, MODULE);
  assert.ok(work);
  assert.equal(work.units.some(unit => unit.route.startsWith('fieldOrigin:') && unit.gaps.some(gap => gap.candidates.includes(RESOLVE))), true);

  for (const [index, arg] of args.entries()) {
    const parsed = parseFanoutWorkerArg(RESOLVE_FANOUT, arg);
    const unit = work.units.find(item => item.unitId === parsed?.unitId);
    assert.ok(unit);
    const contract = await routeOf(unit.route);
    await answer(run, agentStep(300 + index, arg), gap => choiceFor(unit.route, gap, contract));
  }

  const barrier = agentStep(400, JSON.stringify({ planId: 'resolve25-barrier', moduleName: MODULE, project: PROJECT, command: 'run' }), 'resolve25-barrier');
  const second = await agent.beforePromptStep!(meta(), ctx, parent, barrier, run.seq++);
  const round = second.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'resolve25-fanout-round2');
  assert.ok(round, second.map(item => item.type === 'update-status' ? item.traceMsg : `${item.type}`).join(' | '));
  const roundArgs = round.executionMode?.type === 'parallel' ? round.executionMode.args : [];
  const asked = (await readResolveWork(PROJECT, MODULE))?.units.filter(unit => unit.route.startsWith('mdmArgument:')) ?? [];
  assert.deepEqual(asked.map(unit => unit.route).sort(), [
    `mdmArgument:${SAVE}.email`,
    `mdmArgument:${SAVE}.event.id`,
    `mdmArgument:${SAVE}.name`,
  ]);
  assert.equal(roundArgs.length, 3);

  const tools: mls.msg.AgentIntentPromptReady[] = [];
  for (const [index, arg] of roundArgs.entries()) {
    const parsed = parseFanoutWorkerArg(RESOLVE_FANOUT, arg);
    const unit = asked.find(item => item.unitId === parsed?.unitId);
    assert.ok(unit);
    const invalid = unit.route.endsWith('.email');
    const ready = await answer(run, agentStep(500 + index, arg, `resolve25-worker-${unit.unitId}`), gap => invalid ? 'session' : choiceFor(unit.route, gap, null));
    const tool = ready.tools?.[0] as unknown as { function: { parameters: { properties: { answers: { properties: Record<string, { enum: string[] }> } } } } };
    assert.deepEqual(tool.function.parameters.properties.answers.properties.g0.enum, unit.gaps[0].candidates);
    assert.equal(unit.gaps[0].candidates.includes('contact:email'), true);
    assert.match(ready.humanPrompt, /none when it feeds none/);
    tools.push(ready);
  }
  assert.equal(tools.length, 3);

  const follow = second.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'resolve25-barrier-round2');
  assert.ok(follow);
  const repaired = await agent.beforePromptStep!(meta(), ctx, parent, agentStep(600, (follow.step as mls.msg.AIAgentStep).prompt, follow.step.planning?.planId), run.seq++);
  const repairs = repaired.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && /^resolve25-repair-/.test(intent.step.planning?.planId || ''));
  assert.equal(repairs.length, 1);
  const repairStep = repairs[0].step as mls.msg.AIAgentStep;
  const refused = await answer(run, agentStep(610, repairStep.prompt, repairStep.planning?.planId), () => 'contact:email');
  assert.match(refused.humanPrompt, /not a candidate/);

  const close = repaired.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && /^resolve25-barrier-/.test(intent.step.planning?.planId || ''));
  assert.ok(close);
  const done = await agent.beforePromptStep!(meta(), ctx, parent, agentStep(620, (close.step as mls.msg.AIAgentStep).prompt, close.step.planning?.planId), run.seq++);
  assert.equal(done.some(intent => intent.type === 'pause-or-continue'), false, done.map(item => item.type === 'update-status' ? item.traceMsg : item.type).join(' | '));
  const receipt = await readResolveReceipt(PROJECT, MODULE);
  assert.ok(receipt);
  const byRoute = new Map(receipt.routes.map(row => [row.route, row.answers.map(item => item.choice)]));
  assert.deepEqual(byRoute.get(`mdmArgument:${SAVE}.email`), ['contact:email']);
  assert.deepEqual(byRoute.get(`mdmArgument:${SAVE}.name`), ['name']);
  assert.deepEqual(byRoute.get(`mdmArgument:${SAVE}.event.id`), ['none']);
  assert.equal(receipt.routes.some(row => row.route.startsWith('fieldOrigin:') && row.answers.some(item => item.choice === RESOLVE)), true);
  const final = await readD1Input(PROJECT, MODULE);
  assert.equal(final?.selection.mdmArguments?.[`${SAVE}.email`], 'contact:email');
  assert.equal(final?.selection.mdmArguments?.[`${SAVE}.name`], 'name');
  assert.equal(final?.selection.mdmArguments?.[`${SAVE}.event.id`], 'none');
});
