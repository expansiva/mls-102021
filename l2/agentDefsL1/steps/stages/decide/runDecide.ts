/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/runDecide.ts" enhancement="_blank"/>

import { requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { readInventoryFromStor } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import type { StageRunRequest, StageRunResult } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { businessCatalog, internalsOf } from '/_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.js';
import { decideCall, checkDecisionForm, parseDecisions, WRITE_DECISION, writeDecisionParameters, type DecisionRow } from '/_102021_/l2/agentDefsL1/steps/stages/decide/decisionForm.js';
import { endpointDefsAreProse, PROSE_ENDPOINT_STAGE4, readEndpointRequests } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { candidatesFrom, filterQuestions, type FilterAnswer, type FilterQuestion } from '/_102021_/l2/agentDefsL1/steps/stages/decide/filter4.js';
import {
  markStage4Done,
  openDecisionBodies,
  readStageFiles,
  readUsecaseReport,
  USECASE_STAGE_CALL_LIMIT,
  USECASE_STAGE_COST_LIMIT,
  writeUsecaseReport,
  type Stage3Report,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.js';
import { askUnit } from '/_102021_/l2/helpers/waves/waves.js';

const FILTER_PLAN = 'stage4-filter';
const DECIDE_PLAN = 'stage4-decide';
const FILTER_UNIT = 'filter';
const DECISION_SYSTEM = '<!-- modelType: decision -->';

interface DecideJob {
  project: number;
  module: string;
  unit: string;
  attempt: number;
  cost: number;
  errors: string[];
  previousAnswer: string;
  queue: string[];
}

interface Loaded {
  requests: ReturnType<typeof readEndpointRequests>;
  questions: FilterQuestion[];
  state: ReturnType<typeof filterQuestions>['state'];
  internals: ReturnType<typeof internalsOf>;
  entities: string[];
  facts: { rules: Array<{ ruleId: string; sentence: string }>; scopes: Array<{ grantId: string; scopeDescription: string }> };
}

/** The `answers` list of a `decision` reply. The host wraps it as a string, a `result` or a `content`. */
function decisionAnswers(payload: unknown): Array<Record<string, unknown>> | null {
  if (typeof payload === 'string') {
    try { return decisionAnswers(JSON.parse(payload) as unknown); } catch { return null; }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const row = payload as Record<string, unknown>;
  if (Array.isArray(row.answers)) return row.answers.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item));
  if (row.result !== undefined) return decisionAnswers(row.result);
  if (row.content !== undefined) return decisionAnswers(row.content);
  return null;
}

/** Stage 4 start when the module already has endpoint defs. No model call here. */
export async function openStage4(request: StageRunRequest): Promise<StageRunResult> {
  const stageFiles = await readStageFiles(request.project, request.moduleName);
  if (endpointDefsAreProse(stageFiles)) throw new Error(PROSE_ENDPOINT_STAGE4);
  const loaded = await loadPack(request.project, request.moduleName);
  // An empty `unitsDone` is a new round (a reopen, or a stage that has not started). The previous report is not this round.
  const stored = await readUsecaseReport(request.project, request.moduleName);
  const prior = request.unitsDone.length === 0 ? null : stored;
  const decided = new Set((prior?.decisions ?? []).map(row => row.key));
  const pending = loaded.entities.filter(entity => loaded.requests.some(item => item.entity === entity && !decided.has(item.key)));
  const needFilter = loaded.questions.length > 0 && !prior?.candidates;
  // A resume gives an entity left undecided its tries back (a refusal of the last run does not count against this one); the cost stays.
  const units = (prior?.units ?? []).map(row => pending.includes(row.name) ? { ...row, calls: 0, attempts: [], errors: [] } : row);
  await writeUsecaseReport(request.project, request.moduleName, {
    ...blank(request.moduleName, prior),
    units,
    queue: pending,
    notes: prior?.notes ?? [],
  });
  const done = loaded.entities.filter(entity => !pending.includes(entity));
  if (needFilter) {
    return {
      files: [],
      units: [FILTER_UNIT, ...loaded.entities],
      finishedUnits: [],
      modelStep: planStep(FILTER_PLAN, jobOf(request, FILTER_UNIT, pending)),
    };
  }
  const next = pending[0];
  if (!next) return { files: [], units: loaded.entities, finishedUnits: loaded.entities };
  return {
    files: [],
    units: loaded.entities,
    finishedUnits: done,
    modelStep: planStep(DECIDE_PLAN, jobOf(request, next, pending)),
  };
}

/** Counts the filter call. At the ceiling, the step fails and the model is not called. */
export async function beforeStageFilter(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const job = parseJob(step.prompt || '');
    const stopped = await guardCall(context, parentStep, step, hookSequential, job);
    if (stopped) return stopped;
    const loaded = await loadPack(job.project, job.module);
    if (loaded.questions.length === 0) throw new Error(`runDecide: ${job.module} has no filter question.`);
    return [filterReady(context, parentStep, step, hookSequential, JSON.stringify({ state: loaded.state, questions: loaded.questions }))];
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** Reads `answers` from `payload[0]`. A refusal or `partial` is a note. Then the first decision step opens. */
export async function afterStageFilter(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: DecideJob;
  try {
    job = parseJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const spent = attemptCost(step);
  try {
    const loaded = await loadPack(job.project, job.module);
    const payload = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
    const notes: string[] = [];
    const root = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
    if (root.partial === true) notes.push('partial');
    const answers = decisionAnswers(payload);
    const picked = answers
      ? candidatesFrom(answers as FilterAnswer[], loaded.questions)
      : { candidates: Object.fromEntries(loaded.questions.map(question => [question.id, [] as string[]])), notes: ['filter answer was refused'] };
    notes.push(...picked.notes);
    const report = await readUsecaseReport(job.project, job.module);
    await remember(job, modelOf(step), spent, 'accepted', []);
    const pending = report?.queue?.length ? report.queue : loaded.entities;
    await writeUsecaseReport(job.project, job.module, {
      ...blank(job.module, await readUsecaseReport(job.project, job.module)),
      candidates: picked.candidates,
      notes: mergeNotes([...(report?.notes ?? []), ...notes]),
      queue: pending,
    });
    const next = pending[0];
    if (!next) {
      return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Filter of ${job.module} kept no entity.`)];
    }
    return [
      addStep(context, parentStep.stepId, planStep(DECIDE_PLAN, { ...job, unit: next, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: pending })),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Filter kept candidates. Next: ${next}.`),
    ];
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** One entity. At the ceiling, the step fails and the model is not called. */
export async function beforeStageDecide(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const job = parseJob(step.prompt || '');
    const stopped = await guardCall(context, parentStep, step, hookSequential, job);
    if (stopped) return stopped;
    const loaded = await loadPack(job.project, job.module);
    const report = await readUsecaseReport(job.project, job.module);
    const pack = decideCall(loaded.requests, report?.candidates ?? {}, loaded.internals, job.unit, loaded.facts);
    if (pack.requests.length === 0) throw new Error(`runDecide: ${job.module} has no request for ${job.unit}.`);
    const system = await readAgentText('agentDefsL1/steps/stages/decide', 'promptStageDecide', '.md');
    const names = pack.requests.flatMap(item => item.callableInternals.map(internal => internal.name));
    return [decideReady(context, parentStep, step, hookSequential, system.trim(), humanOf(pack, job), pack.requests.map(item => item.key), [...new Set(names)])];
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** One repair. Accepted decisions are stored. The last entity ends the step. */
export async function afterStageDecide(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: DecideJob;
  try {
    job = parseJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const spent = attemptCost(step);
  try {
    const loaded = await loadPack(job.project, job.module);
    const report = await readUsecaseReport(job.project, job.module);
    const pack = decideCall(loaded.requests, report?.candidates ?? {}, loaded.internals, job.unit, loaded.facts);
    const parsed = readDecisions(step);
    const form = parsed.rows ? checkDecisionForm(pack.requests, parsed.rows, {
      requests: loaded.requests.map(item => ({ key: item.key, rules: item.rules })),
      decisions: (report?.decisions ?? []).filter(row => !pack.requests.some(item => item.key === row.key)),
    }) : [];
    const errors = parsed.rows ? form.map(error => `${error.key}: ${error.message}`) : parsed.errors;
    if (parsed.rows && errors.length === 0) {
      const kept = mergeDecisions(report?.decisions ?? [], parsed.rows);
      await remember(job, modelOf(step), spent, 'accepted', []);
      const rest = job.queue.filter(name => name !== job.unit);
      await writeUsecaseReport(job.project, job.module, {
        ...blank(job.module, await readUsecaseReport(job.project, job.module)),
        decisions: kept,
        queue: rest,
      });
      await markStage4Done(job.project, job.module, job.unit);
      if (!rest.length) {
        const body = await openDecisionBodies(job.project, job.module);
        if (!body) {
          return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${job.unit}. Stage 4 of ${job.module} has no use-case units.`)];
        }
        return [
          addStep(context, parentStep.stepId, body),
          updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${job.unit}. Next: ${JSON.parse(body.prompt || '{}').unit}.`),
        ];
      }
      const next = planStep(DECIDE_PLAN, { ...job, unit: rest[0] ?? '', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: rest });
      return [
        addStep(context, parentStep.stepId, next),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${job.unit}. Next: ${rest[0]}.`),
      ];
    }
    const current = await readUsecaseReport(job.project, job.module);
    const row = current?.units.find(item => item.name === job.unit);
    const calls = row?.calls ?? job.attempt;
    const attempts = (row?.attempts.length ?? 0) + 1;
    const verdict = askUnit({ calls, attempts });
    await remember(job, modelOf(step), spent, 'refused', errors);
    if (!verdict.ask) {
      return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`)];
    }
    const next = planStep(DECIDE_PLAN, { ...job, attempt: job.attempt + 1, cost: job.cost + spent, errors, previousAnswer: rawText(step) });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
    ];
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

function jobOf(request: StageRunRequest, unit: string, queue: string[]): DecideJob {
  return { project: request.project, module: request.moduleName, unit, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue };
}

async function loadPack(project: number, moduleName: string): Promise<Loaded> {
  const inventory = await readInventoryFromStor(project, moduleName);
  const files = await readStageFiles(project, moduleName);
  const stage1 = files.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = files.filter(file => file.path.includes('/layer_2_application/ports/'));
  const requests = readEndpointRequests(files);
  const catalog = businessCatalog(files);
  const pack = filterQuestions(requests, catalog);
  const entities = [...new Set(requests.map(item => item.entity).filter(entity => entity !== ''))].sort((a, b) => a.localeCompare(b, 'en'));
  return {
    requests,
    questions: pack.questions,
    state: pack.state,
    internals: internalsOf(inventory, stage1, stage2),
    entities,
    facts: {
      rules: inventory.rules.map(rule => ({ ruleId: rule.ruleId, sentence: rule.text })),
      scopes: inventory.grants.map(grant => ({ grantId: grant.grantId, scopeDescription: grant.scopeDescription })),
    },
  };
}

function humanOf(pack: ReturnType<typeof decideCall>, job: DecideJob): string {
  const body = JSON.stringify(pack, null, 2);
  if (!job.errors.length) return body;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${body}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

function mergeDecisions(kept: readonly { key: string }[], rows: readonly DecisionRow[]): DecisionRow[] {
  const byKey = new Map(kept.filter((row): row is DecisionRow => 'usecase' in row).map(row => [row.key, row]));
  for (const row of rows) byKey.set(row.key, row);
  return [...byKey.values()];
}

async function guardCall(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: DecideJob,
): Promise<mls.msg.AgentIntent[] | null> {
  const report = await readUsecaseReport(job.project, job.module);
  const taskId = context.task?.PK || '';
  const sameTask = !report?.task || report.task === taskId;
  const taskCalls = sameTask ? report?.taskCalls ?? 0 : 0;
  const cost = report?.cost ?? 0;
  if (cost >= USECASE_STAGE_COST_LIMIT || taskCalls >= USECASE_STAGE_CALL_LIMIT) {
    const reason = cost >= USECASE_STAGE_COST_LIMIT
      ? `cost ${cost} reached the limit ${USECASE_STAGE_COST_LIMIT}`
      : `calls ${taskCalls} reached the limit ${USECASE_STAGE_CALL_LIMIT}`;
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `stage 4 stopped before the call: ${reason}.`)];
  }
  await writeUsecaseReport(job.project, job.module, {
    ...blank(job.module, report),
    calls: (report?.calls ?? 0) + 1,
    task: taskId,
    taskCalls: taskCalls + 1,
    openAt: { name: job.unit, at: Date.now() },
  });
  return null;
}

async function remember(job: DecideJob, model: string, spent: number, gate: 'accepted' | 'refused', errors: string[]): Promise<void> {
  const report = await readUsecaseReport(job.project, job.module);
  const units = report?.units ? [...report.units] : [];
  const attempt = { n: job.attempt, errors: [...errors], cost: spent, model };
  const row = units.find(item => item.name === job.unit);
  if (row) {
    row.model = model || row.model;
    row.cost += spent;
    row.calls += 1;
    row.gate = gate;
    row.errors = errors;
    row.attempts = [...(row.attempts ?? []), attempt];
  } else {
    units.push({ name: job.unit, model, cost: spent, calls: 1, ms: 0, gate, errors, attempts: [attempt] });
  }
  const cost = units.reduce((sum, item) => sum + item.cost, 0);
  await writeUsecaseReport(job.project, job.module, { ...blank(job.module, report), units, cost, openAt: undefined });
}

function blank(moduleName: string, report: Stage3Report | null): Stage3Report {
  return {
    generatedBy: 'agentDefsL1',
    stage: 'usecases',
    module: moduleName,
    units: report?.units ?? [],
    cost: report?.cost ?? 0,
    calls: report?.calls ?? 0,
    notes: report?.notes ?? [],
    ...(report?.openAt ? { openAt: report.openAt } : {}),
    task: report?.task ?? '',
    taskCalls: report?.taskCalls ?? 0,
    queue: report?.queue ?? [],
    deferred: report?.deferred ?? [],
    ...(report?.candidates ? { candidates: report.candidates } : {}),
    ...(report?.decisions ? { decisions: report.decisions } : {}),
  };
}

function mergeNotes(notes: readonly string[]): string[] {
  const out: string[] = [];
  for (const note of notes) if (note && !out.includes(note)) out.push(note);
  return out;
}

function planStep(planId: string, job: DecideJob): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: planId,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify(job),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function parseJob(prompt: string): DecideJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Decision step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.module === 'string' ? raw.module : '';
  const unit = typeof raw.unit === 'string' ? raw.unit : '';
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  const queue = Array.isArray(raw.queue) ? raw.queue.filter((item): item is string => typeof item === 'string') : [];
  if (!moduleName || !unit || !Number.isInteger(project) || project <= 0) throw new Error('Decision step prompt needs module, unit and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('Decision step prompt needs attempt.');
  return { project, module: moduleName, unit, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer, queue };
}

function filterReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  humanPrompt: string,
): mls.msg.AgentIntentPromptReady {
  requireDefsSystemPrompt(step.agentName || 'agentDefsL1', DECISION_SYSTEM);
  return {
    type: 'prompt_ready',
    args: step.prompt || '',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt: DECISION_SYSTEM,
    humanPrompt,
    tools: [],
  } as mls.msg.AgentIntentPromptReady;
}

function decideReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  systemPrompt: string,
  humanPrompt: string,
  keys: string[],
  calls: string[],
): mls.msg.AgentIntentPromptReady {
  requireDefsSystemPrompt(step.agentName || 'agentDefsL1', systemPrompt);
  return {
    type: 'prompt_ready',
    args: step.prompt || '',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt,
    humanPrompt,
    tools: [{
      type: 'function',
      function: { name: WRITE_DECISION, description: 'Submit reuse, extend or new for every request of this entity.', parameters: writeDecisionParameters(keys, calls) },
    }],
    toolChoice: { type: 'function', function: { name: WRITE_DECISION } },
  } as mls.msg.AgentIntentPromptReady;
}

/** The host stores a tool call as `payload[0].function.arguments`. `parseDecisions` reads `arguments` on the object. */
function decisionPayload(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const root = value as Record<string, unknown>;
  const fn = root.function as { arguments?: unknown } | undefined;
  if (fn && fn.arguments !== undefined && root.arguments === undefined) return { ...root, arguments: fn.arguments };
  return value;
}

function readDecisions(step: mls.msg.AIAgentStep): { rows?: DecisionRow[]; errors: string[] } {
  try {
    return { rows: parseDecisions(decisionPayload(step)), errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : String(error)] };
  }
}

function rawText(step: mls.msg.AIAgentStep): string {
  try {
    return JSON.stringify(parseDecisions(decisionPayload(step)));
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function modelOf(step: mls.msg.AIAgentStep): string {
  const interaction = step.interaction as { model?: unknown; trace?: unknown } | null;
  const trace = Array.isArray(interaction?.trace) ? interaction.trace.filter((line): line is string => typeof line === 'string') : [];
  const call = answeredCall(trace);
  if (call) return `${call.provider}/${call.model} (${call.alias})${call.fallback ? ' fallback' : ''}`;
  return typeof interaction?.model === 'string' ? interaction.model : '';
}

function attemptCost(step: mls.msg.AIAgentStep): number {
  const cost = (step.interaction as { cost?: unknown } | null)?.cost;
  const value = typeof cost === 'number' ? cost : Number(cost);
  return Number.isFinite(value) ? value : 0;
}

function updateStatus(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  status: 'completed' | 'failed',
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

function addStep(context: mls.msg.ExecutionContext, parentStepId: number, step: mls.msg.AIAgentStep): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId,
    step,
  };
}

async function readAgentText(folder: string, shortName: string, extension: string): Promise<string> {
  const stored = mls.stor.files[mls.stor.getKeyToFile({ project: 102021, level: 2, folder, shortName, extension })] as { status?: string; getValueInfo?: () => Promise<{ content?: unknown }>; getContent?: () => Promise<unknown> } | undefined;
  if (!stored || stored.status === 'deleted') throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
  if (stored.getValueInfo) {
    const local = await stored.getValueInfo();
    if (typeof local?.content === 'string' && local.content) return local.content;
  }
  if (stored.getContent) {
    const content = await stored.getContent();
    if (typeof content === 'string' && content) return content;
  }
  throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
}
