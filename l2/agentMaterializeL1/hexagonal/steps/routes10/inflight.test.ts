/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/inflight.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { useStepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

useStepPrompt('routes10', readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8'));

import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import type { M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { createAgent as createPhase } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/agentM12Routes.js';
import { resetRouteRound, useDeclarationBuilder } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/loop.js';

const MODULE = 'loans';
const PAGE = 'desk';
const FN = 'desk_readTicket';
const ROUTE = 'desk.readTicket';
const KEY = `${PAGE}.${FN}`;
const route = { route: ROUTE, function: FN, contract: `l2/${MODULE}/web/contracts/desk.ts`, needs: ['The page asks for the ticket.'], usecases: ['ReadTicket'] };
const hash = packageHash(JSON.stringify(route));
const page = `export const definition = ${JSON.stringify({ artifactType: 'l1Endpoint', page: PAGE, routes: [route] })} as const;\n`;

interface FakeFile extends M12FileInfo { status: string; content: string; getContent(): Promise<string>; getValueInfo(): Promise<{ content: string }> }
const keyOf = (info: M12FileInfo): string => `${info.project}_${info.level}_${info.folder}/${info.shortName}${info.extension}`;

function install(project: number, taskId: string): Record<string, FakeFile> {
  const files: Record<string, FakeFile> = {};
  const add = (folder: string, shortName: string, extension: string, content: string, level = 1): void => {
    const info = { project, level, folder, shortName, extension };
    const stored: FakeFile = { ...info, status: 'changed', content, getContent: async () => stored.content, getValueInfo: async () => ({ content: stored.content }) };
    files[keyOf(info)] = stored;
  };
  add(`${MODULE}/layer_1_external/http_controllers`, PAGE, '.defs.ts', page);
  add(`${MODULE}/layer_1_external`, 'assembly', '.ts', 'export function authorizeRoute(): string[] { return []; }\n');
  add(`${MODULE}/layer_2_application/usecases`, 'ReadTicket', '.ts', 'export async function readTicket(): Promise<{ id: string }> { return { id: "" }; }\n');
  add(`${MODULE}/pipeline/agentMaterializeL1/routes`, KEY.replaceAll('.', '--'), '.json', `${JSON.stringify({ defHash: hash, calls: 1, attempts: 0, status: 'pending', problems: [], body: '', note: '' })}\n`);
  add(`${MODULE}/pipeline/agentMaterializeL1/routes`, '_run', '.json', `${JSON.stringify({ taskId, active: true, limit: 4, calls: 0, cost: 0, maxCost: 3, stoppedBy: '' })}\n`);
  (globalThis as { mls: unknown }).mls = {
    actualProject: project,
    stor: {
      files,
      getKeyToFile: keyOf,
      addOrUpdateFile: async (info: M12FileInfo & { source?: string }) => {
        const existing = files[keyOf(info)];
        if (existing) return existing;
        add(info.folder, info.shortName, info.extension, info.source ?? '', info.level);
        return files[keyOf(info)];
      },
      localStor: { setContent: async (file: FakeFile, value: { content?: string | null }) => { file.content = value.content ?? ''; return true; } },
      server: { loadProjectInfoIfNeeded: async () => undefined },
    },
  };
  return files;
}

function step(prompt: string): mls.msg.AIAgentStep {
  return { type: 'agent', stepId: 4, interaction: null, stepTitle: 's', status: 'waiting_human_input', nextSteps: [], agentName: 'a', prompt, rags: [], planning: { planId: 'routes10-loans', dependsOn: [], executionMode: 'sequential', executionHost: 'client' } } as mls.msg.AIAgentStep;
}

const textOf = (items: mls.msg.AgentIntent[]): string => items.map(item => item.type === 'update-status' ? item.traceMsg : '').join('\n');

void test('d1_508 s2: a route call left by another task is pending, and the same task still waits', async () => {
  useDeclarationBuilder(() => [{ rel: 'layer_2_application/usecases/ReadTicket.d.ts', dts: 'export {};\n' }]);
  const phase = createPhase();
  install(102185, 'task-old');
  const prompt = JSON.stringify({ project: 102185, module: MODULE, scope: MODULE, target: '', force: false });
  const ctx = { message: { orderAt: 'm1', threadId: 'th' }, task: { PK: 'task-now' } } as mls.msg.ExecutionContext;
  const opened = await phase.beforePromptStep!(phase, ctx, step(prompt), step(prompt), 1);
  const fan = opened.find(item => item.type === 'add-step' && (item as { executionMode?: { args?: string[] } }).executionMode);
  assert.ok(fan && fan.type === 'add-step', textOf(opened));
  assert.deepEqual(fan.executionMode?.args, [KEY]);

  install(102186, 'task-now');
  const again = prompt.replace('102185', '102186');
  const waiting = await phase.beforePromptStep!(phase, ctx, step(again), step(again), 2);
  assert.equal(waiting.some(item => item.type === 'add-step'), false);
  assert.match(textOf(waiting), new RegExp(`waiting for the answer of: ${KEY.replaceAll('.', '\\.')}`));
});

void test('d1_508 s2: reopen does not skip a route call left by another task', async () => {
  const files = new Map<string, string>();
  files.set(`${MODULE}/layer_1_external/http_controllers/${PAGE}.defs.ts`, page);
  files.set(`${MODULE}/pipeline/agentMaterializeL1/routes/${KEY.replaceAll('.', '--')}.json`, `${JSON.stringify({ defHash: hash, calls: 1, attempts: 0, status: 'pending', problems: [], body: '', note: '' })}\n`);
  files.set(`${MODULE}/pipeline/agentMaterializeL1/routes/_run.json`, `${JSON.stringify({ taskId: 'task-old', active: true, limit: 4, calls: 0, cost: 0, maxCost: 3, stoppedBy: '' })}\n`);
  const io: EndpointsIo = {
    read: async (ref) => files.get(ref) ?? null,
    list: async (folder) => [...files.keys()].filter(ref => ref.startsWith(`${folder}/`)),
    write: async (ref, text) => { files.set(ref, text); },
  };
  await resetRouteRound(io, MODULE, KEY, true, 'task-now');
  const now = JSON.parse(files.get(`${MODULE}/pipeline/agentMaterializeL1/routes/${KEY.replaceAll('.', '--')}.json`) ?? '{}') as { calls: number };
  assert.equal(now.calls, 0);
});
