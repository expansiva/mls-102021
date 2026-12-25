/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { inventoryFromFiles, planOfPages, readInventoryFromStor, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { BACKEND_PLAN_SCHEMA_VERSION, TOBE_PLAN_SCHEMA_VERSION } from '/_102035_/l2/solution/plan/types.js';
import { sha256Hex, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { dropTsOfMovedDef } from '/_102021_/l2/agentDefsL1/steps/stages/defWriter.js';
import { closeCases } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/closeCases.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { joinStageEndpoints, runEndpointsStage3 } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js';

const PROJECT = 102099;
const MODULE = 'shelf';
const PROMPT = readFileSync(fileURLToPath(new URL('./promptStageEndpoint.md', import.meta.url)), 'utf8');
const HERE = path.dirname(fileURLToPath(import.meta.url));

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
    events: { fireFileAction() {} },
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
          file.content = value.content ?? '';
          file.status = 'changed';
          return true;
        },
        deleteFile: async (file: StoredFile) => {
          file.status = 'deleted';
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

function defs(value: unknown): string {
  return `/// <mls fileReference="_${PROJECT}_/l1/${MODULE}/x.defs.ts" enhancement="_blank"/>\nexport const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
}

const CRATES = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/crates.defs.ts" enhancement="_blank"/>

export interface BinRow { id: string; code: string }

export interface CratesContracts {
  /**
   * Purpose: List crates.
   * Input: The page and the code.
   * Processing: Pages the rows.
   * Output: The page of crates.
   */
  '${MODULE}.crates.listCrates': {
    kind: 'qry';
    input: { page: number; pageSize: number; code: string };
    output: { items: BinRow[]; page: number; pageSize: number; hasMore: boolean };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
}
`;

const CONTRACT = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/bins.defs.ts" enhancement="_blank"/>

export interface BinRow { id: string; code: string }

export interface BinsContracts {
  /**
   * Purpose: List bins.
   * Input: The page and the code.
   * Processing: Pages the rows.
   * Output: The page of bins.
   */
  '${MODULE}.bins.listBins': {
    kind: 'qry';
    input: { page: number; pageSize: number; code: string };
    output: { items: BinRow[]; page: number; pageSize: number; hasMore: boolean };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
  /**
   * Purpose: Save a bin.
   * Input: The code.
   * Processing: Writes the code.
   * Output: Whether the write finished.
   */
  '${MODULE}.bins.saveBin': {
    kind: 'cmd';
    writes: 'Bin.create';
    input: { code: string };
    output: { ok: boolean };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['keep']; scope: 'organization' };
  };
}
`;

const DOMAIN = defs({ artifactType: 'l1DomainErrors', artifactId: 'errors', data: { errors: [] } });
const PORT = defs({ artifactType: 'l1Port', artifactId: 'BinPort', data: { functions: [{ name: 'create', returns: 'Bin', sentence: 'Creates a bin.', writeFields: ['code'] }] } });

function l4(files: Record<string, StoredFile>): void {
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bins', extension: '.defs.ts' }, CONTRACT);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, defs({
    entityId: 'Bin', title: 'Bin', description: 'A bin', kind: 'record', class: 'Bin', roleTag: `${MODULE}.Bin`, rules: ['codeUnique'],
    record: { fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' } } }, capabilities: {},
  }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, defs({ rules: { codeUnique: 'The code is unique.' } }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, defs({
    actors: [{ actorId: 'clerk', title: 'Clerk', description: 'A clerk', personEntity: '' }],
    grants: [
      { grantId: 'see', actorRef: 'clerk', title: 'See', description: 'See', entityRefs: ['Bin'], dataScope: { mode: 'organization', description: 'All' }, disclosure: { mode: 'fullRecord', description: 'All' } },
      { grantId: 'keep', actorRef: 'clerk', title: 'Keep', description: 'Keep', entityRefs: ['Bin'], dataScope: { mode: 'organization', description: 'All' }, disclosure: { mode: 'fullRecord', description: 'All' } },
    ],
  }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' }, defs({ outbound: [] }));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'errors', extension: '.defs.ts' }, DOMAIN);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'BinPort', extension: '.defs.ts' }, PORT);
  seed(files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/endpoints', shortName: 'promptStageEndpoint', extension: '.md' }, PROMPT);
}

function context(): mls.msg.ExecutionContext {
  const root: mls.msg.AIAgentStep = {
    type: 'agent', stepId: 1, interaction: null, stepTitle: 'defs', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  return {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content: '', senderId: 'u' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
}

async function recorded(files: Record<string, StoredFile>, stage3 = false): Promise<void> {
  const doc = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: 'layer_3_domain/errors.defs.ts', sha256: await sha256Hex(DOMAIN) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: 'layer_2_application/ports/BinPort.defs.ts', sha256: await sha256Hex(PORT) }], finishedAt: 't', complete: true },
      ...(stage3 ? [{ n: 3, files: [], finishedAt: 't', unitsDone: [], complete: true }] : []),
    ],
  };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc, null, 2)}\n`);
}

function stagesDoc(files: Record<string, StoredFile>): StagesDocument {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })];
  return JSON.parse(file.content) as StagesDocument;
}

function report(files: Record<string, StoredFile>): { cost: number; calls: number; notes?: string[]; queue?: string[]; units: Array<{ name: string; gate: string; calls: number; packageChars?: number; noModelCall?: boolean; signature: string; answer?: unknown }> } {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' })];
  return JSON.parse(file.content);
}

function parentOf(ctx: mls.msg.ExecutionContext): mls.msg.AIAgentStep {
  return ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
}

async function openStage(command: string): Promise<{ prepared: mls.msg.AgentIntent[]; step?: mls.msg.AIAgentStep }> {
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stepIntent);
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stepIntent.step as mls.msg.AIAgentStep, 1);
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  return { prepared, step: planted?.step as mls.msg.AIAgentStep | undefined };
}

function answerFor(_routeId: string): { needs: string[] } {
  return {
    needs: ['From input.code, I need the code of the matching record.'],
  };
}

function fanMode(step: mls.msg.AIAgentStep | undefined): { args: string[]; maxParallel: number } {
  return (step as { executionMode?: { args: string[]; maxParallel: number } } | undefined)?.executionMode ?? { args: [], maxParallel: 0 };
}

/** The host child: `prompt` is the route id, the parent keeps the JSON, `before` receives `args`, `after` does not. */
function childStep(fan: mls.msg.AIAgentStep, unit: string): mls.msg.AIAgentStep {
  return { ...fan, prompt: unit } as mls.msg.AIAgentStep;
}

function withAnswer(step: mls.msg.AIAgentStep, answer: unknown, cost = 0.01): mls.msg.AIAgentStep {
  step.interaction = {
    model: 'test',
    cost,
    payload: [{ type: 'function', function: { name: 'writeEndpointNeeds', arguments: answer } }],
  } as mls.msg.AIAgentStep['interaction'];
  return step;
}

test('runner asks every route once, even a route that only writes, and writes no endpoint def before an answer', async () => {
  const { files } = installStudio();
  l4(files);
  const result = await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(result.files.some(file => file.path.includes('/http_controllers/')), false, 'no endpoint def is written before an answer');
  assert.ok(result.files.some(file => file.path === 'layer_1_external/auth/authorityMap.defs.ts'));
  assert.equal(result.modelStep?.planning?.planId, 'stage3-endpoint');
  assert.equal(fanMode(result.modelStep).maxParallel, 10);
  const queue = (report(files) as { queue?: string[] }).queue ?? [];
  assert.deepEqual(fanMode(result.modelStep).args, queue);
  const system = (result.modelStep?.interaction as { input?: Array<{ content?: string }> } | null)?.input?.[0]?.content ?? '';
  assert.match(system, /^<!-- modelType: agent -->/u);
  assert.equal(result.modelStep?.nextSteps?.[0]?.planning?.planId, 'stage3-join');
  assert.deepEqual(result.finishedUnits, []);
  assert.deepEqual([...queue].sort(), [`${MODULE}.bins.listBins`, `${MODULE}.bins.saveBin`]);
});

test('stage 3 notes what the L1 stages do not generate', async () => {
  const { files } = installStudio();
  l4(files);
  assert.deepEqual((await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] })).notes, []);
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' }, defs({
    outbound: [], inbound: [{ id: 'crateArrived', description: 'A crate arrived.' }],
  }));
  const result = await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.deepEqual(result.notes, ['Not generated by the L1 stages: arrival crateArrived.']);
});

test('a use-case report left under the same file name is not read as this stage report', async () => {
  const { files } = installStudio();
  l4(files);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, units: [{ name: 'oldCase', model: 'x', cost: 3.27, calls: 4, ms: 1, gate: 'accepted', errors: [], attempts: [] }], cost: 3.27, calls: 9, notes: ['old'], task: 't', taskCalls: 9, queue: [], deferred: [],
  })}\n`);
  const result = await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.ok(result.modelStep);
  const saved = report(files) as { cost: number; calls: number; stage?: string; units: Array<{ name: string }> };
  assert.equal(saved.stage, 'endpoints');
  assert.equal(saved.cost, 0);
  assert.equal(saved.units.some(unit => unit.name === 'oldCase'), false);
});

test('a right answer is accepted and plants the next route; the same signature is not called again', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.equal(opened.step?.planning?.planId, 'stage3-endpoint');
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const unit = fanMode(fan).args[0] ?? '';
  const child = childStep(fan, unit);
  const ready = await agent.beforePromptStep!(meta(), ctx, fan, child, 2, unit);
  assert.equal(ready[0]?.type, 'prompt_ready');
  const readyPrompt = ready[0] as { humanPrompt?: string };
  assert.match(readyPrompt.humanPrompt ?? '', /"contract"/u);
  assert.match(readyPrompt.humanPrompt ?? '', /The page and the code\./u, 'the Input of the L2 JSDoc is in the package');
  assert.match(readyPrompt.humanPrompt ?? '', /"inputType"/u);
  assert.equal((readyPrompt.humanPrompt ?? '').includes('candidateRules'), false);
  assert.match(readyPrompt.humanPrompt ?? '', /"ruleIds"/u);
  const readyTool = ready[0] as { tools?: Array<{ function: { name: string; parameters: { required?: string[]; additionalProperties?: boolean; properties?: Record<string, unknown> } } }> };
  const parameters = readyTool.tools?.[0]?.function.parameters;
  assert.equal(readyTool.tools?.[0]?.function.name, 'writeEndpointNeeds');
  assert.deepEqual(parameters?.required, ['needs']);
  assert.equal(parameters?.additionalProperties, false);
  assert.deepEqual(Object.keys(parameters?.properties ?? {}).sort(), ['needs']);
  const answered = withAnswer(child, answerFor(unit));
  const after = await agent.afterPromptStep!(meta(), ctx, fan, answered, 3);
  const status = after.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.match(status?.traceMsg ?? '', /Accepted/u);
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  const accepted = report(files).units.find(row => row.name === unit);
  assert.equal(accepted?.gate, 'accepted');
  assert.equal(typeof accepted?.packageChars, 'number');
  assert.ok((accepted?.packageChars ?? 0) > 0, 'packageChars is on the route row');
  assert.equal(JSON.stringify(report(files)).includes('"answer"'), false);
  assert.match(defText(files, 'bins'), /From input\.code, I need the code of the matching record\./u);
  const again = await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(again.finishedUnits?.includes(unit), true, 'the accepted route is reused by signature');
  assert.equal(fanMode(again.modelStep).args.includes(unit), false, 'the reused route is not asked again');
});

test('an accepted row whose def has no prose is asked again, never kept empty', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const unit = fanMode(fan).args[0] ?? '';
  const child = childStep(fan, unit);
  await agent.beforePromptStep!(meta(), ctx, fan, child, 2, unit);
  await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(child, answerFor(unit)), 3);
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  const key = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'bins', extension: '.defs.ts' });
  files[key]!.content = files[key]!.content.replace(/"needs": \[[^\]]*\]/u, '"needs": []');
  const again = await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(again.finishedUnits?.includes(unit), false, 'an empty def is not a kept answer');
  assert.equal(fanMode(again.modelStep).args.includes(unit), true);
});

test('a wrong answer asks for a repair with the exact error, and the second refusal fails the route', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const unit = fanMode(fan).args.find(name => name.endsWith('listBins')) ?? '';
  const child = childStep(fan, unit);
  await agent.beforePromptStep!(meta(), ctx, fan, child, 2, unit);
  const bad = withAnswer(child, { needs: [] });
  const repaired = await agent.afterPromptStep!(meta(), ctx, fan, bad, 3);
  assert.equal(repaired.some(item => item.type === 'add-step'), false, 'a child does not open the next route');
  const repairStatus = repaired.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.match(repairStatus?.traceMsg ?? '', /needs: at least one sentence/u);
  const join = opened.prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage3-join');
  assert.ok(join);
  const wave = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), join.step as mls.msg.AIAgentStep, 4);
  const repairFan = wave.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && Boolean((intent as { executionMode?: { args?: string[] } }).executionMode));
  assert.deepEqual(repairFan?.executionMode?.args, [unit]);
  const repair = childStep(repairFan?.step as mls.msg.AIAgentStep, unit);
  const ready = await agent.beforePromptStep!(meta(), ctx, repairFan?.step as mls.msg.AIAgentStep, repair, 5, unit);
  assert.match((ready[0] as { humanPrompt?: string }).humanPrompt ?? '', /needs: at least one sentence/u);
  const second = withAnswer(repair, { needs: [] });
  await agent.afterPromptStep!(meta(), ctx, repairFan?.step as mls.msg.AIAgentStep, second, 6);
  const joinAgain = wave.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage3-join-2');
  assert.ok(joinAgain);
  const closed = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), joinAgain.step as mls.msg.AIAgentStep, 7);
  assert.equal(closed.some(item => (item as { executionMode?: unknown }).executionMode), false);
  assert.equal(report(files).units.find(row => row.name === unit)?.gate, 'failed');
});

test('a child of a new task leaves the shared report of the earlier task as it was', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const row = report(files);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' }, `${JSON.stringify({ ...row, cost: 3.05, task: 'earlier', taskCalls: 4, taskCost: 3.05 }, null, 2)}\n`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const ready = await agent.beforePromptStep!(meta(), ctx, fan, childStep(fan, fanMode(fan).args[0] ?? ''), 2, fanMode(fan).args[0] ?? '');
  assert.equal(ready.some(intent => intent.type === 'prompt_ready'), true);
  const saved = report(files) as { cost: number; task: string; taskCost: number };
  assert.equal(saved.cost, 3.05);
  assert.equal(saved.task, 'earlier', 'the child does not write the shared report');
  assert.equal(saved.taskCost, 3.05);
});

/** The bins contract with `total` more list routes. */
function manyRoutes(total: number): string {
  const routes = Array.from({ length: total }, (_, index) => `  /**
   * Purpose: List bins ${index}.
   * Input: The code.
   * Processing: Reads the rows.
   * Output: The bins.
   */
  '${MODULE}.bins.listBins${index}': {
    kind: 'qry';
    input: { code: string };
    output: { items: BinRow[] };
    rules: ['codeUnique'];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
`).join('');
  return CONTRACT.replace('export interface BinsContracts {\n', `export interface BinsContracts {\n${routes}`);
}

test('d1_566 s1: stage 3 passes 40 routes and US$ 2, and no route is asked a third time', async () => {
  const { files } = installStudio();
  l4(files);
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bins', extension: '.defs.ts' }, manyRoutes(43));
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const agent = createAgent();
  const ctx = context();
  const routes = fanMode(opened.step).args;
  assert.equal(routes.length, 45);
  const [once, twice] = [routes[0] ?? '', routes[1] ?? ''];
  const asked = new Map<string, number>();
  let fan = opened.step as mls.msg.AIAgentStep;
  let join = opened.prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage3-join')?.step as mls.msg.AIAgentStep | undefined;
  let args: string[] = routes;
  let trace = '';
  while (join) {
    for (const unit of args) {
      const child = childStep(fan, unit);
      const ready = await agent.beforePromptStep!(meta(), ctx, fan, child, 2, unit);
      assert.equal(ready[0]?.type, 'prompt_ready', `${unit}: ${JSON.stringify(ready)}`);
      asked.set(unit, (asked.get(unit) ?? 0) + 1);
      const refuse = unit === twice || (unit === once && asked.get(unit) === 1);
      await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(child, refuse ? { needs: [] } : answerFor(unit), 0.06), 3);
    }
    const planted = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), join, 4);
    trace = (planted.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status'))?.traceMsg ?? '';
    const added = planted.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
    args = (added[0] as unknown as { executionMode?: { args: string[] } } | undefined)?.executionMode?.args ?? [];
    fan = added[0]?.step as mls.msg.AIAgentStep;
    join = added[1]?.step as mls.msg.AIAgentStep | undefined;
  }
  assert.equal(trace, `Stage 3 of ${MODULE} is settled.`);
  assert.equal(asked.size, 45);
  assert.equal(asked.get(once), 2);
  assert.equal(asked.get(twice), 2);
  assert.equal([...asked.values()].reduce((sum, count) => sum + count, 0), 47);
  const saved = report(files) as ReturnType<typeof report> & { taskCalls: number; taskCost: number };
  assert.equal(saved.taskCalls, 47);
  assert.ok(saved.taskCost > 2 && saved.cost > 2, `${saved.taskCost} ${saved.cost}`);
  assert.equal(saved.units.filter(row => row.gate === 'accepted').length, 44);
  assert.equal(saved.units.find(row => row.name === twice)?.gate, 'failed');
});

test('stage 4 starts only when stage 3 is complete', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const missing = await openStage(`@@agentDefsL1 ${MODULE} /stage 4`);
  const status = missing.prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.match(status?.traceMsg ?? '', /stage 3 is not recorded/u);
  assert.equal(missing.step, undefined);
});

test('stage 3 of the fixture module closes through the agent hooks', async () => {
  const { files } = installStudio();
  const moduleName = 'manutencaoFrota';
  const root = path.join(HERE, 'fixtures', 'frota');
  const tree = readTree(root);
  const stage1: string[] = [];
  const stage2: string[] = [];
  for (const file of tree) {
    const placed = place(file.path);
    if (!placed) continue;
    seed(files, { project: PROJECT, ...placed }, file.text);
    if (placed.level === 1 && file.path.includes('/layer_3_domain/')) stage1.push(relOf(file.path));
    if (placed.level === 1 && file.path.includes('/ports/')) stage2.push(relOf(file.path));
  }
  seed(files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/endpoints', shortName: 'promptStageEndpoint', extension: '.md' }, PROMPT);
  const doc = {
    module: moduleName,
    stages: [
      { n: 1, files: await Promise.all(stage1.sort().map(async item => ({ path: item, sha256: await sha256Hex(textOf(files, 1, moduleName, item)) }))), finishedAt: 't', complete: true },
      { n: 2, files: await Promise.all(stage2.sort().map(async item => ({ path: item, sha256: await sha256Hex(textOf(files, 1, moduleName, item)) }))), finishedAt: 't', complete: true },
    ],
  };
  seed(files, { project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc, null, 2)}\n`);
  const inventory = inventoryFromFiles(tree);
  const stageFiles = tree.filter(file => file.path.startsWith('l1/'));
  const plan = buildEndpointRequests(inventory, stageFiles.filter(file => file.path.includes('/layer_3_domain/')), stageFiles.filter(file => file.path.includes('/ports/')));
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${moduleName} /stage 3`);
  const stageStep = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.ok(stageStep);
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stageStep.step as mls.msg.AIAgentStep, 1);
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && Boolean((intent as { executionMode?: unknown }).executionMode));
  assert.ok(planted);
  assert.equal(planted.executionMode?.maxParallel, 10);
  assert.match(((planted.step.interaction as { input?: Array<{ content?: string }> } | null)?.input?.[0]?.content) ?? '', /^<!-- modelType: agent -->/u);
  let guard = 0;
  const seenModes = new Set<string>();
  for (const unit of planted.executionMode?.args ?? []) {
    guard += 1;
    const route = plan.routes.find(item => item.routeId === unit);
    assert.ok(route, unit);
    const child = childStep(planted.step as mls.msg.AIAgentStep, unit);
    const ready = await agent.beforePromptStep!(meta(), ctx, planted.step as mls.msg.AIAgentStep, child, guard * 2, unit);
    const prompt = ready.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
    const pack = JSON.parse(prompt?.humanPrompt ?? '{}') as {
      context?: string;
      l4?: Array<{ entityId: string; fields: Array<{ values?: string[] }> }>;
      access?: unknown;
      slices?: Array<{ key: string }>;
    };
    if (guard === 1) {
      assert.equal(pack.context, 'actor and session come from ctx');
      assert.deepEqual((pack.l4 ?? []).map(entity => entity.entityId).sort(), inventory.entities.map(entity => entity.entityId).sort());
      const values = (pack.l4 ?? []).flatMap(entity => entity.fields.flatMap(field => field.values ?? []));
      assert.ok(values.includes('preventivaVencida'), 'an enum field carries its L4 values');
    }
    const expected = route.actors.map(actor => {
      const personEntity = inventory.actors.find(item => item.actorId === actor)?.personEntity;
      return {
        actor,
        ...(personEntity ? { personEntity } : {}),
        grants: inventory.grants
          .filter(grant => grant.actorRef === actor)
          .map(grant => ({ grantId: grant.grantId, entities: grant.entityRefs, mode: grant.scopeMode, description: grant.scopeDescription })),
      };
    });
    assert.deepEqual(pack.access, expected, unit);
    for (const row of expected) for (const grant of row.grants) seenModes.add(grant.mode);
    for (const slice of pack.slices ?? []) assert.equal('actorScope' in slice, false, unit);
    const answer = answerFor(unit);
    const after = await agent.afterPromptStep!(meta(), ctx, planted.step as mls.msg.AIAgentStep, withAnswer(child, answer), guard * 2 + 1);
    const status = after.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    if (status?.status === 'failed') throw new Error(status.traceMsg || 'route failed');
    assert.equal(after.some(item => item.type === 'add-step'), false);
  }
  await joinStageEndpoints(PROJECT, moduleName, 'task-1');
  const stored = JSON.parse(files[fileKey({ project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })].content) as StagesDocument;
  const stage3 = stored.stages.find(item => item.n === 3);
  assert.deepEqual([...seenModes].sort(), ['custom', 'organization']);
  const stageReport = JSON.parse(files[fileKey({ project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' })].content) as { units: Array<{ packageChars?: number }> };
  assert.ok(stageReport.units.every(unit => (unit.packageChars ?? 0) > 0));
  assert.equal(JSON.stringify(stageReport).includes('"answer"'), false);
  assert.equal(stage3?.complete, true);
  assert.ok(stage3?.files.some(file => file.path.startsWith('layer_1_external/http_controllers/')));
  assert.ok(files[fileKey({ project: PROJECT, level: 1, folder: `${moduleName}/layer_1_external/http_controllers`, shortName: 'inicio_motorista', extension: '.defs.ts' })]?.content.includes('l1Endpoint'));
});

test('d1_489 s10c: stage 3 redo queues only the named routes, keeps the cost, and closes on the real command', async () => {
  const { files } = installStudio();
  l4(files);
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'crates', extension: '.defs.ts' }, CRATES);
  await recorded(files);
  const agent = createAgent();
  const ctx = context();
  const keptId = `${MODULE}.crates.listCrates`;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 3`);
  const stageStep = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.ok(stageStep);
  const prepared = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), stageStep.step as mls.msg.AIAgentStep, 1);
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && Boolean((intent as { executionMode?: unknown }).executionMode));
  assert.ok(planted);
  let guard = 0;
  for (const unit of planted.executionMode?.args ?? []) {
    guard += 1;
    const child = childStep(planted.step as mls.msg.AIAgentStep, unit);
    await agent.beforePromptStep!(meta(), ctx, planted.step as mls.msg.AIAgentStep, child, guard * 2, unit);
    const after = await agent.afterPromptStep!(meta(), ctx, planted.step as mls.msg.AIAgentStep, withAnswer(child, answerFor(unit), 0.2), guard * 2 + 1);
    const status = after.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    if (status?.status === 'failed') throw new Error(status.traceMsg || 'route failed');
  }
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  const before = report(files);
  const keptRow = before.units.find(unit => unit.name === keptId);
  assert.equal(keptRow?.gate, 'accepted');
  assert.equal(keptRow?.answer, undefined);
  const keptDef = defText(files, 'crates');
  const priorCost = before.cost;
  assert.ok(priorCost > 0);

  // The L4 moves after the round (a new field on an entity), so every route signature moves: a route the redo keeps stays accepted and its def stays.
  const binKey = fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' });
  files[binKey].content = files[binKey].content.replace('"code": {', '"label": {\n            "type": "string"\n          },\n          "code": {');
  assert.ok(files[binKey].content.includes('"label"'));
  const redo = await openStage(`@@agentDefsL1 ${MODULE} /stage 3 redo bins.listBins,${MODULE}.bins.saveBin`);
  const queued = report(files);
  assert.deepEqual(queued.queue, [`${MODULE}.bins.listBins`, `${MODULE}.bins.saveBin`]);
  assert.equal(queued.queue.includes(keptId), false);
  assert.equal(queued.units.find(unit => unit.name === keptId)?.gate, 'accepted');
  assert.equal(queued.units.find(unit => unit.name === keptId)?.answer, undefined);
  assert.equal(defText(files, 'crates'), keptDef);
  assert.equal(queued.cost, priorCost);
  assert.equal(stagesDoc(files).stages.find(item => item.n === 3)?.complete, false);

  const unknown = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /stage 3 redo missing.route`);
  const unknownStep = unknown.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.ok(unknownStep);
  const refused = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), unknownStep.step as mls.msg.AIAgentStep, 2);
  const refusedStatus = refused.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.match(refusedStatus?.traceMsg ?? '', /unknown route missing\.route/u);

  assert.ok(redo.step);
  const redoFan = redo.prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && Boolean((intent as { executionMode?: unknown }).executionMode));
  assert.deepEqual(redoFan?.executionMode?.args, [`${MODULE}.bins.listBins`, `${MODULE}.bins.saveBin`]);
  guard = 0;
  for (const unit of redoFan?.executionMode?.args ?? []) {
    guard += 1;
    const child = childStep(redoFan?.step as mls.msg.AIAgentStep, unit);
    await agent.beforePromptStep!(meta(), ctx, redoFan?.step as mls.msg.AIAgentStep, child, guard * 2, unit);
    const after = await agent.afterPromptStep!(meta(), ctx, redoFan?.step as mls.msg.AIAgentStep, withAnswer(child, answerFor(unit), 0.05), guard * 2 + 1);
    const status = after.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    if (status?.status === 'failed') throw new Error(status.traceMsg || 'redo route failed');
  }
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  const closed = stagesDoc(files).stages.find(item => item.n === 3);
  assert.equal(closed?.complete, true);
  assert.ok(Math.abs(report(files).cost - (priorCost + 0.1)) < 1e-9);
  const stage4 = await openStage(`@@agentDefsL1 ${MODULE} /stage 4`);
  const stage4Status = stage4.prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.doesNotMatch(stage4Status?.traceMsg ?? '', /stage \d+ file changed/u);
});

test('the endpoint prompt states prose needs and drops the old answer fields', () => {
  assert.match(PROMPT, /^Say what the route needs, even when you do not find it in the L4\. Whether the L4 is enough is decided later, by who sees the whole module\.$/mu);
  assert.match(PROMPT, /after the write, I need the record by the created id/);
  assert.doesNotMatch(PROMPT, /\bgaps?\b|pending in Improve|Filtering in memory|`default`|`session\.\*`|port functions/u);
  assert.doesNotMatch(PROMPT, /\bpurpose\b|\bfilters\b|\bcomputed\b|\binterpretations\b|\brules\b/u);
});

test('d1_545: the package carries what the L4 gives each actor of the route, with parts or without', async () => {
  const { files } = installStudio();
  l4(files);
  const routeId = `${MODULE}.bins.saveBin`;
  const bare = `${MODULE}.bins.countBins`;
  const access = `access: { actors: ['clerk', 'guest', 'visitor']; grants: ['binOwn']; scope: 'organization' };`;
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bins', extension: '.defs.ts' }, `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/bins.defs.ts" enhancement="_blank"/>

export interface BinsContracts {
  /**
   * Purpose: Save a bin.
   * Input: The code.
   * Processing: Writes the code.
   * Output: Whether the write finished.
   */
  '${routeId}': {
    kind: 'cmd';
    writes: 'Bin.create';
    input: { code: string };
    output: { ok: boolean };
    rules: [];
    ${access}
  };
  /**
   * Purpose: Count.
   * Input: None.
   * Processing: Counts.
   * Output: The total.
   */
  '${bare}': {
    kind: 'qry';
    input: {};
    output: { total: number };
    rules: [];
    ${access}
  };
}
`);
  const grant = (grantId: string, actorRef: string, entityRefs: string[], mode: string) => ({
    grantId, actorRef, title: grantId, description: grantId, entityRefs,
    dataScope: { mode, description: `Scope of ${grantId}.` }, disclosure: { mode: 'fullRecord', description: 'All' },
  });
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, defs({
    actors: ['clerk', 'guest', 'visitor', 'auditor'].map(actorId => ({ actorId, title: actorId, description: actorId, personEntity: actorId === 'guest' ? 'Visitor' : '' })),
    grants: [
      grant('binOwn', 'clerk', ['Bin', 'Lid'], 'own'),
      grant('binAssigned', 'clerk', ['Bin'], 'assigned'),
      grant('binRelated', 'clerk', ['Bin'], 'related'),
      grant('binPublic', 'guest', ['Bin'], 'public'),
      grant('binOrganization', 'guest', ['Bin'], 'organization'),
      grant('binCustom', 'guest', ['Bin'], 'custom'),
      grant('binOther', 'auditor', ['Bin'], 'organization'),
    ],
  }));
  const row = (grantId: string, entities: string[], mode: string) => ({ grantId, entities, mode, description: `Scope of ${grantId}.` });
  const expected = [
    { actor: 'clerk', grants: [row('binOwn', ['Bin', 'Lid'], 'own'), row('binAssigned', ['Bin'], 'assigned'), row('binRelated', ['Bin'], 'related')] },
    { actor: 'guest', personEntity: 'Visitor', grants: [row('binPublic', ['Bin'], 'public'), row('binOrganization', ['Bin'], 'organization'), row('binCustom', ['Bin'], 'custom')] },
    { actor: 'visitor', grants: [] },
  ];
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  for (const [id, parts] of [[routeId, 1], [bare, 0]] as const) {
    const ready = await agent.beforePromptStep!(meta(), ctx, fan, childStep(fan, id), 2, id);
    const pack = JSON.parse((ready[0] as { humanPrompt?: string }).humanPrompt ?? '') as { access: unknown; slices: unknown[] };
    assert.equal(pack.slices.length, parts, id);
    assert.deepEqual(pack.access, expected, id);
  }
});

test('d1_528 s3: an old route file that still has gaps is read, and the field is ignored', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files, true);
  await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const old = JSON.stringify({
    gate: 'accepted', errors: [], attempts: [{ n: 1, errors: [], cost: 0.01, model: 'test', ms: 1 }], calls: 1, cost: 0.01, model: 'test', ms: 1,
    needs: ['From input.code, I need the code of the matching record.'],
    gaps: [{ what: 'the L4 does not define tint', basedOn: ['tint'] }], improveAttempt: 0, raw: '{}',
  });
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/stage3`, shortName: 'bins--listBins', extension: '.json' }, old);
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  assert.equal(report(files).units.find(row => row.name === `${MODULE}.bins.listBins`)?.gate, 'accepted');
  assert.match(defText(files, 'bins'), /From input\.code, I need the code of the matching record\./u);
  assert.equal(defText(files, 'bins').includes('tint'), false);
  assert.equal(Object.values(files).some(file => file.shortName === 'improve' || file.shortName === 'improveNotes'), false, 'stage 3 writes no Improve and no notebook');
});

test('interleaved route hooks keep both proses, and one join matches the sequential defs', async () => {
  const list = `${MODULE}.bins.listBins`;
  const save = `${MODULE}.bins.saveBin`;
  const crate = `${MODULE}.crates.listCrates`;
  const answers = new Map<string, { needs: string[] }>([
    [list, { needs: ['From input.code, I need the code of the matching record.'] }],
    [save, { needs: ['After the write, I need the record by the created id.'] }],
    [crate, { needs: ['From input.code, I need the crate code of the matching record.'] }],
  ]);
  const costs = new Map([[list, 0.11], [save, 0.22], [crate, 0.33]]);

  async function stage(joinEach: boolean): Promise<{ bins: string; crates: string; cost: number }> {
    const { files } = installStudio();
    l4(files);
    seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'crates', extension: '.defs.ts' }, CRATES);
    await recorded(files);
    const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
    const before = JSON.stringify(report(files));
    const agent = createAgent();
    const ctx = context();
    const parent = opened.step as mls.msg.AIAgentStep;
    const steps = [list, save, crate].map(unit => ({ ...(opened.step as mls.msg.AIAgentStep), prompt: unit }));
    if (joinEach) {
      for (const [index, step] of steps.entries()) {
        const unit = String(step.prompt);
        await agent.beforePromptStep!(meta(), ctx, parent, step, index + 1, unit);
        await agent.afterPromptStep!(meta(), ctx, parent, withAnswer(step, answers.get(unit), costs.get(unit)), index + 20);
        await joinStageEndpoints(PROJECT, MODULE, 'task-1');
      }
    } else {
      let release: () => void = () => {};
      const hold = new Promise<void>(resolve => { release = resolve; });
      const running = steps.map(async (step, index) => {
        const unit = String(step.prompt);
        const pending = agent.beforePromptStep!(meta(), ctx, parent, step, index + 1, unit);
        await hold;
        await pending;
        await agent.afterPromptStep!(meta(), ctx, parent, withAnswer(step, answers.get(unit), costs.get(unit)), index + 20);
      });
      release();
      await Promise.all(running);
    }
    if (!joinEach) {
      assert.equal(JSON.stringify(report(files)), before, 'children do not write the shared report');
      await joinStageEndpoints(PROJECT, MODULE, 'task-1');
    }
    const saved = report(files);
    for (const routeId of [list, save, crate]) {
      const shortName = routeId.slice(`${MODULE}.`.length).replaceAll('.', '--');
      assert.equal(shortName.includes('.'), false);
      const stored = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/stage3`, shortName, extension: '.json' })];
      assert.equal(stored?.shortName, shortName);
      assert.match(stored?.content ?? '', /"gate": "accepted"/u);
      assert.equal(files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1/stage3`, shortName: routeId, extension: '.json' })], undefined);
    }
    return { bins: defText(files, 'bins'), crates: defText(files, 'crates'), cost: saved.cost };
  }

  const sequential = await stage(true);
  const parallel = await stage(false);
  assert.equal(parallel.bins, sequential.bins);
  assert.equal(parallel.crates, sequential.crates);
  assert.match(parallel.bins, /From input\.code, I need the code of the matching record\./u);
  assert.match(parallel.bins, /After the write, I need the record by the created id\./u);
  assert.match(parallel.crates, /From input\.code, I need the crate code of the matching record\./u);
  assert.ok(Math.abs(parallel.cost - 0.66) < 1e-9);
});

test('a resume requeues an accepted route whose signature moved and counts the new attempt', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const unit = fanMode(fan).args.find(name => name.endsWith('listBins')) ?? '';
  const other = fanMode(fan).args.find(name => name !== unit) ?? '';
  const child = childStep(fan, unit);
  await agent.beforePromptStep!(meta(), ctx, fan, child, 2, unit);
  await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(child, answerFor(unit), 0.2), 3);
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  const binKey = fileKey({ project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' });
  files[binKey].content = files[binKey].content.replace('"code": {', '"label": {\n            "type": "string"\n          },\n          "code": {');
  const again = await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [other] });
  assert.equal(again.finishedUnits?.includes(unit), false);
  assert.equal(fanMode(again.modelStep).args.includes(unit), true);
  const queued = report(files) as { units: Array<{ name: string; cost: number; calls: number; attempts: unknown[] }> };
  const kept = queued.units.find(item => item.name === unit);
  assert.equal(kept?.calls, 0);
  assert.deepEqual(kept?.attempts, []);
  assert.ok(Math.abs((kept?.cost ?? 0) - 0.2) < 1e-9);
  const nextFan = again.modelStep as mls.msg.AIAgentStep;
  const next = childStep(nextFan, unit);
  await agent.beforePromptStep!(meta(), ctx, nextFan, next, 4, unit);
  await agent.afterPromptStep!(meta(), ctx, nextFan, withAnswer(next, answerFor(unit), 0.05), 5);
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  const saved = report(files) as { units: Array<{ name: string; cost: number; calls: number }> };
  const row = saved.units.find(item => item.name === unit);
  assert.equal(row?.calls, 1);
  assert.ok(Math.abs((row?.cost ?? 0) - 0.25) < 1e-9);
});

function defText(files: Record<string, StoredFile>, page: string): string {
  return files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: page, extension: '.defs.ts' })]?.content ?? '';
}

const PAGES_FOLDER = `${MODULE}/layer_1_external/http_controllers`;

/** Runs a stage 3 command to its join, with the model answering `needs` for each route it asks. Returns the routes asked. */
async function answerStage(command: string, needs: (routeId: string) => string): Promise<string[]> {
  const opened = await openStage(command);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const asked = fanMode(fan).args;
  for (const unit of asked) {
    const child = childStep(fan, unit);
    await agent.beforePromptStep!(meta(), ctx, fan, child, 2, unit);
    await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(child, { needs: [needs(unit)] }), 3);
  }
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  return asked;
}

/** What the close of stage 4 does with the pages: fill the use cases of each route, judge the `.ts`, write. Returns the `.ts` deleted. */
async function closePages(files: Record<string, StoredFile>, usecaseOf: (routeId: string) => string): Promise<string[]> {
  const controllers = ['bins', 'crates'].map(page => ({ path: `l1/${MODULE}/layer_1_external/http_controllers/${page}.defs.ts`, text: defText(files, page) }));
  const candidates = controllers.flatMap(file => [...file.text.matchAll(/"route": "([^"]+)"/gu)].map(match => ({ route: match[1]!, usecases: [usecaseOf(match[1]!)] })));
  const known = candidates.map(item => `layer_2_application/usecases/${item.usecases[0]}.defs.ts`);
  const closed = closeCases(controllers, candidates, known);
  assert.deepEqual(closed.errors, []);
  const gone: string[] = [];
  for (const file of closed.files) {
    const dropped = await dropTsOfMovedDef(PROJECT, MODULE, file.path, file.content);
    if (dropped) gone.push(dropped);
    const page = file.path.slice(file.path.lastIndexOf('/') + 1, -'.defs.ts'.length);
    seed(files, { project: PROJECT, level: 1, folder: PAGES_FOLDER, shortName: page, extension: '.defs.ts' }, file.content);
  }
  return gone;
}

function seedPageCode(files: Record<string, StoredFile>): void {
  for (const page of ['bins', 'crates']) seed(files, { project: PROJECT, level: 1, folder: PAGES_FOLDER, shortName: page, extension: '.ts' }, `code of ${page}`);
}

function pageCode(files: Record<string, StoredFile>): string[] {
  return ['bins', 'crates'].filter(page => files[fileKey({ project: PROJECT, level: 1, folder: PAGES_FOLDER, shortName: page, extension: '.ts' })]?.status !== 'deleted');
}

async function closedWorld(): Promise<Record<string, StoredFile>> {
  const { files } = installStudio();
  l4(files);
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'crates', extension: '.defs.ts' }, CRATES);
  await recorded(files);
  await answerStage(`@@agentDefsL1 ${MODULE} /stage 3`, () => 'I need the code.');
  assert.deepEqual(await closePages(files, () => 'keep'), []);
  seedPageCode(files);
  return files;
}

test('d1_552 s2: stages 3 and 4 redone with the same result delete no page .ts', async () => {
  const files = await closedWorld();
  const before = [defText(files, 'bins'), defText(files, 'crates')];
  const asked = await answerStage(`@@agentDefsL1 ${MODULE} /stage 3 reopen`, () => 'I need the code.');
  assert.equal(asked.length, 3, 'the reopen asks every route again');
  assert.doesNotMatch(defText(files, 'bins'), /"keep"/u, 'between the stages the page is open');
  assert.deepEqual(pageCode(files), ['bins', 'crates']);
  assert.deepEqual(await closePages(files, () => 'keep'), []);
  assert.deepEqual([defText(files, 'bins'), defText(files, 'crates')], before);
  assert.deepEqual(pageCode(files), ['bins', 'crates']);
});

test('d1_552 s2: a route with other needs or other use cases deletes only the .ts of its page', async () => {
  const needs = await closedWorld();
  await answerStage(`@@agentDefsL1 ${MODULE} /stage 3 redo bins.listBins`, () => 'I need the label.');
  // A second open write before the close does not replace what the page was.
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  assert.deepEqual(pageCode(needs), ['bins', 'crates'], 'an open page deletes nothing');
  assert.deepEqual(await closePages(needs, () => 'keep'), ['layer_1_external/http_controllers/bins.ts']);
  assert.deepEqual(pageCode(needs), ['crates']);

  const cases = await closedWorld();
  assert.deepEqual(await closePages(cases, route => route.endsWith('.listCrates') ? 'other' : 'keep'), ['layer_1_external/http_controllers/crates.ts']);
  assert.deepEqual(pageCode(cases), ['bins']);
});

function readTree(root: string): DefsFile[] {
  const out: DefsFile[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      out.push({ path: path.relative(root, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

function place(rel: string): { level: number; folder: string; shortName: string; extension: string } | undefined {
  const match = /^l(\d)\/(.+)\/([^/]+)\.defs\.ts$/u.exec(rel);
  if (!match) return undefined;
  return { level: Number(match[1]), folder: match[2] ?? '', shortName: match[3] ?? '', extension: '.defs.ts' };
}

function relOf(filePath: string): string {
  const match = /^l1\/[^/]+\/(.+)$/u.exec(filePath);
  return match?.[1] ?? filePath;
}

function textOf(files: Record<string, StoredFile>, level: number, moduleName: string, rel: string): string {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? '' : rel.slice(0, slash);
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  const file = files[fileKey({ project: PROJECT, level, folder: dir ? `${moduleName}/${dir}` : moduleName, shortName: base.slice(0, dot), extension: base.slice(dot) })];
  return file?.content ?? '';
}

function operation(operationId: string, does: string): Record<string, unknown> {
  return { operationId, kind: 'do', basis: ['rules.codeUnique'], does, refuses: [{ when: 'the code is taken', says: 'Code already used.' }], reads: ['Bin'], writes: ['Bin'] };
}

function seedPlan(files: Record<string, StoredFile>, operations: Array<Record<string, unknown>>): void {
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'backend', extension: '.json' }, JSON.stringify({
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations, tables: [],
  }));
}

/** The package of one route and the signature of its accepted row, through the hooks of the agent. */
async function packAndSignature(files: Record<string, StoredFile>, routeId: string): Promise<{ pack: Record<string, unknown>; signature: string }> {
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const child = childStep(fan, routeId);
  const ready = await agent.beforePromptStep!(meta(), ctx, fan, child, 2, routeId);
  const pack = JSON.parse((ready[0] as { humanPrompt?: string }).humanPrompt ?? '') as Record<string, unknown>;
  await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(child, answerFor(routeId)), 3);
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  return { pack, signature: report(files).units.find(row => row.name === routeId)?.signature ?? '' };
}

async function worldWith(operations?: Array<Record<string, unknown>>): Promise<{ pack: Record<string, unknown>; signature: string }> {
  const { files } = installStudio();
  l4(files);
  if (operations) seedPlan(files, operations);
  return packAndSignature(files, `${MODULE}.bins.saveBin`);
}

test('d1_544 s1: the route package has the operations of its screen and the write; a module with no plan is as before', async () => {
  const save = operation('web.bins.save', 'Saves the bin.');
  const before = await worldWith();
  assert.equal('operations' in before.pack, false);
  assert.equal('writes' in (before.pack.contract as object), false);

  const planned = await worldWith([operation('web.crates.open', 'Opens.'), save]);
  assert.deepEqual(planned.pack.operations, [save]);
  assert.equal((planned.pack.contract as { writes?: string }).writes, 'Bin.create');
  assert.deepEqual(Object.keys(planned.pack).slice(3, 5), ['contract', 'operations']);
  assert.notEqual(planned.signature, before.signature);

  const otherScreen = await worldWith([operation('web.crates.open', 'Opens another way.'), save]);
  assert.equal(otherScreen.signature, planned.signature, 'an operation of another screen is not in the key');
  const sameScreen = await worldWith([operation('web.bins.save', 'Saves and prints the bin.')]);
  assert.notEqual(sameScreen.signature, planned.signature);
  const noneOfTheScreen = await worldWith([operation('web.crates.open', 'Opens.')]);
  assert.equal(noneOfTheScreen.signature, before.signature);
  assert.deepEqual(noneOfTheScreen.pack, before.pack);
});

test('d1_544 s1: stage 3 names the operations of a screen with no route, and a broken backend.json stops it', async () => {
  const { files } = installStudio();
  l4(files);
  seedPlan(files, [operation('web.bins.save', 'Saves.'), operation('web.gone.close', 'Closes.'), operation('event.binFiled', 'Files.')]);
  const result = await runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.deepEqual(result.notes, ['Approved operations with no route in the contracts of the module: web.gone.close.']);

  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'backend', extension: '.json' }, '{ broken');
  await assert.rejects(runEndpointsStage3({ project: PROJECT, moduleName: MODULE, unitsDone: [] }), /l4\/shelf\/backend\.json/u);
});

test('d1_544 s1: the plan is never read as empty from another project', async () => {
  const { files } = installStudio();
  l4(files);
  (globalThis as unknown as { mls: { actualProject: number } }).mls.actualProject = 102098;
  await assert.rejects(readInventoryFromStor(PROJECT, MODULE), /102099.*102098/u);
});

test('d1_544 s1: the notes of an operation left out do not come with the screen', async () => {
  const { files } = installStudio();
  l4(files);
  seedPlan(files, [operation('web.bins.save', 'Saves.'), operation('web.crates.open', 'Opens.'), operation('event.binFiled', 'Files.')]);
  assert.deepEqual((await readInventoryFromStor(PROJECT, MODULE)).plan?.notes, [], 'no tobe_backend.json');
  const note = (subject: string, item?: string): Record<string, unknown> => ({ subject, ...(item ? { item } : {}) });
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'tobe_backend', extension: '.json' }, JSON.stringify({
    schemaVersion: TOBE_PLAN_SCHEMA_VERSION, moduleName: MODULE, tasks: [],
    notes: [note('mine', 'operation:web.bins.save'), note('other', 'operation:web.crates.open'), note('event', 'operation:event.binFiled'), note('table', 'table:Bin'), note('loose')],
  }));
  const plan = planOfPages(await readInventoryFromStor(PROJECT, MODULE), ['bins']);
  assert.deepEqual(plan?.operations.map(item => item.operationId), ['web.bins.save', 'event.binFiled']);
  assert.deepEqual(plan?.notes.map(item => item.subject), ['mine', 'event', 'table', 'loose']);
});

/** One route of a fan-out, through the agent hooks. Returns the prompt that was sent. */
async function askRoute(fan: mls.msg.AIAgentStep, unit: string, answer: unknown): Promise<string> {
  const agent = createAgent();
  const ctx = context();
  const child = childStep(fan, unit);
  const ready = await agent.beforePromptStep!(meta(), ctx, fan, child, 2, unit);
  assert.equal(ready[0]?.type, 'prompt_ready', `${unit}: ${JSON.stringify(ready)}`);
  await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(child, answer), 3);
  return (ready[0] as { humanPrompt?: string }).humanPrompt ?? '';
}

const LIST_BINS = `${MODULE}.bins.listBins`;
const SAVE_BIN = `${MODULE}.bins.saveBin`;

/** `/stage <m> 3` from stages 1 and 2, with no join: what the next run of the command finds is a fall before it. */
async function startStage3(): Promise<{ files: Record<string, StoredFile>; fan: mls.msg.AIAgentStep }> {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  return { files, fan: opened.step as mls.msg.AIAgentStep };
}

function stage3Record(files: Record<string, StoredFile>): { complete?: boolean; unitsDone?: string[] } | undefined {
  return stagesDoc(files).stages.find(item => item.n === 3);
}

test('d1_566 s2: routes accepted before a fall without the join are not asked again', async () => {
  const { files, fan } = await startStage3();
  for (const unit of [LIST_BINS, SAVE_BIN]) await askRoute(fan, unit, answerFor(unit));
  const resumed = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.equal(resumed.step, undefined, JSON.stringify(fanMode(resumed.step).args));
  assert.equal(stage3Record(files)?.complete, true);
  assert.equal(defText(files, 'bins').split('From input.code, I need the code of the matching record.').length - 1, 2);
  const saved = report(files);
  assert.deepEqual(saved.units.map(row => [row.name, row.gate, row.calls]).sort(), [[LIST_BINS, 'accepted', 1], [SAVE_BIN, 'accepted', 1]]);
  assert.equal(saved.calls, 2);
  assert.equal(saved.cost, 0.02);
});

test('d1_566 s2: after a fall only the route with no answer is asked', async () => {
  const { files, fan } = await startStage3();
  await askRoute(fan, LIST_BINS, answerFor(LIST_BINS));
  const resumed = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.deepEqual(fanMode(resumed.step).args, [SAVE_BIN]);
  await askRoute(resumed.step as mls.msg.AIAgentStep, SAVE_BIN, answerFor(SAVE_BIN));
  await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  assert.equal(stage3Record(files)?.complete, true);
  assert.equal(report(files).calls, 2);
});

test('d1_566 s2: a fall in the middle of the join asks nothing again', async () => {
  const { files, fan } = await startStage3();
  for (const unit of [LIST_BINS, SAVE_BIN]) await askRoute(fan, unit, answerFor(unit));
  const local = (globalThis as unknown as { mls: { stor: { localStor: { setContent: (file: StoredFile, value: unknown) => Promise<boolean> } } } }).mls.stor.localStor;
  const real = local.setContent;
  local.setContent = async (file, value) => {
    if (file.shortName === 'stages') throw new Error('fell');
    return real(file, value);
  };
  await assert.rejects(joinStageEndpoints(PROJECT, MODULE, 'task-1'), /fell/u);
  local.setContent = real;
  const resumed = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.equal(resumed.step, undefined, JSON.stringify(fanMode(resumed.step).args));
  assert.equal(stage3Record(files)?.complete, true);
});

test('d1_566 s2: an answer accepted before the signature of the route moved is asked again', async () => {
  const { files, fan } = await startStage3();
  for (const unit of [LIST_BINS, SAVE_BIN]) await askRoute(fan, unit, answerFor(unit));
  // A new field on an entity the routes use.
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, defs({
    entityId: 'Bin', title: 'Bin', description: 'A bin', kind: 'record', class: 'Bin', roleTag: `${MODULE}.Bin`, rules: ['codeUnique'],
    record: { fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' }, size: { type: 'number' } } }, capabilities: {},
  }));
  const resumed = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.deepEqual([...fanMode(resumed.step).args].sort(), [LIST_BINS, SAVE_BIN]);
});

test('d1_566 s2: a route refused before a fall goes back as its repair, and is not asked a third time', async () => {
  const { files, fan } = await startStage3();
  await askRoute(fan, LIST_BINS, { needs: [] });
  await askRoute(fan, SAVE_BIN, answerFor(SAVE_BIN));
  const resumed = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.deepEqual(fanMode(resumed.step).args, [LIST_BINS]);
  const prompt = await askRoute(resumed.step as mls.msg.AIAgentStep, LIST_BINS, { needs: [] });
  assert.match(prompt, /# Previous answer \(refused\)\n\{"needs":\[\]\}\n# Repair 1\n[\s\S]*needs: at least one sentence/u);
  const joined = await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  assert.deepEqual(joined.next, []);
  const row = report(files).units.find(item => item.name === LIST_BINS);
  assert.deepEqual([row?.gate, row?.calls], ['failed', 2]);
});

test('d1_566 s2: a route that failed before a fall is not asked again by the continuation, and is by the run after it', async () => {
  const { files, fan } = await startStage3();
  await askRoute(fan, LIST_BINS, { needs: [] });
  await askRoute(fan, SAVE_BIN, answerFor(SAVE_BIN));
  const wave = await joinStageEndpoints(PROJECT, MODULE, 'task-1', 1);
  assert.deepEqual(wave.next.map(item => item.unit), [LIST_BINS]);
  await askRoute(fan, LIST_BINS, { needs: [] });
  // Fall before the join of wave 2.
  const resumed = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.equal(resumed.step, undefined, JSON.stringify(fanMode(resumed.step).args));
  const row = report(files).units.find(item => item.name === LIST_BINS);
  assert.deepEqual([row?.gate, row?.calls], ['failed', 2]);
  assert.equal(stage3Record(files)?.complete, false);
  const again = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.deepEqual(fanMode(again.step).args, [LIST_BINS]);
  const prompt = await askRoute(again.step as mls.msg.AIAgentStep, LIST_BINS, answerFor(LIST_BINS));
  assert.equal(prompt.includes('Previous answer'), false);
});

test('d1_566 s2: reopen after a fall asks every route, as before', async () => {
  const { fan } = await startStage3();
  for (const unit of [LIST_BINS, SAVE_BIN]) await askRoute(fan, unit, answerFor(unit));
  const reopened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3 reopen`);
  assert.deepEqual([...fanMode(reopened.step).args].sort(), [LIST_BINS, SAVE_BIN]);
});
