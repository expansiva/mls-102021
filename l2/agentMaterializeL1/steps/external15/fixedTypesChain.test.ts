/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/external15/fixedTypesChain.test.ts" enhancement="_blank"/>

// d1_379: in the chain of the New Release the declaration of a system whose def moved only the prose of the system is found in `<module>_old`, goes to the model once, and what the model types is
// replaced by the types the file had (d1_257): the files that import them keep compiling. The gate here is the one of the types alone: the real one is proved by the other tests of the layer.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_EXTERNAL_AGENT_NAME } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { modelDispatcherAgent, modelWorkerAgent } from '/_102021_/l2/agentMaterializeL1/helpers/m12ModelUnits.js';
import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { EXTERNAL_SPEC } from '/_102021_/l2/agentMaterializeL1/steps/external15/agentM12ExternalUnit.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { fileRef } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { readOptional, sha256Text, writeUnitStatus, type M12UnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { externalFacts } from '/_102021_/l2/agentMaterializeL1/steps/external15/declaration.js';
import { fixedTypeProblems, fixedTypesOf } from '/_102021_/l2/agentMaterializeL1/steps/external15/fixedTypes.js';

const PROJECT = 102099;
const MODULE = 'codeReview';
const FOLDER = `${MODULE}/layer_1_external/connections`;
interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;
function install(files: Record<string, FakeFile>): void {
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files, getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo) => { const key = keyOf(info); if (!files[key]) { const file: FakeFile = { ...info, status: 'new', content: '', getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) }; files[key] = file; } return files[key]; },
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
type Op = { operationId: string; direction: string; description: string };
const PUSHED: Op = { operationId: 'changePushed', direction: 'serve', description: 'A change was pushed.' };
const STATUS: Op = { operationId: 'getStatus', direction: 'call', description: 'Reads the status.' };
function defOf(operations: Op[], systemDescription: string): string {
  const definition: M1Definition = { schemaVersion: M1_DEFINITION_SCHEMA, artifactType: 'externalConnection', artifactId: 'repoHost', moduleName: MODULE, status: 'pending', dependencies: [],
    data: { systemId: 'repoHost', title: 'Repository host', description: systemDescription, settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads it.', secret: true }], operations } };
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${FOLDER}/repoHost.defs.ts`);
  assert.ok('source' in rendered);
  return rendered.source;
}
function declarationOf(operations: Op[], systemDescription: string, types: string): string {
  const value = { schemaVersion: 'external-system-v1', systemId: 'repoHost', title: 'Repository host', description: systemDescription, settings: [{ id: 'accessKey', title: 'Access key', description: 'Reads it.', secret: true }], operations: operations.map(item => ({ ...item, inputType: item.operationId === 'getStatus' ? 'GetStatusInput' : 'ChangePushedInput', outputType: item.operationId === 'getStatus' ? 'GetStatusOutput' : 'ChangePushedOutput', ...(item.direction === 'serve' ? { verify: { kind: 'token' } } : {}) })) };
  return `// declaration\n${types}export default ${JSON.stringify(value, null, 2)};\n`;
}
const HEAD_TYPES = 'export type ChangePushedInput = { id: string };\nexport type ChangePushedOutput = { success: true } | { success: false; reason: string };\nexport type GetStatusInput = { key: string };\nexport type GetStatusOutput = { success: true; n: number } | { success: false; reason: string };\n';
const MODEL_TYPES = 'export type ChangePushedInput = { id: string };\nexport type ChangePushedOutput = { ok: true } | { ok: false; text: string };\nexport type GetStatusInput = { key: string };\nexport type GetStatusOutput = { ok: true; n: number } | { ok: false; text: string };\n';

const meta = { agentName: 'x', agentDescription: 'x', visibility: 'private' } as IAgentMeta;
const exec = { message: { orderAt: 'm', threadId: 't', content: '' }, task: { PK: 'task' } } as mls.msg.ExecutionContext;

void test('d1_379: the declaration restored from `_old` and written again by the model keeps the types it had', async () => {
  (globalThis as { __agentMaterializeL1Memory?: Map<string, string> }).__agentMaterializeL1Memory?.clear();
  const files: Record<string, FakeFile> = {};
  install(files);
  const ops = [PUSHED, STATUS];
  const head = declarationOf(ops, 'Where the code lives.', HEAD_TYPES);
  put(files, PROJECT, FOLDER, 'repoHost', '.defs.ts', defOf(ops, 'Where the code lives.'));
  put(files, PROJECT, FOLDER, 'repoHost', '.ts', head);
  const agent = modelDispatcherAgent(M12_EXTERNAL_AGENT_NAME, 'test', EXTERNAL_SPEC);
  const send = async (args: Record<string, unknown>) => agent.beforePromptStep!(meta, exec, { stepId: 1 } as mls.msg.AIAgentStep, { stepId: 2, prompt: '' } as mls.msg.AIAgentStep, 0,
    JSON.stringify({ project: PROJECT, module: MODULE, scope: MODULE, target: '', force: true, scratch: false, ...args })) as Promise<Array<Record<string, unknown>>>;
  await send({}); await send({});
  const receipt = Object.values(files).find(item => item.extension === '.json' && item.shortName === 'repoHost') as FakeFile;
  const { schemaVersion: _v, updatedAt: _u, ...status } = JSON.parse(receipt.content) as M12UnitStatus;
  await writeUnitStatus(PROJECT, MODULE, { ...status, status: 'done', outputs: { [fileRef({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.ts' })]: await sha256Text(head) } });
  // the def moves: the system description (as in the c1 of the 7th round), the operations stay
  (Object.values(files).find(item => item.extension === '.defs.ts') as FakeFile).content = defOf(ops, 'Where the code lives, and more.');
  const receiptNow = Object.values(files).find(item => item.extension === '.json' && item.shortName === 'repoHost') as FakeFile;
  put(files, PROJECT, `${MODULE}_old/layer_1_external/connections`, 'repoHost', '.ts', head);
  put(files, PROJECT, `${MODULE}_old/pipeline/agentMaterializeL1/external`, 'repoHost', '.json', receiptNow.content);
  delete files[keyOf({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.ts' })];
  delete files[keyOf({ project: PROJECT, level: 1, folder: receiptNow.folder, shortName: 'repoHost', extension: '.json' })];
  (globalThis as { __agentMaterializeL1Memory?: Map<string, string> }).__agentMaterializeL1Memory?.clear();
  const intents = await send({ scope: '', target: fileRef({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.defs.ts' }), force: true, scratch: false });
  const workers = intents.filter(item => item.type === 'add-step').map(item => item.step as { prompt?: string });
  assert.equal(workers.length, 1, 'the system text moved: the model writes the declaration once');
  // the model answer
  const worker = modelWorkerAgent('w', { ...EXTERNAL_SPEC, gate: async (ctx: never, unit: never, code: string) => fixedTypeProblems(code, fixedTypesOf((await (ctx as { read(ref: string): Promise<string | null> }).read((unit as { outputRef: string }).outputRef)), externalFacts((unit as { definition: { data: never } }).definition.data))) } as typeof EXTERNAL_SPEC);
  const answerText = declarationOf(ops, 'Where the code lives, and more.', MODEL_TYPES);
  const step = { stepId: 2, prompt: workers[0]?.prompt, interaction: { payload: [{ type: 'flexible', result: { toolName: EXTERNAL_SPEC.toolName, arguments: { code: answerText, notApplicable: [] } } }] } } as mls.msg.AIAgentStep;
  await worker.beforePromptStep!(meta, exec, { stepId: 1 } as mls.msg.AIAgentStep, step, 0);
  const out = await worker.afterPromptStep!(meta, exec, { stepId: 1 } as mls.msg.AIAgentStep, step, 0);
  assert.equal(JSON.stringify(out).includes('M12_FAILED'), false, JSON.stringify(out));
  const written = (await readOptional({ project: PROJECT, level: 1, folder: FOLDER, shortName: 'repoHost', extension: '.ts' })) ?? '<absent>';
  for (const block of HEAD_TYPES.trim().split('\n')) assert.ok(written.includes(`${block}\n`), `the type of the file before is written byte by byte: ${block}`);
  assert.equal(/ok: true/.test(written), false, 'nothing the model typed stays');
});
