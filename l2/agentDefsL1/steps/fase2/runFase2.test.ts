/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase2/runFase2.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1/agentDefsL1.js';
import { assemblePort } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { definitionIssues } from '/_102021_/l2/helpers/l1Defs/definition.js';
import type { Fase2Report } from '/_102021_/l2/agentDefsL1/steps/fase2/runFase2.js';

const INPUT = fileURLToPath(new URL('../../fixtures/manutencaoFrota/input/l4/', import.meta.url));
const PROJECT = 102047;
const MODULE = 'manutencaoFrota';
const TABLES = ['Abastecimento', 'OrdemManutencao', 'PlanoManutencao'];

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

function entityFiles(): string[] {
  return readdirSync(path.join(INPUT, MODULE, 'ontology')).filter(name => name.endsWith('.defs.ts') && name !== 'index.defs.ts').sort();
}

test('d1_473 s1: /fase2 writes 3 tables and 5 adapters, copies the port functions, and calls no model', async () => {
  const host = installStudio();
  seedTree(host.files, INPUT, '');
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase2`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  assert.equal(opened.some(intent => intent.type === 'prompt_ready'), false);
  const steps = opened.filter((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(steps.length, 1);
  assert.equal(steps[0].step.planning?.planId, 'fase2');
  const step = steps[0].step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  assert.equal(prepared.some(intent => intent.type === 'prompt_ready'), false);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'completed', status?.traceMsg);

  const names = entityFiles().map(name => name.replace(/\.defs\.ts$/u, ''));
  const tableFolder = `${MODULE}/layer_1_external/persistence`;
  const adapterFolder = `${MODULE}/layer_1_external/adapters`;
  const tables = Object.values(host.files).filter(file => file.folder === tableFolder && file.status !== 'deleted' && file.shortName.endsWith('Table'));
  const adapters = Object.values(host.files).filter(file => file.folder === adapterFolder && file.status !== 'deleted' && file.shortName.endsWith('Adapter'));
  assert.deepEqual(tables.map(file => file.shortName).sort(), TABLES.map(name => `${name}Table`));
  assert.deepEqual(adapters.map(file => file.shortName).sort(), names.map(name => `${name}Adapter`));

  for (const name of names) {
    const source = readFileSync(path.join(INPUT, MODULE, 'ontology', `${name}.defs.ts`), 'utf8');
    const entity = parseDefinition(source);
    const expected = assemblePort(MODULE, entity, null, {
      project: PROJECT,
      sourceFile: `l4/${MODULE}/ontology/${name}.defs.ts`,
      entities: names.map(id => parseDefinition(readFileSync(path.join(INPUT, MODULE, 'ontology', `${id}.defs.ts`), 'utf8'))),
    });
    const adapter = parseDefinition(host.files[fileKey({ project: PROJECT, level: 1, folder: adapterFolder, shortName: `${name}Adapter`, extension: '.defs.ts' })].content);
    assert.deepEqual(definitionIssues(adapter), [], name);
    const data = adapter.data as { functions: Array<{ capability: string; function: string; params: unknown; returns: string; writes?: string[]; missingFromL4?: string[]; missingFromCatalog?: string[]; calls?: unknown }>; family: string; binding: { kind: string }; roleTag?: string; subtype?: string; fieldMap?: unknown; mdmTargets?: Array<{ entityId: string }> };
    assert.deepEqual(data.functions.map(fn => fn.function), expected.port.data.functions.map(fn => fn.function), name);
    for (let index = 0; index < data.functions.length; index += 1) {
      const got = data.functions[index];
      const want = expected.port.data.functions[index];
      assert.deepEqual(got.params, want.params, `${name}.${got.function}`);
      assert.equal(got.returns, want.returns, `${name}.${got.function}`);
      // d1_473 s4c: the port `writes` stay. The adapter adds `writes` for create, update, register and inactivate.
      if (want.writes || !['create', 'update', 'register.createOrAttach', 'inactivate'].includes(want.capability)) {
        assert.deepEqual(got.writes, want.writes, `${name}.${got.function}`);
      } else {
        assert.equal(want.writes, undefined, `${name}.${got.function} port`);
        assert.ok(got.writes && got.writes.length > 0, `${name}.${got.function} adapter writes`);
      }
      // d1_473 s4: what the port says is missing is on the adapter entry too, so the model does not invent it.
      // d1_473 s4d3: register without a lookup key adds `lookupKey` on the adapter only. The port stays as it is.
      const lookup = got.capability === 'register.createOrAttach' && !(want.missingFromL4 ?? []).includes('lookupKey')
        ? ['lookupKey']
        : [];
      const expectedMissing = [...(want.missingFromL4 ?? []), ...lookup];
      assert.deepEqual(got.missingFromL4, expectedMissing.length > 0 ? expectedMissing : undefined, `${name}.${got.function}`);
      assert.deepEqual(got.missingFromCatalog, want.missingFromCatalog, `${name}.${got.function}`);
      assert.equal('calls' in got, false, got.function);
    }
    if (TABLES.includes(name)) {
      assert.equal(data.binding.kind, 'table', name);
      assert.equal(data.roleTag, undefined, name);
      assert.equal(data.subtype, undefined, name);
      assert.equal(data.fieldMap, undefined, name);
    } else {
      assert.equal(data.binding.kind, 'mdm', name);
      assert.equal(data.roleTag, `${MODULE}.${name}`, name);
      assert.equal(typeof data.subtype, 'string', name);
    }
    const deps = adapter.dependencies as string[];
    assert.equal(deps.includes(`_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/${name}Port.defs.ts`), true, name);
  }

  const veiculo = parseDefinition(host.files[fileKey({ project: PROJECT, level: 1, folder: adapterFolder, shortName: 'VeiculoAdapter', extension: '.defs.ts' })].content);
  const veiculoData = veiculo.data as { fieldMap: Array<{ from: string; to: string }>; missingFromRuntime?: string[] };
  assert.deepEqual(veiculoData.fieldMap.map(entry => [entry.from, entry.to]), [
    ['identification.name', 'name'],
    ['identification.countryCode', 'countryCode'],
    ['assetVehicle.plate', 'plate'],
    ['assetVehicle.model', 'model'],
    ['assetVehicle.year', 'year'],
    ['manutencaoFrota.motoristaId', 'manutencaoFrota.motoristaId'],
  ]);
  assert.equal(veiculoData.missingFromRuntime, undefined);
  const motorista = parseDefinition(host.files[fileKey({ project: PROJECT, level: 1, folder: adapterFolder, shortName: 'MotoristaAdapter', extension: '.defs.ts' })].content);
  const motoristaMap = (motorista.data as { fieldMap: Array<{ from: string; to: string }> }).fieldMap;
  assert.deepEqual(motoristaMap.map(entry => [entry.from, entry.to]), [['identification.name', 'name']]);
  const abastecimento = parseDefinition(host.files[fileKey({ project: PROJECT, level: 1, folder: adapterFolder, shortName: 'AbastecimentoAdapter', extension: '.defs.ts' })].content);
  const targets = (abastecimento.data as { mdmTargets: Array<{ entityId: string; roleTag: string }> }).mdmTargets;
  assert.equal(targets[0].entityId, 'Veiculo');
  assert.equal(targets[0].roleTag, 'manutencaoFrota.Veiculo');

  const report = JSON.parse(host.files[fileKey({ project: PROJECT, level: 1, folder: `${MODULE}/pipeline/agentDefsL1`, shortName: 'fase2', extension: '.json' })].content) as Fase2Report;
  assert.equal(report.calls, 0);
  assert.deepEqual(report.tables, TABLES);
  assert.equal(report.adapters.length, names.length);
  assert.ok(report.notes.some(note => note.startsWith('Veiculo.register_createOrAttach:') && /lookup key/u.test(note)), report.notes.join('\n'));
});

test('d1_473 s1: a port without an entity writes nothing', async () => {
  const host = installStudio();
  seedTree(host.files, INPUT, '');
  seed(host.files, {
    project: PROJECT,
    level: 1,
    folder: `${MODULE}/layer_2_application/ports`,
    shortName: 'GhostPort',
    extension: '.defs.ts',
  }, 'export const definition = { "data": { "entityId": "Ghost", "generatedBy": "agentDefsL1" } } as const;\n');
  const agent = createAgent();
  const command = `@@agentDefsL1 ${MODULE} /fase2 extra`;
  const refused = await agent.beforePromptImplicit!(meta(), context(command), command);
  const refusedStep = refused.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(refusedStep?.step.planning?.planId, 'status');
  assert.match(String((refusedStep?.step as { result?: string }).result ?? ''), /extra/);

  const run = `@@agentDefsL1 ${MODULE} /fase2`;
  const ctx = context(run);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, run);
  const step = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  const status = prepared.find((intent): intent is mls.msg.AgentIntentUpdateStatus => intent.type === 'update-status');
  assert.equal(status?.status, 'failed');
  assert.equal(Object.values(host.files).some(file => file.shortName.endsWith('Table') || file.shortName.endsWith('Adapter')), false);
});
