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
import { readOptional, sha256Text, writeUnitStatus, type M12UnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { declarationLiteral, declarationOperationsKept, declarationProblems, externalFacts, withFixedOperationTexts } from '/_102021_/l2/agentMaterializeL1/steps/external15/declaration.js';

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
async function dispatchMoved(oldOps: Op[], nextDef: string, run: Record<string, unknown>, edit?: (text: string) => string, moveToOld = false): Promise<{ workers: Array<{ attempt?: number }>; files: Record<string, FakeFile> }> {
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
  if (moveToOld) {
    // d1_356: the effort's prepare moved the module aside: the declaration and its receipt are in `<module>_old`, nothing is in place.
    const receiptNow = Object.values(files).find(item => item.extension === '.json' && item.shortName === 'repoHost') as FakeFile;
    put(files, PROJECT, `${MODULE}_old/layer_1_external/connections`, 'repoHost', '.ts', declaration.content);
    put(files, PROJECT, `${MODULE}_old/pipeline/agentMaterializeL1/external`, 'repoHost', '.json', receiptNow.content);
    delete files[keyOf({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.ts' })];
    delete files[keyOf({ project: PROJECT, level: 1, folder: receiptNow.folder, shortName: 'repoHost', extension: '.json' })];
    (globalThis as { __agentMaterializeL1Memory?: Map<string, string> }).__agentMaterializeL1Memory?.clear();
  }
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

void test('d1_353 s2: anything but growth is generated as before (a target): the direction of an operation that moved, an operation taken out, a hand edit, a file that cannot be read', async () => {
  const moved = (direction: string): Op[] => [{ ...PUSHED, direction }, STATUS];
  assert.deepEqual((await dispatchMoved([PUSHED], defOf(moved('call')), BY_TARGET)).workers.map(item => item.attempt), [1], 'direction of an old operation moved');
  assert.deepEqual((await dispatchMoved([PUSHED, STATUS], defOf([PUSHED]), BY_TARGET)).workers.map(item => item.attempt), [1], 'operation taken out');
  assert.deepEqual((await dispatchMoved([PUSHED], defOf([PUSHED, STATUS]), BY_TARGET, text => `${text}// by hand\n`)).workers.map(item => item.attempt), [1], 'hand edit');
  assert.deepEqual((await dispatchMoved([PUSHED], defOf([PUSHED, STATUS]), BY_TARGET, () => 'export default {')).workers.map(item => item.attempt), [1], 'unreadable file');
  // The same moves under a scope run: reused (a scope never rewrites a file that exists).
  assert.deepEqual((await dispatchMoved([PUSHED], defOf(moved('call')), { scope: MODULE })).workers, []);
});

void test('d1_353 s2: a setting text that moved with the new operation is still growth (the code writes the settings, the model never types them)', async () => {
  assert.deepEqual((await dispatchMoved([PUSHED], defOf([PUSHED, STATUS], 'Reads the repository.'), BY_TARGET)).workers.map(item => item.attempt), [2]);
});

void test('d1_355 s2: declarationOperationsKept: operations kept as they were (added, or none added); a moved or removed operation, a system text that moved, an unreadable file are not', () => {
  const facts = externalFacts({ systemId: 'repoHost', title: 'Repository host', description: 'Where the code lives.', settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads it.', secret: true }], operations: [PUSHED, STATUS] });
  assert.equal(declarationOperationsKept(declarationOf([PUSHED]), facts), true, 'one added');
  assert.equal(declarationOperationsKept(declarationOf([PUSHED, STATUS]), facts), true, 'none added: only the settings (or nothing) moved');
  assert.equal(declarationOperationsKept(declarationOf([]), facts), false, 'an empty declaration is written, not repaired');
  assert.equal(declarationOperationsKept(declarationOf([{ ...PUSHED, direction: 'call' }]), facts), false, 'a direction moved');
  assert.equal(declarationOperationsKept(declarationOf([PUSHED, { ...STATUS, description: 'Other.' }]), facts), true, 'a description moved: code writes the L4 text (d1_357 s2)');
  assert.equal(declarationOperationsKept(declarationOf([PUSHED, STATUS, { operationId: 'gone', direction: 'call', description: 'Gone.' }]), facts), false, 'an operation left the def');
  assert.equal(declarationOperationsKept('export default {', facts), false);
});

// d1_355 s2: a def that moved only in its settings (the L4 marks a secret `generated`) is fixed by code over the file on disk: no model. The gate of the layer here is the one of the settings, so
// the test shows the dispatcher's path, not the whole gate of the runtime (the telegram proof runs the real one).
const SETTINGS_ONLY_SPEC = { ...EXTERNAL_SPEC, gate: async (_ctx: unknown, unit: { definition: { data: Record<string, unknown> } }, code: string) => declarationProblems(code, externalFacts(unit.definition.data), '// declaration').filter(problem => problem.startsWith('settings must be exactly')) } as typeof EXTERNAL_SPEC;

async function dispatchSettingsMoved(nextDef: string, run: Record<string, unknown>, spec: typeof EXTERNAL_SPEC): Promise<{ workers: Array<{ attempt?: number }>; files: Record<string, FakeFile> }> {
  const original = EXTERNAL_SPEC.gate;
  try {
    Object.assign(EXTERNAL_SPEC, { gate: spec.gate });
    return await dispatchMoved([PUSHED], nextDef, run);
  } finally {
    Object.assign(EXTERNAL_SPEC, { gate: original });
  }
}

const declarationText = (files: Record<string, FakeFile>): string => (Object.values(files).find(item => item.extension === '.ts' && item.shortName === 'repoHost') as FakeFile).content;

void test('d1_355 s2: the def moved only in its settings: the file on disk is fixed by code (no worker), the settings are the def\'s, the mark is written, the receipt is done', async () => {
  for (const run of [BY_TARGET, { scope: MODULE }]) {
    const moved = defOf([PUSHED], 'Reads the repository.').replace('"secret": true', '"secret": true,\n        "generated": true');
    const { workers, files } = await dispatchSettingsMoved(moved, run, SETTINGS_ONLY_SPEC);
    assert.deepEqual(workers, [], JSON.stringify(run));
    const literal = declarationLiteral(declarationText(files)) as { value: { settings: Array<Record<string, unknown>>; operations: Array<Record<string, unknown>> } };
    assert.deepEqual(literal.value.settings, [{ id: 'accessKey', title: 'Access key', description: 'Reads the repository.', secret: true, generated: true }]);
    assert.deepEqual(literal.value.operations.map(item => item.operationId), ['changePushed'], 'the operations are the file\'s own');
    const receipt = JSON.parse((Object.values(files).find(item => item.extension === '.json' && item.shortName === 'repoHost') as FakeFile).content) as { status: string; inputParts?: { imports?: string } };
    assert.equal(receipt.status, 'done');
    assert.ok(receipt.inputParts?.imports !== undefined, 'the halves follow the file');
  }
});

void test('d1_355 s2: a settings move together with an operation the file lacks: the code writes the settings, the rest goes to the repair from the file', async () => {
  const moved = defOf([PUSHED, STATUS], 'Reads the repository.');
  const { workers } = await dispatchSettingsMoved(moved, BY_TARGET, { ...EXTERNAL_SPEC, gate: async (_c: unknown, unit: { definition: { data: Record<string, unknown> } }, code: string) => declarationProblems(code, externalFacts(unit.definition.data), '// declaration').filter(problem => /^settings must|^Operation getStatus of the L4 is not/u.test(problem)) } as typeof EXTERNAL_SPEC);
  assert.deepEqual(workers.map(item => item.attempt), [2]);
});

void test('d1_355 s2: an operation whose direction moved is still written again (a target), even when the settings moved too', async () => {
  const moved = defOf([{ ...PUSHED, direction: 'call' }], 'Reads the repository.');
  const { workers } = await dispatchSettingsMoved(moved, BY_TARGET, SETTINGS_ONLY_SPEC);
  assert.deepEqual(workers.map(item => item.attempt), [1]);
});

// d1_356: in the effort's run the module is moved to `<module>_old` before `/run` holds for the declaration, so nothing is in place when the connection is materialized.
void test('d1_356: the declaration is found in `<module>_old`: a def that moved only in its settings gets it back, fixed by code, with no worker; `_old` is left as it was', async () => {
  const moved = defOf([PUSHED], 'Reads the repository.').replace('"secret": true', '"secret": true,\n        "generated": true');
  const original = EXTERNAL_SPEC.gate;
  try {
    Object.assign(EXTERNAL_SPEC, { gate: SETTINGS_ONLY_SPEC.gate });
    const { workers, files } = await dispatchMoved([PUSHED], moved, BY_TARGET, undefined, true);
    assert.deepEqual(workers, []);
    // The file is created in place (the bytes the run wrote are what `readOptional` serves).
    const written = await readOptional({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.ts' });
    const literal = declarationLiteral(written ?? '') as { value: { settings: Array<Record<string, unknown>>; operations: Array<Record<string, unknown>> } };
    assert.deepEqual(literal.value.settings, [{ id: 'accessKey', title: 'Access key', description: 'Reads the repository.', secret: true, generated: true }]);
    assert.deepEqual(literal.value.operations.map(item => item.operationId), ['changePushed']);
    const old = Object.values(files).find(item => item.folder.startsWith(`${MODULE}_old`) && item.extension === '.ts') as FakeFile;
    assert.equal(old.content, declarationOf([PUSHED]), 'the old file is read, never written');
  } finally {
    Object.assign(EXTERNAL_SPEC, { gate: original });
  }
});

void test('d1_356: from `_old` too, an operation that moved is written again from nothing, a hand-edited old file is not trusted, and an operation added is repaired from the old file', async () => {
  const original = EXTERNAL_SPEC.gate;
  try {
    Object.assign(EXTERNAL_SPEC, { gate: SETTINGS_ONLY_SPEC.gate });
    assert.deepEqual((await dispatchMoved([PUSHED], defOf([{ ...PUSHED, direction: 'call' }]), BY_TARGET, undefined, true)).workers.map(item => item.attempt), [1], 'operation moved');
    assert.deepEqual((await dispatchMoved([PUSHED], defOf([PUSHED], 'Reads the repository.'), BY_TARGET, text => `${text}// by hand\n`, true)).workers.map(item => item.attempt), [1], 'old file edited by hand');
  } finally {
    Object.assign(EXTERNAL_SPEC, { gate: original });
  }
  const added = await dispatchMoved([PUSHED], defOf([PUSHED, STATUS]), BY_TARGET, undefined, true);
  assert.deepEqual(added.workers.map(item => item.attempt), [2], 'operation added: repair from the old file');
  assert.equal(Object.values(added.files).find(item => item.shortName === 'repoHost_code')?.content, declarationOf([PUSHED]), 'the repair starts from the old file');
});

// d1_357 s2: the description of an operation is the L4's text, written into the declaration by code. A def that moved only the description of an operation does not call the model, whether the file is in place or in `_old`.
const TEXT_GATE = async (_ctx: unknown, unit: { definition: { data: Record<string, unknown> } }, code: string): Promise<string[]> => declarationProblems(code, externalFacts(unit.definition.data), '// declaration').filter(problem => /^settings must|^Operation \w+: description must be the one of the L4/u.test(problem));

async function withTextGate<T>(body: () => Promise<T>): Promise<T> {
  const original = EXTERNAL_SPEC.gate;
  try {
    Object.assign(EXTERNAL_SPEC, { gate: TEXT_GATE });
    return await body();
  } finally {
    Object.assign(EXTERNAL_SPEC, { gate: original });
  }
}

void test('d1_357 s2: the def moved only the description of an operation: the file is fixed by code (no worker) in place and from `_old`, and the other members of the operation stay', async () => {
  const moved = defOf([{ ...PUSHED, description: 'A change landed on the host.' }]);
  for (const [name, run, fromOld] of [['target', BY_TARGET, false], ['scope', { scope: MODULE }, false], ['target from _old', BY_TARGET, true]] as const) {
    const { workers, files } = await withTextGate(() => dispatchMoved([PUSHED], moved, run, undefined, fromOld));
    assert.deepEqual(workers, [], name);
    const written = await readOptional({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.ts' });
    const literal = declarationLiteral(written ?? declarationText(files)) as { value: { operations: Array<Record<string, unknown>> } };
    assert.equal(literal.value.operations[0].description, 'A change landed on the host.', name);
    assert.deepEqual(literal.value.operations[0].verify, { kind: 'token' }, `${name}: what the model analysed stays`);
  }
});

void test('d1_357 s2: withFixedOperationTexts writes the L4 text by operationId, leaves an operation the L4 does not have, and an unreadable file', () => {
  const facts = externalFacts({ systemId: 'repoHost', title: 'Repository host', description: 'Where the code lives.', settings: [], operations: [{ ...PUSHED, description: 'New text.' }] });
  const fixed = declarationLiteral(withFixedOperationTexts(declarationOf([PUSHED, { operationId: 'extra', direction: 'call', description: 'Kept.' }]), facts)) as { value: { operations: Array<Record<string, unknown>> } };
  assert.deepEqual(fixed.value.operations.map(item => [item.operationId, item.description]), [['changePushed', 'New text.'], ['extra', 'Kept.']]);
  assert.equal(withFixedOperationTexts('export default {', facts), 'export default {');
});
