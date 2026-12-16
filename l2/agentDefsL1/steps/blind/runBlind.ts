/// <mls fileReference="_102021_/l2/agentDefsL1/steps/blind/runBlind.ts" enhancement="_blank"/>

import { defsAgentInteraction, requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { packageHash, routeJobPrompt, routeStep, type RouteJob } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';

export const BLIND_TOOL = 'listDecisionPoints';

const TOOL_PARAMETERS = {
  type: 'object',
  properties: {
    answer: { type: 'string', description: 'JSON text of { points: [{ where, question, kind }] }.' },
  },
  required: ['answer'],
};

export interface BlindPoint {
  where: string;
  question: string;
  kind: 'format' | 'business';
}

export interface BlindJob {
  moduleName: string;
  pageId: string;
  project: number;
  cost: number;
  /** Route ids already sent back to stage 3. A route returns at most once. */
  returned: string[];
  /** Points already decided for the report (format, or a business point that stayed). */
  reported: BlindPoint[];
}

interface AcceptedRoute {
  routeId: string;
  endpoint: Record<string, unknown>;
  usecases: Record<string, unknown>[];
  /** The stage-3 answer object, as text, for the repair prompt. */
  answerText: string;
}

interface ReadableFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

/** Business points of a route that has not returned yet go back once. Anything else is the report. */
export function decideBlind(job: BlindJob, points: readonly BlindPoint[]): { reported: BlindPoint[]; sendBack: Map<string, BlindPoint[]> } {
  const reported = job.reported.slice();
  const sendBack = new Map<string, BlindPoint[]>();
  for (const point of points) {
    if (point.kind === 'format' || job.returned.includes(point.where)) {
      reported.push(point);
      continue;
    }
    const list = sendBack.get(point.where) ?? [];
    list.push(point);
    sendBack.set(point.where, list);
  }
  return { reported, sendBack };
}

export function blindJobPrompt(job: BlindJob): string {
  return JSON.stringify(job);
}

export function parseBlindJob(prompt: string): BlindJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Blind step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.moduleName === 'string' ? raw.moduleName : '';
  const pageId = typeof raw.pageId === 'string' ? raw.pageId : '';
  const project = Number(raw.project);
  const cost = Number(raw.cost);
  const returned = Array.isArray(raw.returned) ? raw.returned.filter((item): item is string => typeof item === 'string') : [];
  const reported = parsePointList(raw.reported);
  if (!moduleName || !pageId || !Number.isInteger(project) || project <= 0) throw new Error('Blind step prompt needs moduleName, pageId and project.');
  return { moduleName, pageId, project, cost: Number.isFinite(cost) ? cost : 0, returned, reported };
}

export function blindStep(prompt: string, dependsOn: string[] = []): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: 'blind',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: 'blind', dependsOn, executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

/** What the blind read is given: its system prompt (prompt.md and conventions.md) and the defs of the page. */
export async function blindInputHash(project: number, moduleName: string, pageId: string): Promise<string> {
  const accepted = await readAcceptedRoutes(project, moduleName, pageId);
  return packageHash(`${await systemPrompt()}\n=====\n${renderPageDefs(pageId, accepted)}`);
}

export async function prepareBlindPrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const job = parseBlindJob(step.prompt || '');
  const accepted = await readAcceptedRoutes(job.project, job.moduleName, job.pageId);
  const system = await systemPrompt();
  const human = `module: ${job.moduleName}\nproject: ${job.project}\n\n${renderPageDefs(job.pageId, accepted)}`;
  return [promptReady(context, parentStep, step, hookSequential, system, human)];
}

export async function finishBlindAttempt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const job = parseBlindJob(step.prompt || '');
  const cost = job.cost + attemptCost(step);
  let points: BlindPoint[];
  try {
    points = parsePoints(toolAnswer(step));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
  const accepted = await readAcceptedRoutes(job.project, job.moduleName, job.pageId);
  const known = new Set(accepted.map(item => item.routeId));
  const unknown = points.find(point => !known.has(point.where));
  if (unknown) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `blind: where is not a route of this page: ${unknown.where}`)];
  }
  const decision = decideBlind({ ...job, cost }, points);
  if (!decision.sendBack.size) {
    await writeBlindReport(job.project, job.moduleName, job.pageId, { pageId: job.pageId, cost, reported: decision.reported, sentBack: job.returned, inputHash: await blindInputHash(job.project, job.moduleName, job.pageId) });
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', reportTrace(decision.reported), 'input')];
  }
  const repairs: RouteJob[] = [];
  for (const [routeId, routePoints] of decision.sendBack) {
    const found = accepted.find(item => item.routeId === routeId);
    if (!found) throw new Error(`blind: accepted route missing: ${routeId}`);
    repairs.push({
      moduleName: job.moduleName,
      routeId,
      project: job.project,
      attempt: 1,
      cost: 0,
      errors: routePoints.map(point => `Blind read: ${point.question}`),
      previousAnswer: found.answerText,
    });
  }
  const next: BlindJob = {
    ...job,
    cost,
    returned: [...job.returned, ...decision.sendBack.keys()],
    reported: decision.reported,
  };
  // One repair at a time, then the blind read of the page again: the host does not wait for sibling steps (round 4 proof).
  const [first, ...rest] = repairs;
  const chained = routeJobPrompt({ ...first, after: { routes: rest.map(item => routeJobPrompt(item)), blind: blindJobPrompt(next) } });
  const intents: mls.msg.AgentIntent[] = [addStep(context, parentStep.stepId, routeStep(chained))];
  intents.push(updateStatus(context, parentStep, step, hookSequential, 'completed', `Sent back: ${[...decision.sendBack.keys()].join(', ')}`, 'input'));
  return intents;
}

export function renderPageDefs(pageId: string, accepted: readonly AcceptedRoute[]): string {
  const usecases = new Map<string, Record<string, unknown>>();
  for (const item of accepted) {
    for (const usecase of item.usecases) {
      const nome = typeof usecase.nome === 'string' ? usecase.nome : '';
      if (nome) usecases.set(nome, usecase);
    }
  }
  const endpoint = { page: pageId, routes: accepted.map(item => item.endpoint) };
  return `# Endpoint\n${JSON.stringify(endpoint, null, 2)}\n\n# Use cases\n${JSON.stringify([...usecases.values()], null, 2)}\n`;
}

function reportTrace(points: readonly BlindPoint[]): string {
  if (!points.length) return 'Blind read: no points.';
  return `Blind read report: ${points.map(point => `${point.kind} ${point.where}`).join(', ')}`;
}

function parsePointList(value: unknown): BlindPoint[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('schema: points must be an array.');
  return value.map(item => parsePoint(item));
}

function parsePoints(answer: unknown): BlindPoint[] {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) throw new Error('schema: answer must be an object.');
  return parsePointList((answer as { points?: unknown }).points);
}

function parsePoint(value: unknown): BlindPoint {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('schema: a point must be an object.');
  const raw = value as Record<string, unknown>;
  const where = typeof raw.where === 'string' ? raw.where : '';
  const question = typeof raw.question === 'string' ? raw.question : '';
  const kind = raw.kind === 'format' || raw.kind === 'business' ? raw.kind : '';
  if (!where || !question || !kind) throw new Error('schema: a point needs where, question and kind (format or business).');
  return { where, question, kind };
}

async function readAcceptedRoutes(project: number, moduleName: string, pageId: string): Promise<AcceptedRoute[]> {
  const files = mls.stor.files as Record<string, ReadableFile | undefined>;
  const folder = `${moduleName}/pipeline/agentDefsL1/routes`;
  const found: AcceptedRoute[] = [];
  for (const file of Object.values(files)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (file.extension !== '.json' || String(file.folder || '') !== folder || !file.shortName) continue;
    const text = await readText(file);
    const stored: unknown = JSON.parse(text);
    const answer = stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as { answer?: unknown }).answer : undefined;
    if (!answer || typeof answer !== 'object' || Array.isArray(answer)) throw new Error(`blind: route file is not an accepted answer: ${file.shortName}`);
    const body = answer as { route?: unknown; endpoint?: unknown; usecases?: unknown };
    const routeId = typeof body.route === 'string' ? body.route : '';
    if (pageOf(moduleName, routeId) !== pageId) continue;
    if (!body.endpoint || typeof body.endpoint !== 'object' || Array.isArray(body.endpoint)) throw new Error(`blind: endpoint missing: ${routeId}`);
    const usecases = Array.isArray(body.usecases) ? body.usecases.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item)) : [];
    found.push({ routeId, endpoint: body.endpoint as Record<string, unknown>, usecases, answerText: JSON.stringify(answer) });
  }
  found.sort((a, b) => a.routeId.localeCompare(b.routeId, 'en'));
  if (!found.length) throw new Error(`No accepted route for page: ${pageId}`);
  return found;
}

function pageOf(moduleName: string, routeId: string): string {
  const parts = routeId.split('.');
  if (parts[0] === moduleName && parts.length >= 3) return parts[1];
  return parts[0] || '';
}

async function systemPrompt(): Promise<string> {
  const [prompt, conventions] = await Promise.all([
    readAgentText('agentDefsL1/steps/blind', 'prompt', '.md'),
    readAgentText('agentDefsL1/docs', 'conventions', '.md'),
  ]);
  return `${prompt.trim()}\n\n${conventions.trim()}\n`;
}

function toolAnswer(step: mls.msg.AIAgentStep): unknown {
  const payload = toolArguments(step);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('schema: listDecisionPoints arguments must be an object.');
  const answer = (payload as { answer?: unknown }).answer;
  if (typeof answer !== 'string') throw new Error('schema: answer must be a JSON text.');
  try {
    return JSON.parse(answer) as unknown;
  } catch (cause) {
    throw new Error('schema: answer is not JSON.', { cause });
  }
}

function toolArguments(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error('schema: the model returned no listDecisionPoints payload.');
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== BLIND_TOOL) throw new Error(`schema: tool "${String(name)}" is not ${BLIND_TOOL}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments;
  if (typeof candidate === 'string') {
    try {
      return JSON.parse(candidate) as unknown;
    } catch (cause) {
      throw new Error('schema: tool arguments are not JSON.', { cause });
    }
  }
  return candidate;
}

function attemptCost(step: mls.msg.AIAgentStep): number {
  const cost = (step.interaction as { cost?: unknown } | null)?.cost;
  const value = typeof cost === 'number' ? cost : Number(cost);
  return Number.isFinite(value) ? value : 0;
}

async function writeBlindReport(project: number, moduleName: string, pageId: string, body: { pageId: string; cost: number; reported: BlindPoint[]; sentBack: string[]; inputHash: string }): Promise<void> {
  const info = { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1/blind`, shortName: pageId, extension: '.json' };
  const text = `${JSON.stringify(body, null, 2)}\n`;
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key];
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created;
  }
  await mls.stor.localStor.setContent(stored, { contentType: 'string', content: text });
}

async function readAgentText(folder: string, shortName: string, extension: string): Promise<string> {
  const info = { project: 102021, level: 2, folder, shortName, extension };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as ReadableFile | undefined;
  if (!file || file.status === 'deleted') throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
  return readText(file);
}

async function readText(file: ReadableFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) throw new Error('agentDefsL1 file is not text.');
  const content = await file.getContent();
  if (typeof content === 'string') return content;
  throw new Error('agentDefsL1 file is not text.');
}

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  systemPromptText: string,
  humanPromptText: string,
): mls.msg.AgentIntentPromptReady {
  requireDefsSystemPrompt(step.agentName || 'agentDefsL1', systemPromptText);
  return {
    type: 'prompt_ready',
    args: step.prompt || '',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt: systemPromptText,
    humanPrompt: humanPromptText,
    tools: [{ type: 'function', function: { name: BLIND_TOOL, description: 'Submit the blind-read points as one JSON text.', parameters: TOOL_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: BLIND_TOOL } },
  } as mls.msg.AgentIntentPromptReady;
}

function addStep(context: mls.msg.ExecutionContext, parentStepId: number, step: mls.msg.AIPayload): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId,
    step,
  };
}

function updateStatus(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIPayload,
  step: mls.msg.AIPayload,
  hookSequential: number,
  status: mls.msg.AIStepStatus,
  traceMsg: string,
  clean: 'input' | false = false,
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
    ...(clean === 'input' ? { cleaner: 'input' as const } : {}),
    traceMsg,
  };
}
