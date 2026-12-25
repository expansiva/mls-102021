/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/rebuildRecord.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { rebuildStageRecord } from '/_102021_/l2/agentDefsL1/steps/stages/rebuildRecord.js';
import { bindStageRunner, runStage6 } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';

const PROJECT = 102099;
const MODULE = 'shelf';
const AGENT = `${MODULE}/pipeline/agentDefsL1`;
const ROUTES = [`${MODULE}.bins.listBins`, `${MODULE}.bins.saveBin`];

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

type FileInfo = Pick<StoredFile, 'project' | 'level' | 'folder' | 'shortName' | 'extension'>;
type Files = Record<string, StoredFile>;

function fileKey(info: FileInfo): string {
  return `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
}

function blankFile(params: FileInfo): StoredFile {
  const file: StoredFile = {
    ...params,
    status: 'new',
    content: '',
    getValueInfo: async () => ({ content: file.content }),
    getContent: async () => file.content,
  };
  return file;
}

function seed(files: Files, info: FileInfo, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

/** Makes `files` the stor of the host. */
function install(files: Files): Files {
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    events: { fireFileAction() {} },
    stor: {
      files,
      getKeyToFile: fileKey,
      addOrUpdateFile: async (params: FileInfo) => {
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
  return files;
}

function copyOf(files: Files): Files {
  const copy: Files = {};
  for (const file of Object.values(files)) {
    if (file.status !== 'deleted') seed(copy, { project: file.project, level: file.level, folder: file.folder, shortName: file.shortName, extension: file.extension }, file.content);
  }
  return copy;
}

function live(files: Files): string[] {
  return Object.values(files).filter(file => file.status !== 'deleted' && file.level === 1)
    .map(file => `${file.folder}/${file.shortName}${file.extension}`).sort();
}

function read(files: Files, folder: string, shortName: string, extension = '.json'): string {
  const file = files[fileKey({ project: PROJECT, level: 1, folder, shortName, extension })];
  assert.ok(file && file.status !== 'deleted', `${folder}/${shortName}${extension}`);
  return file.content;
}

function json<T>(files: Files, shortName: string): T {
  return JSON.parse(read(files, AGENT, shortName)) as T;
}

interface Stages { stages: Array<{ n: number; files: Array<{ path: string; sha256: string }>; unitsDone?: string[]; complete?: boolean }> }
interface Endpoints { units: Array<{ name: string; gate: string; signature: string; scopeSignature?: string }>; queue: string[] }
interface Cases { list: { create: Array<{ name: string; description: string }>; candidates: Array<{ route: string; usecases: string[] }> }; units: Array<{ name: string; gate: string }>; queue: string[] }

const byName = <T extends { name: string }>(rows: readonly T[]): T[] => [...rows].sort((a, b) => a.name.localeCompare(b.name, 'en'));

/** What the commands read of the record: files, hashes, finished units, signatures, the list and the candidates. */
function record(files: Files): unknown {
  return {
    stages: json<Stages>(files, 'stages').stages.map(item => ({ n: item.n, files: item.files, units: [...(item.unitsDone ?? [])].sort(), complete: item.complete !== false })),
    endpoints: byName(json<Endpoints>(files, 'stage3').units).map(row => ({ name: row.name, gate: row.gate, signature: row.signature })),
    cases: byName(json<Cases>(files, 'stage4').list.create),
    candidates: json<Cases>(files, 'stage4').list.candidates,
    gates: byName(json<Cases>(files, 'stage4').units).map(row => [row.name, row.gate]),
  };
}

function defs(value: unknown): string {
  return `/// <mls fileReference="_${PROJECT}_/l4/${MODULE}/x.defs.ts" enhancement="_blank"/>\nexport const definition = ${JSON.stringify(value, null, 2)} as const;\n`;
}

const CONTRACT = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/bins.defs.ts" enhancement="_blank"/>

export interface BinRow { id: string; code: string }

export interface BinsContracts {
  /**
   * Purpose: List bins.
   * Input: The code.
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

function ontology(extra: Record<string, unknown> = {}): string {
  return defs({
    entityId: 'Bin', title: 'Bin', description: 'A bin', kind: 'record', class: 'Bin', roleTag: `${MODULE}.Bin`, rules: ['codeUnique'],
    record: { fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' }, ...extra } }, capabilities: {},
  });
}

function l4Files(): Array<[folder: string, shortName: string, content: string]> {
  const grant = (grantId: string) => ({ grantId, actorRef: 'clerk', title: grantId, description: grantId, entityRefs: ['Bin'], dataScope: { mode: 'organization', description: 'All' }, disclosure: { mode: 'fullRecord', description: 'All' } });
  return [
    [`${MODULE}/ontology`, 'Bin', ontology()],
    [`${MODULE}/ontology`, 'index', defs({ entities: ['Bin'] })],
    [MODULE, 'module', defs({ moduleName: MODULE, sourcePrompt: 'Keep the shelf stocked.' })],
    [MODULE, 'rules', defs({ rules: { codeUnique: 'The code is unique.' } })],
    [MODULE, 'access', defs({ actors: [{ actorId: 'clerk', title: 'Clerk', description: 'A clerk', personEntity: '' }], grants: [grant('see'), grant('keep')] })],
    [MODULE, 'integration', defs({ outbound: [] })],
  ];
}

function seedL4(files: Files): void {
  for (const [folder, shortName, content] of l4Files()) seed(files, { project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' }, content);
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bins', extension: '.defs.ts' }, CONTRACT);
  for (const [folder, shortName] of [['endpoints', 'promptStageEndpoint'], ['usecases', 'promptStageBusinessCases'], ['usecases', 'promptStageUsecaseBody']] as const) {
    seed(files, { project: 102021, level: 2, folder: `agentDefsL1/steps/stages/${folder}`, shortName, extension: '.md' }, readFileSync(fileURLToPath(new URL(`./${folder}/${shortName}.md`, import.meta.url)), 'utf8'));
  }
}

/** The copy of the L4 the pipeline keeps and the diff that starts from it, then the L4 of now with one more field. */
function seedNewRelease(files: Files): void {
  for (const [folder, shortName, content] of l4Files()) {
    seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/pipeline/releases/base1/l4${folder.slice(MODULE.length)}`, shortName, extension: '.defs.ts' }, content);
  }
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Bin', extension: '.defs.ts' }, ontology({ label: { type: 'string' } }));
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, JSON.stringify({
    schemaVersion: '2026-09-21-p4-l4diff-v1', moduleName: MODULE, revision: { baseId: 'base1' },
    items: [{ changeId: 'field:Bin.label', kind: 'field', op: 'added', entity: 'Bin', source: 'ontology/Bin.defs.ts' }],
  }));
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

const meta: IAgentMeta = { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
const parentOf = (ctx: mls.msg.ExecutionContext): mls.msg.AIAgentStep => ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
const statusOf = (intents: readonly mls.msg.AgentIntent[]): mls.msg.AgentIntentUpdateStatus | undefined =>
  intents.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
const added = (intents: readonly mls.msg.AgentIntent[]): mls.msg.AIAgentStep[] =>
  intents.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step').map(intent => intent.step as mls.msg.AIAgentStep);

async function command(text: string): Promise<{ status: string; trace: string; planted: mls.msg.AIAgentStep[] }> {
  const agent = createAgent();
  const ctx = context();
  const opened = await agent.beforePromptImplicit!(meta, ctx, `@@agentDefsL1 ${MODULE} ${text}`);
  const [step] = added(opened);
  assert.ok(step, text);
  const prepared = await agent.beforePromptStep!(meta, ctx, parentOf(ctx), step, 1);
  const status = statusOf(prepared);
  return { status: status?.status ?? '', trace: status?.traceMsg ?? '', planted: added(prepared) };
}

function answered(step: mls.msg.AIAgentStep, tool: string, answer: unknown): mls.msg.AIAgentStep {
  step.interaction = { model: 'test', cost: 0.01, payload: [{ type: 'function', function: { name: tool, arguments: answer } }] } as mls.msg.AIAgentStep['interaction'];
  return step;
}

/** Answers every model step a command planted, as the host would. */
async function answer(planted: readonly mls.msg.AIAgentStep[]): Promise<void> {
  const agent = createAgent();
  const ctx = context();
  const [first, ...rest] = planted;
  if (!first) return;
  if (first.planning?.planId === 'stage3-endpoint') {
    const units = (first as { executionMode?: { args: string[] } }).executionMode?.args ?? [];
    for (const unit of units) {
      const child = { ...first, prompt: unit } as mls.msg.AIAgentStep;
      await agent.beforePromptStep!(meta, ctx, first, child, 2, unit);
      await agent.afterPromptStep!(meta, ctx, first, answered(child, 'writeEndpointNeeds', { needs: ['From input.code, I need the record with that code.'] }), 3);
    }
    for (const join of rest) await agent.beforePromptStep!(meta, ctx, parentOf(ctx), join, 4);
    return;
  }
  let step: mls.msg.AIAgentStep | undefined = first;
  while (step) {
    const job = JSON.parse(String(step.prompt)) as { kind: 'list' | 'body'; unit: string };
    await agent.beforePromptStep!(meta, ctx, parentOf(ctx), step, 1);
    const reply = job.kind === 'list'
      ? answered(step, 'writeBusinessCases', {
        create: [{ name: 'browseStock', description: 'The clerk lists bins.' }, { name: 'fileStock', description: 'The clerk files a bin.' }],
        candidates: [{ route: ROUTES[0], usecases: ['browseStock'] }, { route: ROUTES[1], usecases: ['fileStock'] }],
      })
      : answered(step, 'writeStageUsecase', {
        input: [{ name: 'code', type: 'string', required: true }],
        output: `export interface ${job.unit}Output {\n  ok: boolean;\n}`,
        reads: [], writes: [], rules: [], gaps: [], errors: [], notes: [],
        access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }],
      });
    const after = await agent.afterPromptStep!(meta, ctx, parentOf(ctx), reply, 2);
    assert.equal(statusOf(after)?.status, 'completed', statusOf(after)?.traceMsg);
    step = added(after)[0];
  }
}

async function run(text: string): Promise<string> {
  const ran = await command(text);
  assert.equal(ran.status, 'completed', `${text}: ${ran.trace}`);
  await answer(ran.planted);
  return ran.trace;
}

/**
 * The six stages of the invented module. `cleaned` lost the agent folder when stage 6 finished; `kept` is the same
 * module with the record on disk, held back by a model step on stage 6.
 */
async function finishedModule(): Promise<{ cleaned: Files; kept: Files }> {
  const files = install({});
  seedL4(files);
  for (const stage of ['/rebuild', '/stage 2', '/stage 3', '/stage 4', '/stage 5']) {
    if (stage === '/rebuild') {
      const agent = createAgent();
      const ctx = context();
      const opened = await agent.beforePromptImplicit!(meta, ctx, `@@agentDefsL1 ${MODULE} /rebuild`);
      const [step] = added(opened);
      const prepared = await agent.beforePromptStep!(meta, ctx, parentOf(ctx), step!, 1);
      assert.equal(statusOf(prepared)?.status, 'completed', statusOf(prepared)?.traceMsg);
    } else {
      await run(stage);
    }
  }
  const before = copyOf(files);
  await run('/stage 6');
  assert.deepEqual(live(files).filter(path => path.startsWith(`${AGENT}/`)), []);

  const kept = install(before);
  const restore = bindStageRunner(6, async request => ({ ...await runStage6(request), modelStep: { type: 'agent', stepId: 0, nextSteps: [] } as unknown as mls.msg.AIAgentStep }));
  try {
    const ran = await command('/stage 6');
    assert.equal(ran.status, 'completed', ran.trace);
  } finally {
    restore();
  }
  return { cleaned: files, kept };
}

test('d1_553 s1: the record remounted from the defs is the one the stages wrote', async () => {
  const { cleaned, kept } = await finishedModule();
  install(cleaned);
  seed(cleaned, { project: PROJECT, level: 1, folder: MODULE, shortName: 'improve', extension: '.defs.ts' }, 'notebook, not a def');
  await rebuildStageRecord(PROJECT, MODULE);
  assert.deepEqual(record(cleaned), record(kept));
  assert.equal(json<Stages>(cleaned, 'stages').stages.length, 6);
  // The accepted list is there at the remount, so each row also carries the signature of the entities it uses.
  for (const row of json<Endpoints>(cleaned, 'stage3').units) assert.ok(row.scopeSignature, row.name);
});

test('d1_553 s1: reopen, redo and newRelease go on a finished module as they go with the record on disk', async () => {
  const { cleaned, kept } = await finishedModule();
  for (const text of ['/stage 3 redo bins.saveBin', '/stage 4 redo fileStock', '/stage 3 reopen', '/stage 2 reopen keep', '/stage 6 reopen', '/stage newRelease']) {
    const results = [];
    for (const source of [cleaned, kept]) {
      const files = install(copyOf(source));
      if (text === '/stage newRelease') seedNewRelease(files);
      const ran = await command(text);
      results.push({
        status: ran.status,
        planted: ran.planted.map(step => [step.planning?.planId, (step as { executionMode?: { args: string[] } }).executionMode?.args]),
        // The record on disk also holds stage2.json and the route files, which no command reads back.
        files: live(files).filter(path => !path.startsWith(`${AGENT}/stage2.`) && !path.startsWith(`${AGENT}/stage3/`)),
        // A command that finishes the module again takes the record away again.
        asked: live(files).includes(`${AGENT}/stage3.json`) ? json<Endpoints>(files, 'stage3').queue : null,
        bodies: live(files).includes(`${AGENT}/stage4.json`) ? json<Cases>(files, 'stage4').queue : null,
      });
    }
    assert.equal(results[0]?.status, 'completed', text);
    assert.deepEqual(results[0], results[1], text);
  }
});

test('d1_553 s1: the signature is of the L4 before when there is a diff, and a missing copy stops', async () => {
  const { cleaned, kept } = await finishedModule();
  const files = install(cleaned);
  seedNewRelease(files);
  await rebuildStageRecord(PROJECT, MODULE);
  assert.deepEqual(json<Endpoints>(files, 'stage3').units.map(row => row.signature), json<Endpoints>(kept, 'stage3').units.map(row => row.signature));

  const without = install(copyOf(files));
  for (const file of Object.values(without)) if (file.folder.includes('/releases/') || (file.level === 1 && file.folder === AGENT)) file.status = 'deleted';
  await assert.rejects(rebuildStageRecord(PROJECT, MODULE), /l4diff\.json is there/u);
  assert.deepEqual(live(without).filter(path => path.startsWith(`${AGENT}/`)), []);
});

test('d1_553 s1: a def that cannot be read stops with its name, and /stage <n> alone still has nothing to do', async () => {
  const { cleaned } = await finishedModule();
  const files = install(cleaned);
  const plain = await command('/stage 6');
  assert.match(plain.trace, /nothing to do/u);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'fileStock', extension: '.defs.ts' }, 'export const definition = { broken } as const;\n');
  const stopped = await command('/stage 4 redo browseStock');
  assert.equal(stopped.status, 'failed');
  assert.match(stopped.trace, /usecases\/fileStock\.defs\.ts is not JSON/u);
  assert.deepEqual(live(files).filter(path => path.startsWith(`${AGENT}/`)), []);
});
