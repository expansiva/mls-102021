/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usecases40/eventPublishDispatch.test.ts" enhancement="_blank"/>

// d1_434: a usecase that depends on another usecase of the same batch waits for the next wave (a step added after the workers of this one) instead of being `BLOCKED_BY`; a dependency that failed still blocks it;
// with no dependency inside the batch there is one wave only.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { buildM12PlannedSteps as planSteps } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { createAgent as domainAgent } from '/_102021_/l2/agentMaterializeL1/steps/domain10/agentM12Domain.js';
import { createAgent as persistenceAgent } from '/_102021_/l2/agentMaterializeL1/steps/persistence20/agentM12Persistence.js';
import { createAgent as usecasesAgent } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/agentM12Usecases.js';
import { createAgent as usecaseUnitAgent } from '/_102021_/l2/agentMaterializeL1/steps/usecases40/agentM12UsecaseUnit.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';

const PROJECT = 102099;
const MODULE = 'repoHost';

interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(files: Record<string, FakeFile>): void {
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo) => {
        const key = keyOf(info);
        if (!files[key]) {
          const file: FakeFile = { ...info, status: 'new', content: '', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
          files[key] = file;
        }
        return files[key];
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
}

function put(files: Record<string, FakeFile>, folder: string, shortName: string, extension: string, content: string): void {
  const info = { project: PROJECT, level: 1, folder, shortName, extension };
  const file: FakeFile = { ...info, status: 'changed', content, getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
  files[keyOf(info)] = file;
}

function putDef(files: Record<string, FakeFile>, folder: string, definition: M1Definition, fileName = definition.artifactId): void {
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${folder}/${fileName}.defs.ts`);
  assert.ok('source' in rendered, 'issues' in rendered ? rendered.issues.join(' ') : '');
  if ('source' in rendered) put(files, folder, fileName, '.defs.ts', rendered.source);
}

function def(artifactType: string, artifactId: string, data: Record<string, unknown>, dependencies: string[] = []): M1Definition {
  return { schemaVersion: M1_DEFINITION_SCHEMA, artifactType, artifactId, moduleName: MODULE, status: 'pending', dependencies, data } as M1Definition;
}

const meta = { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta;
const context = { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as unknown as mls.msg.ExecutionContext;
const parent = { stepId: 1 } as mls.msg.AIAgentStep;
type Hook = (a: IAgentMeta, c: mls.msg.ExecutionContext, p: mls.msg.AIAgentStep, s: mls.msg.AIAgentStep, h: number, args?: string) => Promise<Array<Record<string, any>>>;


const usecaseFolder = `${MODULE}/layer_2_application/usecases`;
const defRefOf = (name: string): string => `_${PROJECT}_/l1/${usecaseFolder}/${name}.defs.ts`;

function seed(files: Record<string, FakeFile>, dependsOn: string[]): void {
  putDef(files, `${MODULE}/layer_3_domain/entities`, def('domainEntity', 'RepositoryChange', {
    entityId: 'RepositoryChange',
    storageTarget: 'moduleDatabase',
    fields: [{ name: 'id', type: 'uuid', derived: true }, { name: 'version', type: 'integer', derived: true }, { name: 'changedAt', type: 'timestamp' }],
    lifecycle: { states: [], transitions: [] },
    invariants: [],
    imports: [],
  }), 'repositoryChange');
  putDef(files, `${MODULE}/layer_2_application/ports`, def('repositoryPort', 'RepositoryChangeRepository', {
    entityId: 'RepositoryChange',
    interfaceName: 'RepositoryChangeRepository',
    methods: [{ name: 'create', params: ['RepositoryChange'], returns: 'RepositoryChange' }, { name: 'list', params: [], returns: 'RepositoryChange[]' }],
  }, [`_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/repositoryChange.defs.ts`]), 'repositoryChangeRepository');
  const base = [`_${PROJECT}_/l1/${MODULE}/layer_2_application/ports/repositoryChangeRepository.defs.ts`, `_${PROJECT}_/l1/${MODULE}/layer_3_domain/entities/repositoryChange.defs.ts`];
  putDef(files, usecaseFolder, def('usecase', 'listRepositoryChange', { usecaseId: 'listRepositoryChange', entityId: 'RepositoryChange', operation: 'list', rulesApplied: [], effects: [] }, base));
  putDef(files, usecaseFolder, def('usecase', 'createRepositoryChange', { usecaseId: 'createRepositoryChange', entityId: 'RepositoryChange', operation: 'create', rulesApplied: [], effects: [] }, [...base, ...dependsOn.map(defRefOf)].sort()));
}

const hook = (agent: { beforePromptStep?: unknown }, steps: mls.msg.AIAgentStep[], index: number, stepId: number) => {
  const step = { ...steps[index], stepId } as mls.msg.AIAgentStep;
  return (agent.beforePromptStep as Hook)(meta, context, parent, step, index, step.prompt);
};

async function firstWave(dependsOn: string[]) {
  const files: Record<string, FakeFile> = {};
  install(files);
  seed(files, dependsOn);
  const steps = planSteps(PROJECT, { scope: MODULE, target: '', force: false }, [{ module: MODULE, layers: ['domain', 'persistence', 'usecases'], register: false }]);
  const at = steps.findIndex(step => step.agentName === 'agentM12Usecases');
  await hook(domainAgent(), steps, steps.findIndex(step => step.agentName === 'agentM12Domain'), 10);
  await hook(persistenceAgent(), steps, steps.findIndex(step => step.agentName === 'agentM12Persistence'), 11);
  const intents = await hook(usecasesAgent(), steps, at, 12);
  return { files, steps, at, intents };
}

const workerTitles = (intents: Array<Record<string, any>>) => intents.filter(item => item.type === 'add-step' && item.step.agentName === 'agentM12UsecaseUnit').map(item => String(item.step.stepTitle)).sort();
const statusOf = (files: Record<string, FakeFile>, name: string): string => JSON.parse(Object.values(files).find(file => file.shortName === name && file.extension === '.json')?.content ?? '{}').status ?? '';

void test('d1_434: with no dependency inside the batch there is one wave and no next-wave step', async () => {
  const { intents } = await firstWave([]);
  assert.deepEqual(workerTitles(intents), ['Usecase createRepositoryChange', 'Usecase listRepositoryChange']);
  assert.equal(intents.some(item => item.type === 'add-step' && String(item.step.stepTitle).includes('next wave')), false);
});

void test('d1_434: a usecase that depends on another of the batch waits for the next wave, and goes to the model when the first is on disk', async () => {
  const { files, steps, at, intents } = await firstWave(['listRepositoryChange']);
  assert.deepEqual(workerTitles(intents), ['Usecase listRepositoryChange'], 'wave 1: only the one that depends on nothing');
  const wave = intents.find(item => item.type === 'add-step' && String(item.step.stepTitle).includes('next wave'));
  assert.ok(wave, 'a next-wave step is added under the phase step');
  assert.equal(wave.step.agentName, 'agentM12Usecases');
  assert.deepEqual(JSON.parse(wave.step.prompt).only, ['createRepositoryChange']);
  assert.deepEqual(wave.step.planning.dependsOn, intents.filter(item => item.type === 'add-step' && item.step.agentName === 'agentM12UsecaseUnit').map(item => item.step.planning.planId), 'it waits for the workers of wave 1');
  assert.notEqual(statusOf(files, 'createRepositoryChange'), 'blocked', 'the one that waits is not BLOCKED_BY');
  // The worker of wave 1 wrote its output; wave 2 sends the dependent one.
  put(files, usecaseFolder, 'listRepositoryChange', '.ts', 'export async function listRepositoryChange(): Promise<unknown[]> { return []; }\n');
  const second = await hook(usecasesAgent(), [...steps.slice(0, at), { ...steps[at], prompt: wave.step.prompt } as mls.msg.AIAgentStep, ...steps.slice(at + 1)], at, 13);
  assert.deepEqual(workerTitles(second), ['Usecase createRepositoryChange'], 'wave 2: the dependent one');
  assert.equal(second.some(item => item.type === 'add-step' && String(item.step.stepTitle).includes('next wave')), false, 'no third wave');
});

void test('d1_434: a dependency that did not produce the output still blocks the one that waited', async () => {
  const { files, steps, at, intents } = await firstWave(['listRepositoryChange']);
  const wave = intents.find(item => item.type === 'add-step' && String(item.step.stepTitle).includes('next wave'));
  assert.ok(wave);
  // The worker of wave 1 failed: no output on disk.
  const second = await hook(usecasesAgent(), [...steps.slice(0, at), { ...steps[at], prompt: wave.step.prompt } as mls.msg.AIAgentStep, ...steps.slice(at + 1)], at, 13);
  assert.deepEqual(workerTitles(second), []);
  assert.equal(statusOf(files, 'createRepositoryChange'), 'blocked');
});
