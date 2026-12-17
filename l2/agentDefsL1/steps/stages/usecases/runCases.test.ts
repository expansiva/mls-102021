/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { EndpointAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';
import type { EndpointPlan, EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { useEndpointImproveWriter } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { writeEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.js';
import { useRevisionReader } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { sha256Hex, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { afterStageCases, beforeStageCases, CASES_COST_LIMIT, runCasesStage4 } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js';
import type { UsecaseAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import type { ImproveContribution } from '/_102035_/l2/solution/improve/types.js';

const PROJECT = 102099;
const MODULE = 'shelf';
const LIST_PROMPT = readFileSync(fileURLToPath(new URL('./promptStageBusinessCases.md', import.meta.url)), 'utf8');
const BODY_PROMPT = readFileSync(fileURLToPath(new URL('./promptStageUsecaseBody.md', import.meta.url)), 'utf8');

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
          file.content = value.content || '';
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

function defs(rel: string, value: unknown): string {
  return `/// <mls fileReference="_${PROJECT}_/l1/${MODULE}/${rel}" enhancement="_blank"/>\nexport const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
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

function parentOf(ctx: mls.msg.ExecutionContext): mls.msg.AIAgentStep {
  return ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
}

function withAnswer(step: mls.msg.AIAgentStep, tool: string, answer: unknown, cost = 0.01): mls.msg.AIAgentStep {
  step.interaction = {
    model: 'test',
    cost,
    payload: [{ type: 'function', function: { name: tool, arguments: answer } }],
  } as mls.msg.AIAgentStep['interaction'];
  return step;
}

function nextStep(intents: mls.msg.AgentIntent[]): mls.msg.AIAgentStep {
  const planted = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.ok(planted, 'a next step was planted');
  return planted.step as mls.msg.AIAgentStep;
}

function traceOf(intents: mls.msg.AgentIntent[]): string {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status);
  return status.traceMsg ?? '';
}

function statusOf(intents: mls.msg.AgentIntent[]): string {
  const status = intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.ok(status);
  return status.status;
}

function reportFile(files: Record<string, StoredFile>): { stage?: string; list?: { create: Array<{ name: string }>; candidates: unknown[] }; notGenerated?: Array<{ name: string; reason: string }>; cost: number; units: Array<{ name: string; gate: string; errors: string[] }> } {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })];
  assert.ok(file);
  return JSON.parse(file.content) as ReturnType<typeof reportFile>;
}

function stagesDoc(files: Record<string, StoredFile>): StagesDocument {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })];
  assert.ok(file);
  return JSON.parse(file.content) as StagesDocument;
}

function stored(files: Record<string, StoredFile>, folder: string, shortName: string, extension: string): string {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/${folder}`, shortName, extension })];
  assert.ok(file, `${folder}/${shortName}${extension}`);
  return file.content;
}

function definition(text: string): { routes: Array<Record<string, unknown>>; [key: string]: unknown } {
  return parseDefObject(text, 'controller') as { routes: Array<Record<string, unknown>> };
}

function withoutUsecases(text: string): unknown {
  const file = definition(text);
  return {
    ...file,
    routes: file.routes.map(route => {
      const copy = { ...route };
      delete copy.usecases;
      return copy;
    }),
  };
}

const NEEDS_ALPHA = 'count the bins on the shelf';
const NEEDS_BETA = 'read the count of the bins';
const MARKER = 'INTERPRETATIONS_MARKER_7f3a';

function controllers(): StageUsecaseSourceFile[] {
  const plan: EndpointPlan = {
    routes: [
      { pageId: 'desk', routeId: 'desk.alpha', kind: 'cmd', actors: ['clerk'], access: { actors: ['clerk'], grants: [], scope: 'owner' }, requests: [], divergences: [] } as EndpointRoutePlan,
      { pageId: 'desk', routeId: 'desk.beta', kind: 'qry', actors: ['clerk'], access: { actors: ['clerk'], grants: [], scope: 'owner' }, requests: [], divergences: [] } as EndpointRoutePlan,
    ],
  };
  const answers = new Map<string, EndpointAnswer>([
    ['desk.alpha', { needs: [NEEDS_ALPHA], gaps: [] }],
    ['desk.beta', { needs: [NEEDS_BETA], gaps: [] }],
  ]);
  const stage: StageUsecaseSourceFile[] = [{
    path: `l1/${MODULE}/layer_3_domain/entities/Bin.defs.ts`,
    text: `/// <mls fileReference="_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/Bin.defs.ts" enhancement="_blank"/>\n`,
  }];
  return writeEndpointFiles(MODULE, plan, [{ grantId: 'clerk.desk', actorRef: 'clerk' }], stage, stage, answers)
    .filter(file => file.path.includes('http_controllers/'))
    .map(file => ({ path: `l1/${MODULE}/${file.path}`, text: file.content }));
}

function l4Text(name: string, value: unknown): string {
  return `/// <mls fileReference="_${PROJECT}_/l4/${MODULE}/${name}" enhancement="_blank"/>\nexport const definition = ${JSON.stringify(value)} as const;\n`;
}

function seedWorld(files: Record<string, StoredFile>, controllerText: string): void {
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, controllerText);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'keptCase', extension: '.defs.ts' }, defs('layer_2_application/usecases/keptCase.defs.ts', {
    artifactType: 'l1Usecase', name: 'keptCase', description: 'A case already on disk.', purpose: 'hidden', interpretations: MARKER, input: [], output: [],
  }));
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, l4Text('ontology/Bin.defs.ts', {
    entityId: 'Bin', description: 'A bin', record: { fields: { id: { type: 'uuid' }, code: { type: 'string' } } },
  }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, l4Text('rules.defs.ts', { rules: { codeUnique: 'The code is unique.' } }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, l4Text('access.defs.ts', {
    actors: [{ actorId: 'clerk', description: 'A clerk' }],
  }));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain/entities`, shortName: 'Bin', extension: '.defs.ts' }, defs('layer_3_domain/entities/Bin.defs.ts', {
    schemaVersion: '2026-12-17-l1-domain-v2', artifactType: 'l1DomainEntity', artifactId: 'Bin',
    data: { storage: 'table', fields: [{ path: 'id', writtenBy: 'system' }, { path: 'code', writtenBy: 'module' }] },
  }));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'BinPort', extension: '.defs.ts' }, defs('layer_2_application/ports/BinPort.defs.ts', {
    artifactType: 'l1Port', artifactId: 'BinPort',
    data: { entity: 'Bin', functions: [{ name: 'locate', returns: 'Bin', params: [{ name: 'label', type: 'string' }] }] },
  }));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'Ports', extension: '.defs.ts' }, defs('layer_2_application/ports/Ports.defs.ts', {
    artifactType: 'l1Ports', artifactId: 'Ports', data: { events: [{ name: 'binFiled', on: 'Bin.locate', entity: 'Bin' }] },
  }));
  seed(files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/usecases', shortName: 'promptStageBusinessCases', extension: '.md' }, LIST_PROMPT);
  seed(files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/usecases', shortName: 'promptStageUsecaseBody', extension: '.md' }, BODY_PROMPT);
}

function listAnswer(): { create: Array<{ name: string; description: string }>; candidates: Array<{ route: string; usecases: string[] }> } {
  return {
    create: [
      { name: 'restock', description: 'The clerk restocks a bin.' },
      { name: 'audit', description: 'The clerk audits a bin.' },
    ],
    candidates: [
      { route: 'desk.alpha', usecases: ['restock'] },
      { route: 'desk.beta', usecases: ['audit'] },
    ],
  };
}

function bodyAnswer(): UsecaseAnswer {
  return {
    input: [{ name: 'label', type: 'string', required: true }],
    output: [{ name: 'bin', type: 'Bin', required: true }],
    reads: [{ port: 'BinPort', function: 'locate', args: ['label'] }],
    writes: [],
    rules: [],
    access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }],
    gaps: [{ name: 'l4Gap.shelfLimit', text: 'The shelf limit is not defined.' }],
    errors: [{ code: 'l4Gap.shelfLimit', category: 'unavailable', defaultTextEn: 'The shelf limit is missing.' }],
  };
}

function refusedBody(): UsecaseAnswer {
  return { ...bodyAnswer(), reads: [{ port: 'MissingPort', function: 'locate', args: [] }], gaps: [], errors: [] };
}

async function drive(step: mls.msg.AIAgentStep, tool: string, answer: unknown): Promise<mls.msg.AgentIntent[]> {
  const ctx = context();
  const ready = await beforeStageCases(ctx, parentOf(ctx), step, 1);
  assert.equal(ready[0]?.type, 'prompt_ready');
  return afterStageCases(ctx, parentOf(ctx), withAnswer(step, tool, answer), 2);
}

void test('d1_491 s5c: the list step opens, and an old stage 4 report is ignored', async () => {
  const { files } = installStudio();
  const made = controllers();
  seedWorld(files, made[0]?.text ?? '');
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', module: MODULE, cost: 9, calls: 4, units: [{ name: 'oldCase', gate: 'accepted' }],
  })}\n`);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(opened.modelStep?.planning?.planId, 'stage4-list');
  assert.deepEqual(opened.files, []);
  assert.deepEqual(opened.units, ['list']);
  assert.deepEqual(opened.finishedUnits, [], 'the stage starts unfinished, so the stage record is not complete');
  const saved = reportFile(files);
  assert.equal(saved.stage, 'cases');
  assert.equal(saved.cost, 0);
  assert.equal(saved.units.some(unit => unit.name === 'oldCase'), false);
  const ctx = context();
  const ready = await beforeStageCases(ctx, parentOf(ctx), opened.modelStep as mls.msg.AIAgentStep, 1);
  const prompt = (ready[0] as { humanPrompt?: string }).humanPrompt ?? '';
  assert.match(prompt, new RegExp(NEEDS_ALPHA, 'u'));
  assert.equal(prompt.includes(MARKER), false);
  assert.equal(prompt.includes('interpretations'), false);
});

void test('d1_491 s5c: a list accepted twice-refused stops, and the cost ceiling stops before the call', async () => {
  const { files } = installStudio();
  const made = controllers();
  seedWorld(files, made[0]?.text ?? '');
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const bad = { create: [{ name: 'Desk', description: 'no' }], candidates: [] };
  const first = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', bad);
  assert.equal(statusOf(first), 'completed');
  assert.match(traceOf(first), /camelCase/u);
  const second = await drive(nextStep(first), 'writeBusinessCases', bad);
  assert.equal(statusOf(second), 'failed');
  assert.equal(reportFile(files).units.find(unit => unit.name === 'list')?.gate, 'failed');

  const capped = installStudio();
  seedWorld(capped.files, made[0]?.text ?? '');
  seed(capped.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', stage: 'cases', module: MODULE, units: [], notGenerated: [], cost: CASES_COST_LIMIT, calls: 1, notes: [], task: 'task-1', taskCalls: 1, queue: ['list'],
  })}\n`);
  const ctx = context();
  const cappedStep = {
    type: 'agent', stepId: 2, interaction: null, stepTitle: 'stage4-list', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ project: PROJECT, module: MODULE, kind: 'list', unit: 'list', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: ['list'] }),
    rags: [],
    planning: { planId: 'stage4-list', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  const stopped = await beforeStageCases(ctx, parentOf(ctx), cappedStep, 1);
  assert.equal(statusOf(stopped), 'failed');
  assert.match(traceOf(stopped), /before the call/u);
  assert.equal(stopped.some(intent => intent.type === 'prompt_ready'), false);
});

void test('d1_491 s5c: the stage writes bodies, a verified gap, a not-generated case, and only usecases on the controllers', async () => {
  const { files } = installStudio();
  const made = controllers();
  const original = made[0]?.text ?? '';
  seedWorld(files, original);
  const controllerPath = 'layer_1_external/http_controllers/desk.defs.ts';
  const doc = {
    module: MODULE,
    stages: [
      { n: 3, files: [{ path: controllerPath, sha256: await sha256Hex(original) }], finishedAt: 't', unitsDone: ['desk.alpha', 'desk.beta'], complete: true },
    ],
  };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc, null, 2)}\n`);
  const contributions: ImproveContribution[] = [];
  useRevisionReader(async () => 'rev-1');
  useEndpointImproveWriter(async (_project, _module, rows) => {
    contributions.push(...rows);
    return rows;
  });
  try {
    const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
    const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', listAnswer());
    assert.equal(nextStep(listed).planning?.planId, 'stage4-body');
    assert.equal(JSON.parse(String(nextStep(listed).prompt)).unit, 'restock');
    assert.ok(reportFile(files).list);

    const accepted = await drive(nextStep(listed), 'writeStageUsecase', bodyAnswer());
    const written = stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts');
    const body = parseDefObject(written, 'restock') as { transaction: boolean; events: unknown[]; dependencies: string[]; description: string };
    assert.equal(body.transaction, false);
    assert.deepEqual(body.events, []);
    assert.equal(body.description, 'The clerk restocks a bin.');
    assert.equal(body.dependencies.some(item => item.endsWith('/ports/BinPort.defs.ts')), true);
    assert.equal(body.dependencies.some(item => item.endsWith('/access.defs.ts')), true);
    assert.equal(contributions.length, 1);
    assert.equal(contributions[0]?.verificationStatus, 'verified');
    assert.equal(contributions[0]?.classification, 'moduleGap');
    assert.equal(contributions[0]?.requirement, 'l4Gap.shelfLimit');
    assert.deepEqual(contributions[0]?.source.evidenceRefs, ['desk.alpha']);
    assert.match(traceOf(accepted), /restock/u);

    const repair = await drive(nextStep(accepted), 'writeStageUsecase', refusedBody());
    assert.equal(statusOf(repair), 'completed');
    assert.match(traceOf(repair), /MissingPort/u);
    const promptReady = await beforeStageCases(context(), parentOf(context()), nextStep(repair), 1);
    const repairPrompt = (promptReady[0] as { humanPrompt?: string }).humanPrompt ?? '';
    assert.match(repairPrompt, /MissingPort/u);
    assert.match(repairPrompt, /Previous answer \(refused\)/u);

    const dropped = await afterStageCases(context(), parentOf(context()), withAnswer(nextStep(repair), 'writeStageUsecase', refusedBody()), 2);
    assert.equal(statusOf(dropped), 'completed');
    const failed = stored(files, 'layer_2_application/usecases', 'audit', '.defs.ts');
    const failedBody = parseDefObject(failed, 'audit') as { notGenerated?: boolean };
    assert.equal(failedBody.notGenerated, true);
    const saved = reportFile(files);
    assert.equal(saved.notGenerated?.[0]?.name, 'audit');
    assert.match(saved.notGenerated?.[0]?.reason ?? '', /MissingPort/u);
    assert.match(traceOf(dropped), /audit/u);
    assert.match(traceOf(dropped), /MissingPort/u);
    assert.match(traceOf(dropped), /Stage 4 of shelf is closed/u);

    const rewritten = stored(files, 'layer_1_external/http_controllers', 'desk', '.defs.ts');
    assert.deepEqual(withoutUsecases(rewritten), withoutUsecases(original));
    const routes = definition(rewritten).routes;
    assert.deepEqual(routes.find(route => route.route === 'desk.alpha')?.usecases, ['restock']);
    assert.deepEqual(routes.find(route => route.route === 'desk.beta')?.usecases, ['audit']);
    const stages = stagesDoc(files);
    const stage3 = stages.stages.find(item => item.n === 3);
    assert.equal(stage3?.files[0]?.sha256, await sha256Hex(rewritten));
    const stage4 = stages.stages.find(item => item.n === 4);
    assert.equal(stage4?.complete, true);
    assert.deepEqual(stage4?.unitsDone, ['list', 'restock', 'audit']);
  } finally {
    useEndpointImproveWriter(null);
    useRevisionReader(null);
  }
});


void test('d1_491 s5c: an accepted list with no pending use case and no close refuses to resume', async () => {
  const { files } = installStudio();
  const made = controllers();
  seedWorld(files, made[0]?.text ?? '');
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', stage: 'cases', module: MODULE,
    units: [{ name: 'list', model: 'x', cost: 0, calls: 1, ms: 1, gate: 'accepted', errors: [], attempts: [] }],
    list: { create: [], candidates: [] }, notGenerated: [], cost: 0, calls: 1, notes: [], task: 't', taskCalls: 1, queue: [],
  })}\n`);
  await assert.rejects(() => runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] }), /accepted list and no pending use case/u);
});

void test('d1_491 s6: the L4 revision copies under pipeline/ are not the L4 of now, so no entity or actor is sent twice', async () => {
  const { files } = installStudio();
  const made = controllers();
  seedWorld(files, made[0]?.text ?? '');
  const copy = `${MODULE}/pipeline/changes/c1/revisions/r1/l4`;
  seed(files, { project: PROJECT, level: 4, folder: `${copy}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, l4Text('ontology/Bin.defs.ts', {
    entityId: 'Bin', description: 'COPY-OF-A-REVISION', record: { fields: { id: { type: 'uuid' } } },
  }));
  seed(files, { project: PROJECT, level: 4, folder: copy, shortName: 'access', extension: '.defs.ts' }, l4Text('access.defs.ts', { actors: [{ actorId: 'ghost', description: 'COPY-OF-A-REVISION' }] }));
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const ctx = context();
  const ready = await beforeStageCases(ctx, parentOf(ctx), opened.modelStep as mls.msg.AIAgentStep, 1);
  const prompt = (ready[0] as { humanPrompt?: string }).humanPrompt ?? '';
  assert.equal(prompt.includes('COPY-OF-A-REVISION'), false);
  assert.equal(prompt.includes('ghost'), false);
});
