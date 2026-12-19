/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { sha256Hex, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { buildEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { ENDPOINT_COST_LIMIT, joinStageEndpoints, openImproveKeys, recordModuleGaps, republishEndpointGaps, runEndpointsStage3, useEndpointImproveReader, useEndpointImproveWriter } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js';
import { useRevisionReader } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { emptyImproveArtifact, improveSuggestionIdForReport, mergeImproveContributions } from '/_102035_/l2/solution/improve/model.js';
import type { ImproveArtifact, ImproveContribution, ImprovePriority } from '/_102035_/l2/solution/improve/types.js';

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

function report(files: Record<string, StoredFile>): { cost: number; calls: number; notes?: string[]; outside?: string[]; queue?: string[]; units: Array<{ name: string; gate: string; calls: number; packageChars?: number; noModelCall?: boolean; signature: string; answer?: unknown }> } {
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

function answerFor(_routeId: string): { needs: string[]; gaps: Array<{ what: string; basedOn: string[] }> } {
  return {
    needs: ['From input.code, I need the code of the matching record.'],
    gaps: [],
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
  assert.deepEqual(parameters?.required, ['needs', 'gaps']);
  assert.equal(parameters?.additionalProperties, false);
  assert.deepEqual(Object.keys(parameters?.properties ?? {}).sort(), ['gaps', 'needs']);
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
  const bad = withAnswer(child, { needs: [], gaps: [] });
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
  const second = withAnswer(repair, { needs: [], gaps: [] });
  await agent.afterPromptStep!(meta(), ctx, repairFan?.step as mls.msg.AIAgentStep, second, 6);
  const joinAgain = wave.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage3-join-2');
  assert.ok(joinAgain);
  const closed = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), joinAgain.step as mls.msg.AIAgentStep, 7);
  assert.equal(closed.some(item => (item as { executionMode?: unknown }).executionMode), false);
  assert.equal(report(files).units.find(row => row.name === unit)?.gate, 'failed');
});

test('cost at the limit stops before the call', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const row = report(files);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' }, `${JSON.stringify({ ...row, cost: ENDPOINT_COST_LIMIT, taskCost: ENDPOINT_COST_LIMIT }, null, 2)}\n`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const child = childStep(fan, fanMode(fan).args[0] ?? '');
  const stopped = await agent.beforePromptStep!(meta(), ctx, fan, child, 2, child.prompt);
  const status = stopped.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg ?? '', /stopped before the call/u);
});

test('a new task passes when an earlier task already spent past the cost limit', async () => {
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

test('the same task stops when its own cost reaches the limit', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const row = report(files);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' }, `${JSON.stringify({ ...row, cost: 3.05, task: 'task-1', taskCost: ENDPOINT_COST_LIMIT }, null, 2)}\n`);
  const agent = createAgent();
  const ctx = context();
  const fan = opened.step as mls.msg.AIAgentStep;
  const stopped = await agent.beforePromptStep!(meta(), ctx, fan, childStep(fan, fanMode(fan).args[0] ?? ''), 2, fanMode(fan).args[0] ?? '');
  const status = stopped.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg ?? '', /stage 3 stopped before the call: cost 2 reached the limit 2/u);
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
  let sawOpenScope = false;
  let sawGrantScope = false;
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
      slices?: Array<{ key: string; actorScope: Array<{ grantId: string; description: string }> | string }>;
    };
    if (guard === 1) {
      assert.equal(pack.context, 'actor and session come from ctx');
      assert.deepEqual((pack.l4 ?? []).map(entity => entity.entityId).sort(), inventory.entities.map(entity => entity.entityId).sort());
      const values = (pack.l4 ?? []).flatMap(entity => entity.fields.flatMap(field => field.values ?? []));
      assert.ok(values.includes('preventivaVencida'), 'an enum field carries its L4 values');
    }
    for (const request of route.requests) {
      const slice = pack.slices?.find(item => item.key === request.needId);
      const mustCall = request.mustCall ?? [];
      if (mustCall.length === 0) {
        assert.equal(slice?.actorScope, 'the whole organization: no actor restriction');
        sawOpenScope = true;
      } else {
        assert.ok(Array.isArray(slice?.actorScope));
        sawGrantScope = true;
        for (const grantId of mustCall) {
          const row = (slice?.actorScope as Array<{ grantId: string; description: string }>).find(item => item.grantId === grantId);
          assert.equal(row?.description, inventory.grants.find(grant => grant.grantId === grantId)?.scopeDescription);
        }
      }
    }
    const answer = answerFor(unit);
    const after = await agent.afterPromptStep!(meta(), ctx, planted.step as mls.msg.AIAgentStep, withAnswer(child, answer), guard * 2 + 1);
    const status = after.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    if (status?.status === 'failed') throw new Error(status.traceMsg || 'route failed');
    assert.equal(after.some(item => item.type === 'add-step'), false);
  }
  await joinStageEndpoints(PROJECT, moduleName, 'task-1');
  const stored = JSON.parse(files[fileKey({ project: PROJECT, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })].content) as StagesDocument;
  const stage3 = stored.stages.find(item => item.n === 3);
  assert.equal(sawOpenScope, true);
  assert.equal(sawGrantScope, true);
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
  assert.match(PROMPT, /pending in Improve/);
  assert.match(PROMPT, /after the write, I need the record by the created id/);
  assert.match(PROMPT, /not a gap/);
  assert.match(PROMPT, /Filtering in memory/);
  assert.match(PROMPT, /`default`/);
  assert.doesNotMatch(PROMPT, /\bpurpose\b|\bfilters\b|\bcomputed\b|\binterpretations\b|\brules\b/u);
});

test('`3 improve` leaves a contract output name alone and writes again a name the L4 does not give', async () => {
  const { files } = installStudio();
  l4(files);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Ticket', extension: '.defs.ts' }, defs({
    entityId: 'Ticket', title: 'Ticket', description: 'A ticket', kind: 'record', class: 'Ticket', roleTag: `${MODULE}.Ticket`, rules: ['ticketOverdue'],
    record: { fields: { openedAt: { type: 'string' } } }, capabilities: {},
  }));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'TicketPort', extension: '.defs.ts' }, defs({ artifactType: 'l1Port', artifactId: 'TicketPort', data: { functions: [{ name: 'locate', returns: 'Ticket', sentence: 'Lists tickets.' }] } }));
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'tickets', extension: '.defs.ts' }, `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/tickets.defs.ts" enhancement="_blank"/>

export interface TicketRow { overdueFlag: boolean }

export interface TicketsContracts {
  /**
   * Purpose: List tickets.
   * Input: The page.
   * Processing: Pages the rows.
   * Output: The page of tickets.
   */
  '${MODULE}.tickets.listTickets': {
    kind: 'qry';
    input: { page: number };
    output: { items: TicketRow[] };
    rules: ['ticketOverdue'];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
}
`);
  await recorded(files);
  useRevisionReader(async () => 'rev-1');
  let artifact = emptyImproveArtifact(MODULE);
  const seen = (cause: string, title: string): ImproveContribution => ({
    moduleName: MODULE, seenAt: '2026-12-17T10:00:00.000Z', baseRevision: 'rev-1', requirement: cause, target: cause, cause, title, motivation: title,
    priority: 'should', verificationStatus: 'notMeasured', classification: 'moduleGap',
    source: { producer: 'agentDefsL1', layer: 'L1', code: cause, authorId: 'agentDefsL1', evidenceRefs: [`${MODULE}.tickets.listTickets`] },
  });
  artifact = mergeImproveContributions(artifact, [seen('l4Gap.overdueFlag', 'overdue flag'), seen('l4Gap.dueDate', 'due date'), seen('l4Gap.TicketPort.update', 'port update')]).artifact;
  useEndpointImproveReader(async () => artifact);
  useEndpointImproveWriter(async (_project, _module, contributions) => { artifact = mergeImproveContributions(artifact, contributions).artifact; });
  try {
    const text = await republishEndpointGaps(PROJECT, MODULE);
    assert.match(text, /1 gap\(s\) written again as verified: l4Gap\.dueDate/u);
    assert.match(text, new RegExp(`l4/${MODULE}/improve\\.defs\\.ts`));
    assert.match(text, /l4Gap\.overdueFlag \(a name the L2 asks for\)/u);
    assert.match(text, /l4Gap\.TicketPort\.update \(a port of the L1\)/u);
    assert.equal(artifact.suggestions.length, 1);
    assert.equal(artifact.reports.filter(report => report.verificationStatus === 'verified').map(report => report.cause).join(','), 'l4Gap.dueDate');
  } finally {
    useEndpointImproveReader(null);
    useEndpointImproveWriter(null);
    useRevisionReader(null);
  }
});

test('`3 improve` writes again, as verified, the gaps reported as not measured; none that the L4 now holds, none twice', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  useRevisionReader(async () => 'rev-1');
  let artifact = emptyImproveArtifact(MODULE);
  const seen = (cause: string, title: string): ImproveContribution => ({
    moduleName: MODULE, seenAt: '2026-12-17T10:00:00.000Z', baseRevision: 'rev-1', requirement: cause, target: cause, cause, title, motivation: `${title} (motivation)`,
    priority: 'should', verificationStatus: 'notMeasured', classification: 'moduleGap',
    source: { producer: 'agentDefsL1', layer: 'L1', code: cause, authorId: 'agentDefsL1', evidenceRefs: [`${MODULE}.bins.listBins`] },
  });
  artifact = mergeImproveContributions(artifact, [seen('l4Gap.tint', 'tint is not defined'), seen('l4Gap.Bin', 'Bin exists')]).artifact;
  assert.equal(artifact.suggestions.length, 0, 'a not measured gap is a report only');
  useEndpointImproveReader(async () => artifact);
  useEndpointImproveWriter(async (_project, _module, contributions) => { artifact = mergeImproveContributions(artifact, contributions).artifact; });
  try {
    const text = await republishEndpointGaps(PROJECT, MODULE);
    assert.match(text, /1 gap\(s\) written again as verified: l4Gap\.tint/u);
    assert.match(text, /l4Gap\.Bin \(the L4 now holds it\)/u);
    assert.equal(artifact.suggestions.length, 1);
    assert.equal(artifact.suggestions[0]?.priority, 'should');
    assert.equal(artifact.suggestions[0]?.title, 'tint is not defined');
    assert.equal(artifact.suggestions[0]?.motivation, 'tint is not defined (motivation)', 'the text stays as it was written');
    const again = await republishEndpointGaps(PROJECT, MODULE);
    assert.match(again, /0 gap\(s\)/u);
    assert.doesNotMatch(again, /improve\.defs\.ts/u);
    assert.equal(artifact.suggestions.length, 1);
  } finally {
    useEndpointImproveReader(null);
    useEndpointImproveWriter(null);
    useRevisionReader(null);
  }
});

test('d1_510 s3: a thrown Improve writer leaves stage 3 without the file outside l1', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  useRevisionReader(async () => 'rev-1');
  useEndpointImproveWriter(async () => { throw new Error('disk full'); });
  try {
    const agent = createAgent();
    const ctx = context();
    const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
    const routeId = fanMode(opened.step).args[0] ?? '';
    const fan = opened.step as mls.msg.AIAgentStep;
    const step = childStep(fan, routeId);
    await agent.beforePromptStep!(meta(), ctx, fan, step, 2, routeId);
    await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(step, {
      needs: ['From input.code, I need the code; the L4 does not define tint (pending in Improve).'],
      gaps: [{ what: 'the L4 does not define tint', basedOn: ['tint'] }],
    }), 3);
    await joinStageEndpoints(PROJECT, MODULE, 'task-1');
    assert.match((report(files).notes ?? []).join('\n'), /disk full/u);
    assert.equal(report(files).outside, undefined);
  } finally {
    useEndpointImproveWriter(null);
    useRevisionReader(null);
  }
});

test('an accepted gap is written to Improve and a redo merges on the same key', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const batches: ImproveContribution[][] = [];
  useRevisionReader(async () => 'rev-1');
  useEndpointImproveWriter(async (_project, _module, contributions) => { batches.push([...contributions]); });
  try {
    const agent = createAgent();
    const ctx = context();
    const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
    const routeId = fanMode(opened.step).args[0] ?? '';
    const fan = opened.step as mls.msg.AIAgentStep;
    const step = childStep(fan, routeId);
    await agent.beforePromptStep!(meta(), ctx, fan, step, 2, routeId);
    const gap = {
      needs: ['From input.code, I need the code; the L4 does not define tint (pending in Improve).'],
      gaps: [{ what: 'the L4 does not define tint', basedOn: ['tint'] }],
    };
    const after = await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(step, gap), 3);
    await joinStageEndpoints(PROJECT, MODULE, 'task-1');
    const status = after.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    assert.match(status?.traceMsg ?? '', /Accepted/u);
    assert.equal(batches.length, 1);
    assert.deepEqual(report(files).outside, [`l4/${MODULE}/improve.defs.ts`]);
    const row = batches[0]?.[0];
    assert.equal(row?.requirement, 'l4Gap.tint');
    assert.equal(row?.target, 'l4Gap.tint');
    assert.equal(row?.cause, 'l4Gap.tint');
    assert.equal(row?.priority, 'should');
    assert.equal(row?.classification, 'moduleGap');
    assert.equal(row?.verificationStatus, 'verified');
    assert.equal(row?.title, 'the L4 does not define tint');
    assert.equal(row?.motivation, 'the L4 does not define tint');
    assert.equal(row?.source?.producer, 'agentDefsL1');
    assert.equal(row?.source?.layer, 'L1');
    assert.deepEqual(row?.source?.evidenceRefs, [routeId]);

    useEndpointImproveWriter(async () => { throw new Error('disk full'); });
    const redo = await openStage(`@@agentDefsL1 ${MODULE} /stage 3 redo ${routeId}`);
    const redoFan = redo.step as mls.msg.AIAgentStep;
    const redoStep = childStep(redoFan, routeId);
    await agent.beforePromptStep!(meta(), ctx, redoFan, redoStep, 4, routeId);
    const failedWrite = await agent.afterPromptStep!(meta(), ctx, redoFan, withAnswer(redoStep, gap), 5);
    await joinStageEndpoints(PROJECT, MODULE, 'task-1');
    const failedStatus = failedWrite.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
    assert.match(failedStatus?.traceMsg ?? '', /Accepted/u);
    assert.match((report(files).notes ?? []).join('\n'), /Improve was not written for .*disk full/u);

    useEndpointImproveWriter(async (_project, _module, contributions) => { batches.push([...contributions]); });
    const again = await openStage(`@@agentDefsL1 ${MODULE} /stage 3 redo ${routeId}`);
    const againFan = again.step as mls.msg.AIAgentStep;
    const againStep = childStep(againFan, routeId);
    await agent.beforePromptStep!(meta(), ctx, againFan, againStep, 6, routeId);
    await agent.afterPromptStep!(meta(), ctx, againFan, withAnswer(againStep, gap), 7);
    await joinStageEndpoints(PROJECT, MODULE, 'task-1');
    let artifact = emptyImproveArtifact(MODULE);
    for (const batch of batches) artifact = mergeImproveContributions(artifact, batch).artifact;
    assert.equal(artifact.reports.length, 1);
    assert.equal(artifact.reports[0]?.requirement, 'l4Gap.tint');
    assert.equal(artifact.reports[0]?.source.length, 1);
    assert.equal(artifact.suggestions.length, 1, 'a verified module gap gets its suggestion');
    assert.equal(artifact.suggestions[0]?.priority, 'should');
    assert.equal(artifact.suggestions[0]?.title, 'the L4 does not define tint');
  } finally {
    useEndpointImproveWriter(null);
    useRevisionReader(null);
  }
});

function gapArtifact(requirement: string, priority: ImprovePriority, baseRevision: string): ImproveArtifact {
  const artifact = emptyImproveArtifact(MODULE);
  const id = `rep-${requirement}`;
  artifact.reports.push({
    id, moduleName: MODULE, requirement, target: requirement, cause: requirement, source: [],
    title: requirement, motivation: requirement, firstSeenAt: 't', lastSeenAt: 't', baseRevision,
    evidenceRefs: [], verificationStatus: 'verified', classification: 'moduleGap',
  });
  artifact.suggestions.push({
    id: improveSuggestionIdForReport(id), reportIds: [id], priority, title: requirement, motivation: requirement,
    proposedChange: requirement, status: 'proposed', baseRevision,
  });
  return artifact;
}

test('openImproveKeys counts only a proposed suggestion on the current L4 id', async () => {
  const current = gapArtifact('l4Gap.current', 'should', 'base-bbbb');
  const older = gapArtifact('l4Gap.older', 'must', 'base-aaaa');
  const artifact = emptyImproveArtifact(MODULE);
  artifact.reports = [...current.reports, ...older.reports];
  artifact.suggestions = [...current.suggestions, ...older.suggestions];
  useRevisionReader(async () => 'base-bbbb');
  useEndpointImproveReader(async () => artifact);
  try {
    const keys = await openImproveKeys(PROJECT, MODULE);
    assert.equal(keys.has('l4Gap.current'), true);
    assert.equal(keys.has('l4Gap.older'), false);
  } finally {
    useRevisionReader(null);
    useEndpointImproveReader(null);
  }
});

test('a new gap keeps the priority already stored for that key', async () => {
  useRevisionReader(async () => 'base-bbbb');
  useEndpointImproveReader(async () => gapArtifact('l4Gap.tint', 'must', 'base-aaaa'));
  const rows: ImproveContribution[] = [];
  useEndpointImproveWriter(async (_project, _module, contributions) => { rows.push(...contributions); });
  try {
    const reason = await recordModuleGaps({
      project: PROJECT,
      module: MODULE,
      gaps: [
        { name: 'l4Gap.tint', text: 'tint', evidenceRefs: ['desk.alpha'] },
        { name: 'l4Gap.fresh', text: 'fresh', evidenceRefs: ['desk.alpha'] },
      ],
    });
    assert.equal(reason, undefined);
    assert.equal(rows.find(row => row.requirement === 'l4Gap.tint')?.priority, 'must');
    assert.equal(rows.find(row => row.requirement === 'l4Gap.fresh')?.priority, 'should');
  } finally {
    useRevisionReader(null);
    useEndpointImproveReader(null);
    useEndpointImproveWriter(null);
  }
});

test('interleaved route hooks keep both proses, and one join matches the sequential defs', async () => {
  const list = `${MODULE}.bins.listBins`;
  const save = `${MODULE}.bins.saveBin`;
  const crate = `${MODULE}.crates.listCrates`;
  const answers = new Map<string, { needs: string[]; gaps: Array<{ what: string; basedOn: string[] }> }>([
    [list, { needs: ['From input.code, I need the code of the matching record.'], gaps: [{ what: 'tint is missing', basedOn: ['tint'] }] }],
    [save, { needs: ['After the write, I need the record by the created id.'], gaps: [{ what: 'shade is missing', basedOn: ['shade'] }] }],
    [crate, { needs: ['From input.code, I need the crate code of the matching record.'], gaps: [{ what: 'hue is missing', basedOn: ['hue'] }] }],
  ]);
  const costs = new Map([[list, 0.11], [save, 0.22], [crate, 0.33]]);

  async function stage(joinEach: boolean): Promise<{ bins: string; crates: string; cost: number; writes: number }> {
    const { files } = installStudio();
    l4(files);
    seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'crates', extension: '.defs.ts' }, CRATES);
    await recorded(files);
    const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
    const before = JSON.stringify(report(files));
    let writes = 0;
    useRevisionReader(async () => 'rev-1');
    useEndpointImproveWriter(async () => { writes += 1; });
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
    return { bins: defText(files, 'bins'), crates: defText(files, 'crates'), cost: saved.cost, writes };
  }

  const sequential = await stage(true);
  const parallel = await stage(false);
  assert.equal(parallel.bins, sequential.bins);
  assert.equal(parallel.crates, sequential.crates);
  assert.match(parallel.bins, /From input\.code, I need the code of the matching record\./u);
  assert.match(parallel.bins, /After the write, I need the record by the created id\./u);
  assert.match(parallel.crates, /From input\.code, I need the crate code of the matching record\./u);
  assert.ok(Math.abs(parallel.cost - 0.66) < 1e-9);
  assert.equal(parallel.writes, 3);
  assert.equal(sequential.writes, 3);
  useEndpointImproveWriter(null);
  useRevisionReader(null);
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

test('the join holds the next wave when the task is already at the cost ceiling', async () => {
  const { files } = installStudio();
  l4(files);
  await recorded(files);
  const opened = await openStage(`@@agentDefsL1 ${MODULE} /stage 3`);
  const agent = createAgent();
  const ctx = context();
  const unit = fanMode(opened.step).args[0] ?? '';
  const fan = opened.step as mls.msg.AIAgentStep;
  const step = childStep(fan, unit);
  await agent.beforePromptStep!(meta(), ctx, fan, step, 2, unit);
  await agent.afterPromptStep!(meta(), ctx, fan, withAnswer(step, { needs: [], gaps: [] }), 3);
  const row = report(files) as { taskCost?: number };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' }, `${JSON.stringify({ ...row, task: 'task-1', taskCost: ENDPOINT_COST_LIMIT }, null, 2)}\n`);
  const join = opened.prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage3-join');
  assert.ok(join);
  const held = await agent.beforePromptStep!(meta(), ctx, parentOf(ctx), join.step as mls.msg.AIAgentStep, 4);
  assert.equal(held.some(item => (item as { executionMode?: unknown }).executionMode), false, 'the join does not open a wave at the ceiling');
  const joined = await joinStageEndpoints(PROJECT, MODULE, 'task-1');
  assert.deepEqual(joined.next, []);
  assert.match(joined.stopped ?? '', /cost 2(\.\d+)? reached the limit 2/u);
});

function defText(files: Record<string, StoredFile>, page: string): string {
  return files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: page, extension: '.defs.ts' })]?.content ?? '';
}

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
