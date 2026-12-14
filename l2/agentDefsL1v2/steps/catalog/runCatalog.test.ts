/// <mls fileReference="_102021_/l2/agentDefsL1v2/steps/catalog/runCatalog.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { createAgent } from '/_102021_/l2/agentDefsL1v2/agentDefsL1v2.js';
import { CATALOG_TOOL, checkCatalogAnswer, renderCatalogPackage } from '/_102021_/l2/agentDefsL1v2/steps/catalog/runCatalog.js';
import { inventoryFromFiles, type DefsFile } from '/_102021_/l2/agentDefsL1v2/steps/inventory.js';
import { usecaseOperation, usecaseRuleIds } from '/_102021_/l2/agentDefsL1v2/steps/routeGate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INPUT = fileURLToPath(new URL('../../fixtures/manutencaoFrota/input/', import.meta.url));
const TARGET = fileURLToPath(new URL('../../fixtures/manutencaoFrota/target/', import.meta.url));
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
    events: { addEventListener() {}, removeEventListener() {}, dispatch() {} },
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

function seedInput(files: Record<string, StoredFile>, dir: string, rel: string): void {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    const next = rel ? `${rel}/${name.name}` : name.name;
    if (name.isDirectory()) {
      seedInput(files, full, next);
      continue;
    }
    if (!name.name.endsWith('.defs.ts')) continue;
    const match = /^l(\d+)\/(.+)\/([^/]+)\.defs\.ts$/u.exec(next);
    if (!match) throw new Error(next);
    seed(files, { project: PROJECT, level: Number(match[1]), folder: match[2], shortName: match[3], extension: '.defs.ts' }, readFileSync(full, 'utf8'));
  }
}

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('= ');
  const end = text.indexOf(' as const', start);
  return JSON.parse(text.slice(start + 2, end)) as Record<string, unknown>;
}

function readyHost(): { files: Record<string, StoredFile> } {
  const host = installStudio();
  seedInput(host.files, INPUT, '');
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/steps/catalog', shortName: 'prompt', extension: '.md' }, readFileSync(path.join(HERE, 'prompt.md'), 'utf8'));
  seed(host.files, { project: 102021, level: 2, folder: 'agentDefsL1v2/docs', shortName: 'conventions', extension: '.md' }, readFileSync(path.join(HERE, '../../docs/conventions.md'), 'utf8'));
  return host;
}

/** The seven target use cases, in the catalog shape. Routes with no call stay on listarVeiculos, which the target names in plannedCalls. */
function targetCatalog(): Record<string, unknown> {
  const files: DefsFile[] = [];
  const walk = (dir: string, rel: string) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, name.name);
      const next = rel ? `${rel}/${name.name}` : name.name;
      if (name.isDirectory()) walk(full, next);
      else if (name.name.endsWith('.defs.ts')) files.push({ path: next, text: readFileSync(full, 'utf8') });
    }
  };
  walk(INPUT, '');
  const inventory = inventoryFromFiles(files);
  const usecases = new Map<string, Record<string, unknown>>();
  for (const name of readdirSync(path.join(TARGET, 'usecases'))) {
    const definition = parseDefinition(readFileSync(path.join(TARGET, 'usecases', name), 'utf8'));
    usecases.set(String(definition.usecaseId), definition);
  }
  const routesById = new Map<string, string[]>();
  for (const name of readdirSync(path.join(TARGET, 'endpoints'))) {
    const definition = parseDefinition(readFileSync(path.join(TARGET, 'endpoints', name), 'utf8'));
    for (const endpoint of definition.routes as Array<Record<string, unknown>>) {
      const ids = [...new Set(((endpoint.calls as Array<Record<string, unknown>>) ?? []).map(call => String((call.usecase as { nome?: string }).nome)))];
      for (const id of ids) {
        const list = routesById.get(id) ?? [];
        list.push(String(endpoint.route));
        routesById.set(id, list);
      }
    }
  }
  const covered = new Set([...routesById.values()].flat());
  const uncovered = inventory.routes.map(route => route.routeId).filter(routeId => !covered.has(routeId));
  routesById.set('listarVeiculos', [...(routesById.get('listarVeiculos') ?? []), ...uncovered]);
  const catalog = [...usecases.values()].map(usecase => {
    const id = String(usecase.usecaseId);
    const interpretations = [...(Array.isArray(usecase.checks) ? usecase.checks : []), ...(Array.isArray(usecase.computes) ? usecase.computes : [])]
      .map(item => (item as { interpretation?: { reading?: string; basedOn?: string[] } }).interpretation)
      .filter((item): item is { reading: string; basedOn: string[] } => !!item && typeof item.reading === 'string')
      .map(item => ({ reading: item.reading, basedOn: item.basedOn ?? [] }));
    return {
      id,
      operation: usecaseOperation(usecase),
      input: Object.keys((usecase.input as object) ?? {}).sort().join(', '),
      output: Object.keys((usecase.output as object) ?? {}).sort().join(', '),
      rules: [...usecaseRuleIds(usecase)],
      interpretations,
      missing: [],
      routes: routesById.get(id) ?? [],
    };
  });
  return { usecases: catalog };
}

function context(content: string): mls.msg.ExecutionContext {
  const root: mls.msg.AIAgentStep = {
    type: 'agent', stepId: 1, interaction: null, stepTitle: 'defs', status: 'waiting_human_input', nextSteps: [],
    agentName: 'agentDefsL1v2', prompt: '', rags: [],
    planning: { planId: 'root', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  };
  return {
    message: { orderAt: 'msg-1', threadId: 'thread-1', content, senderId: 'u' },
    task: { PK: 'task-catalog', iaCompressed: { nextSteps: [root], longMemory: {} } },
  } as unknown as mls.msg.ExecutionContext;
}

function meta(): IAgentMeta {
  return { agentName: 'agentDefsL1v2', agentProject: 102021, agentFolder: 'agentDefsL1v2', agentDescription: 'test', visibility: 'public' };
}

function reply(step: mls.msg.AIAgentStep, answer: unknown): void {
  step.interaction = {
    input: [],
    cost: 0.01,
    trace: [],
    payload: [{ type: 'function', function: { name: CATALOG_TOOL, arguments: JSON.stringify({ answer: JSON.stringify(answer) }) } }],
  } as unknown as mls.msg.AIAgentStep['interaction'];
}

void test('d1_470 s2: /catalog accepts the seven target use cases and writes catalog.json', async () => {
  const host = readyHost();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /catalog`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const added = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step' && intent.step.planning?.planId === 'catalog');
  assert.ok(added);
  const step = added.step as mls.msg.AIAgentStep;
  step.stepId = 2;
  const prepared = await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  const ready = prepared.find((intent): intent is mls.msg.AgentIntentPromptReady => intent.type === 'prompt_ready');
  assert.ok(ready);
  assert.match(ready.systemPrompt, /<!-- modelType: reasoning_high -->/u);
  assert.equal(ready.tools?.[0]?.function.name, CATALOG_TOOL);
  assert.equal(ready.humanPrompt.split('# Entities').length - 1, 1);
  assert.match(ready.humanPrompt, /# Available use cases\nA route calls one of these when it does the operation; the detail of each is under # Catalog\.\n\(none\)/u);
  const answer = targetCatalog();
  assert.equal((answer.usecases as unknown[]).length, 7);
  reply(step, answer);
  const finished = await agent.afterPromptStep!(meta(), ctx, parent, step, 2);
  assert.equal(finished.find(intent => intent.type === 'update-status')?.status, 'completed');
  const stored = JSON.parse(host.files[`${PROJECT}_1_${MODULE}/pipeline/agentDefsL1v2/catalog.json`].content) as {
    generatedBy: string;
    packageHash: string;
    answer: { usecases: Array<{ id: string; interpretations: Array<{ improve?: string }> }> };
  };
  assert.equal(stored.generatedBy, 'agentDefsL1v2');
  assert.equal(stored.answer.usecases.length, 7);
  assert.ok(stored.answer.usecases.some(item => item.interpretations.some(entry => entry.improve?.startsWith('ambiguity.'))));
  const calls = JSON.parse(host.files[`${PROJECT}_1_${MODULE}/pipeline/agentDefsL1v2/catalogRun.json`].content) as { calls: number; limit: number };
  assert.equal(calls.calls, 1);
  assert.equal(calls.limit, 2);

  const again = await agent.beforePromptImplicit!(meta(), context(command), command);
  assert.equal(again.some(intent => intent.type === 'add-step' && intent.step.planning?.planId === 'catalog'), false);
  assert.match(String((again.find(intent => intent.type === 'add-step')?.step as { result?: string }).result), /0 model calls/u);
  const callsAfter = JSON.parse(host.files[`${PROJECT}_1_${MODULE}/pipeline/agentDefsL1v2/catalogRun.json`].content) as { calls: number };
  assert.equal(callsAfter.calls, 1);
});

void test('d1_470 s2: the gate refuses a use case without a route, a repeated id, and an entity outside the L4', () => {
  const files: DefsFile[] = [];
  const walk = (dir: string, rel: string) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, name.name);
      const next = rel ? `${rel}/${name.name}` : name.name;
      if (name.isDirectory()) walk(full, next);
      else if (name.name.endsWith('.defs.ts')) files.push({ path: next, text: readFileSync(full, 'utf8') });
    }
  };
  walk(INPUT, '');
  const inventory = inventoryFromFiles(files);
  const answer = targetCatalog();
  assert.deepEqual(checkCatalogAnswer(inventory, answer), []);
  const usecases = answer.usecases as Array<Record<string, unknown>>;
  const noRoute = structuredClone(answer);
  (noRoute.usecases as Array<Record<string, unknown>>)[0].routes = [];
  assert.ok(checkCatalogAnswer(inventory, noRoute).some(error => error.includes('has no route')));
  const repeated = structuredClone(answer);
  (repeated.usecases as Array<Record<string, unknown>>)[1].id = usecases[0].id;
  assert.ok(checkCatalogAnswer(inventory, repeated).some(error => error.includes('is repeated')));
  const foreign = structuredClone(answer);
  (foreign.usecases as Array<Record<string, unknown>>)[0].operation = 'ForaDoL4 list';
  assert.ok(checkCatalogAnswer(inventory, foreign).some(error => error.includes('not in the L4')));
});

void test('d1_470 s2: one repair, then the second refusal stops', async () => {
  readyHost();
  const agent = createAgent();
  const command = `@@agentDefsL1v2 ${MODULE} /catalog`;
  const ctx = context(command);
  const parent = ctx.task!.iaCompressed!.nextSteps![0] as mls.msg.AIAgentStep;
  const opened = await agent.beforePromptImplicit!(meta(), ctx, command);
  const step = opened.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step')!.step as mls.msg.AIAgentStep;
  step.stepId = 2;
  await agent.beforePromptStep!(meta(), ctx, parent, step, 1);
  const bad = targetCatalog();
  (bad.usecases as Array<Record<string, unknown>>)[0].routes = [];
  reply(step, bad);
  const repair = await agent.afterPromptStep!(meta(), ctx, parent, step, 2);
  const next = repair.find((intent): intent is mls.msg.AgentIntentAddStep => intent.type === 'add-step');
  assert.equal(next?.step.planning?.planId, 'catalog');
  const repairStep = next!.step as mls.msg.AIAgentStep;
  repairStep.stepId = 3;
  await agent.beforePromptStep!(meta(), ctx, parent, repairStep, 3);
  reply(repairStep, bad);
  const stopped = await agent.afterPromptStep!(meta(), ctx, parent, repairStep, 4);
  assert.equal(stopped.find(intent => intent.type === 'update-status')?.status, 'failed');
  assert.equal(stopped.some(intent => intent.type === 'add-step'), false);
});

test('d1_470 s2: the L4 of the catalog package is the whole module, not the actors of the first route', () => {
  const files: DefsFile[] = [];
  const walk = (dir: string, rel: string) => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, name.name);
      const next = rel ? `${rel}/${name.name}` : name.name;
      if (name.isDirectory()) walk(full, next);
      else if (name.name.endsWith('.defs.ts')) files.push({ path: next, text: readFileSync(full, 'utf8') });
    }
  };
  walk(INPUT, '');
  const inventory = inventoryFromFiles(files);
  const text = renderCatalogPackage(inventory);
  for (const actor of inventory.actors) assert.ok(text.includes(`actor ${actor.actorId} `), `actor ${actor.actorId} is missing from the package`);
  for (const grant of inventory.grants) assert.ok(text.includes(`grant ${grant.grantId} `), `grant ${grant.grantId} is missing from the package`);
  assert.equal(text.split('# Access').length - 1, 1, 'the L4 comes once');
});
