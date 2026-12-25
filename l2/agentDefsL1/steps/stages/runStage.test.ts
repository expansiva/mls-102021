/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/runStage.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { L4_DIFF_SCHEMA } from '/_102035_/l2/solution/poolPlan.js';
import { bindStageRunner, sha256Hex, staleLaterStages, type StageRunRequest, type StagesDocument, type StageRecord } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';

const PROJECT = 102099;
const MODULE = 'library';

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

function live(files: Record<string, StoredFile>): StoredFile[] {
  return Object.values(files).filter(file => file.status !== 'deleted');
}

async function drive(command: string): Promise<{ text: string; status?: string; planId?: string }> {
  const agent = createAgent();
  const ctx = context(command);
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const text = JSON.stringify(opened);
  const stepIntent = opened.find((intent): intent is mls.msg.AgentIntentAddStep => {
    return intent.type === 'add-step' && (intent.step.planning?.planId === 'rebuild' || intent.step.planning?.planId === 'stage');
  });
  if (!stepIntent) return { text };
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, stepIntent.step as mls.msg.AIAgentStep, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  const planted = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  const modelSteps = prepared.filter(intent => intent.type === 'add-step').length;
  return { text: `${text}\n${status?.traceMsg || ''}`, status: status?.status, modelSteps, planId: planted?.step.planning?.planId };
}

function stagesDoc(files: Record<string, StoredFile>): StagesDocument {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })];
  return JSON.parse(file.content) as StagesDocument;
}

test('d1_480 s2: /rebuild refuses three cases and deletes nothing', async () => {
  const host = installStudio();
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'keep', extension: '.txt' }, 'stay');
  seed(host.files, { project: PROJECT, level: 1, folder: 'other/layer_3_domain', shortName: 'keep', extension: '.txt' }, 'other');
  const missing = await drive('@@agentDefsL1 /rebuild');
  assert.match(missing.text, /Module is missing/);
  assert.equal(missing.status, undefined);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters/http/controllers`, shortName: 'List', extension: '.defs.ts' }, 'export const definition = {} as const;\n');
  const byFolder = await drive(`@@agentDefsL1 ${MODULE} /rebuild`);
  assert.match(byFolder.text, /v1 module/);
  assert.match(byFolder.text, /Nothing was deleted/);
  const controllers = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/adapters/http/controllers`, shortName: 'List', extension: '.defs.ts' })];
  assert.equal(controllers.status, 'changed');
  delete host.files[fileKey(controllers)];
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'cancel', extension: '.defs.ts' }, 'export const definition = { "artifactType": "usecase" } as const;\n');
  const byType = await drive(`@@agentDefsL1 ${MODULE} /rebuild`);
  assert.match(byType.text, /artifactType/);
  assert.match(byType.text, /usecase/);
  assert.equal(live(host.files).length, 3);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'keep', extension: '.txt' })].content, 'stay');
});

test('d1_480 s2: /rebuild deletes only l1/<module> and records stage 1', async () => {
  const host = installStudio();
  const restore = bindStageRunner(1, async () => ({ files: [{ path: 'layer_3_domain/note.txt', content: 'domain' }] }));
  try {
    seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'old', extension: '.json' }, '{}');
    seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}Extra/layer_3_domain`, shortName: 'keep', extension: '.txt' }, 'prefix');
    seed(host.files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, 'l4');
    const run = await drive(`@@agentDefsL1 ${MODULE} /rebuild`);
    assert.equal(run.status, 'completed');
    const active = live(host.files);
    const under = active.filter(file => file.level === 1 && (file.folder === MODULE || file.folder.startsWith(`${MODULE}/`)));
    assert.deepEqual(under.map(file => `${file.folder}/${file.shortName}${file.extension}`).sort(), [
      `${MODULE}/layer_3_domain/note.txt`,
      `${MODULE}/pipeline/agentDefsL1/stages.json`,
    ]);
    assert.equal(active.find(file => file.level === 4)?.content, 'l4');
    assert.equal(active.find(file => file.folder.startsWith(`${MODULE}Extra`))?.content, 'prefix');
    const doc = stagesDoc(host.files);
    assert.equal(doc.module, MODULE);
    assert.equal(doc.stages.length, 1);
    assert.equal(doc.stages[0].n, 1);
    assert.equal(doc.stages[0].files[0].path, 'layer_3_domain/note.txt');
    assert.equal(doc.stages[0].files[0].sha256, await sha256Hex('domain'));
    assert.equal(typeof doc.stages[0].finishedAt, 'string');
  } finally {
    restore();
  }
});

test('d1_528 s3: /stage <m> 3 improve is refused as an extra argument and opens no step', async () => {
  const host = installStudio();
  const refused = await drive(`@@agentDefsL1 ${MODULE} /stage 3 improve`);
  assert.match(refused.text, /Unexpected extra argument: improve\./u);
  assert.equal(refused.status, undefined);
  assert.equal(live(host.files).length, 0);
});

test('d1_480 s2: /stage 3 is not implemented, and a changed stage 1 file is named', async () => {
  const host = installStudio();
  const restore = bindStageRunner(1, async () => ({ files: [{ path: 'layer_3_domain/note.txt', content: 'domain' }] }));
  const restoreTwo = bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/p.txt', content: 'port' }] }));
  const restoreThree = bindStageRunner(3, async () => { throw new Error('stage 3 is not implemented in this test'); });
  try {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 2`)).status, 'completed');
    const clean = await drive(`@@agentDefsL1 ${MODULE} /stage 3`);
    assert.equal(clean.status, 'failed');
    assert.match(clean.text, /stage 3 is not implemented in this test/);
    const note = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' })];
    note.content = 'edited';
    const dirty = await drive(`@@agentDefsL1 ${MODULE} /stage 3`);
    assert.equal(dirty.status, 'failed');
    assert.match(dirty.text, /stage 1 file changed: layer_3_domain\/note\.txt/);
  } finally {
    restoreThree();
    restoreTwo();
    restore();
  }
});

test('d1_480 s2: /stage 1 rewrites the last stage', async () => {
  const host = installStudio();
  let generation = 0;
  const restore = bindStageRunner(1, async () => {
    generation += 1;
    return { files: [{ path: 'layer_3_domain/note.txt', content: `pass ${generation}` }] };
  });
  try {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
    const again = await drive(`@@agentDefsL1 ${MODULE} /stage 1`);
    assert.equal(again.status, 'completed');
    const note = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' })];
    assert.equal(note.content, 'pass 2');
    assert.equal(stagesDoc(host.files).stages[0].files[0].sha256, await sha256Hex('pass 2'));
    assert.equal(live(host.files).filter(file => file.shortName === 'note').length, 1);
  } finally {
    restore();
  }
});

test('d1_480 s2: reopen drops later stages and names the files', async () => {
  const host = installStudio();
  let generation = 0;
  const restore1 = bindStageRunner(1, async () => {
    generation += 1;
    return { files: [{ path: 'layer_3_domain/note.txt', content: `pass ${generation}` }] };
  });
  const restore2 = bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/note.txt', content: 'port' }] }));
  try {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 2`)).status, 'completed');
    const opened = await drive(`@@agentDefsL1 ${MODULE} /stage 1 reopen`);
    assert.equal(opened.status, 'completed');
    assert.match(opened.text, /Removed: layer_3_domain\/note\.txt, layer_2_application\/ports\/note\.txt/);
    const doc = stagesDoc(host.files);
    assert.deepEqual(doc.stages.map(stage => stage.n), [1]);
    assert.equal(doc.stages[0].files[0].sha256, await sha256Hex('pass 2'));
    const port = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'note', extension: '.txt' })];
    assert.equal(port.status, 'deleted');
  } finally {
    restore1();
    restore2();
  }
});

test('d1_490: reopen keep deletes only the reopened stage and leaves the later stages recorded and pending', async () => {
  const host = installStudio();
  let generation = 0;
  const restore1 = bindStageRunner(1, async () => {
    generation += 1;
    return { files: [{ path: 'layer_3_domain/note.txt', content: `pass ${generation}` }] };
  });
  const restore2 = bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/note.txt', content: 'port' }] }));
  try {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 2`)).status, 'completed');
    const opened = await drive(`@@agentDefsL1 ${MODULE} /stage 1 reopen keep`);
    assert.equal(opened.status, 'completed');
    assert.match(opened.text, /Later stages kept and pending: 2/);
    assert.doesNotMatch(opened.text, /ports\/note/);
    const doc = stagesDoc(host.files);
    assert.deepEqual(doc.stages.map(stage => stage.n), [1, 2]);
    assert.equal(doc.stages[0].files[0].sha256, await sha256Hex('pass 2'));
    assert.equal(doc.stages[1].complete, false);
    assert.equal(doc.stages[1].stale, true);
    assert.equal(doc.stages[1].files.length, 1);
    const port = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'note', extension: '.txt' })];
    assert.notEqual(port.status, 'deleted');
    assert.equal(port.content, 'port');
    const bad = await drive(`@@agentDefsL1 ${MODULE} /stage 1 keep`);
    assert.match(bad.text, /Unexpected extra argument/u);
    const notThree = await drive(`@@agentDefsL1 ${MODULE} /stage 4 improve`);
    assert.match(notThree.text, /Unexpected extra argument: improve\./u);
    const again = await drive(`@@agentDefsL1 ${MODULE} /stage 2`);
    assert.equal(again.status, 'completed');
    const rebuilt = stagesDoc(host.files);
    assert.deepEqual(rebuilt.stages.map(stage => stage.n), [1, 2]);
    assert.equal(rebuilt.stages[1].stale, undefined);
    assert.notEqual(rebuilt.stages[1].complete, false);
  } finally {
    restore1();
    restore2();
  }
});

test('d1_491 s2: a stale stage reruns with its files and drops only what the new output omits', async () => {
  const host = installStudio();
  const same = 'same-bytes';
  const drop = 'drop-bytes';
  const aPath = 'layer_1_external/http_controllers/a.txt';
  const bPath = 'layer_1_external/http_controllers/b.txt';
  let stage3Pass = 0;
  let sawLive = false;
  const restore1 = bindStageRunner(1, async () => ({ files: [{ path: 'layer_3_domain/note.txt', content: 'note' }] }));
  const restore2 = bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/note.txt', content: 'port' }] }));
  const restore3 = bindStageRunner(3, async () => {
    stage3Pass += 1;
    if (stage3Pass === 1) {
      return {
        files: [
          { path: aPath, content: same },
          { path: bPath, content: drop },
        ],
      };
    }
    const oldA = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'a', extension: '.txt' })];
    const oldB = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'b', extension: '.txt' })];
    sawLive = oldA.status !== 'deleted' && oldB.status !== 'deleted' && oldA.content === same && oldB.content === drop;
    return { files: [{ path: aPath, content: same }] };
  });
  const restore4 = bindStageRunner(4, async () => ({ files: [{ path: 'layer_2_application/usecases/note.txt', content: 'case' }] }));
  try {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 2`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 3`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 4`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 1 reopen keep`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 2`)).status, 'completed');
    const stage3 = await drive(`@@agentDefsL1 ${MODULE} /stage 3`);
    assert.equal(stage3.status, 'completed');
    assert.equal(sawLive, true);
    assert.equal(stage3.modelSteps, 0);
    const fileA = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'a', extension: '.txt' })];
    const fileB = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'b', extension: '.txt' })];
    assert.equal(fileA.content, same);
    assert.notEqual(fileA.status, 'deleted');
    assert.equal(fileB.status, 'deleted');
    assert.match(stage3.text, /Removed: layer_1_external\/http_controllers\/b\.txt/);
    const doc = stagesDoc(host.files);
    for (const n of [1, 2, 3]) {
      const row = doc.stages.find(stage => stage.n === n);
      assert.ok(row);
      assert.notEqual(row.complete, false);
      assert.equal(row.stale, undefined);
    }
    const four = doc.stages.find(stage => stage.n === 4);
    assert.equal(four?.complete, false);
    assert.equal(four?.stale, true);
    const kept = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'note', extension: '.txt' })];
    assert.equal(kept.content, 'case');
    assert.notEqual(kept.status, 'deleted');
  } finally {
    restore1();
    restore2();
    restore3();
    restore4();
  }
});

/** The def lands in the stage the folder belongs to; the stage then reruns stale, with `second` as its output. A use case def only comes from stage 4, a page def from stage 3, the rest from stage 2 (the fake runner writes any folder). */
async function staleDefRun(defFolder: string, second: string): Promise<{ defs: StoredFile; sibling: StoredFile }> {
  const host = installStudio();
  const folder = `${MODULE}/${defFolder}`;
  const defsPath = `${defFolder}/page.defs.ts`;
  const stage = defFolder.endsWith('/usecases') ? 4 : defFolder.endsWith('/http_controllers') ? 3 : 2;
  let pass = 0;
  const output = async (): Promise<{ files: Array<{ path: string; content: string }> }> => {
    pass += 1;
    return { files: [{ path: defsPath, content: pass === 1 ? 'def-v1' : second }] };
  };
  const restore = [
    bindStageRunner(1, async () => ({ files: [{ path: 'layer_3_domain/note.txt', content: 'note' }] })),
    bindStageRunner(2, stage === 2 ? output : async () => ({ files: [{ path: 'layer_2_application/ports/note.txt', content: 'port' }] })),
    bindStageRunner(3, stage === 3 ? output : async () => ({ files: [{ path: 'layer_1_external/http_controllers/note.txt', content: 'page' }] })),
    bindStageRunner(4, stage === 4 ? output : async () => ({ files: [{ path: 'layer_2_application/usecases/note.txt', content: 'case' }] })),
  ];
  try {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
    for (let n = 2; n <= Math.max(stage, 2); n += 1) assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage ${n}`)).status, 'completed');
    seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'page', extension: '.ts' }, 'generated-from-v1');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 1 reopen keep`)).status, 'completed');
    for (let n = 2; n <= Math.max(stage, 2); n += 1) assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage ${n}`)).status, 'completed');
    return {
      defs: host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'page', extension: '.defs.ts' })],
      sibling: host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'page', extension: '.ts' })],
    };
  } finally {
    for (const stop of restore) stop();
  }
}

// The kinds whose `.ts` the materializer decides by existence: entity, port, use case, adapter and table, assembly (d1_514 g3).
for (const defFolder of ['layer_3_domain/entities', 'layer_2_application/ports', 'layer_2_application/usecases', 'layer_1_external/persistence', 'layer_1_external']) {
  test(`d1_514 g3: a def rewritten with other content deletes the .ts beside it (${defFolder})`, async () => {
    const { defs, sibling } = await staleDefRun(defFolder, 'def-v2');
    assert.equal(defs.content, 'def-v2');
    assert.equal(sibling.status, 'deleted');
  });
}

test('d1_514 g3: a def rewritten with the same content keeps the .ts beside it', async () => {
  const { defs, sibling } = await staleDefRun('layer_2_application/usecases', 'def-v1');
  assert.equal(defs.content, 'def-v1');
  assert.notEqual(sibling.status, 'deleted');
  assert.equal(sibling.content, 'generated-from-v1');
});

test('d1_552 s2: an open route page def does not delete the .ts of the page', async () => {
  // Stage 3 writes a page with no use case on its routes; the .ts is judged when stage 4 closes it.
  const { defs, sibling } = await staleDefRun('layer_1_external/http_controllers', 'export const definition = {"routes":[{"usecases":[]}]} as const;');
  assert.match(defs.content, /usecases/u);
  assert.notEqual(sibling.status, 'deleted');
  assert.equal(sibling.content, 'generated-from-v1');
});

/** Every stage writes a note; `kindStage` also writes the def under test. `/stage <reopenAt> reopen` then runs again, and the stages after it run in later commands. */
async function reopenDefRun(defFolder: string, kindStage: number, reopenAt: number, second: string): Promise<{ defs: StoredFile; sibling: StoredFile }> {
  const host = installStudio();
  const folder = `${MODULE}/${defFolder}`;
  const notes: Record<number, string> = { 1: 'layer_3_domain/note.txt', 2: 'layer_2_application/ports/note.txt', 3: 'layer_1_external/http_controllers/note.txt', 4: 'layer_2_application/usecases/note.txt', 5: 'layer_1_external/persistence/note.txt', 6: 'layer_1_external/note.txt' };
  let pass = 0;
  let held = false;
  const restore = [1, 2, 3, 4, 5, 6].map(n => bindStageRunner(n, async () => {
    const files = [{ path: notes[n], content: `note-${n}` }];
    if (n === kindStage) {
      pass += 1;
      files.push({ path: `${defFolder}/page.defs.ts`, content: pass === 1 ? 'def-v1' : second });
    }
    // A model step on the first stage 6 keeps `stages.json`, so the module can still be reopened (d1_551).
    const hold = n === 6 && !held;
    if (hold) held = true;
    return { files, ...(hold ? { modelStep: { type: 'agent', stepId: 0, nextSteps: [] } as unknown as mls.msg.AIAgentStep } : {}) };
  }));
  try {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
    for (let n = 2; n <= 6; n += 1) assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage ${n}`)).status, 'completed');
    seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'page', extension: '.ts' }, 'generated-from-v1');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage ${reopenAt} reopen`)).status, 'completed');
    for (let n = reopenAt + 1; n <= kindStage; n += 1) assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage ${n}`)).status, 'completed');
    return {
      defs: host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'page', extension: '.defs.ts' })],
      sibling: host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'page', extension: '.ts' })],
    };
  } finally {
    for (const stop of restore) stop();
  }
}

// d1_516: the New Release reopens only stage 1 (entity, in newRelease.test.ts). The other kinds are reopened by hand with `/stage N reopen`.
for (const [kind, defFolder, stage] of [['port', 'layer_2_application/ports', 2], ['usecase', 'layer_2_application/usecases', 4], ['persistence', 'layer_1_external/persistence', 5], ['assembly', 'layer_1_external', 6]] as const) {
  test(`d1_516 g1 (by /stage ${stage} reopen, not by the New Release): a ${kind} def that moved while reopened deletes its .ts; one that did not move keeps it`, async () => {
    const moved = await reopenDefRun(defFolder, stage, stage, 'def-v2');
    assert.equal(moved.defs.content, 'def-v2');
    assert.equal(moved.sibling.status, 'deleted');
    const same = await reopenDefRun(defFolder, stage, stage, 'def-v1');
    assert.equal(same.defs.content, 'def-v1');
    assert.notEqual(same.sibling.status, 'deleted');
  });
}

test('d1_516 g1 (by /stage 2 reopen, def written by /stage 5 in a later command): the comparison survives the command', async () => {
  const moved = await reopenDefRun('layer_1_external/persistence', 5, 2, 'def-v2');
  assert.equal(moved.sibling.status, 'deleted');
  const same = await reopenDefRun('layer_1_external/persistence', 5, 2, 'def-v1');
  assert.notEqual(same.sibling.status, 'deleted');
});

test('d1_491 s2: a stale stage that throws keeps the old files', async () => {
  const host = installStudio();
  const body = 'keep-me';
  const note = 'note';
  const doc: StagesDocument = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: 'layer_3_domain/note.txt', sha256: await sha256Hex(note) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: 'layer_2_application/ports/note.txt', sha256: await sha256Hex(body) }], finishedAt: 't', complete: false, stale: true },
    ],
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' }, note);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'note', extension: '.txt' }, body);
  const restore = bindStageRunner(2, async () => {
    throw new Error('stage stopped');
  });
  try {
    const ran = await drive(`@@agentDefsL1 ${MODULE} /stage 2`);
    assert.equal(ran.status, 'failed');
    assert.match(ran.text, /stage stopped/);
    const file = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'note', extension: '.txt' })];
    assert.equal(file.content, body);
    assert.notEqual(file.status, 'deleted');
    assert.equal(stagesDoc(host.files).stages[1].stale, true);
  } finally {
    restore();
  }
});

test('d1_480 s2: a stopped unit resumes alone', async () => {
  const host = installStudio();
  const seen: string[][] = [];
  const restore = bindStageRunner(1, async (request: StageRunRequest) => {
    seen.push([...request.unitsDone]);
    if (!request.unitsDone.includes('alpha')) {
      return {
        files: [{ path: 'layer_3_domain/alpha.txt', content: 'A' }],
        units: ['alpha', 'beta'],
        finishedUnits: ['alpha'],
      };
    }
    return {
      files: [{ path: 'layer_3_domain/beta.txt', content: 'B' }],
      units: ['alpha', 'beta'],
      finishedUnits: ['beta'],
    };
  });
  try {
    const first = await drive(`@@agentDefsL1 ${MODULE} /rebuild`);
    // `/rebuild` goes to the end: a stage left incomplete ends the step as failed, with the way to go on.
    assert.equal(first.status, 'failed');
    assert.match(first.text, /Pending units: beta/);
    assert.match(first.text, /\/stage to continue/);
    assert.equal(stagesDoc(host.files).stages[0].complete, false);
    const alpha = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'alpha', extension: '.txt' })];
    const second = await drive(`@@agentDefsL1 ${MODULE} /stage 1`);
    assert.equal(second.status, 'completed');
    assert.deepEqual(seen, [[], ['alpha']]);
    assert.equal(alpha.content, 'A');
    assert.equal(alpha.status, 'changed');
    const beta = host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'beta', extension: '.txt' })];
    assert.equal(beta.content, 'B');
    const doc = stagesDoc(host.files);
    assert.equal(doc.stages[0].complete, true);
    assert.deepEqual(doc.stages[0].unitsDone, ['alpha', 'beta']);
  } finally {
    restore();
  }
});

test('d1_480 s2 r1: the command may come first (`/rebuild <module>`, `/stage <module> <n> [reopen]`) and means the same as the module first', async () => {
  const host = installStudio();
  const restore = bindStageRunner(1, async () => ({ files: [] }));
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'old', extension: '.txt' }, 'gone');
  const first = await drive(`@@agentDefsL1 /rebuild ${MODULE}`);
  restore();
  assert.equal(first.status, 'completed');
  assert.equal(stagesDoc(host.files).module, MODULE);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'old', extension: '.txt' })].status, 'deleted');
  const second = await drive(`@@agentDefsL1 /stage ${MODULE} 3`);
  assert.match(second.text, /stage 2 is not recorded|stage 1 is not recorded/u);
  const bad = await drive(`@@agentDefsL1 /stage ${MODULE} 9`);
  assert.match(bad.text, /Stage must be from 1 to 7/u);
  const extra = await drive(`@@agentDefsL1 /rebuild ${MODULE} now`);
  assert.match(extra.text, /Unexpected extra argument/u);
  const redo = await drive(`@@agentDefsL1 /stage ${MODULE} 1 redo alpha`);
  assert.match(redo.text, /redo is only for stage 3 or 4/u);
  const bare = await drive(`@@agentDefsL1 /stage ${MODULE} 4 redo`);
  assert.match(bare.text, /redo needs the unit list/u);
});

test('d1_489 s0: old stage 3 use cases stay until /stage 3 reopen, then stage 4 can run', async () => {
  const host = installStudio();
  const domain = 'domain-bytes';
  const port = 'port-bytes';
  const usecase = 'usecase-bytes';
  const extra = 'user-bytes';
  const domainPath = 'layer_3_domain/note.txt';
  const portPath = 'layer_2_application/ports/p.txt';
  const usecasePath = 'layer_2_application/usecases/book.defs.ts';
  const doc: StagesDocument = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: domainPath, sha256: await sha256Hex(domain) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: portPath, sha256: await sha256Hex(port) }], finishedAt: 't', complete: true },
      { n: 3, files: [{ path: usecasePath, sha256: await sha256Hex(usecase) }], finishedAt: 't', complete: true },
    ],
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' }, domain);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' }, port);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'book', extension: '.defs.ts' }, usecase);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'mine', extension: '.txt' }, extra);

  const blocked4 = await drive(`@@agentDefsL1 ${MODULE} /stage 4`);
  assert.equal(blocked4.status, 'failed');
  assert.match(blocked4.text, /holds use cases \(the old order\)/u);
  const blocked3 = await drive(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.equal(blocked3.status, 'failed');
  assert.match(blocked3.text, /holds use cases \(the old order\)/u);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' })].content, domain);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' })].content, port);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'book', extension: '.defs.ts' })].content, usecase);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'mine', extension: '.txt' })].content, extra);

  const restore3 = bindStageRunner(3, async () => ({ files: [{ path: 'layer_1_external/http_controllers/x.defs.ts', content: 'endpoint' }] }));
  try {
    const opened = await drive(`@@agentDefsL1 ${MODULE} /stage 3 reopen`);
    assert.equal(opened.status, 'completed');
    assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'book', extension: '.defs.ts' })].status, 'deleted');
    assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' })].content, domain);
    assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' })].content, port);
    assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'mine', extension: '.txt' })].content, extra);
    const after = stagesDoc(host.files);
    assert.deepEqual(after.stages.map(stage => stage.n), [1, 2, 3]);
    assert.equal(after.stages[0].files[0].sha256, await sha256Hex(domain));
    assert.equal(after.stages[1].files[0].sha256, await sha256Hex(port));
    assert.equal(after.stages[2].files[0].path, 'layer_1_external/http_controllers/x.defs.ts');
  } finally {
    restore3();
  }

  const restore4 = bindStageRunner(4, async () => ({ files: [{ path: 'layer_2_application/usecases/next.defs.ts', content: 'case' }] }));
  try {
    const ran = await drive(`@@agentDefsL1 ${MODULE} /stage 4`);
    assert.equal(ran.status, 'completed');
    assert.equal(stagesDoc(host.files).stages.map(stage => stage.n).includes(4), true);
  } finally {
    restore4();
  }

  const fresh = installStudio();
  const only12: StagesDocument = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: domainPath, sha256: await sha256Hex(domain) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: portPath, sha256: await sha256Hex(port) }], finishedAt: 't', complete: true },
    ],
  };
  seed(fresh.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(only12)}\n`);
  seed(fresh.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' }, domain);
  seed(fresh.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' }, port);
  const missing = await drive(`@@agentDefsL1 ${MODULE} /stage 4`);
  assert.equal(missing.status, 'failed');
  assert.match(missing.text, /stage 3 is not recorded/u);
});

test('d1_491 s5d: /stage 4 accepts a prose endpoint and opens stage4-list; reopen drops stage4.json; redo without a list is refused', async () => {
  const host = installStudio();
  const domain = 'domain-bytes';
  const port = 'port-bytes';
  const controller = 'controller-bytes';
  const prose = [
    '/// <mls fileReference="_102099_/l1/library/layer_1_external/http_controllers/desk.defs.ts" enhancement="_blank"/>',
    'export const definition = {',
    '  "artifactType": "l1Endpoint",',
    '  "page": "desk",',
    '  "routes": [{ "route": "desk.restock", "needs": ["count the books"], "function": "restock", "contract": {} }]',
    '} as const;',
    '',
  ].join('\n');
  const doc: StagesDocument = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: 'layer_3_domain/note.txt', sha256: await sha256Hex(domain) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: 'layer_2_application/ports/p.txt', sha256: await sha256Hex(port) }], finishedAt: 't', complete: true },
      { n: 3, files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', sha256: await sha256Hex(prose) }], finishedAt: 't', complete: true },
      { n: 4, files: [{ path: 'layer_2_application/usecases/old.defs.ts', sha256: await sha256Hex(controller) }], finishedAt: 't', complete: true },
    ],
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, '{"stage":"old"}\n');
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' }, domain);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' }, port);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, prose);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'old', extension: '.defs.ts' }, controller);

  const redo = await drive(`@@agentDefsL1 ${MODULE} /stage 4 redo restock`);
  assert.equal(redo.status, 'failed');
  assert.match(redo.text, /stage 4 has no accepted list/u);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })].status, 'changed');

  const opened = await drive(`@@agentDefsL1 ${MODULE} /stage 4`);
  assert.equal(opened.status, 'completed');
  assert.equal(opened.planId, 'stage4-list');
  const stage4 = stagesDoc(host.files).stages.find(item => item.n === 4);
  assert.ok(stage4);
  assert.equal(stage4.complete, false);
  assert.equal(stage4.stale, undefined);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'old', extension: '.defs.ts' })].status, 'deleted');
  const report = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })].content) as { stage?: string };
  assert.equal(report.stage, 'cases');
});

test('d1_491 s7b: /stage 4 redo of a listed name opens stage4-body and leaves the stage incomplete', async () => {
  const host = installStudio();
  const domain = 'domain-bytes';
  const port = 'port-bytes';
  const prose = [
    '/// <mls fileReference="_102099_/l1/library/layer_1_external/http_controllers/desk.defs.ts" enhancement="_blank"/>',
    'export const definition = {',
    '  "artifactType": "l1Endpoint",',
    '  "page": "desk",',
    '  "routes": [{ "route": "desk.restock", "needs": ["count the books"], "function": "restock", "contract": {} }]',
    '} as const;',
    '',
  ].join('\n');
  const usecase = 'export const definition = { "name": "restock" } as const;\n';
  const doc: StagesDocument = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: 'layer_3_domain/note.txt', sha256: await sha256Hex(domain) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: 'layer_2_application/ports/p.txt', sha256: await sha256Hex(port) }], finishedAt: 't', complete: true },
      { n: 3, files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', sha256: await sha256Hex(prose) }], finishedAt: 't', complete: true },
      { n: 4, files: [{ path: 'layer_2_application/usecases/restock.defs.ts', sha256: await sha256Hex(usecase) }], finishedAt: 't', unitsDone: ['list', 'restock'], complete: true },
    ],
  };
  const cases = {
    generatedBy: 'agentDefsL1',
    stage: 'cases',
    module: MODULE,
    units: [
      { name: 'list', model: 'x', cost: 0.1, calls: 1, ms: 1, gate: 'accepted', errors: [], attempts: [] },
      { name: 'restock', model: 'x', cost: 0.4, calls: 2, ms: 1, gate: 'accepted', errors: [], attempts: [] },
    ],
    list: { create: [{ name: 'restock', description: 'The clerk restocks.' }], candidates: [{ route: 'desk.restock', usecases: ['restock'] }] },
    notGenerated: [],
    cost: 0.5,
    calls: 3,
    notes: [],
    task: 't',
    taskCalls: 3,
    queue: [],
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(cases)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' }, domain);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' }, port);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, prose);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'restock', extension: '.defs.ts' }, usecase);

  const ran = await drive(`@@agentDefsL1 ${MODULE} /stage 4 redo restock`);
  assert.equal(ran.status, 'completed');
  assert.equal(ran.planId, 'stage4-body');
  const stage4 = stagesDoc(host.files).stages.find(item => item.n === 4);
  assert.equal(stage4?.complete, false);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'restock', extension: '.defs.ts' })].status, 'changed');
  const saved = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })].content) as {
    list: { create: Array<{ name: string }> };
    units: Array<{ name: string; cost: number; calls: number }>;
  };
  assert.deepEqual(saved.list.create.map(item => item.name), ['restock']);
  assert.equal(saved.units.find(unit => unit.name === 'restock')?.cost, 0.4);
  assert.equal(saved.units.find(unit => unit.name === 'restock')?.calls, 0);
});

test('d1_496 s5: a redo is accepted with stages after it (they go stale) and on a stale stage (its other units stay)', async () => {
  const host = installStudio();
  const domain = 'domain-bytes';
  const port = 'port-bytes';
  const prose = [
    '/// <mls fileReference="_102099_/l1/library/layer_1_external/http_controllers/desk.defs.ts" enhancement="_blank"/>',
    'export const definition = {',
    '  "artifactType": "l1Endpoint",',
    '  "page": "desk",',
    '  "routes": [{ "route": "desk.restock", "needs": ["count the books"], "function": "restock", "contract": {} }]',
    '} as const;',
    '',
  ].join('\n');
  const usecase = 'export const definition = { "name": "restock" } as const;\n';
  const doc: StagesDocument = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: 'layer_3_domain/note.txt', sha256: await sha256Hex(domain) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: 'layer_2_application/ports/p.txt', sha256: await sha256Hex(port) }], finishedAt: 't', complete: true },
      { n: 3, files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', sha256: await sha256Hex(prose) }], finishedAt: 't', complete: true },
      { n: 4, files: [{ path: 'layer_2_application/usecases/restock.defs.ts', sha256: await sha256Hex(usecase) }], finishedAt: 't', unitsDone: ['list', 'restock'], complete: false, stale: true },
    ],
  };
  const cases = {
    generatedBy: 'agentDefsL1',
    stage: 'cases',
    module: MODULE,
    units: [
      { name: 'list', model: 'x', cost: 0.1, calls: 1, ms: 1, gate: 'accepted', errors: [], attempts: [] },
      { name: 'restock', model: 'x', cost: 0.4, calls: 2, ms: 1, gate: 'accepted', errors: [], attempts: [] },
    ],
    list: { create: [{ name: 'restock', description: 'The clerk restocks.' }], candidates: [{ route: 'desk.restock', usecases: ['restock'] }] },
    notGenerated: [],
    cost: 0.5,
    calls: 3,
    notes: [],
    task: 't',
    taskCalls: 3,
    queue: [],
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(cases)}\n`);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' }, domain);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' }, port);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, prose);
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'restock', extension: '.defs.ts' }, usecase);

  const ran = await drive(`@@agentDefsL1 ${MODULE} /stage 4 redo restock`);
  assert.equal(ran.status, 'completed');
  assert.equal(ran.planId, 'stage4-body');
  const stage4 = stagesDoc(host.files).stages.find(item => item.n === 4);
  assert.equal(stage4?.complete, false);
  assert.equal(stage4?.stale, undefined);
  const saved = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })].content) as {
    list: { create: Array<{ name: string }> };
    units: Array<{ name: string; cost: number; calls: number }>;
  };
  assert.deepEqual(saved.list.create.map(item => item.name), ['restock']);
  assert.equal((saved.units.find(unit => unit.name === 'list') as { gate?: string } | undefined)?.gate, 'accepted');

  // Stages after the redone one keep their files and their record and go stale.
  const recorded: StageRecord[] = [
    { n: 3, files: [], finishedAt: 't', unitsDone: ['a', 'b'], complete: true },
    { n: 4, files: [{ path: 'x', sha256: 'y' }], finishedAt: 't', unitsDone: ['list'], complete: true },
    { n: 5, files: [], finishedAt: 't', complete: true },
  ];
  staleLaterStages(recorded, 3);
  assert.deepEqual(recorded.map(item => [item.n, item.complete, item.stale]), [[3, true, undefined], [4, false, true], [5, false, true]]);
  assert.deepEqual(recorded[1]?.unitsDone, ['list']);
  assert.equal(recorded[1]?.files.length, 1);
});

test('d1_512 g1b: stage notes go on the trace and on the stage record, and the stage still completes', async () => {
  const host = installStudio();
  const note = 'Table Ticket: new required column plate has no default; the publish stops until the L4 gives a default or the module is reset.';
  const doc: StagesDocument = {
    module: MODULE,
    stages: [1, 2, 3, 4].map(n => ({ n, files: [], finishedAt: 't', complete: true })),
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  const restore = bindStageRunner(5, async (_request: StageRunRequest) => ({
    files: [{ path: 'layer_1_external/persistence/TicketTable.defs.ts', content: 'table' }],
    notes: [note],
    outside: [`l4/${MODULE}/improve.defs.ts`],
  }));
  try {
    const ran = await drive(`@@agentDefsL1 ${MODULE} /stage 5`);
    assert.equal(ran.status, 'completed');
    assert.match(ran.text, new RegExp(`Stage 5 written for ${MODULE}: 1 file\\(s\\)\\.\\n${note.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`));
    const stage = stagesDoc(host.files).stages.find(item => item.n === 5);
    assert.deepEqual(stage?.notes, [note]);
    assert.deepEqual(stage?.outside, [`l4/${MODULE}/improve.defs.ts`]);
    assert.equal(stage?.files[0]?.path, 'layer_1_external/persistence/TicketTable.defs.ts');
  } finally {
    restore();
  }
});

const AGENT_FOLDER = `${MODULE}/pipeline/agentDefsL1`;
const STAGE_PATHS = [
  'layer_3_domain/one.txt',
  'layer_2_application/ports/two.txt',
  'layer_1_external/three.txt',
  'layer_2_application/cases/four.txt',
  'layer_1_external/persistence/five.txt',
  'layer_1_external/assembly.defs.ts',
];

interface FinishHost {
  files: Record<string, StoredFile>;
  /** Folders on the fake disk, relative to level 1. An emptied folder stays until `removeDir` takes it. */
  folders: Set<string>;
  deleted: string[];
  restore: () => void;
}

function pipelineSeed(files: Record<string, StoredFile>, folder: string, shortName: string, content: string): void {
  seed(files, { project: PROJECT, level: 1, folder, shortName, extension: '.json' }, content);
}

/**
 * Six stub stages and a `removeDir` with the desktop host's contract: it keeps a folder that holds a file and
 * returns those files; otherwise the folder and its empty children leave.
 */
function installFinishHost(options: { notGenerated?: boolean; failOnce?: number; modelStepOn?: number } = {}): FinishHost {
  const { files } = installStudio();
  const folders = new Set<string>();
  const deleted: string[] = [];
  const track = (folder: string): void => {
    const parts = folder.split('/');
    for (let i = 1; i <= parts.length; i += 1) folders.add(parts.slice(0, i).join('/'));
  };
  const under = (folder: string, root: string): boolean => folder === root || folder.startsWith(`${root}/`);
  const localStor = (globalThis as unknown as { mls: { stor: { localStor: Record<string, unknown> } } }).mls.stor.localStor;
  localStor.deleteFile = async (file: StoredFile) => {
    track(file.folder);
    deleted.push(`${file.shortName}${file.extension}`);
    file.status = 'deleted';
  };
  localStor.removeDir = (project: number, level: number, folder: string): string[] => {
    assert.equal(project, PROJECT);
    assert.equal(level, 1);
    const held = live(files).filter(file => file.level === level && under(file.folder, folder));
    if (held.length) return held.map(file => `l1/${file.folder}/${file.shortName}${file.extension}`);
    for (const item of [...folders]) if (under(item, folder)) folders.delete(item);
    return [];
  };
  let failed = false;
  const restores = STAGE_PATHS.map((path, index) => bindStageRunner(index + 1, async () => {
    const stage = index + 1;
    if (stage === options.failOnce && !failed) {
      failed = true;
      throw new Error(`stage ${stage} broke`);
    }
    if (stage === 4) {
      const notGenerated = options.notGenerated ? [{ name: 'lend', reason: 'no body' }] : [];
      pipelineSeed(files, AGENT_FOLDER, 'stage4', JSON.stringify({ notGenerated }));
      pipelineSeed(files, `${AGENT_FOLDER}/stage3`, 'route', '{}');
      track(`${AGENT_FOLDER}/stage3`);
    }
    return {
      files: [{ path, content: `stage ${stage}` }],
      notes: [`note of stage ${stage}`],
      ...(stage === options.modelStepOn ? { modelStep: { type: 'agent', stepId: 0, nextSteps: [] } as unknown as mls.msg.AIAgentStep } : {}),
    };
  }));
  return { files, folders, deleted, restore: () => restores.forEach(restore => restore()) };
}

async function stagesUpTo(last: number): Promise<void> {
  assert.equal((await drive(`@@agentDefsL1 ${MODULE} /rebuild`)).status, 'completed');
  for (let stage = 2; stage <= last; stage += 1) {
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage ${stage}`)).status, 'completed');
  }
}

function agentFiles(host: FinishHost): string[] {
  return live(host.files).filter(file => file.folder === AGENT_FOLDER || file.folder.startsWith(`${AGENT_FOLDER}/`)).map(file => file.shortName).sort();
}

test('d1_551 s2: a finished module loses the agent folder and keeps the notebook', async () => {
  const host = installFinishHost();
  try {
    await stagesUpTo(5);
    // Seeded after `/rebuild`, which takes the whole module tree.
    pipelineSeed(host.files, `${MODULE}/pipeline`, 'improveNotes', 'notebook');
    assert.ok(agentFiles(host).includes('stages'));
    const run = await drive(`@@agentDefsL1 ${MODULE} /stage 6`);
    assert.equal(run.status, 'completed');
    assert.deepEqual(agentFiles(host), []);
    assert.equal(host.folders.has(AGENT_FOLDER), false);
    assert.equal(host.folders.has(`${AGENT_FOLDER}/stage3`), false);
    assert.equal(host.folders.has(`${MODULE}/pipeline`), true);
    assert.equal(host.deleted.at(-1), 'stages.json');
    assert.equal(live(host.files).find(file => file.shortName === 'improveNotes')?.content, 'notebook');
    for (let stage = 1; stage <= 6; stage += 1) {
      assert.match(run.text, new RegExp(`Stage ${stage}: 1 file\\(s\\)\\.\\nnote of stage ${stage}`, 'u'));
    }
    assert.match(run.text, /pipeline\/agentDefsL1\/stages\.json/u);
    assert.match(run.text, /Folder pipeline\/ kept, it holds: l1\/library\/pipeline\/improveNotes\.json\./u);
  } finally {
    host.restore();
  }
});

test('d1_551 s2: without a notebook the empty pipeline folder leaves too', async () => {
  const host = installFinishHost();
  try {
    await stagesUpTo(6);
    assert.equal(host.folders.has(`${MODULE}/pipeline`), false);
    assert.equal(host.folders.has(AGENT_FOLDER), false);
  } finally {
    host.restore();
  }
});

test('d1_566 s1: a use case not generated does not keep the agent folder, and the message names it', async () => {
  const host = installFinishHost({ notGenerated: true });
  try {
    await stagesUpTo(5);
    const run = await drive(`@@agentDefsL1 ${MODULE} /stage 6`);
    assert.equal(run.status, 'completed');
    assert.deepEqual(agentFiles(host), []);
    assert.match(run.text, /\nNot generated: lend \(no body\)\./u);
  } finally {
    host.restore();
  }
});

test('d1_551 s2: a stale stage keeps the agent folder', async () => {
  const host = installFinishHost();
  try {
    await stagesUpTo(5);
    const doc = stagesDoc(host.files);
    doc.stages[2].stale = true;
    pipelineSeed(host.files, AGENT_FOLDER, 'stages', JSON.stringify(doc));
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 6`)).status, 'completed');
    assert.deepEqual(agentFiles(host), ['route', 'stage4', 'stages']);
  } finally {
    host.restore();
  }
});

test('d1_551 s2: a command that leaves a model step keeps the agent folder', async () => {
  const host = installFinishHost({ modelStepOn: 6 });
  try {
    await stagesUpTo(6);
    assert.deepEqual(agentFiles(host), ['route', 'stage4', 'stages']);
  } finally {
    host.restore();
  }
});

test('d1_551 s2: a failure at stage 5 deletes nothing, resumes and cleans at the end', async () => {
  const host = installFinishHost({ failOnce: 5 });
  try {
    await stagesUpTo(4);
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 5`)).status, 'failed');
    assert.deepEqual(agentFiles(host), ['route', 'stage4', 'stages']);
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 5`)).status, 'completed');
    assert.equal((await drive(`@@agentDefsL1 ${MODULE} /stage 6`)).status, 'completed');
    assert.deepEqual(agentFiles(host), []);
  } finally {
    host.restore();
  }
});

test('d1_551 s2: stage 6 again after the end writes nothing', async () => {
  const host = installFinishHost();
  try {
    await stagesUpTo(6);
    const snapshot = () => Object.entries(host.files).map(([key, file]) => `${key} ${file.status} ${file.content}`);
    const before = snapshot();
    const again = await drive(`@@agentDefsL1 ${MODULE} /stage 6`);
    assert.equal(again.status, 'completed');
    assert.match(again.text, /nothing to do: the defs of library are finished; \/rebuild starts over/u);
    assert.deepEqual(snapshot(), before);
  } finally {
    host.restore();
  }
});

test('d1_551 s2: without stages.json and without the assembly def the error stays', async () => {
  installStudio();
  const run = await drive(`@@agentDefsL1 ${MODULE} /stage 6`);
  assert.equal(run.status, 'failed');
  assert.match(run.text, /stages\.json is missing for library\. Run \/rebuild first\./u);
});

/** A module of one entity and one page of two routes: every stage runs with its own writer. */
function seedModule(files: Record<string, StoredFile>): void {
  const contract = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/bins.defs.ts" enhancement="_blank"/>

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
  const l4Def = (folder: string, shortName: string, value: unknown): void => seed(files, { project: PROJECT, level: 4, folder, shortName, extension: '.defs.ts' }, `export const definition = ${JSON.stringify(value)} as const;\n`);
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'bins', extension: '.defs.ts' }, contract);
  l4Def(`${MODULE}/ontology`, 'Bin', {
    entityId: 'Bin', title: 'Bin', description: 'A bin', kind: 'record', class: 'Bin', roleTag: `${MODULE}.Bin`, rules: ['codeUnique'],
    record: { fields: { id: { type: 'uuid', derived: true }, code: { type: 'string' } } }, capabilities: {},
  });
  l4Def(MODULE, 'rules', { rules: { codeUnique: 'The code is unique.' } });
  const grant = (grantId: string): unknown => ({ grantId, actorRef: 'clerk', title: grantId, description: grantId, entityRefs: ['Bin'], dataScope: { mode: 'organization', description: 'All' }, disclosure: { mode: 'fullRecord', description: 'All' } });
  l4Def(MODULE, 'access', { actors: [{ actorId: 'clerk', title: 'Clerk', description: 'A clerk', personEntity: '' }], grants: [grant('see'), grant('keep')] });
  l4Def(MODULE, 'integration', { outbound: [] });
  for (const [folder, shortName] of [['endpoints', 'promptStageEndpoint'], ['usecases', 'promptStageBusinessCases'], ['usecases', 'promptStageUsecaseBody']]) {
    seed(files, { project: 102021, level: 2, folder: `agentDefsL1/steps/stages/${folder}`, shortName, extension: '.md' }, readFileSync(fileURLToPath(new URL(`./${folder}/${shortName}.md`, import.meta.url)), 'utf8'));
  }
}

const LIST_BINS = `${MODULE}.bins.listBins`;
const SAVE_BIN = `${MODULE}.bins.saveBin`;
const NEEDS = { needs: ['From input.code, I need the code of the matching record.'] };
const CASES = {
  create: [{ name: 'findStock', description: 'The clerk lists the bins.' }, { name: 'keepStock', description: 'The clerk saves a bin.' }],
  candidates: [{ route: LIST_BINS, usecases: ['findStock'] }, { route: SAVE_BIN, usecases: ['keepStock'] }],
};

/** The recorded answer of one unit: `list`, a route id or a use case name. */
function recorded(unit: string): unknown {
  if (unit === 'list') return CASES;
  if (unit.includes('.')) return NEEDS;
  return { input: [{ name: 'code', type: 'string', required: true }], output: `export interface ${unit}Output {\n  ok: boolean;\n}`, reads: [], writes: [], rules: [], access: [{ actor: 'clerk', how: 'The clerk comes from the context.' }], gaps: [], errors: [], notes: [] };
}

interface HostRun {
  /** Units sent to the model, in order. */
  asked: string[];
  /** Every prompt the model got. */
  sent: string[];
  statuses: Array<{ planId: string; status: string; trace: string }>;
  planted: mls.msg.AIAgentStep[];
  last: { planId: string; status: string; trace: string };
}

/**
 * The task of one command, through the agent hooks: each planted step in order, a fan-out one unit at a time, until a
 * step fails, nothing is left, or `fallsAt` says the task died before that step ran.
 */
async function runTask(command: string, answer: (unit: string) => unknown = recorded, fallsAt: (planId: string) => boolean = () => false): Promise<HostRun> {
  const agent = createAgent();
  const ctx = context(command);
  const root = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const run: HostRun = { asked: [], sent: [], statuses: [], planted: [], last: { planId: '', status: '', trace: '' } };
  const queue = (await agent.beforePromptImplicit!(meta(), ctx, command)).filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  while (queue.length) {
    const intent = queue.shift() as mls.msg.AgentIntentAddStep & { executionMode?: { args: string[] } };
    const planId = intent.step.planning?.planId ?? '';
    if (fallsAt(planId)) break;
    const fan = intent.executionMode?.args;
    for (const arg of fan ?? [undefined]) {
      const step = { ...intent.step, ...(arg === undefined ? {} : { prompt: arg }) } as mls.msg.AIAgentStep;
      const parent = arg === undefined ? root : intent.step as mls.msg.AIAgentStep;
      let out = await agent.beforePromptStep!(meta(), ctx, parent, step, 1, arg);
      if (out[0]?.type === 'prompt_ready') {
        const ready = out[0] as mls.msg.AgentIntentPromptReady & { systemPrompt: string; humanPrompt: string; tools: Array<{ function: { name: string } }> };
        const unit = arg ?? (JSON.parse(String(step.prompt)) as { unit: string }).unit;
        run.asked.push(unit);
        run.sent.push(`${ready.systemPrompt}\n${ready.humanPrompt}`);
        step.interaction = { model: 'test', cost: 0.01, payload: [{ type: 'function', function: { name: ready.tools[0].function.name, arguments: answer(unit) } }] } as mls.msg.AIAgentStep['interaction'];
        out = await agent.afterPromptStep!(meta(), ctx, parent, step, 2);
      }
      const done = out.findIndex(item => item.type === 'update-status');
      out.forEach((item, index) => {
        if (item.type !== 'add-step') return;
        assert.ok(index < done, `${planId}: the next step goes in before this one completes`);
        run.planted.push(item.step as mls.msg.AIAgentStep);
        queue.push(item);
      });
      const status = out[done] as mls.msg.AgentIntentUpdateStatus;
      run.last = { planId, status: status.status, trace: status.traceMsg ?? '' };
      run.statuses.push(run.last);
    }
    if (run.last.status === 'failed') {
      assert.deepEqual(queue.map(item => item.step.planning?.planId), [], 'a step that fails plants nothing');
    }
  }
  return run;
}

/** Every file of the module under l1, with its content. */
function moduleTree(files: Record<string, StoredFile>): Record<string, string> {
  return Object.fromEntries(live(files).filter(file => file.level === 1).map(file => [`${file.folder}/${file.shortName}${file.extension}`, file.content]).sort());
}

/** The tree of a `/rebuild` with no fall. */
async function referenceTree(): Promise<Record<string, string>> {
  const host = installStudio();
  seedModule(host.files);
  await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
  return moduleTree(host.files);
}

const EVERY_UNIT = [LIST_BINS, SAVE_BIN, 'list', 'findStock', 'keepStock'];

test('d1_566 s3: /rebuild runs the six stages and the cleanup in one task', async () => {
  const host = installStudio();
  seedModule(host.files);
  const records: string[] = [];
  const local = (globalThis as unknown as { mls: { stor: { localStor: { setContent: (file: StoredFile, value: { content?: string | null }) => Promise<boolean> } } } }).mls.stor.localStor;
  const real = local.setContent;
  local.setContent = async (file, value) => {
    if (file.shortName === 'stages' && value.content) records.push(value.content);
    return real(file, value);
  };
  const run = await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
  assert.deepEqual(run.statuses.filter(item => item.status !== 'completed'), []);
  assert.deepEqual(run.asked, EVERY_UNIT);
  assert.match(run.last.trace, new RegExp(`The defs of ${MODULE} are finished\\. Removed: `, 'u'));
  assert.match(run.last.trace, /Stage 6: 1 file\(s\)\./u);
  const tree = Object.keys(moduleTree(host.files));
  assert.deepEqual(tree.filter(path => path.includes('/pipeline/agentDefsL1/')), []);
  assert.ok(tree.includes(`${MODULE}/layer_1_external/assembly.defs.ts`));
  assert.ok(tree.includes(`${MODULE}/layer_2_application/usecases/keepStock.defs.ts`));
  // The mark rides in the steps, not in the record or in what the model reads.
  assert.deepEqual(run.planted.filter(step => (JSON.parse(String(step.prompt)) as { direct?: boolean }).direct !== true), []);
  assert.ok(records.length > 0);
  assert.equal(records.some(text => text.includes('direct')), false);
  assert.equal(run.sent.some(text => /"direct"/u.test(text)), false);
  const again = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.equal(again.last.trace, `nothing to do: the defs of ${MODULE} are finished; /rebuild starts over`);
  assert.deepEqual([again.asked, again.planted], [[], []]);
});

test('d1_566 s3: /stage <m> continues from each of the six stages', async () => {
  const reference = await referenceTree();
  for (const stage of [1, 2, 3, 4, 5, 6]) {
    const host = installStudio();
    seedModule(host.files);
    const restore = bindStageRunner(stage, async () => { throw new Error('fell'); });
    const first = await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
    restore();
    assert.equal(first.last.status, 'failed', `stage ${stage}`);
    assert.equal(first.last.trace, `fell\nRun @@agentDefsL1 ${MODULE} /stage to continue.`, `stage ${stage}`);
    const second = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
    assert.deepEqual(second.statuses.filter(item => item.status !== 'completed'), [], `stage ${stage}`);
    assert.deepEqual([...first.asked, ...second.asked], EVERY_UNIT, `stage ${stage}`);
    assert.deepEqual(moduleTree(host.files), reference, `stage ${stage}`);
  }
});

test('d1_566 s3: /stage <m> takes up a stage 4 cut between two bodies, and a cleanup cut in the middle', async () => {
  const reference = await referenceTree();
  const cut = installStudio();
  seedModule(cut.files);
  let bodies = 0;
  const first = await runTask(`@@agentDefsL1 ${MODULE} /rebuild`, recorded, planId => planId === 'stage4-body' && ++bodies === 2);
  const second = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.deepEqual([...first.asked, ...second.asked], EVERY_UNIT);
  assert.deepEqual(moduleTree(cut.files), reference);

  const host = installStudio();
  seedModule(host.files);
  const local = (globalThis as unknown as { mls: { stor: { localStor: { deleteFile: (file: StoredFile) => Promise<void> } } } }).mls.stor.localStor;
  const real = local.deleteFile;
  let cleared = 0;
  local.deleteFile = async file => {
    if (file.folder === `${MODULE}/pipeline/agentDefsL1` && ++cleared === 2) throw new Error('fell');
    return real(file);
  };
  const fallen = await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
  local.deleteFile = real;
  assert.equal(fallen.last.status, 'failed');
  assert.match(fallen.last.trace, /fell\nRun @@agentDefsL1 library \/stage to continue\./u);
  const cleaned = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.equal(cleaned.last.status, 'completed');
  assert.deepEqual([cleaned.asked, cleaned.planted], [[], []]);
  assert.deepEqual(moduleTree(host.files), reference);
});

test('d1_566 s3: a route or a list refused twice stops the run, with the reason and the command', async () => {
  const routes = installStudio();
  seedModule(routes.files);
  const route = await runTask(`@@agentDefsL1 ${MODULE} /rebuild`, unit => unit === SAVE_BIN ? { needs: [] } : recorded(unit));
  assert.equal(route.last.planId, 'stage3-join-2');
  assert.equal(route.last.status, 'failed');
  assert.match(route.last.trace, new RegExp(`Stage 3 of ${MODULE} is not complete\\.\\n- ${SAVE_BIN}: needs: at least one sentence.*\\nRun @@agentDefsL1 ${MODULE} /stage to continue\\.$`, 'u'));
  assert.equal(route.last.trace.includes(`- ${LIST_BINS}`), false);
  assert.equal(route.asked.includes('list'), false);

  const lists = installStudio();
  seedModule(lists.files);
  const list = await runTask(`@@agentDefsL1 ${MODULE} /rebuild`, unit => unit === 'list' ? { create: [{ name: 'Desk', description: 'no' }], candidates: [] } : recorded(unit));
  assert.equal(list.last.status, 'failed');
  assert.match(list.last.trace, new RegExp(`Stage 4 of ${MODULE} is not complete\\.\\n- list: .*camelCase.*\\nRun @@agentDefsL1 ${MODULE} /stage to continue\\.$`, 'u'));
});

test('d1_566 s3: a route that failed twice before a fall stops the continuation, and the command after it asks it again', async () => {
  const host = installStudio();
  seedModule(host.files);
  // The task dies before the join of the second wave reads the second refusal.
  await runTask(`@@agentDefsL1 ${MODULE} /rebuild`, unit => unit === SAVE_BIN ? { needs: [] } : recorded(unit), planId => planId === 'stage3-join-2');
  const stopped = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.deepEqual([stopped.asked, stopped.planted], [[], []]);
  assert.equal(stopped.last.status, 'failed');
  assert.match(stopped.last.trace, new RegExp(`- ${SAVE_BIN}: needs: at least one sentence.*\\nRun @@agentDefsL1 ${MODULE} /stage to continue\\.$`, 'u'));
  const again = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.deepEqual(again.asked, [SAVE_BIN, 'list', 'findStock', 'keepStock']);
  assert.deepEqual(again.statuses.filter(item => item.status !== 'completed'), []);
  assert.match(again.last.trace, /are finished/u);
});

test('d1_566 s3: /stage <m> <n> and newRelease plant no next stage', async () => {
  const host = installStudio();
  seedModule(host.files);
  const restore = bindStageRunner(3, async () => { throw new Error('fell'); });
  await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
  restore();
  const three = await runTask(`@@agentDefsL1 ${MODULE} /stage 3`);
  assert.deepEqual(three.planted.map(step => step.planning?.planId), ['stage3-endpoint', 'stage3-join']);
  assert.equal(three.last.trace, `Stage 3 of ${MODULE} is settled.`);
  const four = await runTask(`@@agentDefsL1 ${MODULE} /stage 4`);
  assert.deepEqual(four.planted.map(step => step.planning?.planId), ['stage4-list', 'stage4-body', 'stage4-body']);
  assert.deepEqual([...three.planted, ...four.planted].filter(step => String(step.prompt).includes('direct')), []);
  const reopened = await runTask(`@@agentDefsL1 ${MODULE} /stage 2 reopen`);
  assert.deepEqual(reopened.planted, []);

  // A New Release on a record that stops at stage 4.
  const restoreFive = bindStageRunner(5, async () => { throw new Error('fell'); });
  await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
  restoreFive();
  seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, JSON.stringify({ schemaVersion: L4_DIFF_SCHEMA, items: [] }));
  const release = await runTask(`@@agentDefsL1 ${MODULE} /stage newRelease`);
  assert.equal(release.last.status, 'completed', release.last.trace);
  assert.deepEqual(release.planted.filter(step => step.planning?.planId === 'stage' || String(step.prompt).includes('direct')), []);
});

/** A New Release round on a record that stops before `stopped`, with an empty L4 diff. */
async function releaseRound(files: Record<string, StoredFile>, stopped: number): Promise<HostRun> {
  seedModule(files);
  const restore = bindStageRunner(stopped, async () => { throw new Error('fell'); });
  await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
  restore();
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, JSON.stringify({ schemaVersion: L4_DIFF_SCHEMA, items: [] }));
  return runTask(`@@agentDefsL1 ${MODULE} /stage newRelease`);
}

test('d1_566: /stage <m> with a New Release on repeat writes nothing and asks for /stage <m> newRelease', async () => {
  const host = installStudio();
  // The round had no accepted list: it opens it and asks to be run again.
  const release = await releaseRound(host.files, 4);
  assert.match(release.statuses.find(item => item.planId === 'stage')!.trace, /newRelease: repeat$/u);
  const before = JSON.stringify(host.files);
  const run = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.equal(run.last.status, 'failed');
  assert.equal(run.last.trace, `The New Release of ${MODULE} is not done. Run /stage ${MODULE} newRelease.`);
  assert.deepEqual([run.asked, run.planted], [[], []]);
  assert.equal(JSON.stringify(host.files), before);
});

test('d1_566: /stage <m> with a New Release done continues with stages 5 and 6', async () => {
  const host = installStudio();
  const release = await releaseRound(host.files, 5);
  assert.match(release.last.trace, /newRelease: done$/u);
  const run = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.deepEqual(run.statuses.filter(item => item.status !== 'completed'), []);
  assert.deepEqual(run.asked, []);
  assert.match(run.statuses[0].trace, /^Stage 5 written for /u);
  assert.match(run.last.trace, /are finished\. Removed: [\s\S]*Stage 6: 1 file\(s\)\./u);
});

test('d1_566 s3: an error that names its own command does not also ask to continue', async () => {
  const host = installStudio();
  seedModule(host.files);
  const restore = bindStageRunner(5, async () => { throw new Error('fell'); });
  await runTask(`@@agentDefsL1 ${MODULE} /rebuild`);
  restore();
  const writeStage4 = (change: (doc: StagesDocument) => void): void => {
    const doc = stagesDoc(host.files);
    change(doc);
    seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, JSON.stringify(doc));
  };

  writeStage4(doc => staleLaterStages(doc.stages, 3));
  const stale = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.equal(stale.last.status, 'failed');
  assert.equal(stale.last.trace, `stage 4 of ${MODULE} has an accepted list and no pending use case but is not closed. Run /stage ${MODULE} 4 redo <u1,u2> to redo only the named use cases, or /stage ${MODULE} 4 reopen to redo and pay for all of them.`);

  writeStage4(doc => { delete doc.stages.find(item => item.n === 4)!.stale; });
  host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'findStock', extension: '.defs.ts' })].status = 'deleted';
  const closing = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.equal(closing.last.status, 'failed');
  assert.equal(closing.last.trace, `Stage 4 of ${MODULE} was not closed:\nusecase findStock has no file\nRun /stage ${MODULE} 4 reopen.`);
  assert.deepEqual([stale.asked, stale.planted, closing.asked, closing.planted], [[], [], [], []]);
});

test('d1_566 s3: /stage <m> with no record and no finished defs asks for /rebuild', async () => {
  const host = installStudio();
  seedModule(host.files);
  const run = await runTask(`@@agentDefsL1 ${MODULE} /stage`);
  assert.equal(run.last.status, 'failed');
  assert.equal(run.last.trace, `stages.json is missing for ${MODULE}. Run /rebuild first.`);
});
