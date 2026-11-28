/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/external15/externalDispatch.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_EXTERNAL_AGENT_NAME } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { modelDispatcherAgent } from '/_102021_/l2/agentMaterializeL1/helpers/m12ModelUnits.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { EXTERNAL_SPEC } from '/_102021_/l2/agentMaterializeL1/steps/external15/agentM12ExternalUnit.js';
import { ADAPTER_SPEC } from '/_102021_/l2/agentMaterializeL1/steps/adapter17/agentM12AdapterUnit.js';
import { M12_ADAPTER_AGENT_NAME } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { fileRef } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { sha256Text, writeUnitStatus, type M12UnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { declarationGrewOnly, externalFacts } from '/_102021_/l2/agentMaterializeL1/steps/external15/declaration.js';

const PROJECT = 102099;
const MODULE = 'codeReview';
const FOLDER = `${MODULE}/layer_1_external/connections`;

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

function put(files: Record<string, FakeFile>, project: number, folder: string, shortName: string, extension: string, content: string): void {
  const info = { project, level: 1, folder, shortName, extension };
  const file: FakeFile = { ...info, status: 'changed', content, getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
  files[keyOf(info)] = file;
}

function def(secret: boolean): string {
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'externalConnection', artifactId: 'repoHost', moduleName: MODULE, status: 'pending', dependencies: [],
    data: {
      systemId: 'repoHost', title: 'Repository host', description: 'Where the code lives.',
      settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads it.', secret }],
      operations: [{ operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' }],
    },
  };
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${FOLDER}/repoHost.defs.ts`);
  assert.ok('source' in rendered);
  return rendered.source;
}

async function dispatch(secret: boolean): Promise<{ intents: Array<Record<string, unknown>>; files: Record<string, FakeFile> }> {
  const files: Record<string, FakeFile> = {};
  install(files);
  put(files, PROJECT, FOLDER, 'repoHost', '.defs.ts', def(secret));
  const agent = modelDispatcherAgent(M12_EXTERNAL_AGENT_NAME, 'test', EXTERNAL_SPEC);
  const intents = await agent.beforePromptStep!(
    { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta,
    { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as mls.msg.ExecutionContext,
    { stepId: 1 } as mls.msg.AIAgentStep,
    { stepId: 2, prompt: '' } as mls.msg.AIAgentStep,
    0,
    JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false }),
  ) as Array<Record<string, unknown>>;
  return { intents, files };
}

void test('d1_213: a system with a serve and no secret setting is not sent to the model: the unit stops blocked with its own code', async () => {
  const { intents, files } = await dispatch(false);
  assert.equal(intents.some(item => item.type === 'add-step'), false, 'no worker, so no repair');
  const receipt = Object.values(files).find(item => item.extension === '.json' && item.shortName === 'repoHost');
  const status = JSON.parse(receipt?.content ?? '{}') as { status?: string; code?: string; diagnostic?: string };
  assert.deepEqual([status.status, status.code], ['blocked', 'EXTERNAL_SERVE_WITHOUT_SECRET']);
  assert.match(status.diagnostic ?? '', /System repoHost: operation changePushed is a serve/u);
});

void test('d1_213: the same system with a secret setting is dispatched to the model', async () => {
  const { intents } = await dispatch(true);
  const workers = intents.filter(item => item.type === 'add-step');
  assert.equal(workers.length, 1);
  assert.equal((workers[0].step as { agentName?: string }).agentName, 'agentM12ExternalUnit');
});

async function dispatchAdapter(withDeclaration: boolean): Promise<{ intents: Array<Record<string, unknown>>; files: Record<string, FakeFile> }> {
  const files: Record<string, FakeFile> = {};
  install(files);
  put(files, PROJECT, FOLDER, 'repoHost', '.defs.ts', def(true));
  if (withDeclaration) put(files, PROJECT, FOLDER, 'repoHost', '.ts', 'export default {};');
  const agent = modelDispatcherAgent(M12_ADAPTER_AGENT_NAME, 'test', ADAPTER_SPEC);
  const intents = await agent.beforePromptStep!(
    { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta,
    { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as mls.msg.ExecutionContext,
    { stepId: 1 } as mls.msg.AIAgentStep,
    { stepId: 2, prompt: '' } as mls.msg.AIAgentStep,
    0,
    JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false }),
  ) as Array<Record<string, unknown>>;
  return { intents, files };
}

void test('d1_209: the adapter phase dispatches the adapter unit of a system once its declaration exists, and blocks it before', async () => {
  const ready = await dispatchAdapter(true);
  const workers = ready.intents.filter(item => item.type === 'add-step');
  assert.equal(workers.length, 1, 'the adapter unit is a unit of the adapter layer');
  assert.equal((workers[0].step as { agentName?: string }).agentName, 'agentM12AdapterUnit');
  assert.equal((workers[0].step as { planning?: { planId?: string } }).planning?.planId, `adapter17-${MODULE}-repoHostAdapter-1`);
  const early = await dispatchAdapter(false);
  assert.equal(early.intents.some(item => item.type === 'add-step'), false);
  const receipt = Object.values(early.files).find(item => item.extension === '.json' && item.shortName === 'repoHostAdapter');
  assert.equal(JSON.parse(receipt?.content ?? '{}').status, 'blocked');
});

// d1_353 s2: a def that only GREW (an operation added, nothing taken out or changed) repairs the declaration on disk instead of writing it again; no model is called here.
type Op = { operationId: string; direction: string; description: string };
const PUSHED: Op = { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' };
const STATUS: Op = { operationId: 'getStatus', direction: 'call', description: 'Reads the status.' };

function defOf(operations: Op[], settingDescription = 'Reads it.'): string {
  const definition: M1Definition = {
    schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'externalConnection', artifactId: 'repoHost', moduleName: MODULE, status: 'pending', dependencies: [],
    data: { systemId: 'repoHost', title: 'Repository host', description: 'Where the code lives.', settings: [{ id: 'accessKey', title: 'Access key', description: settingDescription, secret: true }], operations },
  };
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${FOLDER}/repoHost.defs.ts`);
  assert.ok('source' in rendered);
  return rendered.source;
}

function declarationOf(operations: Op[]): string {
  const value = { schemaVersion: 'external-system-v1', systemId: 'repoHost', title: 'Repository host', description: 'Where the code lives.', settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads it.', secret: true }], operations: operations.map(item => ({ ...item, ...(item.direction === 'serve' ? { verify: { kind: 'token' } } : {}) })) };
  return `// declaration\nexport default ${JSON.stringify(value, null, 2)};\n`;
}

/** A declaration generated earlier (its receipt has the halves and the bytes it recorded), then the def moves to `next`; the run is a target or a scope. */
async function dispatchMoved(oldOps: Op[], nextDef: string, run: Record<string, unknown>, edit?: (text: string) => string): Promise<{ workers: Array<{ attempt?: number }>; files: Record<string, FakeFile> }> {
  // The session map of m12Io serves the bytes a phase wrote before the stor: one case's text must not reach the next.
  (globalThis as { __agentMaterializeL1Memory?: Map<string, string> }).__agentMaterializeL1Memory?.clear();
  const files: Record<string, FakeFile> = {};
  install(files);
  const text = declarationOf(oldOps);
  put(files, PROJECT, FOLDER, 'repoHost', '.defs.ts', defOf(oldOps));
  put(files, PROJECT, FOLDER, 'repoHost', '.ts', text);
  const agent = modelDispatcherAgent(M12_EXTERNAL_AGENT_NAME, 'test', EXTERNAL_SPEC);
  const send = async (args: Record<string, unknown>) => agent.beforePromptStep!(
    { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta,
    { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as mls.msg.ExecutionContext,
    { stepId: 1 } as mls.msg.AIAgentStep, { stepId: 2, prompt: '' } as mls.msg.AIAgentStep, 0,
    JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: false, ...args }),
  ) as Promise<Array<Record<string, unknown>>>;
  await send({}); await send({});
  const receipt = Object.values(files).find(item => item.extension === '.json' && item.shortName === 'repoHost') as FakeFile;
  const { schemaVersion: _v, updatedAt: _u, ...status } = JSON.parse(receipt.content) as M12UnitStatus;
  assert.ok(status.inputParts, 'the receipt has the halves');
  const declaration = Object.values(files).find(item => item.extension === '.ts' && item.shortName === 'repoHost') as FakeFile;
  await writeUnitStatus(PROJECT, MODULE, { ...status, status: 'done', outputs: { [fileRef({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.ts' })]: await sha256Text(text) } });
  if (edit) declaration.content = edit(declaration.content);
  (Object.values(files).find(item => item.extension === '.defs.ts') as FakeFile).content = nextDef;
  const intents = await send(run);
  return { workers: intents.filter(item => item.type === 'add-step').map(item => JSON.parse((item.step as { prompt?: string }).prompt ?? '{}') as { attempt?: number }), files };
}

const BY_TARGET = { scope: '', target: fileRef({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.defs.ts' }), force: true, scratch: false };

void test('d1_353 s2: the def only gained an operation: the declaration on disk goes to the repair with what it lacks, not from scratch (target and scope)', async () => {
  for (const run of [BY_TARGET, { scope: MODULE }]) {
    const { workers, files } = await dispatchMoved([PUSHED], defOf([PUSHED, STATUS]), run);
    assert.deepEqual(workers.map(item => item.attempt), [2], JSON.stringify(run));
    const receipt = JSON.parse((Object.values(files).find(item => item.extension === '.json' && item.shortName === 'repoHost') as FakeFile).content) as { code: string; diagnostic: string };
    assert.equal(receipt.code, 'MODEL_REPAIR');
    assert.match(receipt.diagnostic, /Operation getStatus of the L4 is not in the declaration/u);
    const draft = Object.values(files).find(item => item.shortName === 'repoHost_code');
    assert.equal(draft?.content, declarationOf([PUSHED]), 'the repair starts from the file on disk');
  }
});

void test('d1_353 s2: anything but growth is generated as before (a target): a text of an operation that moved, an operation taken out, a hand edit, a file that cannot be read', async () => {
  const moved = (description: string): Op[] => [{ ...PUSHED, description }, STATUS];
  assert.deepEqual((await dispatchMoved([PUSHED], defOf(moved('A change landed.')), BY_TARGET)).workers.map(item => item.attempt), [1], 'text of an old operation moved');
  assert.deepEqual((await dispatchMoved([PUSHED, STATUS], defOf([PUSHED]), BY_TARGET)).workers.map(item => item.attempt), [1], 'operation taken out');
  assert.deepEqual((await dispatchMoved([PUSHED], defOf([PUSHED, STATUS]), BY_TARGET, text => `${text}// by hand\n`)).workers.map(item => item.attempt), [1], 'hand edit');
  assert.deepEqual((await dispatchMoved([PUSHED], defOf([PUSHED, STATUS]), BY_TARGET, () => 'export default {')).workers.map(item => item.attempt), [1], 'unreadable file');
  // The same moves under a scope run: reused (a scope never rewrites a file that exists).
  assert.deepEqual((await dispatchMoved([PUSHED], defOf(moved('A change landed.')), { scope: MODULE })).workers, []);
});

void test('d1_353 s2: a setting text that moved with the new operation is still growth (the code writes the settings, the model never types them)', async () => {
  assert.deepEqual((await dispatchMoved([PUSHED], defOf([PUSHED, STATUS], 'Reads the repository.'), BY_TARGET)).workers.map(item => item.attempt), [2]);
});

void test('d1_353 s2: declarationGrewOnly reads the old def from the declaration (nothing to compare when there is no operation to add)', () => {
  const facts = externalFacts({ systemId: 'repoHost', title: 'Repository host', description: 'Where the code lives.', settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads it.', secret: true }], operations: [PUSHED, STATUS] });
  assert.equal(declarationGrewOnly(declarationOf([PUSHED]), facts), true);
  assert.equal(declarationGrewOnly(declarationOf([PUSHED, STATUS]), facts), false, 'nothing new');
  assert.equal(declarationGrewOnly(declarationOf([]), facts), false, 'an empty declaration is written, not repaired');
  assert.equal(declarationGrewOnly(declarationOf([{ ...PUSHED, direction: 'call' }]), facts), false, 'a direction moved');
});
