/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/newRelease.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { improveNotesInfo } from '/_102035_/l2/solution/improve/notes.js';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { runNewReleaseStages, type NewReleaseHooks } from '/_102021_/l2/agentDefsL1/steps/stages/newRelease.js';
import { bindStageRunner, sha256Hex, type StageRunRequest, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';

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
  return { text: `${text}\n${status?.traceMsg || ''}`, status: status?.status, planId: planted?.step.planning?.planId };
}

function usecase(name: string, port: string): string {
  return [
    'export const definition = {',
    '  "artifactType": "l1Usecase",',
    `  "name": "${name}",`,
    '  "description": "Reads one port.",',
    `  "reads": [{ "port": "${port}", "function": "locate" }],`,
    '  "writes": [],',
    '  "rules": []',
    '} as const',
    '',
  ].join('\n');
}

const DOMAIN = 'domain-bytes';
const PORTS = 'port-bytes';
const CONTROLLER = [
  `/// <mls fileReference="_${PROJECT}_/l1/${MODULE}/layer_1_external/http_controllers/desk.defs.ts" enhancement="_blank"/>`,
  `export const definition = ${JSON.stringify({ page: 'desk', routes: [{ route: `${MODULE}.desk.readDue`, function: 'readDue', contract: 'c', needs: ['The due date.'], usecases: ['readDue'] }] }, null, 2)} as const;`,
  '',
].join('\n');
const CONTRACT = `/// <mls fileReference="_${PROJECT}_/l2/${MODULE}/web/contracts/desk.defs.ts" enhancement="_blank"/>

export interface TicketRow { id: string }

export interface DeskContracts {
  /**
   * Purpose: Read the due date.
   * Input: None.
   * Processing: Reads the ticket.
   * Output: The date.
   */
  '${MODULE}.desk.readDue': {
    kind: 'qry';
    input: {};
    output: { ok: boolean };
    rules: [];
    access: { actors: ['clerk']; grants: ['see']; scope: 'organization' };
  };
}
`;
const READ_DUE = usecase('readDue', 'TicketPort');
const OTHER = usecase('otherCase', 'NotePort');

function diffFile(): string {
  return `${JSON.stringify({
    schemaVersion: '2026-09-21-p4-l4diff-v1',
    moduleName: MODULE,
    items: [{
      changeId: 'field:Ticket.details.dueDate',
      kind: 'field',
      op: 'added',
      entity: 'Ticket',
      source: 'ontology/Ticket.defs.ts',
    }],
  })}\n`;
}

async function seedModule(files: Record<string, StoredFile>): Promise<void> {
  const doc: StagesDocument = {
    module: MODULE,
    stages: [
      { n: 1, files: [{ path: 'layer_3_domain/note.txt', sha256: await sha256Hex(DOMAIN) }], finishedAt: 't', complete: true },
      { n: 2, files: [{ path: 'layer_2_application/ports/p.txt', sha256: await sha256Hex(PORTS) }], finishedAt: 't', complete: true },
      { n: 3, files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', sha256: await sha256Hex(CONTROLLER) }], finishedAt: 't', complete: true },
      {
        n: 4,
        files: [
          { path: 'layer_2_application/usecases/readDue.defs.ts', sha256: await sha256Hex(READ_DUE) },
          { path: 'layer_2_application/usecases/otherCase.defs.ts', sha256: await sha256Hex(OTHER) },
        ],
        finishedAt: 't',
        unitsDone: ['list', 'readDue', 'otherCase'],
        complete: true,
      },
    ],
  };
  const cases = {
    generatedBy: 'agentDefsL1',
    stage: 'cases',
    module: MODULE,
    units: [
      { name: 'list', model: 'x', cost: 0, calls: 1, ms: 1, gate: 'accepted', errors: [], attempts: [] },
      { name: 'readDue', model: 'x', cost: 0, calls: 1, ms: 1, gate: 'accepted', errors: [], attempts: [] },
      { name: 'otherCase', model: 'x', cost: 0, calls: 1, ms: 1, gate: 'accepted', errors: [], attempts: [] },
    ],
    list: {
      create: [
        { name: 'readDue', description: 'Reads the due date.' },
        { name: 'otherCase', description: 'Reads a note.' },
      ],
      candidates: [{ route: `${MODULE}.desk.readDue`, usecases: ['readDue'] }],
    },
    notGenerated: [],
    cost: 0,
    calls: 3,
    notes: [],
    task: 't',
    taskCalls: 3,
    queue: [],
  };
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' }, `${JSON.stringify(doc)}\n`);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(cases)}\n`);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'note', extension: '.txt' }, DOMAIN);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/ports`, shortName: 'p', extension: '.txt' }, PORTS);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' }, CONTROLLER);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'readDue', extension: '.defs.ts' }, READ_DUE);
  seed(files, { project: PROJECT, level: 1, folder: `${MODULE}/layer_2_application/usecases`, shortName: 'otherCase', extension: '.defs.ts' }, OTHER);
  seed(files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, diffFile());
  seed(files, { project: PROJECT, level: 2, folder: `${MODULE}/web/contracts`, shortName: 'desk', extension: '.defs.ts' }, CONTRACT);
}

function bindEcho(): Array<() => void> {
  return [
    bindStageRunner(1, async () => ({ files: [{ path: 'layer_3_domain/note.txt', content: DOMAIN }] })),
    bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/p.txt', content: PORTS }] })),
    bindStageRunner(3, async () => ({ files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', content: CONTROLLER }] })),
  ];
}

test('d1_496 s2: /stage newRelease touches the body that reads TicketPort and the opened label says newRelease', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const redos: string[][] = [];
  const restore = [
    ...bindEcho(),
    bindStageRunner(4, async (request: StageRunRequest) => {
      redos.push([...(request.redo ?? [])]);
      const step = {
        type: 'agent',
        stepId: 0,
        interaction: null,
        stepTitle: 'stage4-body',
        status: 'waiting_human_input',
        nextSteps: [],
        agentName: 'agentDefsL1',
        prompt: '{}',
        rags: [],
        planning: { planId: 'stage4-body', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
      } as mls.msg.AIAgentStep;
      return { files: [], modelStep: step };
    }),
  ];
  try {
    const ran = await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`);
    assert.equal(ran.status, 'completed');
    assert.match(ran.text, /newRelease/);
    assert.equal(ran.planId, 'stage4-body');
    assert.deepEqual(redos, [['readDue']]);
    const saved = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' })].content) as {
      newRelease?: { touched: Array<{ item: string; units: string[] }> };
    };
    assert.deepEqual(saved.newRelease?.touched, [{ item: 'field:Ticket.details.dueDate', units: ['readDue'] }]);
    const again = await drive(`@@agentDefsL1 ${MODULE} /stage newRelease`);
    assert.equal(again.status, 'completed');
    assert.match(again.text, /0 unit\(s\)/);
    assert.equal(again.planId, undefined);
    assert.deepEqual(redos, [['readDue']]);
  } finally {
    for (const stop of restore) stop();
  }
});

/** The New Release reopens stage 1 with `keep`: the entity def is deleted before the runner writes it again (d1_516). */
async function entityRun(second: string): Promise<{ def: StoredFile; sibling: StoredFile }> {
  const host = installStudio();
  await seedModule(host.files);
  const folder = `${MODULE}/layer_3_domain/entities`;
  const path = 'layer_3_domain/entities/Ticket.defs.ts';
  const doc = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })].content) as StagesDocument;
  doc.stages[0] = { n: 1, files: [{ path, sha256: await sha256Hex('entity-v1') }], finishedAt: 't', complete: true };
  host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })].content = `${JSON.stringify(doc)}\n`;
  seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'Ticket', extension: '.defs.ts' }, 'entity-v1');
  seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'Ticket', extension: '.ts' }, 'entity-code-from-v1');
  const restore = [
    bindStageRunner(1, async () => ({ files: [{ path, content: second }] })),
    bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/p.txt', content: PORTS }] })),
    bindStageRunner(3, async () => ({ files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', content: CONTROLLER }] })),
    bindStageRunner(4, async () => ({ files: [] })),
  ];
  try {
    assert.equal((await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`)).status, 'completed');
    return {
      def: host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'Ticket', extension: '.defs.ts' })],
      sibling: host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'Ticket', extension: '.ts' })],
    };
  } finally {
    for (const stop of restore) stop();
  }
}

test('d1_516 m0: the New Release (reopen keep of stage 1) with a new field in the entity deletes the .ts of the entity', async () => {
  const { def, sibling } = await entityRun('entity-v2');
  assert.equal(def.content, 'entity-v2');
  assert.equal(sibling.status, 'deleted');
});

test('d1_516 g1: the New Release with no change in the entity keeps its .ts', async () => {
  const { def, sibling } = await entityRun('entity-v1');
  assert.equal(def.content, 'entity-v1');
  assert.notEqual(sibling.status, 'deleted');
});

test('d1_496 s4: the routes stage 3 sent to the model are kept in stage4.json and reach the body check of the next run', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const reportKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' });
  const cases = JSON.parse(host.files[reportKey].content) as { list: { candidates: Array<{ route: string; usecases: string[] }> } };
  cases.list.candidates.push({ route: 'desk.notes', usecases: ['otherCase'] });
  host.files[reportKey].content = `${JSON.stringify(cases)}\n`;
  const queueKey = { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' };
  seed(host.files, queueKey, `${JSON.stringify({ queue: [`${MODULE}.desk.notes`] })}\n`);
  const redos: string[][] = [];
  const stage3Step = {
    type: 'agent', stepId: 0, interaction: null, stepTitle: 'stage3-endpoint', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1', prompt: '{}', rags: [],
    planning: { planId: 'stage3-endpoint', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  let askModel = true;
  const restore = [
    bindStageRunner(1, async () => ({ files: [{ path: 'layer_3_domain/note.txt', content: DOMAIN }] })),
    bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/p.txt', content: PORTS }] })),
    bindStageRunner(3, async () => ({ files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', content: CONTROLLER }], ...(askModel ? { modelStep: stage3Step } : {}) })),
    bindStageRunner(4, async (request: StageRunRequest) => {
      redos.push([...(request.redo ?? [])]);
      return { files: [] };
    }),
  ];
  try {
    const first = await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`);
    assert.equal(first.status, 'completed');
    assert.match(first.text, /waits for stage 3/u);
    assert.deepEqual(redos, []);
    const kept = JSON.parse(host.files[reportKey].content) as { newRelease?: { routes?: string[] } };
    assert.deepEqual(kept.newRelease?.routes, [`${MODULE}.desk.notes`]);

    // Stage 3 closed: its queue is empty now. The route comes from stage4.json.
    host.files[fileKey(queueKey)].content = `${JSON.stringify({ queue: [] })}\n`;
    askModel = false;
    const second = await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`);
    assert.equal(second.status, 'completed');
    assert.deepEqual(redos, [['readDue', 'otherCase']]);
    const saved = JSON.parse(host.files[reportKey].content) as { newRelease?: { routes?: string[]; touched: Array<{ units: string[] }> } };
    assert.equal(saved.newRelease?.routes, undefined);
    assert.deepEqual(saved.newRelease?.touched[0]?.units, ['otherCase', 'readDue']);
  } finally {
    for (const stop of restore) stop();
  }
});

function deskPage(notes: string, tick: string): string {
  const def = {
    page: 'desk',
    routes: [
      { route: `${MODULE}.desk.notes`, function: 'notes', contract: 'c', needs: [notes], usecases: ['otherCase'] },
      { route: `${MODULE}.desk.tick`, function: 'tick', contract: 'c', needs: [tick], usecases: ['thirdCase'] },
    ],
  };
  return `export const definition = ${JSON.stringify(def, null, 2)} as const;\n`;
}

test('d1_514 g2: a route back in the queue pulls its candidates only when its prose changed', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const reportKey = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' });
  const cases = JSON.parse(host.files[reportKey].content) as { list: { create: Array<{ name: string; description: string }>; candidates: Array<{ route: string; usecases: string[] }> } };
  cases.list.create.push({ name: 'thirdCase', description: 'Reads another note.' });
  cases.list.candidates.push({ route: `${MODULE}.desk.notes`, usecases: ['otherCase'] }, { route: `${MODULE}.desk.tick`, usecases: ['thirdCase'] });
  host.files[reportKey].content = `${JSON.stringify(cases)}\n`;
  const folder = `${MODULE}/layer_2_application/usecases`;
  seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'thirdCase', extension: '.defs.ts' }, usecase('thirdCase', 'NotePort'));
  const pageInfo = { project: PROJECT, level: 1, folder: `${MODULE}/layer_1_external/http_controllers`, shortName: 'desk', extension: '.defs.ts' };
  host.files[fileKey(pageInfo)].content = deskPage('notes before', 'tick before');
  const queueKey = { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' };
  seed(host.files, queueKey, `${JSON.stringify({ queue: [`${MODULE}.desk.notes`, `${MODULE}.desk.tick`] })}\n`);
  const redos: string[][] = [];
  const stage3Step = {
    type: 'agent', stepId: 0, interaction: null, stepTitle: 'stage3-endpoint', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1', prompt: '{}', rags: [],
    planning: { planId: 'stage3-endpoint', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  let page = deskPage('notes before', 'tick before');
  let askModel = true;
  const restore = [
    bindStageRunner(1, async () => ({ files: [{ path: 'layer_3_domain/note.txt', content: DOMAIN }] })),
    bindStageRunner(2, async () => ({ files: [{ path: 'layer_2_application/ports/p.txt', content: PORTS }] })),
    bindStageRunner(3, async () => ({ files: [{ path: 'layer_1_external/http_controllers/desk.defs.ts', content: page }], ...(askModel ? { modelStep: stage3Step } : {}) })),
    bindStageRunner(4, async (request: StageRunRequest) => {
      redos.push([...(request.redo ?? [])]);
      return { files: [] };
    }),
  ];
  try {
    assert.equal((await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`)).status, 'completed');
    const kept = JSON.parse(host.files[reportKey].content) as { newRelease?: { needsBefore?: Record<string, string[]> } };
    assert.deepEqual(kept.newRelease?.needsBefore, { [`${MODULE}.desk.notes`]: ['notes before'], [`${MODULE}.desk.tick`]: ['tick before'] });

    // The model answered: only the prose of `notes` changed. Stage 3 is closed.
    page = deskPage('notes after', 'tick before');
    host.files[fileKey(queueKey)].content = `${JSON.stringify({ queue: [] })}\n`;
    askModel = false;
    assert.equal((await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`)).status, 'completed');
    const saved = JSON.parse(host.files[reportKey].content) as { newRelease?: { touched: Array<{ units: string[] }> } };
    // readDue is the diff's own hit (it reads TicketPort); otherCase comes from `notes`; thirdCase from `tick`, whose prose did not change, stays out.
    assert.deepEqual(saved.newRelease?.touched[0]?.units, ['otherCase', 'readDue']);
    assert.deepEqual(redos, [['readDue', 'otherCase']], 'thirdCase is not redone');
  } finally {
    for (const stop of restore) stop();
  }
});

test('d1_496 s2: a missing diff and an unknown kind fail before any stage runs', async () => {
  const host = installStudio();
  const seen: number[] = [];
  const restore = bindStageRunner(1, async () => {
    seen.push(1);
    return { files: [] };
  });
  try {
    const missing = await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`);
    assert.equal(missing.status, 'failed');
    assert.match(missing.text, /l4diff.json is missing/);
    assert.match(missing.text, /Nothing was run/);
    seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, `${JSON.stringify({
      schemaVersion: '2026-09-21-p4-l4diff-v1',
      items: [{ changeId: 'x', kind: 'widget', op: 'added', entity: '', source: 'x' }],
    })}\n`);
    const unknown = await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`);
    assert.equal(unknown.status, 'failed');
    assert.match(unknown.text, /unknown kind: widget/);
    assert.match(unknown.text, /Nothing was run/);
    assert.deepEqual(seen, []);
  } finally {
    restore();
  }
});

const COLUMN_NOTE = 'Table X: new required column y has no default; the publish stops until the L4 gives a default or the module is reset.';

function noted(trace: string): string {
  return `${trace}\n${COLUMN_NOTE}`;
}

function releaseHooks(stage3: { trace: string; modelStep?: mls.msg.AIAgentStep }, stage4Trace: string): NewReleaseHooks {
  return {
    executeStage: async (_project, _moduleName, stage) => {
      if (stage === 3) return stage3;
      if (stage === 4) return { trace: stage4Trace };
      return { trace: noted(`stage ${stage}`) };
    },
    restoreStaleStage: async () => {},
  };
}

function stage4Saved(files: Record<string, StoredFile>): {
  list?: { create?: Array<{ name?: string }> };
  units?: unknown;
  newRelease?: { state?: string; diff?: unknown; routes?: string[] };
} {
  const key = fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' });
  return JSON.parse(files[key].content) as {
    list?: { create?: Array<{ name?: string }> };
    units?: unknown;
    newRelease?: { state?: string; diff?: unknown; routes?: string[] };
  };
}

test('d1_512 g6: stage 3 still in the model ends on newRelease: repeat and keeps the report', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const prior = {
    list: { create: [{ name: 'readDue' }] },
    units: [{ name: 'list', gate: 'accepted' }],
    newRelease: { diff: [], routes: ['desk.readDue'] },
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(prior)}\n`);
  const outcome = await runNewReleaseStages(PROJECT, MODULE, releaseHooks({
    trace: noted('Stage 3 written.'),
    modelStep: { type: 'agent', stepId: 9 } as mls.msg.AIAgentStep,
  }, noted('unused')));
  assert.equal(outcome.trace.split('\n').at(-1), 'newRelease: repeat');
  assert.match(outcome.trace, /New release waits for stage 3 before any body\./);
  assert.match(outcome.trace, /Table X: new required column y has no default/);
  const saved = stage4Saved(host.files);
  assert.equal(saved.newRelease?.state, 'repeat');
  assert.deepEqual(saved.newRelease?.diff, []);
  assert.deepEqual(saved.newRelease?.routes, ['desk.readDue']);
  assert.equal(saved.list?.create?.[0]?.name, 'readDue');
});

test('d1_512 g6: opening the use-case list once ends on newRelease: repeat', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const prior = { list: { create: [{ name: 'readDue' }] }, newRelease: { routes: ['desk.readDue'], diff: [{ changeId: 'older' }] } };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(prior)}\n`);
  const outcome = await runNewReleaseStages(PROJECT, MODULE, releaseHooks({ trace: noted('Stage 3 written.') }, noted('Stage 4 listed.')));
  assert.equal(outcome.trace.split('\n').at(-1), 'newRelease: repeat');
  assert.match(outcome.trace, /New release opened the use-case list once\./);
  assert.match(outcome.trace, /Table X: new required column y has no default/);
  const saved = stage4Saved(host.files);
  assert.equal(saved.newRelease?.state, 'repeat');
  assert.deepEqual(saved.newRelease?.routes, ['desk.readDue']);
  assert.deepEqual(saved.newRelease?.diff, [{ changeId: 'older' }]);
  assert.equal(saved.list?.create?.[0]?.name, 'readDue');
});

test('d1_512 g6: the same diff already recorded ends on newRelease: done', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const item = { changeId: 'field:Ticket.details.dueDate', kind: 'field', op: 'added', entity: 'Ticket', source: 'ontology/Ticket.defs.ts' };
  const prior = {
    stage: 'cases',
    list: { create: [{ name: 'readDue' }], candidates: [{ route: `${MODULE}.desk.readDue`, usecases: ['readDue'] }] },
    units: [{ name: 'list', gate: 'accepted' }],
    newRelease: { diff: [item], routes: ['desk.readDue'] },
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(prior)}\n`);
  const outcome = await runNewReleaseStages(PROJECT, MODULE, releaseHooks({ trace: noted('Stage 3 written.') }, noted('unused')));
  assert.equal(outcome.trace.split('\n').at(-1), 'newRelease: done');
  assert.match(outcome.trace, /0 unit\(s\)\. The same diff is already recorded\./);
  const saved = stage4Saved(host.files);
  assert.equal(saved.newRelease?.state, 'done');
  assert.deepEqual(saved.newRelease?.diff, [item]);
  assert.deepEqual(saved.newRelease?.routes, ['desk.readDue']);
  assert.equal(saved.list?.create?.[0]?.name, 'readDue');
  assert.ok(saved.units);
});

test('d1_512 g6: a touched body ends on newRelease: done and keeps the list', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const outcome = await runNewReleaseStages(PROJECT, MODULE, releaseHooks({ trace: noted('Stage 3 written.') }, noted('Stage 4 body.')));
  assert.equal(outcome.trace.split('\n').at(-1), 'newRelease: done');
  assert.match(outcome.trace, /New release touched: readDue\./);
  assert.match(outcome.trace, /Table X: new required column y has no default/);
  const saved = stage4Saved(host.files);
  assert.equal(saved.newRelease?.state, 'done');
  assert.equal(saved.list?.create?.some(item => item.name === 'readDue'), true);
  assert.ok(Array.isArray(saved.newRelease?.diff));
});

test('d1_512 g6b: a throw after a previous done leaves repeat and keeps the report', async () => {
  const host = installStudio();
  await seedModule(host.files);
  const item = { changeId: 'field:Ticket.details.dueDate', kind: 'field', op: 'added', entity: 'Ticket', source: 'ontology/Ticket.defs.ts' };
  const prior = {
    list: { create: [{ name: 'readDue' }] },
    units: [{ name: 'list', gate: 'accepted' }],
    newRelease: { state: 'done', diff: [item], routes: ['desk.readDue'] },
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(prior)}\n`);
  await assert.rejects(
    () => runNewReleaseStages(PROJECT, MODULE, {
      executeStage: async (_project, _moduleName, stage) => {
        if (stage === 2) throw new Error('stage 2 stopped');
        return { trace: noted(`stage ${stage}`) };
      },
      restoreStaleStage: async () => {},
    }),
    /stage 2 stopped/,
  );
  const saved = stage4Saved(host.files);
  assert.equal(saved.newRelease?.state, 'repeat');
  assert.deepEqual(saved.newRelease?.diff, [item]);
  assert.deepEqual(saved.newRelease?.routes, ['desk.readDue']);
  assert.equal(saved.list?.create?.[0]?.name, 'readDue');
  assert.ok(saved.units);
});

test('d1_512 g6b: a missing l4diff after a previous done leaves repeat', async () => {
  const host = installStudio();
  const prior = {
    list: { create: [{ name: 'readDue' }] },
    units: [{ name: 'list', gate: 'accepted' }],
    newRelease: { state: 'done', diff: [{ changeId: 'older' }] },
  };
  seed(host.files, { project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' }, `${JSON.stringify(prior)}\n`);
  await assert.rejects(
    () => runNewReleaseStages(PROJECT, MODULE, releaseHooks({ trace: noted('unused') }, noted('unused'))),
    /l4diff.json is missing/,
  );
  const saved = stage4Saved(host.files);
  assert.equal(saved.newRelease?.state, 'repeat');
  assert.deepEqual(saved.newRelease?.diff, [{ changeId: 'older' }]);
  assert.equal(saved.list?.create?.[0]?.name, 'readDue');
});

test('d1_512 g6b: a throw with no stage 4 writes only newRelease.state repeat', async () => {
  const host = installStudio();
  seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, diffFile());
  await assert.rejects(
    () => runNewReleaseStages(PROJECT, MODULE, {
      executeStage: async () => {
        throw new Error('stage stopped');
      },
      restoreStaleStage: async () => {},
    }),
    /stage stopped/,
  );
  assert.deepEqual(stage4Saved(host.files), { newRelease: { state: 'repeat' } });
});

test('d1_512 g6: a wait before stage 4 exists writes only newRelease.state', async () => {
  const host = installStudio();
  seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, diffFile());
  const outcome = await runNewReleaseStages(PROJECT, MODULE, releaseHooks({
    trace: noted('Stage 3 written.'),
    modelStep: { type: 'agent', stepId: 9 } as mls.msg.AIAgentStep,
  }, noted('unused')));
  assert.equal(outcome.trace.split('\n').at(-1), 'newRelease: repeat');
  const saved = stage4Saved(host.files);
  assert.deepEqual(saved, { newRelease: { state: 'repeat' } });
});

test('d1_528 s2: a new rule that nobody cites redoes the case with a must note; the same diff again redoes nothing', async () => {
  const host = installStudio();
  await seedModule(host.files);
  seed(host.files, { project: PROJECT, level: 4, folder: `${MODULE}/pool/l1/web`, shortName: 'l4diff', extension: '.json' }, `${JSON.stringify({
    schemaVersion: '2026-09-21-p4-l4diff-v1',
    moduleName: MODULE,
    items: [{ changeId: 'rule:noLateLoan', kind: 'rule', op: 'added', entity: '', source: 'rules.defs.ts' }],
  })}\n`);
  const row = (id: string, where: string, importance: string) => ({ id, where, importance, producer: 'agentDefsL1', subject: 'lateLoan' });
  seed(host.files, improveNotesInfo(PROJECT, MODULE, 1), `${JSON.stringify({
    schemaVersion: '2026-12-22-improve-notes-v1',
    moduleName: MODULE,
    lastId: 3,
    notes: [row('n1', 'otherCase', 'must'), row('n2', 'readDue', 'should'), row('n3', 'table:Ticket', 'must')],
  })}\n`);
  const redos: string[][] = [];
  const restore = [
    ...bindEcho(),
    bindStageRunner(4, async (request: StageRunRequest) => {
      redos.push([...(request.redo ?? [])]);
      return { files: [] };
    }),
  ];
  try {
    const first = await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`);
    assert.equal(first.status, 'completed');
    assert.match(first.text, /New release touched: otherCase\./u);
    assert.deepEqual(redos, [['otherCase']]);
    const again = await drive(`@@agentDefsL1 /stage ${MODULE} newRelease`);
    assert.equal(again.status, 'completed');
    assert.match(again.text, /0 unit\(s\)/u);
    assert.deepEqual(redos, [['otherCase']]);
  } finally {
    for (const stop of restore) stop();
  }
});
