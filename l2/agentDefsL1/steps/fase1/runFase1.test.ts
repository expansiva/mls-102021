/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase1/runFase1.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { PORT_REASONS } from '/_102021_/l2/agentDefsL1/steps/ports/buildPort.js';
import type { Fase1Report } from '/_102021_/l2/agentDefsL1/steps/fase1/runFase1.js';

const INPUT = fileURLToPath(new URL('../../fixtures/manutencaoFrota/input/l4/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';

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

function seedTree(files: Record<string, StoredFile>, dir: string, rel: string): void {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    const next = rel ? `${rel}/${name.name}` : name.name;
    if (name.isDirectory()) {
      seedTree(files, full, next);
      continue;
    }
    if (!name.name.endsWith('.defs.ts')) continue;
    const match = /^l(\d+)\/(.+)\/([^/]+)\.defs\.ts$/u.exec(`l4/${next}`);
    if (!match) throw new Error(next);
    seed(files, { project: PROJECT, level: Number(match[1]), folder: match[2], shortName: match[3], extension: '.defs.ts' }, readFileSync(full, 'utf8'));
  }
}

function entityFiles(): string[] {
  return readdirSync(path.join(INPUT, MODULE, 'ontology')).filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts').sort();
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

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function sumReasons(reasons: Record<string, number>): number {
  return PORT_REASONS.reduce((sum, reason) => sum + reasons[reason], 0);
}

test('d1_471 s3: /fase1 writes one port per ontology entity, closes the account, and calls no model', async () => {
  const host = installStudio();
  seedTree(host.files, INPUT, '');
  const folder = `${MODULE}/layer_2_application/ports`;
  seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'NotaPort', extension: '.defs.ts' }, 'export const definition = { generatedBy: "hand" } as const;\n');
  seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'OldThingPort', extension: '.defs.ts' }, '{ "generatedBy": "agentDefsL1" }\n');
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase1`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  assert.equal(opened.some(intent => intent.type === 'prompt_ready'), false);
  const steps = opened.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(steps.length, 1);
  assert.equal(steps[0].step.planning?.planId, 'fase1');
  const step = steps[0].step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  assert.equal(prepared.some(intent => intent.type === 'prompt_ready'), false);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed', status?.traceMsg);
  assert.equal(status?.traceMsg, `Fase 1 written for ${MODULE}: ${entityFiles().length} ports.`);

  const names = entityFiles();
  for (const name of names) {
    const entityId = name.replace(/\.defs\.ts$/u, '');
    const file = host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: `${entityId}Port`, extension: '.defs.ts' })];
    assert.ok(file, name);
    const definition = parseDefinition(file.content);
    const data = definition.data as {
      generatedBy: string;
      entityId: string;
      source: string;
      functions: Array<{ function: string; capability: string; platform: { calls: string[] } }>;
      notImplemented: unknown[];
    };
    assert.equal(data.generatedBy, 'agentDefsL1');
    assert.equal(data.entityId, entityId);
    assert.equal(definition.artifactType, 'l1Port');
    assert.deepEqual(definition.dependencies, []);
    assert.equal(data.source, `_${PROJECT}_/l4/${MODULE}/ontology/${name}`);
    const declaredIds = Object.keys((parseDefinition(readFileSync(path.join(INPUT, MODULE, 'ontology', name), 'utf8')).capabilities ?? {}) as Record<string, unknown>);
    const covered = [...data.functions.map(item => item.capability), ...data.notImplemented.map(item => (item as { capability: string }).capability)];
    assert.deepEqual(covered.sort(), [...declaredIds].sort(), entityId);
    assert.equal(new Set(data.functions.map(item => item.function)).size, data.functions.length, entityId);
  }
  const abastecimento = parseDefinition(host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'AbastecimentoPort', extension: '.defs.ts' })].content);
  const abastecimentoFns = (abastecimento.data as { functions: Array<{ function: string; platform: { calls: string[] } }> }).functions;
  assert.equal(abastecimentoFns.length, 6);
  const readMdm = abastecimentoFns.find(item => item.function === 'read_mdmRecord');
  assert.ok(readMdm && readMdm.platform.calls.length > 0);
  const motorista = parseDefinition(host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'MotoristaPort', extension: '.defs.ts' })].content);
  const motoristaFns = (motorista.data as { functions: Array<{ function: string; platform: { calls: string[] } }> }).functions;
  assert.deepEqual(motoristaFns.map(item => item.function), ['locate_users', 'read_byId', 'edit_moduleNamespace']);
  for (const item of motoristaFns) assert.ok(item.platform.calls.length > 0, item.function);
  assert.equal(Object.values(host.files).some(file => String(file.folder).includes('/endpoints') || String(file.folder).includes('/usecases')), false);

  const report = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase1', extension: '.json' })].content) as Fase1Report;
  assert.equal(report.calls, 0);
  assert.equal(JSON.stringify(report).includes('platformService'), false);
  assert.equal(report.generatedBy, 'agentDefsL1');
  assert.equal(report.entities.length, names.length);
  for (const row of report.entities) {
    assert.equal(row.declared, row.functions + sumReasons(row.byReason), row.entityId);
    assert.equal(row.notImplemented.length, sumReasons(row.byReason), row.entityId);
  }
  assert.equal(report.totals.declared, report.totals.functions + sumReasons(report.totals.byReason));
  assert.equal(report.totals.entities, names.length);

  const hand = host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'NotaPort', extension: '.defs.ts' })];
  assert.equal(hand.status, 'changed');
  assert.match(hand.content, /hand/);
  const stale = host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'OldThingPort', extension: '.defs.ts' })];
  assert.equal(stale.status, 'deleted');

  const again = await agent.beforePromptStep!(meta(), ctx, parent, step, 2);
  const againStatus = again.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(againStatus?.status, 'completed', againStatus?.traceMsg);
  assert.equal(hand.status, 'changed');
  assert.equal(Object.values(host.files).filter(file => file.folder === folder && file.status === 'deleted').map(file => file.shortName).join(','), 'OldThingPort');
});

test('d1_472 s1r2: /fase1 fails on a shared function name and writes nothing', async () => {
  const host = installStudio();
  const entity = [
    'export const definition = {',
    '  "entityId": "Peca",',
    '  "capabilities": { "update.row": "grava", "update_row": "outra grava" }',
    '} as const;',
    '',
  ].join('\n');
  seed(host.files, { project: PROJECT, level: 4, folder: 'peca/ontology', shortName: 'Peca', extension: '.defs.ts' }, entity);
  const agent = createAgent();
  const command = '@@agentDefsL1 peca /fase1';
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const step = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg ?? '', /update_row names both update\.row and update_row/u);
  assert.equal(Object.values(host.files).filter(file => file.level === 1).length, 0);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: 'peca/pipeline/agentDefsL1', shortName: 'fase1', extension: '.json' })], undefined);
});

test('d1_471 s3: /fase1 refuses an extra argument and a file without the mark', async () => {
  const host = installStudio();
  seedTree(host.files, INPUT, '');
  const agent = createAgent();
  const extra = await agent.beforePromptImplicit!(meta(), context('@@agentDefsL1 modulo /fase1 extra'), '@@agentDefsL1 modulo /fase1 extra');
  const extraSteps = extra.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(extraSteps.length, 1);
  assert.equal(extraSteps[0].step.planning?.planId, 'status');
  assert.equal(extra.some(intent => intent.type === 'prompt_ready'), false);

  const folder = `${MODULE}/layer_2_application/ports`;
  seed(host.files, { project: PROJECT, level: 1, folder, shortName: 'VeiculoPort', extension: '.defs.ts' }, 'export const definition = { owner: "hand" } as const;\n');
  const command = `@@agentDefsL1 ${MODULE} /fase1`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const step = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.match(status?.traceMsg ?? '', /refuses to overwrite/);
  assert.equal(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase1', extension: '.json' })], undefined);
  assert.equal(Object.values(host.files).filter(file => file.folder === folder && file.shortName !== 'VeiculoPort').length, 0);
  assert.match(host.files[fileKey({ project: PROJECT, level: 1, folder, shortName: 'VeiculoPort', extension: '.defs.ts' })].content, /hand/);
});
