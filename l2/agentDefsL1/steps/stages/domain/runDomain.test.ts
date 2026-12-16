/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/domain/runDomain.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { RULES_TOOL } from '/_102021_/l2/agentDefsL1/steps/stages/domain/rulesGate.js';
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

function wrap(name: string, object: string): string {
  return `import type { Ns5Thing } from '/_102035_/l2/solution/types.js';\n\nexport const ${name} = ${object} as const;\n\nexport default ${name};\n`;
}

const NOTE = wrap('shelfEntityNote', `{
  "entityId": "Note",
  "kind": "entity",
  "record": {
    "fields": {
      "id": { "type": "uuid", "required": true, "filledBy": "system", "derived": true, "title": "Identifier", "description": "System stamp" },
      "version": { "type": "integer", "required": true },
      "token": { "type": "string", "derived": true, "filledBy": "system", "title": "Token", "description": "System token" },
      "title": { "type": "string", "required": true },
      "score": { "type": "number" },
      "badge": { "type": "string", "derived": true, "title": "Badge", "description": "Filled by the platform catalog" },
      "rank": { "type": "number", "derived": true, "title": "Rank", "description": "A number on the note" },
      "stamp": { "type": "string", "derived": true, "title": "Stamp", "description": "From the score" }
    }
  }
}`);

const RULES = wrap('shelfRules', `{
  "rules": {
    "scoreStaysInRange": "Score stays between the bounds.",
    "titleVisible": "A title the actor may see.",
    "stampFromScore": "The stamp is the score."
  }
}`);

function accepted() {
  return {
    rules: [
      {
        rule: 'scoreStaysInRange',
        entity: 'Note',
        kind: 'validation',
        inputs: [{ name: 'score', type: 'number', from: 'Note.score' }],
        output: { type: 'boolean' },
        computation: 'Score stays between the bounds.',
        messageEn: 'Score is out of range.',
        sourceField: '',
        l4Quote: '',
        undefinedParts: [],
      },
      {
        rule: 'titleVisible',
        entity: 'Note',
        kind: 'visibility',
        inputs: [{ name: 'actor', type: 'actor', from: 'actor' }],
        output: { type: 'boolean' },
        computation: 'The actor may see the title.',
        messageEn: 'The note is not visible.',
        sourceField: '',
        l4Quote: '',
        undefinedParts: [],
      },
      {
        rule: 'stampFromScore',
        entity: 'Note',
        kind: 'computation',
        inputs: [{ name: 'score', type: 'number', from: 'Note.score' }],
        output: { type: 'string' },
        computation: 'The stamp is the score.',
        messageEn: '',
        sourceField: '',
        l4Quote: '',
        undefinedParts: [],
      },
    ],
    derived: [
      { field: 'Note.token', source: 'system', rule: '', l4Quote: '' },
      { field: 'Note.badge', source: 'platform', rule: '', l4Quote: 'platform catalog' },
      { field: 'Note.rank', source: 'unstatedByL4', rule: '', l4Quote: '' },
      { field: 'Note.stamp', source: 'rule', rule: 'stampFromScore', l4Quote: '' },
    ],
  };
}

function host(): { files: Record<string, StoredFile> } {
  const studio = installStudio();
  seed(studio.files, { project: PROJECT, level: 4, folder: `${MODULE}/ontology`, shortName: 'Note', extension: '.defs.ts' }, NOTE);
  seed(studio.files, { project: PROJECT, level: 4, folder: MODULE, shortName: 'rules', extension: '.defs.ts' }, RULES);
  seed(studio.files, { project: 102021, level: 2, folder: 'agentDefsL1/steps/stages/domain', shortName: 'promptDomain', extension: '.md' }, readFileSync(new URL('./promptDomain.md', import.meta.url), 'utf8'));
  return studio;
}

function context(content: string, taskId = 'task-1'): mls.msg.ExecutionContext {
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
    task: { PK: taskId, iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1', agentProject: 102021, agentFolder: 'agentDefsL1', agentDescription: 'test', visibility: 'public' };
}

function reply(step: mls.msg.AIAgentStep, answer: unknown, cost = 0.02): void {
  step.interaction = {
    input: [],
    cost,
    model: 'test-reason',
    trace: [],
    payload: [{ type: 'function', function: { name: RULES_TOOL, arguments: JSON.stringify(answer) } }],
  } as unknown as mls.msg.AIAgentStep['interaction'];
}

async function openRebuild(files: Record<string, StoredFile>): Promise<{ ctx: mls.msg.ExecutionContext; rules: mls.msg.AIAgentStep }> {
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /rebuild`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const added = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'rebuild');
  if (!added) throw new Error('rebuild step was not planted');
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, added.step as mls.msg.AIAgentStep, 1);
  const rulesIntent = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage1-rules');
  if (!rulesIntent) throw new Error(`rules step missing: ${prepared.map(item => item.type).join(',')}`);
  const rules = rulesIntent.step as mls.msg.AIAgentStep;
  rules.stepId = 3;
  assert.ok(files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain/entities`, shortName: 'Note', extension: '.defs.ts' })]);
  return { ctx, rules };
}

function stagesOf(files: Record<string, StoredFile>): StagesDocument {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' })];
  return JSON.parse(file.content) as StagesDocument;
}

function reportOf(files: Record<string, StoredFile>): { calls: Array<{ gate: string }>; cost: number; model: string; repair: number; forWagner: Array<string | { rule: string; part: string; citation: string }>; stopped: string; gate: string; opened: number } {
  const file = files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'stage1', extension: '.json' })];
  return JSON.parse(file.content) as ReturnType<typeof reportOf>;
}

void test('d1_480 s3b2: /rebuild writes the domain and, after one accept, the rules, the errors and the hashes', async () => {
  const studio = host();
  const agent = createAgent();
  const { ctx, rules } = await openRebuild(studio.files);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, rules, 2);
  const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready);
  assert.match(ready.systemPrompt, /<!-- modelType: reasoning_high -->/u);
  assert.equal(ready.tools?.[0]?.function.name, RULES_TOOL);
  assert.match(ready.humanPrompt, /scoreStaysInRange/u);
  const bad = accepted();
  bad.rules = bad.rules.filter(line => line.rule !== 'titleVisible');
  reply(rules, bad, 0.01);
  const repaired = await agent.afterPromptStep!(meta(), ctx, parent, rules, 3);
  const repairStep = repaired.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.ok(repairStep);
  assert.equal(repaired.filter(intent => intent.type === 'add-step').length, 1);
  assert.match(String((repaired.find(intent => intent.type === 'update-status') as { traceMsg: string }).traceMsg), /titleVisible is missing/u);
  const second = repairStep.step as mls.msg.AIAgentStep;
  second.stepId = 4;
  const again = await agent.beforePromptStep!(meta(), ctx, parent, second, 4);
  assert.equal(again.some(intent => intent.type === 'prompt_ready'), true);
  reply(second, accepted(), 0.03);
  const done = await agent.afterPromptStep!(meta(), ctx, parent, second, 5);
  assert.equal(done.find(intent => intent.type === 'update-status')?.status, 'completed');
  assert.equal(done.some(intent => intent.type === 'add-step'), false);
  const note = studio.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain/entities`, shortName: 'Note', extension: '.defs.ts' })].content;
  assert.match(note, /stampFromScore/u);
  assert.equal(note.includes('l4Quote'), false);
  assert.match(note, /"path": "rank"[\s\S]*?"writtenBy": "module"/u);
  assert.equal(note.includes('"writtenBy": "unstated"'), false);
  assert.equal(note.includes('"writtenBy": "computed"'), false);
  assert.equal(note.includes('"writtenBy": "platform"'), false);
  const errors = studio.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain`, shortName: 'errors', extension: '.defs.ts' })].content;
  assert.match(errors, /scoreStaysInRange/u);
  assert.match(errors, /Not found\./u);
  const stages = stagesOf(studio.files);
  assert.equal(stages.stages[0]?.complete, true);
  assert.deepEqual(stages.stages[0]?.unitsDone, ['rules']);
  for (const row of stages.stages[0].files) {
    const slash = row.path.lastIndexOf('/');
    const dir = slash < 0 ? MODULE : `${MODULE}/${row.path.slice(0, slash)}`;
    const base = slash < 0 ? row.path : row.path.slice(slash + 1);
    const dot = base.indexOf('.');
    const stored = studio.files[fileKey({ project: PROJECT, level: 1, folder: dir, shortName: base.slice(0, dot), extension: base.slice(dot) })];
    assert.equal(row.sha256, await sha256Hex(stored.content), row.path);
  }
  const report = reportOf(studio.files);
  assert.equal(report.calls.length, 2);
  assert.equal(report.repair, 1);
  assert.equal(report.gate, 'accepted');
  assert.equal(report.model, 'test-reason');
  assert.equal(report.cost, 0.04);
  assert.deepEqual(report.forWagner, ['Note.rank']);
  const blocked = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /stage 2`), `@@agentDefsL1 ${MODULE} /stage 2`);
  const stage = blocked.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stage);
  const refused = await agent.beforePromptStep!(meta(), ctx, parent, stage.step as mls.msg.AIAgentStep, 6);
  assert.match(String((refused.find(intent => intent.type === 'update-status') as { traceMsg: string }).traceMsg), /stage 2 is not implemented yet/u);
});

void test('d1_480 s3b2: the second refusal stops the stage and the host returns the failure', async () => {
  const studio = host();
  const agent = createAgent();
  const { ctx, rules } = await openRebuild(studio.files);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  await agent.beforePromptStep!(meta(), ctx, parent, rules, 1);
  reply(rules, { rules: [], derived: [] });
  const first = await agent.afterPromptStep!(meta(), ctx, parent, rules, 2);
  const repair = first.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.ok(repair);
  const second = repair.step as mls.msg.AIAgentStep;
  second.stepId = 5;
  await agent.beforePromptStep!(meta(), ctx, parent, second, 3);
  second.interaction = { input: [], cost: 0.02, model: 'test-reason', trace: [], payload: [null] } as unknown as mls.msg.AIAgentStep['interaction'];
  const stopped = await agent.afterPromptStep!(meta(), ctx, parent, second, 4);
  assert.equal(stopped.some(intent => intent.type === 'add-step'), false);
  const status = stopped.find(intent => intent.type === 'update-status') as { status: string; traceMsg: string };
  assert.equal(status.status, 'failed');
  assert.match(status.traceMsg, /no writeDomainRules payload/u);
  const report = reportOf(studio.files);
  assert.equal(report.gate, 'refused');
  assert.match(report.stopped, /no writeDomainRules payload/u);
  assert.equal(stagesOf(studio.files).stages[0]?.complete, false);
  const third = repair.step as mls.msg.AIAgentStep;
  const blocked = await agent.beforePromptStep!(meta(), ctx, parent, third, 5);
  assert.equal(blocked.some(intent => intent.type === 'prompt_ready'), false);
  assert.match(String((blocked.find(intent => intent.type === 'update-status') as { traceMsg: string }).traceMsg), /DOMAIN_CALL_LIMIT/u);
});

void test('d1_480 s3b2: a write that throws is returned by the host and does not ask again', async () => {
  const studio = host();
  const agent = createAgent();
  const { ctx, rules } = await openRebuild(studio.files);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  await agent.beforePromptStep!(meta(), ctx, parent, rules, 1);
  const stor = (globalThis as { mls: { stor: { localStor: { setContent: (file: StoredFile, value: { content?: string | null }) => Promise<boolean> } } } }).mls.stor;
  const previous = stor.localStor.setContent;
  stor.localStor.setContent = async (file, value) => {
    if (String(value.content || '').includes('l1DomainEntity')) throw new Error('disk full');
    return previous(file, value);
  };
  reply(rules, accepted());
  const failed = await agent.afterPromptStep!(meta(), ctx, parent, rules, 2);
  assert.equal(failed.some(intent => intent.type === 'add-step'), false);
  const status = failed.find(intent => intent.type === 'update-status') as { status: string; traceMsg: string };
  assert.equal(status.status, 'failed');
  assert.match(status.traceMsg, /disk full/u);
  assert.match(reportOf(studio.files).stopped, /disk full/u);
});

void test('d1_480 s3b2: /stage 2 before accept refuses, and a stopped /stage 1 redoes only rules', async () => {
  const studio = host();
  const agent = createAgent();
  const { ctx } = await openRebuild(studio.files);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const early = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /stage 2`), `@@agentDefsL1 ${MODULE} /stage 2`);
  const stage2 = early.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stage2);
  const refused = await agent.beforePromptStep!(meta(), ctx, parent, stage2.step as mls.msg.AIAgentStep, 2);
  assert.match(String((refused.find(intent => intent.type === 'update-status') as { traceMsg: string }).traceMsg), /stage 1 is not recorded/u);
  const note = studio.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/layer_3_domain/entities`, shortName: 'Note', extension: '.defs.ts' })];
  note.status = 'kept';
  const again = await agent.beforePromptImplicit!(meta(), context(`@@agentDefsL1 ${MODULE} /stage 1`), `@@agentDefsL1 ${MODULE} /stage 1`);
  const stage1 = again.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stage1);
  const resumed = await agent.beforePromptStep!(meta(), ctx, parent, stage1.step as mls.msg.AIAgentStep, 3);
  assert.equal(note.status, 'kept');
  assert.ok(resumed.some(intent => intent.type === 'add-step' && intent.step.planning?.planId === 'stage1-rules'));
});

void test('d1_480 s3b2 r1: the model step planted from a hook carries the message and task ids', async () => {
  const studio = host();
  const agent = createAgent();
  const ctx = context(`@@agentDefsL1 ${MODULE} /rebuild`);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, `@@agentDefsL1 ${MODULE} /rebuild`);
  const rebuild = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'rebuild');
  assert.ok(rebuild);
  assert.equal(rebuild.taskId, '');
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, rebuild.step as mls.msg.AIAgentStep, 1);
  const rules = prepared.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage1-rules');
  assert.ok(rules);
  assert.equal(rules.taskId, 'task-1');
  assert.equal(rules.messageId, 'msg-1');
  // The host closes the root step once the planted step completes with nothing pending: the new step has to come first.
  assert.ok(prepared.indexOf(rules) < prepared.findIndex(intent => intent.type === 'update-status'));
  assert.ok(studio.files);
});

void test('d1_480 s3b2 r1: a stopped stage run again in a new task asks the model again, and the same task cannot', async () => {
  const studio = host();
  const agent = createAgent();
  const { ctx, rules } = await openRebuild(studio.files);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  await agent.beforePromptStep!(meta(), ctx, parent, rules, 1);
  reply(rules, { rules: [], derived: [] });
  const first = await agent.afterPromptStep!(meta(), ctx, parent, rules, 2);
  const second = (first.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step') as mls.msg.AgentIntentAddStep).step as mls.msg.AIAgentStep;
  second.stepId = 5;
  await agent.beforePromptStep!(meta(), ctx, parent, second, 3);
  reply(second, { rules: [], derived: [] });
  await agent.afterPromptStep!(meta(), ctx, parent, second, 4);
  assert.equal(stagesOf(studio.files).stages[0]?.complete, false);
  const next = context(`@@agentDefsL1 ${MODULE} /stage 1`, 'task-2');
  const nextParent = next.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const again = await agent.beforePromptImplicit!(meta(), next, `@@agentDefsL1 ${MODULE} /stage 1`);
  const stage = again.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage');
  assert.ok(stage);
  const planted = await agent.beforePromptStep!(meta(), next, nextParent, stage.step as mls.msg.AIAgentStep, 1);
  const model = (planted.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'stage1-rules') as mls.msg.AgentIntentAddStep).step as mls.msg.AIAgentStep;
  model.stepId = 7;
  const asked = await agent.beforePromptStep!(meta(), next, nextParent, model, 2);
  assert.ok(asked.some(intent => intent.type === 'prompt_ready'));
  assert.equal(reportOf(studio.files).opened, 1);
});

void test('d1_480 s3b2 r3: the report names the model that answered, from the host trace, and marks a fallback', async () => {
  const studio = host();
  const agent = createAgent();
  const { ctx, rules } = await openRebuild(studio.files);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  await agent.beforePromptStep!(meta(), ctx, parent, rules, 1);
  reply(rules, accepted());
  (rules.interaction as unknown as { model?: string; trace: string[] }).model = undefined;
  (rules.interaction as unknown as { trace: string[] }).trace = [
    "provider: openai model:gpt-x alias:reasoning_high stage:primary user:'someone' inputTokens:10 outputTokens:5 cost:$0.0100 llmTime: 00:00:01.000",
  ];
  await agent.afterPromptStep!(meta(), ctx, parent, rules, 2);
  assert.equal(reportOf(studio.files).model, 'openai/gpt-x (reasoning_high)');
});
