/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { EndpointAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';
import type { EndpointPlan, EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import type { StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { writeEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.js';
import { beforeStage, bindStageRunner, sha256Hex, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { renderD2ContractV2 } from '/_102020_/l2/helpers/contractV2/render.js';
import { afterStageCases, beforeStageCases, canonicalRedoCases, closeListedCases, runCasesStage4 } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js';
import { USECASE_SCHEMA, type UsecaseAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { IMPROVE_NOTES_SCHEMA_VERSION, improveNotesInfo, readImproveNotes, type ImproveNote, type ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';
import { displayPath } from '/_102035_/l2/solution/fs.js';
import { BACKEND_PLAN_SCHEMA_VERSION } from '/_102035_/l2/solution/plan/types.js';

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

function listStep(): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 2, interaction: null, stepTitle: 'stage4-list', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ project: PROJECT, module: MODULE, kind: 'list', unit: 'list', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: ['list'] }),
    rags: [],
    planning: { planId: 'stage4-list', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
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

function reportFile(files: Record<string, StoredFile>): {
  stage?: string;
  list?: { create: Array<{ name: string; description: string }>; candidates: Array<{ route: string; usecases: string[] }> };
  notGenerated?: Array<{ name: string; reason: string }>;
  notes?: string[];
  outside?: string[];
  cost: number;
  units: Array<{ name: string; gate: string; errors: string[]; cost: number; calls: number }>;
} {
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
    ['desk.alpha', { needs: [NEEDS_ALPHA] }],
    ['desk.beta', { needs: [NEEDS_BETA] }],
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

/** The L2 contract of the page of the fixture, with the actors of each route. */
function seedContract(files: Record<string, StoredFile>, actors: Record<string, string[]>): void {
  const text = renderD2ContractV2({ project: PROJECT, module: MODULE, pageId: 'desk' }, {
    module: MODULE,
    pageId: 'desk',
    projections: [],
    routes: Object.entries(actors).map(([route, routeActors]) => ({
      route, kind: 'qry', input: '{}', output: '{}', meta: { output: {}, lists: {}, params: {} }, rules: [],
      access: { actors: routeActors, grants: [], scope: 'organization' },
    })),
  });
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'desk', extension: '.defs.ts' }, text);
}

function seedWorld(files: Record<string, StoredFile>, controllerText: string): void {
  seedContract(files, { 'desk.alpha': ['clerk'], 'desk.beta': ['clerk'] });
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, controllerText);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'keptCase', extension: '.defs.ts' }, defs('layer_2_application/usecases/keptCase.defs.ts', {
    artifactType: 'l1Usecase', name: 'keptCase', description: 'A case already on disk.', purpose: 'hidden', interpretations: MARKER, input: [], output: [],
  }));
  // The whole L4: the notebook stamps each note with the release id, which reads every indexed artifact.
  const release: Array<[folder: string, shortName: string, value: Record<string, unknown>]> = [
    [MODULE, 'module', { schemaVersion: '2026-09-10-ns5-module-v2', moduleName: MODULE, sourcePrompt: 'Keep the shelf stocked.' }],
    [MODULE, 'workflows', { schemaVersion: 'fixture' }],
    [MODULE, 'integration', { schemaVersion: 'fixture' }],
    [`${MODULE}/ontology`, 'index', { schemaVersion: 'fixture', entities: ['Bin'] }],
    [`${MODULE}/journeys`, 'index', { schemaVersion: 'fixture', journeys: [{ journeyId: 'restockBin' }], marker: 'JOURNEY-INDEX' }],
    [`${MODULE}/journeys`, 'restockBin', { schemaVersion: 'fixture', journeyId: 'restockBin', steps: ['JOURNEY-STEP'] }],
  ];
  for (const [folder, shortName, value] of release) {
    seed(files, { project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' }, l4Text(`${shortName}.defs.ts`, value));
  }
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, l4Text('ontology/Bin.defs.ts', {
    schemaVersion: 'fixture', entityId: 'Bin', description: 'A bin', record: { fields: { id: { type: 'uuid' }, code: { type: 'string' } } },
  }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, l4Text('rules.defs.ts', { schemaVersion: 'fixture', rules: { codeUnique: 'The code is unique.' } }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, l4Text('access.defs.ts', {
    schemaVersion: 'fixture',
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
    output: 'export interface restockOutput {\n  bin: Bin;\n}\n\nexport interface auditOutput {\n  bin: Bin;\n}',
    reads: [{ port: 'BinPort', function: 'locate', args: ['label'] }],
    writes: [],
    rules: [],
    access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }],
    gaps: [{ name: 'l4Gap.shelfLimit', text: 'The shelf limit is not defined.' }],
    errors: [{ code: 'l4Gap.shelfLimit', category: 'unavailable', defaultTextEn: 'The shelf limit is missing.' }],
    notes: [{ subject: 'shelfLimit', l4Names: [], l4Says: 'Nothing.', decided: 'The use case refuses.', ifWrong: 'The bin is not restocked.', importance: 'must', l4ShouldSay: 'The L4 should give the shelf limit.' }],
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

void test('d1_491 s5c: a list accepted twice-refused stops', async () => {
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
  assert.equal(second.some(intent => intent.type === 'add-step'), false, 'no third list call is planted');
  assert.equal(reportFile(files).units.find(unit => unit.name === 'list')?.gate, 'failed');
});

void test('a new task counts its own calls and cost from zero', async () => {
  const { files } = installStudio();
  const made = controllers();
  seedWorld(files, made[0]?.text ?? '');
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', stage: 'cases', module: MODULE, units: [], notGenerated: [], cost: 3.05, calls: 4, notes: [], task: 'earlier', taskCalls: 4, taskCost: 3.05, queue: ['list'],
  })}\n`);
  const ctx = context();
  const ready = await beforeStageCases(ctx, parentOf(ctx), listStep(), 1);
  assert.equal(ready.some(intent => intent.type === 'prompt_ready'), true);
  assert.equal(ready.some(intent => intent.type === 'update-status' && (intent as mls.msg.AgentIntentUpdateStatus).status === 'failed'), false);
  const saved = reportFile(files) as { cost: number; task: string; taskCost: number };
  assert.equal(saved.cost, 3.05);
  assert.equal(saved.task, 'task-1');
  assert.equal(saved.taskCost, 0);
});

/** Stages 1 to 3 recorded, then stage 4 opened. */
async function openRecordedStage4(files: Record<string, StoredFile>, controllerText: string): Promise<mls.msg.AIAgentStep> {
  const controllerPath = 'layer_1_external/http_controllers/desk.defs.ts';
  const doc = {
    module: MODULE,
    stages: [
      { n: 1, files: [], finishedAt: 't', complete: true },
      { n: 2, files: [], finishedAt: 't', complete: true },
      { n: 3, files: [{ path: controllerPath, sha256: await sha256Hex(controllerText) }], finishedAt: 't', unitsDone: ['desk.alpha', 'desk.beta'], complete: true },
    ],
  };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc, null, 2)}\n`);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  return opened.modelStep as mls.msg.AIAgentStep;
}

/** Answers every step the stage plants, one by one. Returns the prompts sent for each unit and the last intents. */
async function answerAll(first: mls.msg.AIAgentStep, answer: (unit: string) => unknown, cost: number): Promise<{ asked: Map<string, number>; last: mls.msg.AgentIntent[] }> {
  const asked = new Map<string, number>();
  let step: mls.msg.AIAgentStep | undefined = first;
  let last: mls.msg.AgentIntent[] = [];
  while (step) {
    const { unit } = JSON.parse(String(step.prompt)) as { unit: string };
    const ctx = context();
    const ready = await beforeStageCases(ctx, parentOf(ctx), step, 1);
    assert.equal(ready[0]?.type, 'prompt_ready', `${unit}: ${JSON.stringify(ready)}`);
    asked.set(unit, (asked.get(unit) ?? 0) + 1);
    assert.ok((asked.get(unit) ?? 0) <= 2, `${unit} is not asked a third time`);
    const tool = unit === 'list' ? 'writeBusinessCases' : 'writeStageUsecase';
    last = await afterStageCases(ctx, parentOf(ctx), withAnswer(step, tool, answer(unit), cost), 2);
    step = last.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')?.step as mls.msg.AIAgentStep | undefined;
  }
  return { asked, last };
}

function plainBody(usecase: string): UsecaseAnswer {
  return { ...bodyAnswer(), output: `export interface ${usecase}Output {\n  bin: Bin;\n}`, gaps: [], errors: [], notes: [] };
}

void test('d1_566 s1: stage 4 passes 40 calls and US$ 3 and closes, and no unit is asked a third time', async () => {
  const { files } = installStudio();
  const made = controllers();
  const original = made[0]?.text ?? '';
  seedWorld(files, original);
  const names = Array.from({ length: 45 }, (_, index) => `restock${String.fromCharCode(65 + Math.floor(index / 26))}${String.fromCharCode(65 + index % 26)}`);
  const list = {
    create: names.map(name => ({ name, description: `The clerk runs ${name}.` })),
    candidates: [
      { route: 'desk.alpha', usecases: names.slice(0, 20) },
      { route: 'desk.beta', usecases: names.slice(20) },
    ],
  };
  const refused = names[2] ?? '';
  const first = await openRecordedStage4(files, original);
  const { asked, last } = await answerAll(first, unit => unit === 'list' ? list : unit === refused ? refusedBody() : plainBody(unit), 0.08);
  assert.equal(statusOf(last), 'completed');
  assert.match(traceOf(last), /Stage 4 of shelf is closed/u);
  assert.deepEqual([...asked.keys()], ['list', ...names]);
  assert.equal(asked.get(refused), 2);
  const saved = reportFile(files) as ReturnType<typeof reportFile> & { calls: number; taskCalls: number; taskCost: number };
  assert.equal(saved.calls, 47);
  assert.equal(saved.taskCalls, 47);
  assert.ok(saved.taskCost > 3 && saved.cost > 3, `${saved.taskCost} ${saved.cost}`);
  assert.deepEqual(saved.notGenerated?.map(item => item.name), [refused]);
  assert.equal(stagesDoc(files).stages.find(item => item.n === 4)?.complete, true);
});

void test('d1_566 s1: a case not generated is said in the notebook and in the last message, and the agent folder leaves', async () => {
  const { files } = installStudio();
  const made = controllers();
  const original = made[0]?.text ?? '';
  seedWorld(files, original);
  const first = await openRecordedStage4(files, original);
  const { last } = await answerAll(first, unit => unit === 'list' ? listAnswer() : unit === 'audit' ? refusedBody() : bodyAnswer(), 0.01);
  assert.match(traceOf(last), /Not generated: audit \(.*MissingPort/u);

  const notes = await notebook();
  assert.deepEqual(notes.map(note => [note.where, note.subject, note.origin, note.importance]), [
    ['restock', 'shelfLimit', 'model', 'must'],
    ['audit', 'useCaseNotGenerated', 'code', 'none'],
  ]);
  const written = notes.find(note => note.where === 'audit');
  assert.match(written?.decided ?? '', /^The generator could not write the use case audit: .*MissingPort.*There is nothing to change in the L4\.$/u);
  assert.equal(written?.l4ShouldSay, '');

  // A record written again from the defs has no reason: closing again keeps the note that has it.
  const reportKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' });
  const report = files[reportKey].content;
  files[reportKey].content = `${JSON.stringify({ ...reportFile(files), notGenerated: [{ name: 'audit', reason: 'the def declares notGenerated' }] })}\n`;
  assert.deepEqual(await closeListedCases(PROJECT, MODULE), []);
  assert.deepEqual(await notebook(), notes);
  files[reportKey].content = report;

  // No body call reads it: a redo of the other case does not see it.
  const other = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [], redo: ['restock'] });
  const ready = await beforeStageCases(context(), parentOf(context()), other.modelStep as mls.msg.AIAgentStep, 1);
  assert.doesNotMatch((ready[0] as { humanPrompt?: string }).humanPrompt ?? '', /useCaseNotGenerated|The generator could not write/u);
  await afterStageCases(context(), parentOf(context()), withAnswer(other.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', bodyAnswer()), 2);
  assert.deepEqual((await notebook()).map(note => note.where).sort(), ['audit', 'restock']);

  const restores = [5, 6].map(n => bindStageRunner(n, async () => ({ files: [{ path: `layer_1_external/stage${n}.defs.ts`, content: `stage ${n}` }] })));
  try {
    let message = '';
    for (const stage of [5, 6]) {
      const step = { type: 'agent', stepId: 2, prompt: JSON.stringify({ command: 'stage', project: PROJECT, moduleName: MODULE, stage }) } as mls.msg.AIAgentStep;
      const ran = await beforeStage(context(), parentOf(context()), step, 1);
      assert.equal(statusOf(ran), 'completed', traceOf(ran));
      message = traceOf(ran);
    }
    assert.match(message, /The defs of shelf are finished/u);
    assert.match(message, /^Not generated: audit \(.*MissingPort.*\)\.$/mu);
    assert.deepEqual(Object.values(files).filter(file => file.folder.startsWith(`${MODULE}/pipeline/agentDefsL1`) && file.status !== 'deleted'), []);
    assert.equal((await notebook()).some(note => note.where === 'audit' && note.subject === 'useCaseNotGenerated'), true);
  } finally {
    for (const restore of restores) restore();
  }
});

void test('d1_566 s1: an accepted redo of a case not generated takes its note', async () => {
  const { files } = installStudio();
  const made = controllers();
  const original = made[0]?.text ?? '';
  seedWorld(files, original);
  const first = await openRecordedStage4(files, original);
  await answerAll(first, unit => unit === 'list' ? listAnswer() : unit === 'audit' ? refusedBody() : bodyAnswer(), 0.01);
  const redo = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [], redo: ['audit'] });
  await answerAll(redo.modelStep as mls.msg.AIAgentStep, () => ({ ...bodyAnswer(), notes: [] }), 0.01);
  assert.deepEqual((await notebook()).map(note => note.where), ['restock']);
});

void test('d1_491 s5c: the stage writes bodies, the note, a not-generated case, and only usecases on the controllers', async () => {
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
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', listAnswer());
  assert.equal(nextStep(listed).planning?.planId, 'stage4-body');
  assert.equal(JSON.parse(String(nextStep(listed).prompt)).unit, 'restock');
  assert.ok(reportFile(files).list);

  const reportKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' });
  const withMark = { ...reportFile(files), newRelease: { diff: [], touched: [] } };
  files[reportKey].content = `${JSON.stringify(withMark, null, 2)}\n`;

  const accepted = await drive(nextStep(listed), 'writeStageUsecase', bodyAnswer());
  assert.deepEqual((reportFile(files) as { newRelease?: unknown }).newRelease, { diff: [], touched: [] });
  const written = stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts');
  const body = parseDefObject(written, 'restock') as {
    transaction: boolean;
    events: unknown[];
    dependencies: string[];
    description: string;
    input: Array<{ name: string; type: string; required: boolean }>;
  };
  assert.deepEqual(body.input.at(-1), { name: 'actor', type: 'SessionActor', required: true });
  assert.deepEqual((body as { needs?: unknown }).needs, [{ route: 'desk.alpha', needs: [NEEDS_ALPHA] }]);
  assert.equal((body as { output?: unknown }).output, 'restockOutput');
  assert.match(written, /^import type \{ Bin \} from '\/_102099_\/l1\/shelf\/layer_3_domain\/entities\/Bin\.js';$/mu);
  assert.equal(body.transaction, false);
  assert.deepEqual(body.events, []);
  assert.equal(body.description, 'The clerk restocks a bin.');
  assert.equal(body.dependencies.some(item => item.endsWith('/ports/BinPort.defs.ts')), true);
  assert.equal(body.dependencies.some(item => item.endsWith('/access.defs.ts')), true);
  assert.deepEqual((await notebook()).map(note => [note.producer, note.where, note.subject]), [['agentDefsL1', 'restock', 'shelfLimit']]);
  assert.equal(Object.values(files).some(file => file.level === 4 && file.shortName === 'improve'), false, 'stage 4 does not write Improve');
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
  assert.deepEqual((failedBody as { needs?: unknown }).needs, [{ route: 'desk.beta', needs: [NEEDS_BETA] }]);
  assert.equal((failedBody as { output?: unknown }).output, '');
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
});


void test('d1_552 s2: the close of stage 4 deletes the .ts of a page whose routes have other use cases, and only then', async () => {
  const controllerPath = 'layer_1_external/http_controllers/desk.defs.ts';
  const folder = `${MODULE}/layer_1_external/http_controllers`;
  for (const [was, deleted] of [['keptCase', false], ['oldCase', true]] as const) {
    const { files } = installStudio();
    const open = controllers()[0]?.text ?? '';
    const closed = open.replaceAll('"usecases": []', `"usecases": [\n        "${was}"\n      ]`);
    assert.notEqual(closed, open);
    seedWorld(files, closed);
    seed(files, { project: PROJECT, level: 1, folder, shortName: 'desk', extension: '.ts' }, 'code of desk');
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
      module: MODULE,
      stages: [{ n: 3, files: [{ path: controllerPath, sha256: await sha256Hex(closed) }], finishedAt: 't', unitsDone: ['desk.alpha', 'desk.beta'], complete: true }],
    })}\n`);
    const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
    const done = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', {
      create: [],
      candidates: [{ route: 'desk.alpha', usecases: ['keptCase'] }, { route: 'desk.beta', usecases: ['keptCase'] }],
    });
    assert.equal(statusOf(done), 'completed', traceOf(done));
    assert.equal(files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'desk', extension: '.ts' })]?.status === 'deleted', deleted, was);
    assert.equal(traceOf(done).includes('Removed: layer_1_external/http_controllers/desk.ts.'), deleted, was);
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

function seedAcceptedList(files: Record<string, StoredFile>, queue: string[]): void {
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', stage: 'cases', module: MODULE,
    units: [
      { name: 'list', model: 'x', cost: 0.2, calls: 1, ms: 1, gate: 'accepted', errors: [], attempts: [] },
      { name: 'restock', model: 'x', cost: 0.4, calls: 2, ms: 1, gate: 'accepted', errors: [], attempts: [] },
      { name: 'audit', model: 'x', cost: 0.05, calls: 2, ms: 1, gate: 'notGenerated', errors: ['MissingPort'], attempts: [] },
    ],
    list: listAnswer(),
    notGenerated: [{ name: 'audit', reason: 'MissingPort' }],
    cost: 0.65,
    calls: 5,
    notes: [],
    task: 't',
    taskCalls: 5,
    queue,
  })}\n`);
}

void test('d1_491 s7b: an accepted body stores a literal arg with quotes', async () => {
  const { files } = installStudio();
  const made = controllers();
  seedWorld(files, made[0]?.text ?? '');
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'BinPort', extension: '.defs.ts' }, defs('layer_2_application/ports/BinPort.defs.ts', {
    artifactType: 'l1Port', artifactId: 'BinPort',
    data: { entity: 'Bin', functions: [{ name: 'locate', returns: 'Bin', params: [{ name: 'label', type: '"veiculoId"' }] }] },
  }));
  seedAcceptedList(files, ['restock', 'audit']);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list'] });
  const accepted = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', {
    ...bodyAnswer(),
    reads: [{ port: 'BinPort', function: 'locate', args: ['veiculoId'] }],
  });
  assert.equal(statusOf(accepted), 'completed');
  const written = parseDefObject(stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts'), 'restock') as { reads: Array<{ args: string[] }> };
  assert.equal(written.reads[0]?.args[0], '"veiculoId"');
});

void test('d1_491 s7b: redo rewrites only the named bodies, keeps the list and the previous cost, and closes again', async () => {
  const { files } = installStudio();
  const made = controllers();
  const original = made[0]?.text ?? '';
  seedWorld(files, original);
  const kept = stored(files, 'layer_2_application/usecases', 'keptCase', '.defs.ts');
  const controllerPath = 'layer_1_external/http_controllers/desk.defs.ts';
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: MODULE,
    stages: [
      { n: 3, files: [{ path: controllerPath, sha256: await sha256Hex(original) }], finishedAt: 't', unitsDone: ['desk.alpha', 'desk.beta'], complete: true },
      { n: 4, files: [], finishedAt: 't', unitsDone: ['list', 'restock', 'audit'], complete: true },
    ],
  }, null, 2)}\n`);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'restock', extension: '.defs.ts' }, defs('layer_2_application/usecases/restock.defs.ts', { name: 'restock', marker: 'OLD-RESTOCK' }));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'audit', extension: '.defs.ts' }, defs('layer_2_application/usecases/audit.defs.ts', { name: 'audit', notGenerated: true, marker: 'OLD-AUDIT' }));
  seedAcceptedList(files, []);
  const before = reportFile(files);
  const listBefore = JSON.stringify(before.list);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list', 'restock', 'audit'], redo: ['audit', 'restock'] });
  assert.equal(opened.modelStep?.planning?.planId, 'stage4-body');
  assert.equal(JSON.parse(String(opened.modelStep?.prompt)).unit, 'restock');
  const queued = reportFile(files);
  assert.equal(JSON.stringify(queued.list), listBefore);
  assert.equal(queued.units.find(unit => unit.name === 'restock')?.cost, 0.4);
  assert.equal(queued.units.find(unit => unit.name === 'audit')?.cost, 0.05);
  assert.equal(queued.units.find(unit => unit.name === 'restock')?.calls, 0);
  assert.equal(queued.notGenerated?.some(item => item.name === 'audit'), false);
  assert.equal(stored(files, 'layer_2_application/usecases', 'keptCase', '.defs.ts'), kept);

  const restocked = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', { ...bodyAnswer(), gaps: [], errors: [] });
  assert.match(stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts'), /The clerk restocks a bin/u);
  assert.equal(stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts').includes('OLD-RESTOCK'), false);
  const audited = await drive(nextStep(restocked), 'writeStageUsecase', { ...bodyAnswer(), gaps: [], errors: [] });
  assert.equal(statusOf(audited), 'completed');
  assert.match(traceOf(audited), /Stage 4 of shelf is closed/u);
  const auditBody = parseDefObject(stored(files, 'layer_2_application/usecases', 'audit', '.defs.ts'), 'audit') as { notGenerated?: boolean };
  assert.equal(auditBody.notGenerated, undefined);
  assert.equal(stored(files, 'layer_2_application/usecases', 'audit', '.defs.ts').includes('OLD-AUDIT'), false);
  assert.equal(stored(files, 'layer_2_application/usecases', 'keptCase', '.defs.ts'), kept);
  const rewritten = stored(files, 'layer_1_external/http_controllers', 'desk', '.defs.ts');
  const routes = definition(rewritten).routes;
  assert.deepEqual(routes.find(route => route.route === 'desk.alpha')?.usecases, ['restock']);
  assert.deepEqual(routes.find(route => route.route === 'desk.beta')?.usecases, ['audit']);
  const stage4 = stagesDoc(files).stages.find(item => item.n === 4);
  assert.equal(stage4?.complete, true);
  assert.deepEqual(stage4?.unitsDone, ['list', 'restock', 'audit']);
  assert.equal(reportFile(files).notGenerated?.length ?? 0, 0);
  assert.equal(JSON.stringify(reportFile(files).list), listBefore);

  await assert.rejects(() => canonicalRedoCases(PROJECT, MODULE, ['missingCase']), /not in the list: missingCase/u);
  await assert.rejects(() => runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [], redo: ['missingCase'] }), /not in the list: missingCase/u);

  const bare = installStudio();
  await assert.rejects(() => canonicalRedoCases(PROJECT, MODULE, ['restock']), /stage 4 has no accepted list/u);
  assert.equal(bare.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })]?.content, undefined);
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

const NOTEBOOK = improveNotesInfo(PROJECT, MODULE, 1);

async function notebook(): Promise<ImproveNote[]> {
  return (await readImproveNotes(PROJECT, MODULE, 1))?.notes ?? [];
}

function note(subject: string, extra: Partial<ImproveNoteDraft> = {}): ImproveNoteDraft {
  return { subject, l4Names: [], l4Says: 'Nothing.', decided: `Decided ${subject}.`, ifWrong: 'Unseen.', importance: 'should', l4ShouldSay: '', ...extra };
}

function answerWith(notes: ImproveNoteDraft[]): UsecaseAnswer {
  return { ...bodyAnswer(), gaps: [], errors: [], notes };
}

async function seedStage3(files: Record<string, StoredFile>, controllerText: string): Promise<void> {
  const path = 'layer_1_external/http_controllers/desk.defs.ts';
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: MODULE,
    stages: [{ n: 3, files: [{ path, sha256: await sha256Hex(controllerText) }], finishedAt: 't', unitsDone: ['desk.alpha', 'desk.beta'], complete: true }],
  })}\n`);
}

async function humanPromptOf(step: mls.msg.AIAgentStep): Promise<string> {
  const ready = await beforeStageCases(context(), parentOf(context()), step, 1);
  return (ready[0] as { humanPrompt?: string }).humanPrompt ?? '';
}

void test('d1_528 s2: the next case gets the note, a redo replaces only its own, a refusal and a repeated matter are reported', async () => {
  const { files } = installStudio();
  const text = controllers()[0]?.text ?? '';
  seedWorld(files, text);
  await seedStage3(files, text);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', listAnswer());

  const first = await drive(nextStep(listed), 'writeStageUsecase', answerWith([
    note('shelfLimit', { importance: 'must' }),
    note('binOrder', { importance: 'maybe' as ImproveNoteDraft['importance'] }),
  ]));
  assert.match(traceOf(first), /notebook refused a note of restock: binOrder \(unknown importance\)/u);
  assert.deepEqual(reportFile(files).notes, ['notebook refused a note of restock: binOrder (unknown importance)']);
  assert.deepEqual((await notebook()).map(row => [row.where, row.subject]), [['restock', 'shelfLimit']]);

  const prompt = await humanPromptOf(nextStep(first));
  assert.match(prompt, /^notebook\nshelfLimit \| restock \| Nothing\. \| Decided shelfLimit\. \| must$/mu);
  assert.match(prompt, /JOURNEY-STEP/u, 'the journeys folder of the L4 enters the package');
  assert.equal(prompt.includes('JOURNEY-INDEX'), false);

  // The gate reads the same notebook: a rule may name the matter the case before noted.
  const closed = await drive(nextStep(first), 'writeStageUsecase', {
    ...answerWith([note('shelfLimit'), note('auditOnly')]),
    rules: [{ rule: 'shelfLimit', how: 'The same limit as the restock.' }],
  });
  const conflict = 'same matter noted by: shelfLimit — audit, restock';
  assert.equal(statusOf(closed), 'completed');
  assert.match(traceOf(closed), new RegExp(`Stage 4 of shelf is closed\\..* ${conflict}\\.`, 'u'));
  assert.equal(reportFile(files).notes?.includes(conflict), true);
  assert.equal(reportFile(files).notes?.some(line => line.includes('auditOnly')), false);

  const auditNotes = (await notebook()).filter(row => row.where === 'audit');
  const redo = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list', 'audit'], redo: ['restock'] });
  const redone = await drive(redo.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', answerWith([note('binCode')]));
  assert.equal(statusOf(redone), 'completed');
  assert.deepEqual((await notebook()).filter(row => row.where === 'audit'), auditNotes, 'the notes of the other case stay, ids included');
  assert.deepEqual((await notebook()).filter(row => row.where === 'restock').map(row => row.subject), ['binCode']);
  assert.equal(reportFile(files).notes?.includes(conflict), false, 'a matter no longer repeated leaves the report');

  // A redone case that answers with no note ends with none.
  const again = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list', 'restock'], redo: ['audit'] });
  await drive(again.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', answerWith([]));
  assert.deepEqual((await notebook()).map(row => row.where), ['restock']);
});

function seedCaseNotes(files: Record<string, StoredFile>, rows: Array<[where: string, subject: string]>): void {
  const notes: ImproveNote[] = rows.map(([where, subject], index) => ({ ...note(subject), id: `n${index + 1}`, at: 't', producer: 'agentDefsL1', where, origin: 'model', l4Revision: 'base-1' }));
  seed(files, NOTEBOOK, `${JSON.stringify({ schemaVersion: IMPROVE_NOTES_SCHEMA_VERSION, moduleName: MODULE, lastId: notes.length, notes })}\n`);
}

async function seedRedoWorld(): Promise<Record<string, StoredFile>> {
  const { files } = installStudio();
  const text = controllers()[0]?.text ?? '';
  seedWorld(files, text);
  await seedStage3(files, text);
  for (const name of ['restock', 'audit']) {
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: name, extension: '.defs.ts' }, defs(`layer_2_application/usecases/${name}.defs.ts`, { name }));
  }
  seedAcceptedList(files, []);
  return files;
}

void test('d1_528 r1: a redo that ends not generated keeps no old note', async () => {
  const files = await seedRedoWorld();
  await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list', 'audit'], redo: ['restock'] });
  assert.equal(files[fileKey(NOTEBOOK)], undefined, 'nothing to remove writes no notebook');

  seedCaseNotes(files, [['restock', 'restockOld'], ['audit', 'auditOld']]);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list', 'audit'], redo: ['restock'] });
  const repair = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', refusedBody());
  const dropped = await drive(nextStep(repair), 'writeStageUsecase', refusedBody());
  assert.equal(statusOf(dropped), 'completed');
  assert.equal(reportFile(files).notGenerated?.some(item => item.name === 'restock'), true);
  // Closing the stage gives each case not generated (`audit` already was) its one note.
  assert.deepEqual((await notebook()).map(row => [row.where, row.subject]), [['audit', 'useCaseNotGenerated'], ['restock', 'useCaseNotGenerated']]);
});

void test('d1_528 r1: in a redo of two cases the first does not get the old note of the second, and gets the note of a third', async () => {
  const files = await seedRedoWorld();
  seedCaseNotes(files, [['restock', 'restockOld'], ['audit', 'auditOld'], ['keptCase', 'keptMatter']]);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list'], redo: ['restock', 'audit'] });
  assert.deepEqual((await notebook()).map(row => row.where), ['keptCase']);
  assert.equal(JSON.parse(String(opened.modelStep?.prompt)).unit, 'restock');
  const prompt = await humanPromptOf(opened.modelStep as mls.msg.AIAgentStep);
  assert.match(prompt, /^notebook\nkeptMatter \| keptCase \| Nothing\. \| Decided keptMatter\. \| should$/mu);
  assert.equal(prompt.includes('auditOld'), false);
});

void test('d1_528 s2: stage 4 from zero drops the notes of the use cases and keeps the table notes', async () => {
  const { files } = installStudio();
  seedWorld(files, controllers()[0]?.text ?? '');
  await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.equal(files[fileKey(NOTEBOOK)], undefined, 'nothing to drop writes no notebook');

  const row = (id: string, producer: string, where: string): ImproveNote => ({ ...note('shelfLimit'), id, at: 't', producer, where, origin: 'model', l4Revision: 'base-1' });
  seed(files, NOTEBOOK, `${JSON.stringify({
    schemaVersion: IMPROVE_NOTES_SCHEMA_VERSION, moduleName: MODULE, lastId: 4,
    notes: [row('n1', 'agentDefsL1', 'restock'), row('n2', 'agentDefsL1', 'goneCase'), row('n3', 'agentDefsL1', 'table:Bin'), row('n4', 'otherAgent', 'restock')],
  })}\n`);
  await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  assert.deepEqual((await notebook()).map(item => item.id), ['n3', 'n4']);
});

void test('d1_528 s2: a notebook that cannot be read or written fails the step with the message', async () => {
  const { files } = installStudio();
  seedWorld(files, controllers()[0]?.text ?? '');
  seedAcceptedList(files, ['restock', 'audit']);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list'] });
  const step = opened.modelStep as mls.msg.AIAgentStep;

  seed(files, NOTEBOOK, 'not json');
  const before = await beforeStageCases(context(), parentOf(context()), step, 1);
  assert.equal(statusOf(before), 'failed');
  assert.match(traceOf(before), new RegExp(`notes file is unreadable: ${displayPath(NOTEBOOK).replace(/\./gu, '\\.')}`, 'u'));
  const after = await afterStageCases(context(), parentOf(context()), withAnswer(step, 'writeStageUsecase', answerWith([])), 2);
  assert.equal(statusOf(after), 'failed');
  assert.match(traceOf(after), /notes file is unreadable/u);

  delete files[fileKey(NOTEBOOK)];
  delete files[fileKey({ project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' })];
  const unwritten = await afterStageCases(context(), parentOf(context()), withAnswer(step, 'writeStageUsecase', answerWith([note('shelfLimit')])), 2);
  assert.equal(statusOf(unwritten), 'failed');
  assert.match(traceOf(unwritten), /the notebook was not written for restock: Missing L4 artifact: integration\.defs\.ts/u);
  assert.equal(unwritten.some(intent => intent.type === 'add-step'), false);

  const fresh = installStudio();
  seedWorld(fresh.files, controllers()[0]?.text ?? '');
  seed(fresh.files, NOTEBOOK, 'not json');
  await assert.rejects(() => runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] }), /notes file is unreadable/u);
});

void test('d1_528 s6c.2: the package names the actors of the L2 contract, and a body that leaves one out is refused', async () => {
  const { files } = installStudio();
  const text = controllers()[0]?.text ?? '';
  seedWorld(files, text);
  await seedStage3(files, text);
  seedContract(files, { 'desk.alpha': ['clerk'], 'desk.beta': ['keeper'] });
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'access', extension: '.defs.ts' }, l4Text('access.defs.ts', {
    schemaVersion: 'fixture',
    actors: [{ actorId: 'clerk', description: 'A clerk' }, { actorId: 'keeper', description: 'A keeper' }],
  }));
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', {
    create: [{ name: 'restock', description: 'The stock is restocked.' }],
    candidates: [{ route: 'desk.alpha', usecases: ['restock'] }, { route: 'desk.beta', usecases: ['restock'] }],
  });

  const prompt = await humanPromptOf(nextStep(listed));
  assert.match(prompt, new RegExp(`^desk\\.alpha \\| actors: clerk \\| ${NEEDS_ALPHA}\ndesk\\.beta \\| actors: keeper \\| ${NEEDS_BETA}$`, 'mu'));

  const refused = await drive(nextStep(listed), 'writeStageUsecase', answerWith([]));
  assert.equal(traceOf(refused), 'Repair 1: access does not cover keeper, an actor of route desk.beta');
  assert.equal(files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'restock', extension: '.defs.ts' })], undefined);

  const accepted = await drive(nextStep(refused), 'writeStageUsecase', {
    ...answerWith([]),
    access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }, { actor: 'keeper', how: 'The keeper reads only.' }],
  });
  assert.equal(statusOf(accepted), 'completed');
  assert.match(traceOf(accepted), /Accepted restock\./u);
  const written = parseDefObject(stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts'), 'restock') as { needs: unknown };
  assert.deepEqual(written.needs, [{ route: 'desk.alpha', needs: [NEEDS_ALPHA] }, { route: 'desk.beta', needs: [NEEDS_BETA] }]);
});

void test('d1_530 s1: the current section goes only when the def on disk has the current form', async () => {
  const { files } = installStudio();
  seedWorld(files, controllers()[0]?.text ?? '');
  seedAcceptedList(files, ['restock', 'audit']);
  const onDisk = (name: string, schemaVersion: string): void => {
    seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: name, extension: '.defs.ts' }, defs(`layer_2_application/usecases/${name}.defs.ts`, {
      schemaVersion, artifactType: 'l1Usecase', name, description: 'On disk.', marker: `DISK-${name}`,
    }));
  };
  onDisk('restock', USECASE_SCHEMA);
  onDisk('audit', '2026-12-17-l1-usecase-v2');
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: ['list'] });
  const first = await humanPromptOf(opened.modelStep as mls.msg.AIAgentStep);
  assert.match(first, /^current$/mu);
  assert.match(first, /DISK-restock/u);
  const accepted = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', answerWith([]));
  const second = await humanPromptOf(nextStep(accepted));
  assert.doesNotMatch(second, /^current$/mu);
  assert.doesNotMatch(second, /DISK-audit/u);
});

void test('d1_528 s6e: a main interface with a capital first letter is renamed before the gate and in the def', async () => {
  const { files } = installStudio();
  const text = controllers()[0]?.text ?? '';
  seedWorld(files, text);
  await seedStage3(files, text);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', listAnswer());
  const accepted = await drive(nextStep(listed), 'writeStageUsecase', { ...answerWith([]), output: 'export interface RestockOutput extends Bin {}' });
  assert.match(traceOf(accepted), /Accepted restock\./u);
  const written = stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts');
  assert.match(written, /^export interface restockOutput extends Bin \{\}$/mu);
  assert.equal(written.includes('RestockOutput'), false);
  assert.equal((parseDefObject(written, 'restock') as { output: string }).output, 'restockOutput');
});

void test('d1_532 s1: the package brings the L2 contract of each route the case serves, and each interface once', async () => {
  const { files } = installStudio();
  const text = controllers()[0]?.text ?? '';
  seedWorld(files, text);
  const contract = renderD2ContractV2({ project: PROJECT, module: MODULE, pageId: 'desk' }, {
    module: MODULE,
    pageId: 'desk',
    projections: [
      { name: 'BinTag', entityId: '', requestIds: [], body: '  label: string;' },
      { name: 'BinLine', entityId: '', requestIds: [], body: '  id: string;\n  tag: BinTag;', jsdoc: 'One bin of the shelf.' },
      { name: 'Unused', entityId: '', requestIds: [], body: '  hidden: string;' },
    ],
    routes: [
      { route: 'desk.alpha', kind: 'cmd', input: '{ label: string }', output: '{ bin: BinLine }', meta: { output: {}, lists: {}, params: {} }, rules: [], access: { actors: ['clerk'], grants: [], scope: 'organization' } },
      { route: 'desk.beta', kind: 'qry', input: '{}', output: '{ bins: BinLine[] }', meta: { output: {}, lists: {}, params: {} }, rules: [], access: { actors: ['clerk'], grants: [], scope: 'organization' } },
    ],
  });
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'desk', extension: '.defs.ts' }, contract);
  await seedStage3(files, text);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', {
    create: [{ name: 'restock', description: 'The stock is restocked.' }],
    candidates: [{ route: 'desk.alpha', usecases: ['restock'] }, { route: 'desk.beta', usecases: ['restock'] }],
  });
  const prompt = await humanPromptOf(nextStep(listed));
  const section = prompt.slice(prompt.indexOf('\n\ncontracts\n') + 2, prompt.indexOf('\n\nentities\n'));
  assert.match(section, /^contracts\ndesk\.alpha\ninput: \{ label: string \}\noutput: \{ bin: BinLine \}\ninterface /u);
  assert.match(section, /\ndesk\.beta\ninput: \{\}\noutput: \{ bins: BinLine\[\] \}$/u);
  assert.match(section, /^interface BinLine\nOne bin of the shelf\.\n {2}id: string;\n {2}tag: BinTag;$/mu);
  assert.match(section, /^interface BinTag\n {2}label: string;$/mu);
  assert.equal(section.match(/^interface /gmu)?.length, 2);
  assert.equal(section.includes('Unused'), false);
});

void test('d1_532 s1: the body prompt says the four things, each in its place', () => {
  const inOrder = (parts: readonly string[]): void => assert.ok(BODY_PROMPT.includes(parts.join('\n\n')), parts.join('\n\n'));
  inOrder([
    'receives one of its members.',
    'The line under each port function says what it does. A function that finds records by a typed text returns every record when the text is empty. When only some rows are wanted, read them with a function whose parameters filter them, instead of reading every row to keep a few.',
  ]);
  inOrder([
    'look in the L4 and follow it.',
    '`contracts` has what each route receives from the screen and returns to it. The use case does not copy that shape: it brings every value in it that the route cannot make from the rest of the answer. When a need and the contract use different words for the same value, the contract is right.',
  ]);
  inOrder([
    'and the port, which already accepts null, receives `null`.',
    'In an update, an optional input that does not come keeps the stored value, and one that comes as `null` clears it.',
  ]);
});

async function answerRestock(input: UsecaseAnswer['input']): Promise<{ files: Record<string, StoredFile>; intents: mls.msg.AgentIntent[] }> {
  const { files } = installStudio();
  const text = controllers()[0]?.text ?? '';
  seedWorld(files, text);
  await seedStage3(files, text);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', listAnswer());
  const intents = await drive(nextStep(listed), 'writeStageUsecase', { ...answerWith([]), input });
  return { files, intents };
}

void test('d1_532 s1b: an input actor of type SessionActor in the answer is dropped, and the def has one actor only', async () => {
  const label = { name: 'label', type: 'string', required: true };
  const actor = { name: 'actor', type: 'SessionActor', required: true };
  const { files, intents } = await answerRestock([label, actor]);
  assert.match(traceOf(intents), /Accepted restock\./u);
  const written = parseDefObject(stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts'), 'restock') as { input: unknown };
  assert.deepEqual(written.input, [label, actor]);
});

void test('d1_532 s1b: an input actor of another type in the answer is still refused', async () => {
  const { intents } = await answerRestock([{ name: 'actor', type: 'string', required: true }]);
  assert.equal(traceOf(intents), 'Repair 1: input actor collides with the actor the code adds');
});

void test('d1_544 s2: a case that serves routes of two screens gets the operations of both and the events', async () => {
  const { files } = installStudio();
  seedWorld(files, controllers()[0]?.text ?? '');
  const bar = renderD2ContractV2({ project: PROJECT, module: MODULE, pageId: 'bar' }, {
    module: MODULE,
    pageId: 'bar',
    projections: [],
    routes: [{ route: 'bar.gamma', kind: 'qry', input: '{}', output: '{}', meta: { output: {}, lists: {}, params: {} }, rules: [], access: { actors: ['clerk'], grants: [], scope: 'organization' } }],
  });
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bar', extension: '.defs.ts' }, bar);
  const operations = ['web.desk.count', 'web.bar.pour', 'web.yard.sweep', 'event.binFiled']
    .map(operationId => ({ operationId, kind: 'do', basis: [], does: '', refuses: [], reads: [], writes: [] }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'backend', extension: '.json' }, JSON.stringify({
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, operations, tables: [],
  }));
  const list = { create: [{ name: 'restock', description: 'The clerk restocks a bin.' }], candidates: [{ route: 'desk.alpha', usecases: ['restock'] }, { route: 'bar.gamma', usecases: ['restock'] }] };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', stage: 'cases', module: MODULE, units: [{ name: 'list', gate: 'accepted' }], list, notGenerated: [], cost: 0, calls: 0, notes: [], task: '', taskCalls: 0, taskCost: 0, queue: ['restock'],
  })}\n`);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const ctx = context();
  const ready = await beforeStageCases(ctx, parentOf(ctx), opened.modelStep as mls.msg.AIAgentStep, 1);
  const prompt = (ready[0] as { humanPrompt?: string }).humanPrompt ?? '';
  const shown = [...prompt.matchAll(/^\{"operationId":"([^"]+)"/gmu)].map(match => match[1]);
  assert.deepEqual(shown, ['web.desk.count', 'web.bar.pour', 'event.binFiled']);
  assert.match(prompt, /\n\ndecisions\n\nmodels\n/u);
});

void test('d1_556 s1: the written case takes what its notice carries from the L4 and the approved text from the plan', async () => {
  const { files } = installStudio();
  seedWorld(files, controllers()[0]?.text ?? '');
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'integration', extension: '.defs.ts' }, l4Text('integration.defs.ts', {
    schemaVersion: 'fixture', outbound: [{ id: 'binFiled', kind: 'event', event: 'binFiled', on: 'Bin.locate', carries: ['Bin.id', 'Bin.code'] }],
  }));
  seed(files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'backend', extension: '.json' }, JSON.stringify({
    schemaVersion: BACKEND_PLAN_SCHEMA_VERSION, moduleName: MODULE, tables: [],
    operations: [{ operationId: 'event.binFiled', kind: 'do', basis: [], does: 'Publishes the id and the code of the bin.', refuses: [], reads: [], writes: [] }],
  }));
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'BinPort', extension: '.defs.ts' }, defs('layer_2_application/ports/BinPort.defs.ts', {
    artifactType: 'l1Port', artifactId: 'BinPort',
    data: { entity: 'Bin', functions: [{ name: 'locate', returns: 'Bin', params: [{ name: 'label', type: 'string' }], writeFields: ['code'] }] },
  }));
  const list = { create: [{ name: 'restock', description: 'The clerk restocks a bin.' }], candidates: [{ route: 'desk.alpha', usecases: ['restock'] }] };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify({
    generatedBy: 'agentDefsL1', stage: 'cases', module: MODULE, units: [{ name: 'list', gate: 'accepted' }], list, notGenerated: [], cost: 0, calls: 0, notes: [], task: '', taskCalls: 0, taskCost: 0, queue: ['restock'],
  })}\n`);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeStageUsecase', {
    ...bodyAnswer(), output: 'export interface restockOutput {\n  bin: Bin;\n}', writes: [{ port: 'BinPort', function: 'locate', fields: ['code'] }],
  });
  const body = parseDefObject(stored(files, 'layer_2_application/usecases', 'restock', '.defs.ts'), 'restock') as { events: unknown[] };
  assert.deepEqual(body.events, [{ name: 'binFiled', on: 'Bin.locate', entity: 'Bin', publishes: 'Publishes the id and the code of the bin.', carries: ['Bin.id', 'Bin.code'] }]);
});

void test('d1_560: a cited rule that neither the module nor the platform defines is one note of the stage', async () => {
  const { files } = installStudio();
  const text = controllers()[0]?.text ?? '';
  seedWorld(files, text);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, l4Text('ontology/Bin.defs.ts', {
    schemaVersion: 'fixture', entityId: 'Bin', description: 'A bin', rules: ['rule-nobody-knows'], record: { fields: { id: { type: 'uuid' }, code: { type: 'string' } } },
  }));
  await seedStage3(files, text);
  const opened = await runCasesStage4({ project: PROJECT, moduleName: MODULE, unitsDone: [] });
  const listed = await drive(opened.modelStep as mls.msg.AIAgentStep, 'writeBusinessCases', listAnswer());
  await humanPromptOf(nextStep(listed));
  await humanPromptOf(nextStep(listed));
  assert.deepEqual(reportFile(files).notes, ['rule in neither the module nor the platform catalog: rule-nobody-knows']);
});

/** The task dies right after the first write of `stage4.json` that `when` accepts: every later write throws. */
function fallAfter(when: (report: ReturnType<typeof reportFile>) => boolean): { fell: () => boolean; restore: () => void } {
  const local = (globalThis as unknown as { mls: { stor: { localStor: { setContent: (file: StoredFile, value: { content?: string | null }) => Promise<boolean> } } } }).mls.stor.localStor;
  const real = local.setContent;
  let fell = false;
  local.setContent = async (file, value) => {
    if (fell) throw new Error('fell');
    const done = await real(file, value);
    if (file.shortName === 'stage4' && value.content) fell = when(JSON.parse(value.content) as ReturnType<typeof reportFile>);
    return done;
  };
  return { fell: () => fell, restore: () => { local.setContent = real; } };
}

/** The task dies on the first write of this file. */
function fallOn(shortName: string): { restore: () => void } {
  const local = (globalThis as unknown as { mls: { stor: { localStor: { setContent: (file: StoredFile, value: { content?: string | null }) => Promise<boolean> } } } }).mls.stor.localStor;
  const real = local.setContent;
  let fell = false;
  local.setContent = async (file, value) => {
    if (fell) throw new Error('fell');
    const done = await real(file, value);
    if (file.shortName === shortName) fell = true;
    return done;
  };
  return { restore: () => { local.setContent = real; } };
}

/** `/stage <m> 4`: the first run of the stage and its continuation after a fall. */
async function stage4Command(): Promise<{ intents: mls.msg.AgentIntent[]; step?: mls.msg.AIAgentStep }> {
  const step = { type: 'agent', stepId: 2, prompt: JSON.stringify({ command: 'stage', project: PROJECT, moduleName: MODULE, stage: 4 }) } as mls.msg.AIAgentStep;
  const intents = await beforeStage(context(), parentOf(context()), step, 1);
  const planted = intents.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  return { intents, step: planted?.step as mls.msg.AIAgentStep | undefined };
}

/** Stages 1 to 3 recorded, then `/stage <m> 4`. */
async function startStage4(files: Record<string, StoredFile>): Promise<mls.msg.AIAgentStep> {
  const original = controllers()[0]?.text ?? '';
  seedWorld(files, original);
  const controllerPath = 'layer_1_external/http_controllers/desk.defs.ts';
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({
    module: MODULE,
    stages: [
      { n: 1, files: [], finishedAt: 't', complete: true },
      { n: 2, files: [], finishedAt: 't', complete: true },
      { n: 3, files: [{ path: controllerPath, sha256: await sha256Hex(original) }], finishedAt: 't', unitsDone: ['desk.alpha', 'desk.beta'], complete: true },
    ],
  }, null, 2)}\n`);
  const opened = await stage4Command();
  assert.ok(opened.step, traceOf(opened.intents));
  return opened.step;
}

/** Answers the steps the stage plants until it plants none, or until the task falls. Adds each prompt to `asked`. */
async function answerCounting(
  first: mls.msg.AIAgentStep | undefined,
  answer: (unit: string) => unknown,
  asked: Map<string, string[]>,
  fell: () => boolean = () => false,
): Promise<mls.msg.AgentIntent[]> {
  let step = first;
  let last: mls.msg.AgentIntent[] = [];
  while (step && !fell()) {
    const { unit } = JSON.parse(String(step.prompt)) as { unit: string };
    const ready = await beforeStageCases(context(), parentOf(context()), step, 1);
    assert.equal(ready[0]?.type, 'prompt_ready', `${unit}: ${JSON.stringify(ready)}`);
    asked.set(unit, [...asked.get(unit) ?? [], (ready[0] as { humanPrompt?: string }).humanPrompt ?? '']);
    last = await afterStageCases(context(), parentOf(context()), withAnswer(step, unit === 'list' ? 'writeBusinessCases' : 'writeStageUsecase', answer(unit)), 2);
    step = last.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')?.step as mls.msg.AIAgentStep | undefined;
  }
  return last;
}

function counts(asked: Map<string, string[]>): Record<string, number> {
  return Object.fromEntries([...asked].map(([unit, prompts]) => [unit, prompts.length]));
}

function bodyOf(unit: string): unknown {
  return unit === 'list' ? listAnswer() : plainBody(unit);
}

/** The try after a fall carries the errors of the refused one. The refused answer is not on disk. */
function assertRepairAfterFall(prompts: string[], error: RegExp): void {
  const [first = '', second = ''] = prompts;
  assert.doesNotMatch(first, /# Previous answer \(refused\)/u);
  assert.equal(second.startsWith(`${first}\n# Previous answer (refused)\n\n# Repair 1\n`), true, second.slice(first.length));
  assert.match(second.slice(first.length), error);
}

/** Stage 4 of the shelf is recorded complete and the page def names the use cases. */
function assertClosed(files: Record<string, StoredFile>): void {
  const stage4 = stagesDoc(files).stages.find(item => item.n === 4);
  assert.equal(stage4?.complete, true, JSON.stringify(stage4));
  assert.deepEqual(stage4?.unitsDone, ['list', 'restock', 'audit']);
  assert.deepEqual(definition(stored(files, 'layer_1_external/http_controllers', 'desk', '.defs.ts')).routes.map(route => route.usecases), [['restock'], ['audit']]);
}

void test('d1_566 s2: a fall right after an accepted body does not ask it again', async () => {
  const { files } = installStudio();
  const first = await startStage4(files);
  const asked = new Map<string, string[]>();
  const fall = fallAfter(report => report.units.some(row => row.name === 'restock' && row.gate === 'accepted'));
  await answerCounting(first, bodyOf, asked, fall.fell);
  fall.restore();
  const resumed = await stage4Command();
  await answerCounting(resumed.step, bodyOf, asked);
  assert.deepEqual(counts(asked), { list: 1, restock: 1, audit: 1 });
  assertClosed(files);
});

void test('d1_566 s2: a fall right after the second refusal of a case does not ask it a third time', async () => {
  const { files } = installStudio();
  const first = await startStage4(files);
  const asked = new Map<string, string[]>();
  const answer = (unit: string): unknown => unit === 'restock' ? refusedBody() : bodyOf(unit);
  const fall = fallAfter(report => report.units.some(row => row.name === 'restock' && row.gate === 'notGenerated'));
  await answerCounting(first, answer, asked, fall.fell);
  fall.restore();
  const resumed = await stage4Command();
  const last = await answerCounting(resumed.step, answer, asked);
  assert.deepEqual(counts(asked), { list: 1, restock: 2, audit: 1 });
  assert.match(traceOf(last), /Not generated: restock \(.*MissingPort/u);
  assert.deepEqual(reportFile(files).notGenerated?.map(item => item.name), ['restock']);
  assertClosed(files);
});

void test('d1_566 s2: a case refused once before a fall is asked once more, not twice', async () => {
  const { files } = installStudio();
  const first = await startStage4(files);
  const asked = new Map<string, string[]>();
  const answer = (unit: string): unknown => unit === 'restock' ? refusedBody() : bodyOf(unit);
  const fall = fallAfter(report => report.units.some(row => row.name === 'restock' && row.gate === 'refused'));
  await answerCounting(first, answer, asked, fall.fell);
  fall.restore();
  const resumed = await stage4Command();
  await answerCounting(resumed.step, answer, asked);
  assert.deepEqual(counts(asked), { list: 1, restock: 2, audit: 1 });
  assertRepairAfterFall(asked.get('restock') ?? [], /MissingPort/u);
  assert.deepEqual(reportFile(files).units.find(row => row.name === 'restock')?.attempts.map(item => item.n), [1, 2]);
  assert.deepEqual(reportFile(files).notGenerated?.map(item => item.name), ['restock']);
  assertClosed(files);
});

void test('d1_566 s2: a fall right after the accepted list does not ask the list again', async () => {
  const { files } = installStudio();
  const first = await startStage4(files);
  const asked = new Map<string, string[]>();
  const fall = fallAfter(report => report.units.some(row => row.name === 'list' && row.gate === 'accepted'));
  await answerCounting(first, bodyOf, asked, fall.fell);
  fall.restore();
  const resumed = await stage4Command();
  await answerCounting(resumed.step, bodyOf, asked);
  assert.deepEqual(counts(asked), { list: 1, restock: 1, audit: 1 });
  assertClosed(files);
});

void test('d1_566 s2: a list refused once before a fall is asked once more, not twice', async () => {
  const { files } = installStudio();
  const first = await startStage4(files);
  const asked = new Map<string, string[]>();
  const bad = (): unknown => ({ create: [{ name: 'Desk', description: 'no' }], candidates: [] });
  const fall = fallAfter(report => report.units.some(row => row.name === 'list' && row.gate === 'refused'));
  await answerCounting(first, bad, asked, fall.fell);
  fall.restore();
  const resumed = await stage4Command();
  const last = await answerCounting(resumed.step, bad, asked);
  assert.deepEqual(counts(asked), { list: 2 });
  assertRepairAfterFall(asked.get('list') ?? [], /camelCase/u);
  assert.equal(statusOf(last), 'failed');
  // The stage failed with its two tries: the next run of the command is a new round and asks again.
  const again = await stage4Command();
  await answerCounting(again.step, bodyOf, asked);
  assert.deepEqual(counts(asked), { list: 3, restock: 1, audit: 1 });
  assert.equal(asked.get('list')?.[2], asked.get('list')?.[0], 'a new round sends the first request');
  assertClosed(files);
});

for (const [name, fault] of [
  ['right after the last body', () => fallAfter(report => report.units.some(row => row.name === 'audit' && row.gate === 'accepted'))],
  ['with a page def written and the record not', () => fallOn('desk')],
] as const) {
  void test(`d1_566 s2: a fall ${name} closes by code, with no call`, async () => {
    const { files } = installStudio();
    const first = await startStage4(files);
    const asked = new Map<string, string[]>();
    const answer = (unit: string): unknown => unit === 'audit' ? refusedBody() : bodyOf(unit);
    // The last case ends not generated on the first run of the fixture, or accepted: both close the same way.
    const used = name === 'right after the last body' ? bodyOf : answer;
    const fall = fault();
    await answerCounting(first, used, asked);
    fall.restore();
    assert.equal(stagesDoc(files).stages.find(item => item.n === 4)?.complete, false);
    const resumed = await stage4Command();
    assert.equal(resumed.step, undefined, 'no model step');
    assert.equal(statusOf(resumed.intents), 'completed', traceOf(resumed.intents));
    assert.match(traceOf(resumed.intents), /Stage 4 of shelf is closed/u);
    assert.deepEqual(counts(asked), { list: 1, restock: 1, audit: used === answer ? 2 : 1 });
    if (used === answer) {
      assert.match(traceOf(resumed.intents), /Not generated: audit \(.*MissingPort/u);
      assert.equal((await notebook()).some(note => note.where === 'audit' && note.subject === 'useCaseNotGenerated'), true);
    }
    assertClosed(files);
  });
}
