/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/ports/runPorts.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { sha256Hex, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';

const PROJECT = 102099;
const MODULE = 'shelf';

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

function installStudio(): { files: Record<string, StoredFile>; writes: Record<string, number> } {
  const files: Record<string, StoredFile> = {};
  const writes: Record<string, number> = {};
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
          const key = fileKey(file);
          writes[key] = (writes[key] ?? 0) + 1;
          return true;
        },
        deleteFile: async (file: StoredFile) => {
          file.status = 'deleted';
        },
      },
    },
  };
  return { files, writes };
}

function seed(files: Record<string, StoredFile>, info: { project: number; level: number; folder: string; shortName: string; extension: string }, content: string): void {
  const stored = blankFile(info);
  stored.content = content;
  stored.status = 'changed';
  files[fileKey(stored)] = stored;
}

function wrap(name: string, object: string): string {
  return `import type { Ns5Thing } from '/_102035_/l2/solution/types.js';\n\nexport const ${name} = ${object} as const;\n\nexport default ${name};\n`;
}

function entityDef(id: string, storage: 'mdm' | 'table', fields: string): string {
  return wrap('definition', `{
    "schemaVersion": "2026-12-16-l1-domain-v1",
    "artifactType": "l1DomainEntity",
    "artifactId": ${JSON.stringify(id)},
    "moduleName": ${JSON.stringify(MODULE)},
    "status": "pending",
    "dependencies": [],
    "data": { "storage": ${JSON.stringify(storage)}, "groups": [], "fields": ${fields} }
  }`);
}

const TICKET_L4 = wrap('shelfTicket', `{
  "entityId": "Ticket",
  "kind": "entity",
  "record": { "fields": { "id": { "type": "uuid", "required": true, "filledBy": "system" }, "title": { "type": "string", "required": true } } },
  "capabilities": { "create": "Cria um ticket.", "read.byId": "Le pelo id." }
}`);

const CLERK_L4 = wrap('shelfClerk', `{
  "entityId": "Clerk",
  "kind": "role",
  "roleTag": "clerk",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system" },
      "details": { "type": "object", "fields": { "shelf": { "type": "object", "fields": { "note": { "type": "string" } } } } }
    }
  },
  "capabilities": { "read.byId": "Le pelo id.", "edit.moduleNamespace": "Grava a nota." }
}`);

const TICKET_ENTITY = entityDef('Ticket', 'table', '[{ "path": "id", "type": "string", "required": true, "writtenBy": "system" }, { "path": "title", "type": "string", "required": true, "writtenBy": "module" }]');
const CLERK_ENTITY = entityDef('Clerk', 'mdm', '[{ "path": "id", "type": "string", "required": true, "writtenBy": "system" }, { "path": "details.shelf.note", "type": "string", "required": false, "writtenBy": "module" }]');

const STAGE1 = [
  'layer_3_domain/entities/Clerk.defs.ts',
  'layer_3_domain/entities/Ticket.defs.ts',
];

function host(): { files: Record<string, StoredFile>; writes: Record<string, number> } {
  const studio = installStudio();
  seed(studio.files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Ticket', extension: '.defs.ts' }, TICKET_L4);
  seed(studio.files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Clerk', extension: '.defs.ts' }, CLERK_L4);
  seed(studio.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain/entities`, shortName: 'Ticket', extension: '.defs.ts' }, TICKET_ENTITY);
  seed(studio.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain/entities`, shortName: 'Clerk', extension: '.defs.ts' }, CLERK_ENTITY);
  return studio;
}

async function writeStages(files: Record<string, StoredFile>, withStage1: boolean): Promise<void> {
  const rows = [];
  if (withStage1) {
    for (const path of STAGE1) {
      rows.push({ path, sha256: await sha256Hex(stored(files, path).content) });
    }
  }
  const doc = { module: MODULE, stages: withStage1 ? [{ n: 1, files: rows, finishedAt: '2026-12-16T00:00:00.000Z' }] : [] };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc, null, 2)}\n`);
}

function context(content: string): mls.msg.ExecutionContext {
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
    message: { orderAt: 'msg-1', threadId: 'thread-1', content, senderId: 'u' },
    task: { PK: 'task-1', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
}

function stagesOf(files: Record<string, StoredFile>): StagesDocument {
  return JSON.parse(stored(files, 'pipeline/agentDefsL1/stages.json').content) as StagesDocument;
}

function stored(files: Record<string, StoredFile>, rel: string): StoredFile {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? MODULE : `${MODULE}/${rel.slice(0, slash)}`;
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  return files[fileKey({ project: PROJECT, level: 1, folder: dir, shortName: base.slice(0, dot), extension: base.slice(dot) })];
}

async function runStage2(agent: ReturnType<typeof createAgent>, ctx: mls.msg.ExecutionContext): Promise<mls.msg.AgentIntent[]> {
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const command = `@@agentDefsL1 ${MODULE} /stage 2`;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const added = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  if (!added) throw new Error('stage step was not planted');
  return agent.beforePromptStep!(meta(), ctx, parent, added.step as mls.msg.AIAgentStep, 1);
}

function statusOf(intents: mls.msg.AgentIntent[]): { status: string; traceMsg: string } {
  const status = intents.find(intent => intent.type === 'update-status') as { status: string; traceMsg: string } | undefined;
  if (!status) throw new Error('no status');
  return status;
}

void test('d1_481 s3: /stage 2 writes the ports and the report, with hashes and no model step', async () => {
  const studio = host();
  await writeStages(studio.files, true);
  const agent = createAgent();
  const ctx = context(`@@agentDefsL1 ${MODULE} /stage 2`);
  const prepared = await runStage2(agent, ctx);
  assert.equal(prepared.some(intent => intent.type === 'add-step'), false);
  const status = statusOf(prepared);
  assert.equal(status.status, 'completed');
  const ports = [
    'layer_2_application/ports/ClerkPort.defs.ts',
    'layer_2_application/ports/Ports.defs.ts',
    'layer_2_application/ports/TicketPort.defs.ts',
  ];
  for (const path of ports) assert.ok(stored(studio.files, path)?.content, path);
  const stages = stagesOf(studio.files);
  const stage2 = stages.stages.find(item => item.n === 2);
  assert.ok(stage2);
  assert.deepEqual(stage2.files.map(file => file.path), ports);
  for (const row of stage2.files) {
    assert.equal(row.sha256, await sha256Hex(stored(studio.files, row.path).content), row.path);
  }
  assert.equal(stage2.files.some(file => file.path.endsWith('stage2.json')), false);
  const report = JSON.parse(stored(studio.files, 'pipeline/agentDefsL1/stage2.json').content) as { generatedBy: string; module: string; gaps: unknown[] };
  assert.equal(report.generatedBy, 'agentDefsL1');
  assert.equal(report.module, MODULE);
  assert.ok(Array.isArray(report.gaps));
  const first = ports.map(path => stored(studio.files, path).content);
  const again = await runStage2(agent, ctx);
  assert.equal(again.some(intent => intent.type === 'add-step'), false);
  assert.equal(statusOf(again).status, 'completed');
  ports.forEach((path, index) => assert.equal(stored(studio.files, path).content, first[index], path));
});

void test('d1_481 s3: /stage 2 refuses when stage 1 is missing or a stage 1 file changed', async () => {
  const missing = host();
  await writeStages(missing.files, false);
  const agent = createAgent();
  const ctx = context(`@@agentDefsL1 ${MODULE} /stage 2`);
  const refused = await runStage2(agent, ctx);
  assert.equal(statusOf(refused).status, 'failed');
  assert.match(statusOf(refused).traceMsg, /stage 1 is not recorded/);

  const drifted = host();
  await writeStages(drifted.files, true);
  stored(drifted.files, 'layer_3_domain/entities/Ticket.defs.ts').content += '\n';
  const changed = await runStage2(agent, context(`@@agentDefsL1 ${MODULE} /stage 2`));
  assert.equal(statusOf(changed).status, 'failed');
  assert.match(statusOf(changed).traceMsg, /stage 1 file changed/);
});
