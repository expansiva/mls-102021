/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/dryTop.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { M1_DEFINITION_SCHEMA, renderDefinition, type M1Definition } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { createAgent } from '/_102021_/l2/agentMaterializeL1/agentMaterializeL1.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('l1adapters06', readFileSync(fileURLToPath(new URL('./steps/l1adapters06/prompt.md', import.meta.url)), 'utf8'));

const PROJECT = 102097;
const MODULE = 'shelf';
interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo) => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  (globalThis as { mls: unknown }).mls = {
    actualProject: PROJECT,
    stor: {
      files, getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        put(files, info.folder, info.shortName, info.extension, info.source ?? '');
        return files[keyOf(info)];
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}
function put(files: Record<string, FakeFile>, folder: string, shortName: string, extension: string, content: string): void {
  const info = { project: PROJECT, level: 1, folder, shortName, extension };
  const file: FakeFile = { ...info, status: 'changed', content, getContent: async () => file.content, getValueInfo: async () => ({ content: file.content }) };
  files[keyOf(info)] = file;
}
function render(definition: M1Definition): string {
  const rendered = renderDefinition(definition, `_${PROJECT}_/l1/${definition.moduleName}/${definition.artifactId}.defs.ts`);
  if (!('source' in rendered)) throw new Error(JSON.stringify(rendered));
  return rendered.source;
}
const plain = (body: Record<string, unknown>): string => `export const definition = ${JSON.stringify(body)} as const;\n`;
const base = (artifactType: string, artifactId: string, moduleName: string, data: Record<string, unknown>): M1Definition => ({
  schemaVersion: M1_DEFINITION_SCHEMA, artifactType, artifactId, moduleName, status: 'pending', dependencies: [], data,
});

function shelf(files: Record<string, FakeFile>, derived: boolean): void {
  put(files, `${MODULE}/layer_2_application/ports`, 'BinPort', '.defs.ts', render(base('l1Port', 'BinPort', MODULE, {
    generatedBy: 'agentDefsL1', entityId: 'Bin', family: 'tdm', entityType: 'tdm', source: `l4/${MODULE}/ontology/Bin.defs.ts`,
    record: { fields: [{ name: 'id', type: 'string', required: true }] },
    functions: [{ capability: 'read', function: 'read_byId', description: 'Reads one row', platform: { catalog: 'tdm', promise: 'one · two · three', how: 'two', calls: [] }, params: ['id'], returns: 'Row' }],
    notImplemented: [],
  })));
  put(files, `${MODULE}/layer_1_external/persistence`, 'BinTable', '.defs.ts', render(base('l1Table', 'BinTable', MODULE, {
    generatedBy: 'agentDefsL1', entityId: 'Bin', source: `l4/${MODULE}/ontology/Bin.defs.ts`, tableName: 'bin',
    columns: [{ name: 'id', type: 'string', required: true }], primaryKey: ['id'], foreignKeys: [], indexes: [], uniqueKeys: [],
  })));
  put(files, `${MODULE}/layer_1_external/adapters`, 'BinAdapter', '.defs.ts', render(base('l1Adapter', 'BinAdapter', MODULE, {
    generatedBy: 'agentDefsL1', entityId: 'Bin', family: 'tdm', source: `l4/${MODULE}/ontology/Bin.defs.ts`, binding: { kind: 'table', artifactId: 'BinTable' },
    functions: [{ capability: 'read.byId', function: 'read_byId', params: [{ name: 'id', type: 'string', optional: false }], returns: 'Row | null', catalog: 'Read one row by its id.' }],
  })));
  put(files, `${MODULE}/layer_1_external`, 'assembly', '.defs.ts', plain({ artifactType: 'l1Assembly', moduleName: MODULE }));
  put(files, `${MODULE}/layer_2_application/usecases`, 'OpenBin', '.defs.ts', plain({ artifactType: 'l1Usecase', usecaseId: 'OpenBin' }));
  put(files, `${MODULE}/layer_2_application/usecases`, 'CloseBin', '.defs.ts', plain({ artifactType: 'l1Usecase', usecaseId: 'CloseBin' }));
  if (!derived) return;
  put(files, `${MODULE}/layer_2_application/derived`, 'BinDerived', '.defs.ts', plain({ artifactType: 'l1Derived', entityId: 'Bin', fields: [{ field: 'details.total', answer: 'computed' }] }));
  put(files, `${MODULE}/layer_2_application/derived`, 'ShelfDerived', '.defs.ts', plain({ artifactType: 'l1Derived', entityId: 'Shelf', fields: [{ field: 'details.rank', answer: 'platform' }] }));
}

const meta = { agentName: 'agentMaterializeL1', agentProject: 102021, agentFolder: 'agentMaterializeL1', agentDescription: 'x', visibility: 'public' } as const;
const context = (text: string) => ({ message: { orderAt: 'm1', threadId: 'th', content: text }, task: { PK: 'task-dry' } }) as mls.msg.ExecutionContext;

async function ask(text: string): Promise<mls.msg.AgentIntent[]> {
  const agent = createAgent();
  return agent.beforePromptImplicit!(meta, context(text), text);
}

function phaseIds(intents: mls.msg.AgentIntent[]): string[] {
  return intents.flatMap(item => {
    if (item.type !== 'add-step') return [];
    const step = item.step as { type?: string; planning?: { planId?: string }; prompt?: string };
    return step.type === 'agent' && step.planning?.planId ? [step.planning.planId] : [];
  });
}
function prompts(intents: mls.msg.AgentIntent[]): string[] {
  return intents.flatMap(item => item.type === 'add-step' && (item.step as { type?: string }).type === 'agent' ? [(item.step as { prompt?: string }).prompt ?? ''] : []);
}

void test('d1_477 s4f: refresh dry plans the hexagonal steps, with derived between adapters and endpoints, and writes no register or report', async () => {
  const files = install();
  shelf(files, true);
  const intents = await ask(`@@agentMaterializeL1 ${JSON.stringify({ scope: MODULE, refresh: true, dry: true })}`);
  assert.match(JSON.stringify(intents), /\(dry\)/u);
  assert.deepEqual(phaseIds(intents), ['ports05-shelf', 'l1adapters06-shelf', 'derived09-shelf', 'endpoints07-shelf', 'seeds11-shelf', 'usecases08-shelf']);
  for (const prompt of prompts(intents)) {
    const args = JSON.parse(prompt) as { dry?: boolean };
    assert.equal(args.dry, true);
  }
});

void test('d1_477 s4f: the same scope without dry keeps register and the report', async () => {
  const files = install();
  shelf(files, true);
  const intents = await ask(`@@agentMaterializeL1 ${JSON.stringify({ scope: MODULE, refresh: true })}`);
  assert.deepEqual(phaseIds(intents), ['ports05-shelf', 'l1adapters06-shelf', 'derived09-shelf', 'endpoints07-shelf', 'seeds11-shelf', 'usecases08-shelf', 'register70-shelf', 'finalize80-shelf']);
});

void test('d1_477 s4f: dry without refresh stays on the old list', async () => {
  const files = install();
  shelf(files, true);
  const intents = await ask(`@@agentMaterializeL1 ${JSON.stringify({ scope: MODULE, dry: true })}`);
  const text = JSON.stringify(intents);
  assert.match(text, /nothing is generated/u);
  assert.equal(phaseIds(intents).length, 0);
});

void test('d1_477 s4f: a module without a derived def has no derived step', async () => {
  const files = install();
  shelf(files, false);
  const intents = await ask(`@@agentMaterializeL1 ${JSON.stringify({ scope: MODULE, refresh: true, dry: true })}`);
  assert.equal(phaseIds(intents).includes('derived09-shelf'), false);
  assert.deepEqual(phaseIds(intents), ['ports05-shelf', 'l1adapters06-shelf', 'endpoints07-shelf', 'seeds11-shelf', 'usecases08-shelf']);
});

void test('d1_477 s7e: refresh only splits adapters from units, and the plan carries onlyUnits to derived and use cases', async () => {
  const { parseM12MessageInvocation } = await import('/_102021_/l2/agentMaterializeL1/helpers/m12Core.js');
  const parsed = parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"m","refresh":true,"only":"BinAdapter,Crate,CloseShelf"}', PROJECT);
  assert.equal(parsed.kind, 'run');
  if (parsed.kind === 'run') {
    assert.deepEqual(parsed.onlyAdapters, ['BinAdapter']);
    assert.deepEqual(parsed.onlyUnits, ['Crate', 'CloseShelf']);
  }
  assert.equal(parseM12MessageInvocation('@@agentMaterializeL1 {"scope":"m","only":"Crate"}', PROJECT).kind, 'refusal');
  const files = install();
  shelf(files, true);
  const missing = await ask(`@@agentMaterializeL1 ${JSON.stringify({ scope: MODULE, refresh: true, only: 'MissingUnit' })}`);
  assert.match(JSON.stringify(missing), /only names a unit the module does not have: MissingUnit/u);
  assert.equal(phaseIds(missing).length, 0);
  const intents = await ask(`@@agentMaterializeL1 ${JSON.stringify({ scope: MODULE, refresh: true, dry: true, only: 'BinAdapter,Shelf,OpenBin' })}`);
  const of = (planId: string): { onlyUnits?: string[]; onlyAdapters?: string[] } => {
    const prompt = intents.flatMap(item => {
      if (item.type !== 'add-step') return [];
      const step = item.step as { planning?: { planId?: string }; prompt?: string };
      return step.planning?.planId === planId ? [step.prompt ?? ''] : [];
    })[0] ?? '{}';
    return JSON.parse(prompt) as { onlyUnits?: string[]; onlyAdapters?: string[] };
  };
  assert.deepEqual(of('derived09-shelf').onlyUnits, ['Shelf', 'OpenBin']);
  assert.deepEqual(of('usecases08-shelf').onlyUnits, ['Shelf', 'OpenBin']);
  assert.deepEqual(of('l1adapters06-shelf').onlyAdapters, ['BinAdapter']);
});

void test('d1_477 s4f: a dry plan that leaves the hexagonal layers is refused before any step', async () => {
  const files = install();
  shelf(files, true);
  const outside = base('externalConnection', 'bank', MODULE, {
    systemId: 'bank', title: 'Bank', description: 'Where the money is.', settings: [{ id: 'key', title: 'Key', description: 'Reads it.', secret: true }],
    operations: [{ operationId: 'pay', direction: 'call', description: 'Pays.' }],
  });
  put(files, `${MODULE}/layer_1_external/connections`, 'bank', '.defs.ts', render(outside));
  const intents = await ask(`@@agentMaterializeL1 ${JSON.stringify({ scope: MODULE, refresh: true, dry: true })}`);
  assert.match(JSON.stringify(intents), /dry with refresh covers only the hexagonal layers: external, adapter/u);
  assert.equal(phaseIds(intents).length, 0);
});
