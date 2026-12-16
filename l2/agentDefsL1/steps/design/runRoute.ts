/// <mls fileReference="_102021_/l2/agentDefsL1/steps/design/runRoute.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { defsAgentInteraction, requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { routeAnswerSchema } from '/_102021_/l2/agentDefsL1/helpers/defsTypes.js';
import { checkRouteAnswer } from '/_102021_/l2/agentDefsL1/steps/routeGate.js';
import { findRoute, readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildRoutePackage, renderRoutePackage, type CatalogUsecase, type RoutePackage } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { requiredInputs, stampInterpretationCauses, usecaseInterpretations, usecaseOperation, usecaseRuleIds } from '/_102021_/l2/agentDefsL1/steps/routeGate.js';

export const ROUTE_TOOL = 'writeRouteDefs';

/** One model answer, then at most two repairs. A third refusal fails the route. */
export const MAX_ATTEMPTS = 3;

const TOOL_PARAMETERS = {
  type: 'object',
  properties: {
    answer: { type: 'string', description: 'JSON text of { route, endpoint, usecases, contractIssues }.' },
  },
  required: ['answer'],
};

export interface RouteInvocation {
  moduleName: string;
  routeId: string;
  refusal: string;
}

export interface RouteJob {
  moduleName: string;
  routeId: string;
  project: number;
  attempt: number;
  cost: number;
  errors: string[];
  /** Raw `answer` text of the refused attempt. Empty when there was none. */
  previousAnswer: string;
  /**
   * A route that a blind read sent back runs one after another, and the blind read of its page runs after the last one.
   * `routes` are the prompts of the repairs still to run; `blind` is the prompt of the blind read that follows them.
   */
  after?: RouteAfter;
}

export interface RouteAfter {
  routes: string[];
  blind: string;
}

interface ReadableFile {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

/** `@@agentDefsL1 <module> /route <routeId>`. Anything else is a refusal, in English. */
export function parseRouteInvocation(value: string): RouteInvocation {
  let raw = String(value || '');
  raw = raw.replace(/@@agentDefsL1/giu, ' ');
  const tokens = raw.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!tokens[0]) return { moduleName: '', routeId: '', refusal: 'Module is missing. Pass @@agentDefsL1 <module> /route <routeId>.' };
  if (tokens.length > 3) return { moduleName: tokens[0], routeId: '', refusal: `Unexpected extra argument: ${tokens.slice(3).join(' ')}.` };
  if (tokens[1] !== '/route' || !tokens[2]) return { moduleName: tokens[0], routeId: '', refusal: 'Pass @@agentDefsL1 <module> /route <routeId>.' };
  return { moduleName: tokens[0], routeId: tokens[2], refusal: '' };
}

export function routeJobPrompt(job: RouteJob): string {
  return JSON.stringify(job);
}

export function parseRouteJob(prompt: string): RouteJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Route step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.moduleName === 'string' ? raw.moduleName : '';
  const routeId = typeof raw.routeId === 'string' ? raw.routeId : '';
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  if (!moduleName || !routeId || !Number.isInteger(project) || project <= 0) throw new Error('Route step prompt needs moduleName, routeId and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('Route step prompt needs attempt.');
  const job: RouteJob = { moduleName, routeId, project, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer };
  const after = raw.after as { routes?: unknown; blind?: unknown } | undefined;
  if (after && typeof after.blind === 'string' && Array.isArray(after.routes)) {
    job.after = { routes: after.routes.filter((item): item is string => typeof item === 'string'), blind: after.blind };
  }
  return job;
}

export async function prepareRoutePrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const job = parseRouteJob(step.prompt || '');
  const inventory = await readInventoryFromStor(job.project, job.moduleName);
  const route = findRoute(inventory, job.routeId);
  const pack = buildRoutePackage(inventory, route.routeId, await priorCatalog(job.project, job.moduleName, route.routeId, inventory));
  const system = await systemPrompt();
  const human = humanPrompt(renderRoutePackage(pack), job);
  return [promptReady(context, parentStep, step, hookSequential, system, human)];
}

export async function finishRouteAttempt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const job = parseRouteJob(step.prompt || '');
  const cost = job.cost + attemptCost(step);
  const inventory = await readInventoryFromStor(job.project, job.moduleName);
  const route = findRoute(inventory, job.routeId);
  const pack = buildRoutePackage(inventory, route.routeId, await priorCatalog(job.project, job.moduleName, route.routeId, inventory));
  const errors = answerErrors(step, pack, job.project, inventory);
  if (!errors.length) {
    const accepted = parsedAnswer(step) as Record<string, unknown>;
    stampInterpretationCauses(accepted);
    await writeAccepted(job.project, job.moduleName, route.routeId, { answer: accepted, attempts: job.attempt, cost, packageHash: await routeInputHash(pack) });
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${route.routeId} in ${job.attempt} attempt(s).`, 'input')];
  }
  if (job.attempt >= MAX_ATTEMPTS) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`, 'input')];
  }
  const next = routeStep(routeJobPrompt({ ...job, routeId: route.routeId, attempt: job.attempt + 1, cost, errors, previousAnswer: rawAnswerText(step) }));
  return [
    addStep(context, parentStep.stepId, next),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`, 'input'),
  ];
}

export function refusalIntents(agent: IAgentMeta, context: mls.msg.ExecutionContext, message: string): mls.msg.AgentIntent[] {
  const addMessage: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: `agentDefsL1 deterministic bootstrap. The root LLM is skipped.\n${message}` },
        { type: 'human', content: message },
      ],
      taskTitle: 'agentDefsL1',
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: { taskName: 'agentDefsL1', flowName: 'agentDefsL1', statusOnly: 'true' },
    },
  };
  const result = {
    type: 'result',
    stepId: 0,
    status: 'completed',
    interaction: null,
    nextSteps: [],
    stepTitle: 'Status',
    result: message,
    planning: { planId: 'status', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIResultStep;
  return [addMessage, addStep(context, 1, result, true)];
}

export function routeStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: 'route',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: 'route', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

/** Opens one route. Refusals: missing module, unknown route, extra argument. */
export async function startRoute(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const invocation = parseRouteInvocation(userPrompt || context.message.content || '');
  if (invocation.refusal) return refusalIntents(agent, context, invocation.refusal);
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  let inventory: ModuleInventory;
  try {
    inventory = await readInventoryFromStor(project, invocation.moduleName);
    findRoute(inventory, invocation.routeId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith('Unknown route:')) return refusalIntents(agent, context, message);
    if (message.startsWith('Invalid module name:')) return refusalIntents(agent, context, message);
    throw error;
  }
  const job: RouteJob = { moduleName: invocation.moduleName, routeId: invocation.routeId, project, attempt: 1, cost: 0, errors: [], previousAnswer: '' };
  const addMessage: mls.msg.AgentIntentAddMessageAI = {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentDefsL1 deterministic bootstrap. The root LLM is skipped.' },
        { type: 'human', content: `${invocation.moduleName} ${invocation.routeId}` },
      ],
      taskTitle: `defs ${invocation.moduleName} ${invocation.routeId}`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: {
        taskName: 'agentDefsL1',
        flowName: 'agentDefsL1',
        moduleName: invocation.moduleName,
        project: String(project),
        routeId: invocation.routeId,
      },
    },
  };
  return [addMessage, addStep(context, 1, routeStep(routeJobPrompt(job)), true)];
}

function humanPrompt(packText: string, job: RouteJob): string {
  const header = `module: ${job.moduleName}\nproject: ${job.project}\n`;
  if (!job.errors.length) return `${header}${packText}`;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${header}${packText}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

async function systemPrompt(): Promise<string> {
  const [prompt, shape, conventions] = await Promise.all([
    readAgentText('agentDefsL1/steps/design', 'prompt', '.md'),
    readAgentText('agentDefsL1/docs', 'answerShape', '.md'),
    readAgentText('agentDefsL1/docs', 'conventions', '.md'),
  ]);
  const schema = JSON.stringify(routeAnswerSchema, null, 2);
  return `${prompt.trim()}\n\n${schema}\n\n${shape.trim()}\n\n${conventions.trim()}\n`;
}

/** Raw `answer` argument. Missing or not a string → empty. */
function rawAnswerText(step: mls.msg.AIAgentStep): string {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null || typeof value !== 'object') return '';
  const root = value as Record<string, unknown>;
  const fn = root.function as { arguments?: unknown } | undefined;
  const flexible = root.result as { arguments?: unknown } | undefined;
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments;
  let payload: unknown = candidate;
  if (typeof candidate === 'string') {
    try {
      payload = JSON.parse(candidate) as unknown;
    } catch {
      // Not JSON: the model sent this text as the arguments. Show it to the repair as it came.
      return candidate;
    }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return '';
  const answer = (payload as { answer?: unknown }).answer;
  return typeof answer === 'string' ? answer : '';
}

function answerErrors(step: mls.msg.AIAgentStep, pack: ReturnType<typeof buildRoutePackage>, project: number, inventory: ModuleInventory): string[] {
  try {
    return checkRouteAnswer(pack, parsedAnswer(step), project, inventory.grants);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

function parsedAnswer(step: mls.msg.AIAgentStep): unknown {
  const payload = toolArguments(step);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('schema: writeRouteDefs arguments must be an object.');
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
  if (value === undefined || value === null) throw new Error('schema: the model returned no writeRouteDefs payload.');
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== ROUTE_TOOL) throw new Error(`schema: tool "${String(name)}" is not ${ROUTE_TOOL}.`);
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

/** `<page>.<route>` with the module prefix removed, dots as `--`. Studio splits a shortName on `.`. */
function routeFileShortName(moduleName: string, routeId: string): string {
  const prefix = `${moduleName}.`;
  const bare = routeId.startsWith(prefix) ? routeId.slice(prefix.length) : routeId;
  return bare.replaceAll('.', '--');
}

/** Use cases accepted by earlier routes, in inventory order. The current route is not part of its own catalog. */
export async function priorCatalog(project: number, moduleName: string, routeId: string, inventory: ModuleInventory): Promise<CatalogUsecase[]> {
  const index = inventory.routes.findIndex(item => item.routeId === routeId);
  const latest = new Map<string, CatalogUsecase>();
  for (const route of inventory.routes.slice(0, index < 0 ? 0 : index)) {
    const stored = await readStoredRoute(project, moduleName, route.routeId);
    if (!stored) continue;
    for (const usecase of asRecords(stored.answer.usecases)) {
      const line = catalogLine(usecase, route.routeId);
      if (line) latest.set(line.id, line);
    }
  }
  return [...latest.values()];
}

export interface StoredRoute {
  answer: Record<string, unknown>;
  packageHash: string;
  cost: number;
}

/** Accepted route file, or null when this run has not accepted the route yet. */
export async function readStoredRoute(project: number, moduleName: string, routeId: string): Promise<StoredRoute | null> {
  const info = {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1/routes`,
    shortName: routeFileShortName(moduleName, routeId),
    extension: '.json',
  };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as ReadableFile | undefined;
  if (!file || file.status === 'deleted') return null;
  const text = await readFileText(file);
  const stored: unknown = JSON.parse(text);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
  const body = stored as { answer?: unknown; packageHash?: unknown; cost?: unknown };
  if (!body.answer || typeof body.answer !== 'object' || Array.isArray(body.answer)) return null;
  const cost = Number(body.cost);
  const answer = body.answer as Record<string, unknown>;
  stampInterpretationCauses(answer);
  return {
    answer,
    packageHash: typeof body.packageHash === 'string' ? body.packageHash : '',
    cost: Number.isFinite(cost) ? cost : 0,
  };
}

/**
 * What the model of a route is given: the system prompt (prompt.md, the schema, answerShape.md, conventions.md) and the package.
 * A stored answer is reused only when this hash is the same, so a change in a convention redoes the route.
 */
export async function routeInputHash(pack: RoutePackage): Promise<string> {
  return packageHash(`${await systemPrompt()}\n=====\n${renderRoutePackage(pack)}`);
}

/** Stable hash of the package text. Same text, same hash, in the Studio host and in Node. */
export function packageHash(text: string): string {
  let high = 2166136261;
  let low = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    high = Math.imul(high ^ code, 16777619);
    low = Math.imul(low ^ code, 2246822519);
  }
  return `${(high >>> 0).toString(16).padStart(8, '0')}${(low >>> 0).toString(16).padStart(8, '0')}`;
}

function catalogLine(usecase: Record<string, unknown>, routeId: string): CatalogUsecase | null {
  const id = typeof usecase.usecaseId === 'string' ? usecase.usecaseId : '';
  if (!id) return null;
  return {
    id,
    route: routeId,
    purpose: typeof usecase.purpose === 'string' ? usecase.purpose : '',
    input: fieldNames(usecase.input),
    output: fieldNames(usecase.output),
    reads: asRecords(usecase.reads).map(item => `${String(item.entity ?? '')}.${String(item.capability ?? '')}`).filter(item => item !== '.').join(', '),
    writes: asRecords(usecase.writes).map(item => `${String(item.entity ?? '')}.${String(item.operation ?? 'write')}`).filter(item => item !== '.').join(', '),
    operation: usecaseOperation(usecase),
    required: requiredInputs(usecase),
    rules: [...usecaseRuleIds(usecase)],
    interpretations: usecaseInterpretations(usecase),
  };
}

function fieldNames(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  return Object.keys(value).sort().join(', ');
}

function asRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item));
}

async function readFileText(file: ReadableFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) throw new Error('agentDefsL1 route file is not text.');
  const content = await file.getContent();
  if (typeof content === 'string') return content;
  throw new Error('agentDefsL1 route file is not text.');
}

async function writeAccepted(project: number, moduleName: string, routeId: string, body: { answer: unknown; attempts: number; cost: number; packageHash: string }): Promise<void> {
  const info = {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1/routes`,
    shortName: routeFileShortName(moduleName, routeId),
    extension: '.json',
  };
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
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
  const content = await file.getContent();
  if (typeof content === 'string') return content;
  throw new Error(`agentDefsL1 file is not text: ${folder}/${shortName}${extension}`);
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
    tools: [{ type: 'function', function: { name: ROUTE_TOOL, description: 'Submit the route answer as one JSON text.', parameters: TOOL_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: ROUTE_TOOL } },
  } as mls.msg.AgentIntentPromptReady;
}

function addStep(context: mls.msg.ExecutionContext, parentStepId: number, step: mls.msg.AIPayload, bootstrap = false): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: bootstrap ? '' : context.message.orderAt,
    threadId: context.message.threadId,
    taskId: bootstrap ? '' : (context.task?.PK || ''),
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
