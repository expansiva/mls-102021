/// <mls fileReference="_102021_/l2/agentDefsL1/steps/catalog/runCatalog.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { defsAgentInteraction, requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { packageHash, refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { buildRoutePackage, renderRoutePackage } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { stampInterpretationCauses } from '/_102021_/l2/agentDefsL1/steps/routeGate.js';

export const CATALOG_TOOL = 'writeCatalog';

/** One call, then at most one repair. */
export const CATALOG_CALL_LIMIT = 2;

const TOOL_PARAMETERS = {
  type: 'object',
  properties: {
    answer: { type: 'string', description: 'JSON text of { usecases: [{ id, operation, input, output, rules, interpretations, missing, routes }] }.' },
  },
  required: ['answer'],
};

interface CatalogJob {
  moduleName: string;
  project: number;
  attempt: number;
  cost: number;
  errors: string[];
  previousAnswer: string;
}

interface ReadableFile {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

interface FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

/** `@@agentDefsL1 <module> /catalog`. */
export function isCatalogCommand(value: string): boolean {
  return tokenize(value)[1] === '/catalog';
}

/** Opens the catalog. A stored catalog with the same prompt and package hash makes no model call. */
export async function startCatalog(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = tokenize(userPrompt);
  if (!tokens[0]) return refusalIntents(agent, context, 'Module is missing. Pass @@agentDefsL1 <module> /catalog.');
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
  const hash = await catalogInputHash(inventory);
  const stored = await readStoredCatalog(project, moduleName);
  if (stored?.packageHash === hash) {
    return [opened(agent, context, moduleName, project), doneStep(context, `Catalog reused for ${moduleName}. 0 model calls.`)];
  }
  await writeCallState(project, moduleName, context.task?.PK || '', 0);
  const job: CatalogJob = { moduleName, project, attempt: 1, cost: 0, errors: [], previousAnswer: '' };
  return [opened(agent, context, moduleName, project), addStep(context, 1, catalogStep(JSON.stringify(job)), true)];
}

/** Counts one catalog model call. Over the limit, the step fails and the model is not called. */
export async function guardCatalogCall(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[] | null> {
  const job = parseJob(step.prompt || '');
  const taskId = context.task?.PK || '';
  const state = await readCallState(job.project, job.moduleName);
  const owned = !state?.taskId || state.taskId === taskId;
  const calls = (owned ? state?.calls ?? 0 : 0) + 1;
  await writeCallState(job.project, job.moduleName, state?.taskId || taskId, calls);
  if (calls <= CATALOG_CALL_LIMIT) return null;
  return [updateStatus(context, parentStep, step, hookSequential, 'failed', `CATALOG_CALL_LIMIT: limit ${CATALOG_CALL_LIMIT}, calls ${state?.calls ?? 0}.`)];
}

export async function prepareCatalogPrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const job = parseJob(step.prompt || '');
  const inventory = await readInventoryFromStor(job.project, job.moduleName);
  const system = await systemPrompt();
  const human = humanPrompt(renderCatalogPackage(inventory), job);
  return [promptReady(context, parentStep, step, hookSequential, system, human)];
}

export async function finishCatalogAttempt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const job = parseJob(step.prompt || '');
  const cost = job.cost + attemptCost(step);
  const inventory = await readInventoryFromStor(job.project, job.moduleName);
  const errors = answerErrors(step, inventory);
  if (!errors.length) {
    const accepted = parsedAnswer(step);
    stampCatalogCauses(accepted);
    await writeCatalog(job.project, job.moduleName, {
      generatedBy: 'agentDefsL1',
      answer: accepted,
      attempts: job.attempt,
      cost,
      packageHash: await catalogInputHash(inventory),
    });
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted catalog of ${job.moduleName} in ${job.attempt} attempt(s).`, 'input')];
  }
  if (job.attempt >= CATALOG_CALL_LIMIT) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`, 'input')];
  }
  const next = catalogStep(JSON.stringify({ ...job, attempt: job.attempt + 1, cost, errors, previousAnswer: rawAnswerText(step) }));
  return [
    addStep(context, parentStep.stepId, next),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`, 'input'),
  ];
}

/** The text of every route, then the L4 once. Available use cases stay empty. */
export function renderCatalogPackage(inventory: ModuleInventory): string {
  const packs = inventory.routes.map(route => buildRoutePackage(inventory, route.routeId, []));
  if (!packs.length) return '';
  const rendered = packs.map(pack => renderRoutePackage(pack));
  const mark = '# Available use cases';
  const contracts = rendered.map(text => text.slice(0, text.indexOf(mark)));
  // A route pack keeps the actors, grants, rules and entities of its own route; the shared L4 is the whole module.
  const whole = renderRoutePackage({ ...packs[0], actors: inventory.actors, grants: inventory.grants, rules: inventory.rules, entities: inventory.entities });
  const shared = whole.slice(whole.indexOf(mark));
  return `${contracts.join('\n')}${shared}`;
}

/** Hash of the catalog system prompt plus the package. Same text, same hash. */
export async function catalogInputHash(inventory: ModuleInventory): Promise<string> {
  return packageHash(`${await systemPrompt()}\n=====\n${renderCatalogPackage(inventory)}`);
}

/** Form gate. Unique id, every contract route in some use case, operation entity from the L4. */
export function checkCatalogAnswer(inventory: ModuleInventory, answer: unknown): string[] {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return ['schema: catalog answer must be an object.'];
  const usecases = (answer as { usecases?: unknown }).usecases;
  if (!Array.isArray(usecases)) return ['schema: usecases must be an array.'];
  const errors: string[] = [];
  const ids = new Set<string>();
  const covered = new Set<string>();
  const entities = new Set(inventory.entities.map(entity => entity.entityId));
  const knownRoutes = new Set(inventory.routes.map(route => route.routeId));
  for (const item of usecases) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push('schema: a use case must be an object.');
      continue;
    }
    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id : '';
    if (!id) errors.push('schema: use case id is missing.');
    else if (ids.has(id)) errors.push(`id: "${id}" is repeated.`);
    else ids.add(id);
    const label = id || '(no id)';
    if (typeof row.input !== 'string' || typeof row.output !== 'string') errors.push(`schema: ${label} input and output must be text.`);
    if (!Array.isArray(row.rules) || row.rules.some(rule => typeof rule !== 'string')) errors.push(`schema: ${label} rules must be a list of ids.`);
    const routes = Array.isArray(row.routes) ? row.routes.filter((route): route is string => typeof route === 'string' && route.length > 0) : [];
    if (!Array.isArray(row.routes) || routes.length === 0) errors.push(`routes: use case ${label} has no route.`);
    for (const route of routes) {
      if (!knownRoutes.has(route)) errors.push(`routes: ${label} names ${route}, which is not a contract route.`);
      covered.add(route);
    }
    const operation = typeof row.operation === 'string' ? row.operation : '';
    const match = /^(\S+) (list|read|create|update|transition)$/u.exec(operation);
    if (!match) errors.push(`operation: ${label} must be "<entity> list|read|create|update|transition".`);
    else if (!entities.has(match[1])) errors.push(`operation: ${label} entity "${match[1]}" is not in the L4.`);
    errors.push(...listErrors(row.interpretations, label, 'interpretations', 'reading'));
    errors.push(...listErrors(row.missing, label, 'missing', 'missing'));
  }
  for (const route of inventory.routes) {
    if (!covered.has(route.routeId)) errors.push(`routes: ${route.routeId} is in no use case.`);
  }
  return errors;
}

/** Writes the calculated cause on each catalog interpretation. The model writes `reading` and `basedOn`. */
export function stampCatalogCauses(answer: Record<string, unknown>): void {
  const usecases = Array.isArray(answer.usecases) ? answer.usecases : [];
  const shadow: Record<string, unknown> = {
    usecases: usecases.map(item => {
      const row = item && typeof item === 'object' && !Array.isArray(item) ? item as Record<string, unknown> : {};
      const interpretations = Array.isArray(row.interpretations) ? row.interpretations : [];
      return {
        checks: interpretations.map(entry => {
          const reading = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry as Record<string, unknown> : {};
          return { interpretation: { reading: reading.reading, basedOn: reading.basedOn } };
        }),
      };
    }),
  };
  stampInterpretationCauses(shadow);
  const stamped = shadow.usecases as Array<{ checks: Array<{ interpretation: { improve?: string } }> }>;
  usecases.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const interpretations = (item as { interpretations?: unknown }).interpretations;
    if (!Array.isArray(interpretations)) return;
    interpretations.forEach((entry, entryIndex) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
      const cause = stamped[index]?.checks[entryIndex]?.interpretation.improve;
      if (cause) (entry as { improve?: string }).improve = cause;
    });
  });
}

function listErrors(value: unknown, label: string, field: string, textKey: string): string[] {
  if (!Array.isArray(value)) return [`schema: ${label} ${field} must be a list.`];
  const errors: string[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`schema: ${label} ${field} entry must be an object.`);
      continue;
    }
    const row = entry as Record<string, unknown>;
    if (typeof row[textKey] !== 'string' || !row[textKey]) errors.push(`schema: ${label} ${field} needs ${textKey}.`);
    if (!Array.isArray(row.basedOn) || row.basedOn.some(item => typeof item !== 'string')) errors.push(`schema: ${label} ${field} needs basedOn.`);
  }
  return errors;
}

function answerErrors(step: mls.msg.AIAgentStep, inventory: ModuleInventory): string[] {
  try {
    return checkCatalogAnswer(inventory, parsedAnswer(step));
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

function parsedAnswer(step: mls.msg.AIAgentStep): Record<string, unknown> {
  const payload = toolArguments(step);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('schema: writeCatalog arguments must be an object.');
  const answer = (payload as { answer?: unknown }).answer;
  if (typeof answer !== 'string') throw new Error('schema: answer must be a JSON text.');
  const parsed = JSON.parse(answer) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('schema: catalog answer must be an object.');
  return parsed as Record<string, unknown>;
}

function toolArguments(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error('schema: the model returned no writeCatalog payload.');
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== CATALOG_TOOL) throw new Error(`schema: tool "${String(name)}" is not ${CATALOG_TOOL}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments;
  if (typeof candidate === 'string') return JSON.parse(candidate) as unknown;
  return candidate;
}

function rawAnswerText(step: mls.msg.AIAgentStep): string {
  try {
    const payload = toolArguments(step);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return '';
    const answer = (payload as { answer?: unknown }).answer;
    return typeof answer === 'string' ? answer : '';
  } catch {
    return '';
  }
}

function parseJob(prompt: string): CatalogJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Catalog step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.moduleName === 'string' ? raw.moduleName : '';
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  if (!moduleName || !Number.isInteger(project) || project <= 0) throw new Error('Catalog step prompt needs moduleName and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('Catalog step prompt needs attempt.');
  return { moduleName, project, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer };
}

function humanPrompt(packText: string, job: CatalogJob): string {
  const header = `module: ${job.moduleName}\nproject: ${job.project}\n`;
  if (!job.errors.length) return `${header}${packText}`;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${header}${packText}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

async function systemPrompt(): Promise<string> {
  const [prompt, conventions] = await Promise.all([
    readAgentText('agentDefsL1/steps/catalog', 'prompt', '.md'),
    readAgentText('agentDefsL1/docs', 'conventions', '.md'),
  ]);
  return `${prompt.trim()}\n\n${conventions.trim()}\n`;
}

function tokenize(value: string): string[] {
  return String(value || '').replace(/@@agentDefsL1/giu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}

function catalogInfo(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'catalog', extension: '.json' };
}

function callInfo(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'catalogRun', extension: '.json' };
}

async function readStoredCatalog(project: number, moduleName: string): Promise<{ packageHash: string } | null> {
  const text = await readText(catalogInfo(project, moduleName));
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const hash = (parsed as { packageHash?: unknown }).packageHash;
  return { packageHash: typeof hash === 'string' ? hash : '' };
}

async function readCallState(project: number, moduleName: string): Promise<{ taskId: string; calls: number } | null> {
  const text = await readText(callInfo(project, moduleName));
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const raw = parsed as { taskId?: unknown; calls?: unknown };
  return { taskId: typeof raw.taskId === 'string' ? raw.taskId : '', calls: Number(raw.calls) || 0 };
}

async function writeCallState(project: number, moduleName: string, taskId: string, calls: number): Promise<void> {
  await writeText(callInfo(project, moduleName), `${JSON.stringify({ generatedBy: 'agentDefsL1', moduleName, taskId, limit: CATALOG_CALL_LIMIT, calls }, null, 2)}\n`);
}

async function writeCatalog(project: number, moduleName: string, body: unknown): Promise<void> {
  await writeText(catalogInfo(project, moduleName), `${JSON.stringify(body, null, 2)}\n`);
}

async function readText(info: FileInfo): Promise<string> {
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

async function writeText(info: FileInfo, text: string): Promise<void> {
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
  const text = await readText({ project: 102021, level: 2, folder, shortName, extension });
  if (!text) throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
  return text;
}

function attemptCost(step: mls.msg.AIAgentStep): number {
  const cost = (step.interaction as { cost?: unknown } | null)?.cost;
  const value = typeof cost === 'number' ? cost : Number(cost);
  return Number.isFinite(value) ? value : 0;
}

function catalogStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: 'catalog',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: 'catalog', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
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
        { type: 'human', content: `${moduleName} /catalog` },
      ],
      taskTitle: `defs ${moduleName} /catalog`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: { taskName: 'agentDefsL1', flowName: 'agentDefsL1', moduleName, project: String(project) },
    },
  };
}

function doneStep(context: mls.msg.ExecutionContext, message: string): mls.msg.AgentIntentAddStep {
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
  return addStep(context, 1, result, true);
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
    tools: [{ type: 'function', function: { name: CATALOG_TOOL, description: 'Submit the catalog as one JSON text.', parameters: TOOL_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: CATALOG_TOOL } },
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
