/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/runDomain.test.ts" enhancement="_blank"/>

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

function installStudio(): { files: Record<string, StoredFile>; writes: Record<string, number>; deletes: Record<string, number> } {
  const files: Record<string, StoredFile> = {};
  const writes: Record<string, number> = {};
  const deletes: Record<string, number> = {};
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
          const key = fileKey(file);
          deletes[key] = (deletes[key] ?? 0) + 1;
        },
      },
    },
  };
  return { files, writes, deletes };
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

const NOTE = wrap('shelfEntityNote', `{
  "entityId": "Note",
  "kind": "entity",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "derived": true },
      "version": { "type": "integer", "required": true },
      "title": { "type": "string", "required": true },
      "rank": { "type": "number", "derived": true, "title": "Rank", "description": "A number on the note" }
    }
  }
}`);

const TAG = wrap('shelfEntityTag', `{
  "entityId": "Tag",
  "kind": "entity",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true },
      "version": { "type": "integer", "required": true },
      "label": { "type": "string", "required": true }
    }
  }
}`);

const RULES = wrap('shelfRules', `{ "rules": { "scoreStaysInRange": "Score stays between the bounds." } }`);

function host(): { files: Record<string, StoredFile>; writes: Record<string, number>; deletes: Record<string, number> } {
  const studio = installStudio();
  seed(studio.files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Note', extension: '.defs.ts' }, NOTE);
  seed(studio.files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Tag', extension: '.defs.ts' }, TAG);
  seed(studio.files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, RULES);
  seed(studio.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify({ module: MODULE, stages: [] }, null, 2)}\n`);
  return studio;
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
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })];
  return JSON.parse(file.content) as StagesDocument;
}

function stored(files: Record<string, StoredFile>, rel: string): StoredFile {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? MODULE : `${MODULE}/${rel.slice(0, slash)}`;
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  return files[fileKey({ project: PROJECT, level: 1, folder: dir, shortName: base.slice(0, dot), extension: base.slice(dot) })];
}

async function runStage1(agent: ReturnType<typeof createAgent>, ctx: mls.msg.ExecutionContext): Promise<mls.msg.AgentIntent[]> {
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const command = `@@agentDefsL1 ${MODULE} /stage 1`;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const added = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  if (!added) throw new Error('stage step was not planted');
  return agent.beforePromptStep!(meta(), ctx, parent, added.step as mls.msg.AIAgentStep, 1);
}

void test('d1_480 s9b: /stage 1 writes the entities and the errors by code, with hashes and no model step', async () => {
  const studio = host();
  const agent = createAgent();
  const ctx = context(`@@agentDefsL1 ${MODULE} /stage 1`);
  const prepared = await runStage1(agent, ctx);
  assert.equal(prepared.some(intent => intent.type === 'add-step'), false);
  const status = prepared.find(intent => intent.type === 'update-status') as { status: string; traceMsg: string };
  assert.equal(status.status, 'completed');
  const note = stored(studio.files, 'layer_3_domain/entities/Note.defs.ts');
  const tag = stored(studio.files, 'layer_3_domain/entities/Tag.defs.ts');
  const errors = stored(studio.files, 'layer_3_domain/errors.defs.ts');
  assert.ok(note?.content);
  assert.ok(tag?.content);
  assert.match(errors.content, /NOT_FOUND/u);
  assert.match(errors.content, /Not found\./u);
  assert.equal(note.content.includes('"rules"'), false);
  assert.equal(note.content.includes('scoreStaysInRange'), false);
  const stages = stagesOf(studio.files);
  assert.notEqual(stages.stages[0]?.complete, false);
  assert.equal(stages.stages[0]?.files.length, 3);
  for (const row of stages.stages[0].files) {
    assert.equal(row.sha256, await sha256Hex(stored(studio.files, row.path).content), row.path);
  }
  const firstNote = note.content;
  const noteKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain/entities`, shortName: 'Note', extension: '.defs.ts' });
  const again = await runStage1(agent, ctx);
  assert.equal(again.some(intent => intent.type === 'add-step'), false);
  const rewritten = stored(studio.files, 'layer_3_domain/entities/Note.defs.ts');
  assert.equal(rewritten.content, firstNote);
  assert.equal(studio.deletes[noteKey], 1);
  assert.equal(studio.writes[noteKey], 2);
  const second = stagesOf(studio.files);
  assert.notEqual(second.stages[0]?.complete, false);
  for (const row of second.stages[0].files) {
    assert.equal(row.sha256, await sha256Hex(stored(studio.files, row.path).content), row.path);
  }
});
