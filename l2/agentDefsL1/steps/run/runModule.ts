/// <mls fileReference="_102021_/l2/agentDefsL1/steps/run/runModule.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { defsAgentInteraction } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { blindInputHash, blindStep } from '/_102021_/l2/agentDefsL1/steps/blind/runBlind.js';
import type { BlindPoint } from '/_102021_/l2/agentDefsL1/steps/blind/runBlind.js';
import { priorCatalog, readStoredRoute, refusalIntents, routeInputHash, routeStep } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { CALL_LIMIT_MESSAGE, callLimit, closeRunState, countCall, openRunState, readRunState } from '/_102021_/l2/agentDefsL1/steps/run/callLimit.js';
import { publishedMessage, recordModelCall, resetCallLog } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { publishModule, type PublishRoute } from '/_102021_/l2/agentDefsL1/steps/publish/runPublish.js';
import { buildRoutePackage } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';

interface ReadableFile {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

/** `@@agentDefsL1 <module> /run`, including a run with an extra argument. `/route` is not a run. */
export function isRunCommand(value: string): boolean {
  return tokenize(value)[1] === '/run';
}

/** `@@agentDefsL1 <module> /publish`, including a publish with an extra argument. */
export function isPublishCommand(value: string): boolean {
  return tokenize(value)[1] === '/publish';
}

/** Opens the module run. The first step is the first route that still needs the model, a blind read, or publish. */
export async function startRun(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = tokenize(userPrompt);
  if (!tokens[0]) return refusalIntents(agent, context, 'Module is missing. Pass @@agentDefsL1 <module> /run.');
  if (tokens.length > 2) return refusalIntents(agent, context, `Unexpected extra argument: ${tokens.slice(2).join(' ')}.`);
  const moduleName = tokens[0];
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  let inventory: ModuleInventory;
  try {
    inventory = await readInventoryFromStor(project, moduleName);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith('Invalid module name:') || message.startsWith('No v2 contract')) return refusalIntents(agent, context, message);
    throw error;
  }
  const pages = pageIds(inventory);
  await openRunState(project, moduleName, context.task?.PK || '', callLimit(inventory.routes.length, pages.length));
  await resetCallLog(project, moduleName);
  const pending: string[] = [];
  for (const route of inventory.routes) {
    if (await samePackage(project, moduleName, route.routeId, inventory)) continue;
    pending.push(route.routeId);
  }
  const step = pending.length
    ? routeStep(routePrompt(moduleName, pending[0], project, pages, pending.slice(1)))
    : await nextAfterRoutes(project, moduleName, pages, 0, true);
  return [opened(agent, context, moduleName, project, 'run'), addStep(context, 1, step, true)];
}

/**
 * Opens publish only. Inventory, then one publish step over the accepted route files and blind reports.
 * No package hash, no model, no `run.json`. A missing accepted route fails that step inside `publishFromStor`.
 */
export async function startPublish(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = tokenize(userPrompt);
  if (!tokens[0]) return refusalIntents(agent, context, 'Module is missing. Pass @@agentDefsL1 <module> /publish.');
  if (tokens.length > 2) return refusalIntents(agent, context, `Unexpected extra argument: ${tokens.slice(2).join(' ')}.`);
  const moduleName = tokens[0];
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  try {
    await readInventoryFromStor(project, moduleName);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith('Invalid module name:') || message.startsWith('No v2 contract')) return refusalIntents(agent, context, message);
    throw error;
  }
  const step = publishStep(JSON.stringify({ run: true, moduleName, project, holdGapReports: true }));
  return [opened(agent, context, moduleName, project, 'publish'), addStep(context, 1, step, true)];
}

/** After a route that belongs to `/run`, schedule the next route, then the blind reads. A repair stays on this route. */
export async function continueAfterRoute(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  intents: mls.msg.AgentIntent[],
): Promise<mls.msg.AgentIntent[]> {
  const raw = readCursor(step.prompt || '');
  await recordRunCall(context, step);
  if (!raw) return continueAfterRepair(context, parentStep, step, intents);
  carry(raw, intents);
  if (failed(intents) || queued(intents)) return intents;
  const moduleName = String(raw.moduleName ?? '');
  const project = Number(raw.project);
  const pages = stringArray(raw.pages);
  const pending = stringArray(raw.pendingRoutes);
  const next = pending.length
    ? routeStep(routePrompt(moduleName, pending[0], project, pages, pending.slice(1)))
    : await nextAfterRoutes(project, moduleName, pages, 0, false);
  insertBeforeFirstStatus(intents, addStep(context, parentStep.stepId, next));
  return intents;
}

/** After a route that a blind read sent back: the next repair, or the blind read of the page again after the last one. */
function continueAfterRepair(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  intents: mls.msg.AgentIntent[],
): mls.msg.AgentIntent[] {
  const raw: unknown = JSON.parse(step.prompt || '{}');
  const after = raw && typeof raw === 'object' ? (raw as { after?: { routes?: unknown; blind?: unknown } }).after : undefined;
  if (!after || typeof after.blind !== 'string' || !Array.isArray(after.routes)) return intents;
  if (failed(intents) || queued(intents)) return intents;
  const rest = after.routes.filter((item): item is string => typeof item === 'string');
  const next = rest.length
    ? routeStep(JSON.stringify({ ...(JSON.parse(rest[0]) as Record<string, unknown>), after: { routes: rest.slice(1), blind: after.blind } }))
    : blindStep(after.blind, ['route']);
  insertBeforeFirstStatus(intents, addStep(context, parentStep.stepId, next));
  return intents;
}

/** After a blind read that belongs to `/run`, schedule the next page, or publish when the pages are done. */
export async function continueAfterBlind(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  intents: mls.msg.AgentIntent[],
): Promise<mls.msg.AgentIntent[]> {
  const raw = readCursor(step.prompt || '');
  await recordRunCall(context, step);
  if (!raw) return intents;
  carry(raw, intents);
  if (failed(intents) || queued(intents)) return intents;
  const moduleName = String(raw.moduleName ?? '');
  const project = Number(raw.project);
  const pages = stringArray(raw.pages);
  const next = await nextAfterRoutes(project, moduleName, pages, Number(raw.pageIndex) + 1, false);
  insertBeforeFirstStatus(intents, addStep(context, parentStep.stepId, next));
  return intents;
}

/** Records the call of a route or blind step that belongs to the run of this task, a route sent back by a blind read included. */
async function recordRunCall(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep): Promise<void> {
  const raw: unknown = JSON.parse(step.prompt || '{}');
  const cursor = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as { moduleName?: unknown; project?: unknown } : {};
  const moduleName = String(cursor.moduleName ?? '');
  const project = Number(cursor.project);
  if (!moduleName || !Number.isInteger(project) || project <= 0) return;
  const state = await readRunState(project, moduleName);
  if (!state || !state.taskId || state.taskId !== (context.task?.PK || '')) return;
  await recordModelCall(project, moduleName, step);
}

/**
 * Counts the model call of a route or blind step of the run. When the run is over its limit, the step fails with the reason
 * and nothing else is scheduled or published. Returns null when the call may go on.
 */
export async function guardCall(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[] | null> {
  const raw: unknown = JSON.parse(step.prompt || '{}');
  const cursor = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as { moduleName?: unknown; project?: unknown } : {};
  const moduleName = String(cursor.moduleName ?? '');
  const project = Number(cursor.project);
  if (!moduleName || !Number.isInteger(project) || project <= 0) return null;
  const stopped = await countCall(project, moduleName, context.task?.PK || '', step.stepId);
  if (!stopped) return null;
  return [updateStatus(context, parentStep, step, hookSequential, 'failed', `${CALL_LIMIT_MESSAGE} Limit ${stopped.limit}, calls ${stopped.calls}, last step ${stopped.lastStep}.`)];
}

/** Publish reads the accepted routes and the blind reports. It does not call the model. */
export async function beforePublish(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const raw = readCursor(step.prompt || '') ?? {};
  const moduleName = String(raw.moduleName ?? '');
  const project = Number(raw.project);
  try {
    const report = await publishFromStor(project, moduleName, raw.holdGapReports === true);
    await closeRunState(project, moduleName, context.task?.PK || '');
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', publishedMessage(moduleName, report.fallbacks), 'input')];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

async function publishFromStor(project: number, moduleName: string, holdGapReports = false) {
  const inventory = await readInventoryFromStor(project, moduleName);
  const routes: PublishRoute[] = [];
  for (const route of inventory.routes) {
    const stored = await readStoredRoute(project, moduleName, route.routeId);
    if (!stored) throw new Error(`No accepted route: ${route.routeId}`);
    const pack = buildRoutePackage(inventory, route.routeId, await priorCatalog(project, moduleName, route.routeId, inventory));
    routes.push({ answer: stored.answer, pack, accessGrants: inventory.grants, cost: stored.cost });
  }
  return publishModule(project, moduleName, routes, await blindPoints(project, moduleName, pageIds(inventory)), { holdGapReports });
}

/** A stored route whose package hash is the hash of the package this run would send. */
async function samePackage(project: number, moduleName: string, routeId: string, inventory: ModuleInventory): Promise<boolean> {
  const stored = await readStoredRoute(project, moduleName, routeId);
  if (!stored?.packageHash) return false;
  const pack = buildRoutePackage(inventory, routeId, await priorCatalog(project, moduleName, routeId, inventory));
  return stored.packageHash === await routeInputHash(pack);
}

/** `reuse` skips a page that already has a blind report. After a route was redone, every page is read again. */
async function nextAfterRoutes(project: number, moduleName: string, pages: readonly string[], from: number, reuse: boolean): Promise<mls.msg.AIAgentStep> {
  for (let index = from; index < pages.length; index += 1) {
    if (reuse && await blindIsCurrent(project, moduleName, pages[index])) continue;
    return blindStep(blindPrompt(moduleName, pages[index], project, pages, index));
  }
  return publishStep(JSON.stringify({ run: true, moduleName, project }));
}

/** A blind report is reused only when it was made with the same system prompt and the same page defs. */
async function blindIsCurrent(project: number, moduleName: string, pageId: string): Promise<boolean> {
  const text = await blindText(project, moduleName, pageId);
  if (!text) return false;
  const stored: unknown = JSON.parse(text);
  const hash = stored && typeof stored === 'object' ? (stored as { inputHash?: unknown }).inputHash : undefined;
  return typeof hash === 'string' && hash === await blindInputHash(project, moduleName, pageId);
}

async function blindPoints(project: number, moduleName: string, pages: readonly string[]): Promise<BlindPoint[]> {
  const points: BlindPoint[] = [];
  for (const pageId of pages) {
    const text = await blindText(project, moduleName, pageId);
    if (!text) continue;
    const stored: unknown = JSON.parse(text);
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error(`blind report is not an object: ${pageId}`);
    const reported = (stored as { reported?: unknown }).reported;
    if (!Array.isArray(reported)) throw new Error(`blind report has no points: ${pageId}`);
    for (const item of reported) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`blind report point is not an object: ${pageId}`);
      const point = item as BlindPoint;
      points.push({ where: String(point.where ?? ''), question: String(point.question ?? ''), kind: point.kind });
    }
  }
  return points;
}

async function blindText(project: number, moduleName: string, pageId: string): Promise<string> {
  const info = { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1/blind`, shortName: pageId, extension: '.json' };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as ReadableFile | undefined;
  if (!file || file.status === 'deleted') return '';
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

function pageIds(inventory: ModuleInventory): string[] {
  const pages: string[] = [];
  for (const route of inventory.routes) {
    if (!pages.includes(route.pageId)) pages.push(route.pageId);
  }
  return pages;
}

function routePrompt(moduleName: string, routeId: string, project: number, pages: readonly string[], pendingRoutes: readonly string[]): string {
  return JSON.stringify({
    moduleName,
    routeId,
    project,
    attempt: 1,
    cost: 0,
    errors: [],
    previousAnswer: '',
    run: true,
    pages,
    pendingRoutes,
  });
}

function blindPrompt(moduleName: string, pageId: string, project: number, pages: readonly string[], pageIndex: number): string {
  return JSON.stringify({
    moduleName,
    pageId,
    project,
    cost: 0,
    returned: [],
    reported: [],
    run: true,
    pages,
    pageIndex,
  });
}

function publishStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: 'publish',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: 'publish', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function carry(raw: Record<string, unknown>, intents: mls.msg.AgentIntent[]): void {
  for (const intent of intents) {
    if (intent.type !== 'add-step') continue;
    const plan = intent.step.planning?.planId;
    if (plan !== 'route' && plan !== 'blind') continue;
    // A route that a blind read sends back is a repair of that route. It carries no cursor: when it ends, the
    // blind read of the page that was queued with it goes on. With the cursor, it started the whole chain again.
    if (plan === 'route' && raw.pendingRoutes === undefined) {
      // A repair has no cursor of its own; the blind read that follows the last repair carries the one of the page.
      const repair = intent.step as mls.msg.AIAgentStep;
      const job = JSON.parse(repair.prompt || '{}') as { after?: { routes: string[]; blind: string } };
      if (job.after) {
        const blind = JSON.parse(job.after.blind) as Record<string, unknown>;
        blind.run = true;
        blind.pages = raw.pages;
        if (blind.pageIndex === undefined) blind.pageIndex = raw.pageIndex;
        job.after.blind = JSON.stringify(blind);
        repair.prompt = JSON.stringify(job);
      }
      continue;
    }
    const step = intent.step as mls.msg.AIAgentStep;
    const body = JSON.parse(step.prompt || '{}') as Record<string, unknown>;
    body.run = true;
    body.pages = raw.pages;
    if (plan === 'route' && body.pendingRoutes === undefined) body.pendingRoutes = raw.pendingRoutes;
    if (plan === 'blind' && body.pageIndex === undefined) body.pageIndex = raw.pageIndex;
    step.prompt = JSON.stringify(body);
  }
}

function readCursor(prompt: string): Record<string, unknown> | null {
  if (!prompt.includes('"run":true')) return null;
  const parsed: unknown = JSON.parse(prompt);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const raw = parsed as Record<string, unknown>;
  return raw.run === true ? raw : null;
}

function failed(intents: readonly mls.msg.AgentIntent[]): boolean {
  return intents.some(item => item.type === 'update-status' && item.status === 'failed');
}

/** The host closes the parent when its only child completes. The next child has to exist before that status. */
function insertBeforeFirstStatus(intents: mls.msg.AgentIntent[], intent: mls.msg.AgentIntent): void {
  const index = intents.findIndex(item => item.type === 'update-status');
  if (index < 0) intents.push(intent);
  else intents.splice(index, 0, intent);
}

function queued(intents: readonly mls.msg.AgentIntent[]): boolean {
  return intents.some(item => item.type === 'add-step' && (item.step.planning?.planId === 'route' || item.step.planning?.planId === 'blind'));
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function tokenize(value: string): string[] {
  return String(value || '').replace(/@@agentDefsL1/giu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}

function opened(agent: IAgentMeta, context: mls.msg.ExecutionContext, moduleName: string, project: number, command: 'run' | 'publish'): mls.msg.AgentIntentAddMessageAI {
  return {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentDefsL1 deterministic bootstrap. The root LLM is skipped.' },
        { type: 'human', content: `${moduleName} /${command}` },
      ],
      taskTitle: `defs ${moduleName} /${command}`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: {
        taskName: 'agentDefsL1',
        flowName: 'agentDefsL1',
        moduleName,
        project: String(project),
        command,
      },
    },
  };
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
