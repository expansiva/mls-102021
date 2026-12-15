/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/runFase3.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { findRoute, readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { legacyDefFiles } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import type { L1EndpointDef, L1NamedDef, L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import {
  WRITE_NEEDS,
  WRITE_NEEDS_PARAMETERS,
  checkNeeds,
  endpointFile,
  needsFacts,
  parseWriteNeeds,
  renderEndpoint,
  renderNeedsPackage,
  routeReuseKey,
  stampGapCause,
  type PortFunction,
} from '/_102021_/l2/agentDefsL1/steps/fase3/needs.js';

const MAX_PARALLEL = 10;
const MARK = '"generatedBy": "agentDefsL1"';

interface StorFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

export interface Fase3RouteRow {
  routeId: string;
  page: string;
  key: string;
  reason: 'new' | 'kept' | 'redo: package changed';
  status: 'pending' | 'accepted' | 'kept' | 'repair' | 'failed';
  attempts: number;
  errors: string[];
  needs?: L1Need[];
  gaps?: L1EndpointDef['gaps'];
  model?: string;
  cost?: number;
}

export interface Fase3State {
  generatedBy: 'agentDefsL1';
  moduleName: string;
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  lastStep: number;
  project: number;
  routes: Fase3RouteRow[];
}

export function isFase3Command(value: string): boolean {
  return tokenize(value)[1] === '/fase3';
}

/** Step 1 only. Opens the fan-out of routes that are not reused, then the join. */
export async function startFase3(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = tokenize(userPrompt);
  if (!tokens[0]) return refusalIntents(agent, context, 'Module is missing. Pass @@agentDefsL1 <module> /fase3.');
  if (tokens.length > 2) return refusalIntents(agent, context, `Unexpected extra argument: ${tokens.slice(2).join(' ')}.`);
  const moduleName = tokens[0];
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) return refusalIntents(agent, context, `Invalid module name: ${moduleName}`);
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  const legacy = await readLegacy(project, moduleName);
  if (legacy.length) {
    return refusalIntents(agent, context, `fase3 refuses defs without status: ${legacy.join(', ')}`);
  }
  const inventory = await readInventoryFromStor(project, moduleName);
  const l4Text = await readL4Text(project, moduleName);
  const previous = await readState(project, moduleName);
  const routes = inventory.routes.map(item => routeRow(item.routeId, item.pageId, routeReuseKey(contractSlice(item), l4Text), previous));
  const state: Fase3State = {
    generatedBy: 'agentDefsL1',
    moduleName,
    taskId: context.task?.PK || '',
    active: true,
    limit: 2 * routes.length + 2,
    calls: 0,
    lastStep: 0,
    project,
    routes,
  };
  await writeState(state);
  const pending = routes.filter(row => row.status === 'pending').map(row => row.routeId);
  const prompt = JSON.stringify({ moduleName, project });
  if (!pending.length) {
    await finish(state, inventory);
    return [opened(agent, context, moduleName, project), addStep(context, closedStep(prompt, reportText(state)), true)];
  }
  const fan = addStep(context, fanoutStep(prompt, pending.length), true);
  return [
    opened(agent, context, moduleName, project),
    { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
    addStep(context, joinStep(prompt), true),
  ];
}

export async function beforeFase3(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const plan = step.planning?.planId || '';
  if (plan === 'fase3-join') return runJoin(context, parentStep, step, hookSequential);
  if (step.progress) return [done(context, parentStep, step, hookSequential, 'completed', 'fase3 fan-out queued')];
  const body = readBody(step.prompt || '');
  const routeId = (args || '').trim() || String(body.routeId ?? '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const stopped = await countCall(project, moduleName, context.task?.PK || '', step.stepId);
  if (stopped) return [done(context, parentStep, step, hookSequential, 'failed', `FASE3_CALL_LIMIT: stopped after ${stopped.limit} calls`)];
  const inventory = await readInventoryFromStor(project, moduleName);
  const ports = await readPorts(project, moduleName);
  const l4Text = await readL4Text(project, moduleName);
  const human = renderNeedsPackage(inventory, routeId, l4Text, ports);
  const repair = (await readState(project, moduleName))?.routes.find(row => row.routeId === routeId);
  const system = await readPrompt();
  const extra = repair?.status === 'repair' && repair.errors.length ? `\n\nFix only these errors:\n${repair.errors.join('\n')}` : '';
  const childPrompt = JSON.stringify({ moduleName, project, routeId });
  step.prompt = childPrompt;
  return [promptReady(context, parentStep, step, hookSequential, system, human + extra, childPrompt)];
}

export async function afterFase3(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  if (step.planning?.planId !== 'fase3-route' || step.progress) {
    return [done(context, parentStep, step, hookSequential, 'completed', 'fase3 step closed')];
  }
  const body = readBody(step.prompt || '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const routeId = String(body.routeId ?? '');
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  const row = state.routes.find(item => item.routeId === routeId);
  if (!row) return [done(context, parentStep, step, hookSequential, 'failed', `unknown route ${routeId}`)];
  const call = answeredCall(traceOf(step));
  if (call) {
    row.model = call.model;
    row.cost = call.cost;
  }
  try {
    const inventory = await readInventoryFromStor(project, moduleName);
    const found = findRoute(inventory, routeId);
    const ports = await readPorts(project, moduleName);
    const parsed = parseWriteNeeds(step.interaction && (step.interaction as { payload?: unknown }).payload);
    const errors = checkNeeds(needsFacts(inventory, found, ports), parsed.needs);
    row.attempts += 1;
    if (errors.length) {
      row.errors = errors;
      row.status = row.attempts >= 2 ? 'failed' : 'repair';
    } else {
      row.status = 'accepted';
      row.errors = [];
      row.needs = parsed.needs;
      row.gaps = parsed.gaps.map(stampGapCause);
    }
  } catch (error) {
    row.attempts += 1;
    row.errors = [error instanceof Error ? error.message : String(error)];
    row.status = row.attempts >= 2 ? 'failed' : 'repair';
  }
  await writeState(state);
  const label = row.status === 'accepted' ? 'accepted' : row.errors.join('; ');
  return [done(context, parentStep, step, hookSequential, row.status === 'failed' ? 'failed' : 'completed', `${routeId}: ${label}`)];
}

async function runJoin(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const body = readBody(step.prompt || '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  const repair = state.routes.filter(row => row.status === 'repair');
  if (repair.length) {
    const prompt = step.prompt || '';
    const fan = addStep(context, fanoutStep(prompt, repair.length));
    return [
      { ...fan, executionMode: { type: 'parallel', args: repair.map(row => row.routeId), maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
      addStep(context, joinStep(prompt)),
      done(context, parentStep, step, hookSequential, 'completed', `repair: ${repair.map(row => row.routeId).join(', ')}`),
    ];
  }
  const inventory = await readInventoryFromStor(project, moduleName);
  await finish(state, inventory);
  return [done(context, parentStep, step, hookSequential, 'completed', reportText(state))];
}

async function finish(state: Fase3State, inventory: ModuleInventory): Promise<void> {
  const byPage = new Map<string, Fase3RouteRow[]>();
  for (const row of state.routes) {
    const list = byPage.get(row.page) ?? [];
    list.push(row);
    byPage.set(row.page, list);
  }
  for (const [page, rows] of byPage) {
    if (rows.some(row => row.status !== 'accepted' && row.status !== 'kept')) continue;
    const routes = rows.map(row => toDef(inventory, row));
    const contract = `_${state.project}_/l2/${state.moduleName}/web/contracts/${page}.defs.ts`;
    const file = endpointFile(page, contract, routes);
    await writeText(
      { project: state.project, level: 1, folder: `${state.moduleName}/layer_2_application/endpoints`, shortName: page, extension: '.defs.ts' },
      renderEndpoint(file),
    );
  }
  state.active = false;
  await writeState(state);
}

function toDef(inventory: ModuleInventory, row: Fase3RouteRow): L1EndpointDef {
  const found = findRoute(inventory, row.routeId);
  const needs = row.needs ?? [];
  return {
    route: row.routeId,
    kind: found.route.kind,
    status: 'needs',
    actors: found.route.access.actors,
    needs,
    calls: needs.map(need => ({ as: need.needId, needId: need.needId, usecase: null, args: {}, want: [...need.wants] })),
    authority: [],
    gaps: row.gaps ?? [],
  };
}

function routeRow(routeId: string, page: string, key: string, previous: Fase3State | null): Fase3RouteRow {
  const prior = previous?.routes.find(row => row.routeId === routeId && row.status === 'accepted');
  if (prior && prior.key === key) return { ...prior, reason: 'kept', status: 'kept', errors: [] };
  const reason = prior ? 'redo: package changed' : 'new';
  return { routeId, page, key, reason, status: 'pending', attempts: 0, errors: [] };
}

async function countCall(project: number, moduleName: string, taskId: string, stepId: number): Promise<Fase3State | null> {
  const state = await readState(project, moduleName);
  if (!state || !state.active) return null;
  if (!state.taskId) state.taskId = taskId;
  if (state.taskId && taskId && state.taskId !== taskId) return null;
  state.calls += 1;
  state.lastStep = stepId;
  if (state.calls <= state.limit) {
    await writeState(state);
    return null;
  }
  state.active = false;
  state.calls -= 1;
  await writeState(state);
  return state;
}

export function reportText(state: Fase3State): string {
  const lines = state.routes.map(row => {
    const call = row.model ? ` model ${row.model} cost ${row.cost ?? 0}` : '';
    return `${row.routeId}: ${row.reason}${call}`;
  });
  return lines.join('\n');
}

function fanoutStep(prompt: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: {
      input: [{ type: 'system', content: '<!-- modelType: reasoning_high -->' }],
      cost: 0,
      trace: [`queued ${total} routes with maxParallel=${MAX_PARALLEL}`],
      payload: null,
    },
    stepTitle: 'fase3 routes',
    status: 'in_progress',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: 'fase3 routes' },
    planning: { planId: 'fase3-route', dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

function joinStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'fase3 join',
    status: 'waiting_dependency',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    planning: { planId: 'fase3-join', dependsOn: ['fase3-route'], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function closedStep(prompt: string, trace: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'fase3 kept',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ ...JSON.parse(prompt), kept: trace }),
    rags: [],
    planning: { planId: 'fase3-join', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

async function readLegacy(project: number, moduleName: string): Promise<string[]> {
  const named: L1NamedDef[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 1 || file.extension !== '.defs.ts') continue;
    const folder = String(file.folder || '');
    const endpoints = folder === `${moduleName}/layer_2_application/endpoints`;
    const usecases = folder === `${moduleName}/layer_2_application/usecases`;
    if (!endpoints && !usecases) continue;
    const text = await readText(file);
    const parsed = parseDefs(text);
    named.push({ file: `${folder}/${file.shortName}.defs.ts`, def: parsed });
  }
  return legacyDefFiles(named);
}

async function readL4Text(project: number, moduleName: string): Promise<string> {
  const chunks: string[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 4 || file.extension !== '.defs.ts') continue;
    const folder = String(file.folder || '');
    if (folder !== moduleName && !folder.startsWith(`${moduleName}/`)) continue;
    chunks.push(`${folder}/${file.shortName}.defs.ts\n${await readText(file)}`);
  }
  chunks.sort((a, b) => a.localeCompare(b, 'en'));
  return chunks.join('\n');
}

async function readPorts(project: number, moduleName: string): Promise<PortFunction[]> {
  const found: PortFunction[] = [];
  const folder = `${moduleName}/layer_2_application/ports`;
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 1 || file.extension !== '.defs.ts' || String(file.folder || '') !== folder) continue;
    const text = await readText(file);
    const parsed = parseDefs(text);
    const functions = parsed && Array.isArray((parsed as { functions?: unknown }).functions)
      ? (parsed as { functions: unknown[] }).functions
      : [];
    for (const item of functions) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const name = typeof row.function === 'string' ? row.function : '';
      if (!name) continue;
      found.push({
        port: String(file.shortName),
        name,
        input: typeof row.params === 'string' ? row.params : JSON.stringify(row.params ?? ''),
        output: typeof row.returns === 'string' ? row.returns : '',
        description: typeof row.description === 'string' ? row.description : '',
      });
    }
  }
  found.sort((a, b) => `${a.port}.${a.name}`.localeCompare(`${b.port}.${b.name}`, 'en'));
  return found;
}

function contractSlice(item: { route: { input: string; output: string; jsdoc?: { raw?: string }; rules: string[] } }): string {
  return JSON.stringify({
    input: item.route.input,
    output: item.route.output,
    jsdoc: item.route.jsdoc?.raw ?? '',
    rules: item.route.rules,
  });
}

async function readPrompt(): Promise<string> {
  const info = { project: 102021, level: 2, folder: 'agentDefsL1/steps/fase3', shortName: 'prompt', extension: '.md' };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (file && file.status !== 'deleted') {
    const text = await readText(file);
    if (text.includes('x-tool-strict')) return text;
  }
  return '<!-- modelType: reasoning_high -->\n<!-- x-tool-strict: true -->\nAnswer with writeNeeds. needs and gaps are required and may be empty.\n';
}

function stateInfo(project: number, moduleName: string) {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' };
}

export async function readState(project: number, moduleName: string): Promise<Fase3State | null> {
  const file = mls.stor.files[mls.stor.getKeyToFile(stateInfo(project, moduleName))] as StorFile | undefined;
  if (!file || file.status === 'deleted') return null;
  const text = await readText(file);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as Fase3State;
}

async function writeState(state: Fase3State): Promise<void> {
  await writeText(stateInfo(state.project, state.moduleName), `${JSON.stringify(state, null, 2)}\n`);
}

function parseDefs(text: string): unknown {
  const start = text.indexOf('= ');
  if (start < 0) return null;
  const end = text.indexOf(' as const', start);
  if (end < 0) return null;
  return JSON.parse(text.slice(start + 2, end));
}

function readBody(prompt: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(prompt || '{}');
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
}

function traceOf(step: mls.msg.AIAgentStep): string[] {
  const interaction = step.interaction as { trace?: unknown } | null;
  if (!interaction || !Array.isArray(interaction.trace)) return [];
  return interaction.trace.filter((item): item is string => typeof item === 'string');
}

function tokenize(value: string): string[] {
  return String(value || '').replace(/@@agentDefsL1/giu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}

function opened(agent: IAgentMeta, context: mls.msg.ExecutionContext, moduleName: string, project: number): mls.msg.AgentIntentAddMessageAI {
  return {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentDefsL1 deterministic bootstrap. The root LLM is skipped.' },
        { type: 'human', content: `fase3 ${moduleName} project ${project}` },
      ],
    },
  } as mls.msg.AgentIntentAddMessageAI;
}

function addStep(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep, bootstrap = false): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: bootstrap ? '' : context.message.orderAt,
    threadId: context.message.threadId,
    taskId: bootstrap ? '' : (context.task?.PK || ''),
    parentStepId: bootstrap ? 1 : 0,
    step,
  };
}

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  systemPromptText: string,
  humanPromptText: string,
  args: string,
): mls.msg.AgentIntentPromptReady {
  return {
    type: 'prompt_ready',
    args,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt: systemPromptText,
    humanPrompt: humanPromptText,
    tools: [{ type: 'function', function: { name: WRITE_NEEDS, description: 'Submit the needs and the gaps of this route.', parameters: WRITE_NEEDS_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: WRITE_NEEDS } },
  } as mls.msg.AgentIntentPromptReady;
}

function done(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  status: mls.msg.AIStepStatus,
  traceMsg: string,
): mls.msg.AgentIntentUpdateStatus {
  return {
    type: 'update-status',
    hookSequential,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: parentStep.stepId,
    stepId: step.stepId,
    status,
    traceMsg,
  };
}

async function writeText(info: { project: number; level: number; folder: string; shortName: string; extension: string }, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created as StorFile;
  }
  await mls.stor.localStor.setContent(stored as unknown as mls.stor.IFileInfo, { contentType: 'string', content: text });
}

async function readText(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

export const FASE3_MARK = MARK;
