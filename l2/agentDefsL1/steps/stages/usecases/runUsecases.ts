/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.ts" enhancement="_blank"/>

import { defsAgentInteraction, requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import { readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { sha256Hex, type StageRecord, type StageRunRequest, type StageRunResult, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { buildStageUsecases, type StageUsecaseSourceFile, type StageUsecaseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import {
  STAGE_USECASE_SCHEMA,
  WRITE_STAGE_USECASE,
  WRITE_STAGE_USECASE_PARAMETERS,
  checkStageUsecase,
  type StageUsecaseAnswer,
  type StageUsecaseGateFacts,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

/** Hard stop before the next model call. Read by the stage 3 hooks. */
export const STAGE3_COST_LIMIT = 4;

/** Model calls of one task. Read by the stage 3 hooks. */
export const STAGE3_CALL_LIMIT = 40;

const PLAN_ID = 'stage3-usecase';
const USECASE_FOLDER = folderFor('usecase').folder;

interface UsecaseJob {
  project: number;
  module: string;
  unit: string;
  attempt: number;
  cost: number;
  errors: string[];
  previousAnswer: string;
  queue: string[];
  deferred: string[];
}

interface UnitRow {
  name: string;
  model: string;
  cost: number;
  calls: number;
  gate: 'accepted' | 'refused' | 'deferred';
  errors: string[];
}

interface Stage3Report {
  generatedBy: 'agentDefsL1';
  module: string;
  units: UnitRow[];
  cost: number;
  calls: number;
  notes: string[];
  /** Task that owns `taskCalls`. A new task starts that count again. */
  task: string;
  taskCalls: number;
  queue: string[];
  deferred: string[];
}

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

interface FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

/** Stage 3 runner. Names the units and opens the first one that is not done. No model call. */
export async function runUsecasesStage3(request: StageRunRequest): Promise<StageRunResult> {
  const inventory = await readInventoryFromStor(request.project, request.moduleName);
  const stageFiles = await readStageFiles(request.project, request.moduleName);
  const built = buildStageUsecases(inventory, stageFiles);
  const names = built.units.map(unit => unit.name);
  const done = new Set(request.unitsDone);
  const fresh = done.size === 0;
  const prior = fresh ? null : await readReport(request.project, request.moduleName);
  const queue = pendingNames(names, done, prior);
  await writeReport(request.project, request.moduleName, {
    ...blankReport(request.moduleName, fresh ? null : prior),
    notes: built.notes,
    queue,
    deferred: fresh ? [] : prior?.deferred ?? [],
  });
  const next = queue[0];
  const job: UsecaseJob | undefined = next
    ? { project: request.project, module: request.moduleName, unit: next, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue, deferred: fresh ? [] : prior?.deferred ?? [] }
    : undefined;
  return {
    files: [],
    units: names,
    finishedUnits: [...request.unitsDone],
    ...(job ? { modelStep: usecaseStep(job) } : {}),
  };
}

/** Counts one use-case call. At the ceiling, the step fails and the model is not called. */
export async function beforeStageUsecase(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const job = parseJob(step.prompt || '');
    const stopped = await guardCall(context, parentStep, step, hookSequential, job);
    if (stopped) return stopped;
    return await preparePrompt(context, parentStep, step, hookSequential, job);
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** Gate, one repair, then a stop. An accepted answer writes the def and opens the next unit. */
export async function afterStageUsecase(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: UsecaseJob;
  try {
    job = parseJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const model = modelOf(step);
  const spent = attemptCost(step);
  try {
    const loaded = await load(job.project, job.module);
    const unit = loaded.units.find(item => item.name === job.unit);
    if (!unit) throw new Error(`runUsecases: ${job.module} has no unit ${job.unit}`);
    const ordering = unwrittenCalls(unit, loaded.units, await writtenNames(job.project, job.module), parsedCalls(step));
    const gateErrors = answerGateErrors(step, unit, gateFacts(loaded.inventory, loaded.units, unit));
    const orderingOnly = isOrderingOnly(job, ordering, gateErrors);
    const errors = orderingOnly ? ordering : [...ordering, ...gateErrors];
    if (!errors.length) {
      const answer = parsedAnswer(step);
      const text = renderDef(job.project, job.module, unit, answer);
      const rel = `${USECASE_FOLDER}/${unit.name}.defs.ts`;
      await writeText(locate(job.project, job.module, rel), text);
      await recordAccepted(job.project, job.module, rel, text, unit.name, loaded.units.map(item => item.name));
      await remember(job, model, spent, 'accepted', []);
      const rest = job.queue.filter(name => name !== unit.name);
      await setQueue(job.project, job.module, rest);
      if (!rest.length) {
        return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${unit.name}. Stage 3 of ${job.module} is closed.`)];
      }
      const next = usecaseStep({ ...job, unit: rest[0] ?? '', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: rest });
      return [
        addStep(context, parentStep.stepId, next),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${unit.name}. Next: ${rest[0]}.`),
      ];
    }
    if (orderingOnly) {
      const rest = [...job.queue.filter(name => name !== unit.name), unit.name];
      const deferred = [...job.deferred, unit.name];
      await remember(job, model, spent, 'deferred', ordering);
      await setQueue(job.project, job.module, rest, deferred);
      const next = usecaseStep({ ...job, unit: rest[0] ?? unit.name, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: rest, deferred });
      return [
        addStep(context, parentStep.stepId, next),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `Deferred ${unit.name}: ${ordering.join(' | ')}`),
      ];
    }
    await remember(job, model, spent, 'refused', errors);
    if (job.attempt >= 2) {
      return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`)];
    }
    const next = usecaseStep({ ...job, attempt: job.attempt + 1, cost: job.cost + spent, errors, previousAnswer: rawAnswerText(step) });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

async function guardCall(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: UsecaseJob,
): Promise<mls.msg.AgentIntent[] | null> {
  const report = await readReport(job.project, job.module);
  const taskId = context.task?.PK || '';
  const sameTask = !report?.task || report.task === taskId;
  const taskCalls = sameTask ? report?.taskCalls ?? 0 : 0;
  const cost = report?.cost ?? 0;
  if (cost >= STAGE3_COST_LIMIT || taskCalls >= STAGE3_CALL_LIMIT) {
    const reason = cost >= STAGE3_COST_LIMIT
      ? `cost ${cost} reached the limit ${STAGE3_COST_LIMIT}`
      : `calls ${taskCalls} reached the limit ${STAGE3_CALL_LIMIT}`;
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `stage 3 stopped before the call: ${reason}.`)];
  }
  await writeReport(job.project, job.module, {
    ...blankReport(job.module, report),
    calls: (report?.calls ?? 0) + 1,
    task: taskId,
    taskCalls: taskCalls + 1,
  });
  return null;
}

async function preparePrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: UsecaseJob,
): Promise<mls.msg.AgentIntent[]> {
  const loaded = await load(job.project, job.module);
  const unit = loaded.units.find(item => item.name === job.unit);
  if (!unit) throw new Error(`runUsecases: ${job.module} has no unit ${job.unit}`);
  const system = await readAgentText('agentDefsL1/steps/stages/usecases', 'promptStageUsecase', '.md');
  const written = await writtenBodies(job.project, job.module, calledNames(unit));
  return [promptReady(context, parentStep, step, hookSequential, system.trim(), humanPrompt(unit.package, written, job))];
}

function humanPrompt(packText: string, written: readonly string[], job: UsecaseJob): string {
  const bodies = written.length ? `\n# Written use cases this unit calls\n${written.join('\n')}\n` : '';
  if (!job.errors.length) return `${packText}${bodies}`;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${packText}${bodies}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

function calledNames(unit: StageUsecaseUnit): string[] {
  return [...unit.rules.calls, ...unit.scopes];
}

async function load(project: number, moduleName: string): Promise<{ inventory: ModuleInventory; units: StageUsecaseUnit[] }> {
  const inventory = await readInventoryFromStor(project, moduleName);
  const built = buildStageUsecases(inventory, await readStageFiles(project, moduleName));
  return { inventory, units: built.units };
}

async function readStageFiles(project: number, moduleName: string): Promise<StageUsecaseSourceFile[]> {
  const found: StageUsecaseSourceFile[] = [];
  for (const file of levelFiles(project, 1, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.endsWith('.defs.ts')) continue;
    found.push({ path: `l1/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return found;
}

function pendingNames(names: readonly string[], done: ReadonlySet<string>, report: Stage3Report | null): string[] {
  const remaining = names.filter(name => !done.has(name));
  const queued = (report?.queue ?? []).filter(name => remaining.includes(name));
  for (const name of remaining) if (!queued.includes(name)) queued.push(name);
  return queued;
}

function gateFacts(inventory: ModuleInventory, units: readonly StageUsecaseUnit[], unit: StageUsecaseUnit): StageUsecaseGateFacts {
  const ports = portFacts(unit.package);
  return {
    ports,
    fixedCodes: fixedCodes(unit.package),
    moduleRuleIds: inventory.rules.map(rule => rule.ruleId),
    routeParams: [...new Set(inventory.routes.flatMap(route => typeNames(route.route.input)))],
    routes: ('serves' in unit ? unit.serves : []).map(routeId => {
      const route = inventory.routes.find(item => item.routeId === routeId);
      return { routeId, params: route ? typeNames(route.route.input) : [], leaves: route ? typeNames(route.route.output) : [] };
    }),
    applies: unit.rules.applies.map(ruleId => {
      const text = inventory.rules.find(rule => rule.ruleId === ruleId)?.text ?? '';
      const calculates = derivedMention(text, unit.package);
      return { ruleId, refuses: !calculates, calculates };
    }),
  };
}

/** Port lines of the package. The gate checks the same functions stage 2 wrote. */
function portFacts(packText: string): StageUsecaseGateFacts['ports'] {
  const lines = packText.split('\n');
  const ports: Array<StageUsecaseGateFacts['ports'][number]> = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^port (\S+)\.(\S+)/u.exec(lines[index] ?? '');
    if (!match) continue;
    const row: { port: string; function: string; writeFields?: readonly string[] } = { port: match[1] ?? '', function: match[2] ?? '' };
    for (let next = index + 1; next < lines.length && lines[next] !== ''; next += 1) {
      const write = /^writeFields: (\[[^\]]*\])/u.exec(lines[next] ?? '');
      if (!write) continue;
      const parsed: unknown = JSON.parse(write[1] ?? '[]');
      if (Array.isArray(parsed)) row.writeFields = parsed.filter((item): item is string => typeof item === 'string');
    }
    ports.push(row);
  }
  return ports;
}

function fixedCodes(packText: string): string[] {
  const codes: string[] = [];
  for (const line of packText.split('\n')) {
    const match = /^error (\S+) /u.exec(line);
    if (match?.[1]) codes.push(match[1]);
  }
  return codes;
}

function derivedMention(text: string, packText: string): boolean {
  for (const line of packText.split('\n')) {
    const match = /^field \S+\.(\S+) .* derived/u.exec(line);
    if (!match?.[1]) continue;
    if (new RegExp(`\\b${match[1].replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}\\b`, 'u').test(text)) return true;
  }
  return false;
}

function typeNames(text: string): string[] {
  const names: string[] = [];
  const pattern = /(?:^|[{,;\n])\s*([A-Za-z_][A-Za-z0-9_]*)\s*\??\s*:/gu;
  for (const match of text.matchAll(pattern)) {
    const name = match[1] ?? '';
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function unwrittenCalls(unit: StageUsecaseUnit, units: readonly StageUsecaseUnit[], written: ReadonlySet<string>, calls: readonly string[]): string[] {
  if (unit.artifactType !== 'l1RuleUsecase') return [];
  const known = new Set(units.map(item => item.name));
  const errors: string[] = [];
  for (const name of calls) {
    if (name === unit.name || !known.has(name) || written.has(name)) continue;
    errors.push(`call ${name} after it is written`);
  }
  return errors;
}

function isOrderingOnly(job: UsecaseJob, ordering: readonly string[], gateErrors: readonly string[]): boolean {
  if (!ordering.length || job.deferred.includes(job.unit)) return false;
  return gateErrors.every(error => / is not in rules\.calls or scopes/u.test(error));
}

function parsedCalls(step: mls.msg.AIAgentStep): string[] {
  try {
    const answer = parsedAnswer(step);
    return answer.calls.map(call => call.usecase);
  } catch {
    return [];
  }
}

function answerGateErrors(step: mls.msg.AIAgentStep, unit: StageUsecaseUnit, facts: StageUsecaseGateFacts): string[] {
  try {
    return checkStageUsecase(unit, facts, parsedAnswer(step));
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

async function writtenNames(project: number, moduleName: string): Promise<Set<string>> {
  const names = new Set<string>();
  for (const file of levelFiles(project, 1, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.startsWith(`${USECASE_FOLDER}/`) || !rel.endsWith('.defs.ts')) continue;
    names.add(rel.slice(USECASE_FOLDER.length + 1, -'.defs.ts'.length));
  }
  return names;
}

async function writtenBodies(project: number, moduleName: string, names: readonly string[]): Promise<string[]> {
  const lines: string[] = [];
  for (const name of names) {
    const rel = `${USECASE_FOLDER}/${name}.defs.ts`;
    const text = await readRel(project, moduleName, rel);
    if (text === undefined) continue;
    lines.push(`${name} output: ${outputOf(text)}`);
  }
  return lines;
}

function outputOf(text: string): string {
  const parsed = parseDef(text);
  const output = parsed?.output;
  return JSON.stringify(output ?? []);
}

function parseDef(text: string): Record<string, unknown> | null {
  const opening = /\bexport const [A-Za-z0-9_]+\s*=\s*\{/u.exec(text);
  const end = text.lastIndexOf('} as const');
  if (!opening || end < opening.index) return null;
  try {
    const value: unknown = JSON.parse(text.slice(opening.index + opening[0].length - 1, end + 1));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function renderDef(project: number, moduleName: string, unit: StageUsecaseUnit, answer: StageUsecaseAnswer): string {
  const body: Record<string, unknown> = {
    schemaVersion: STAGE_USECASE_SCHEMA,
    artifactType: unit.artifactType,
    name: unit.name,
    rules: unit.rules,
    scopes: unit.scopes,
    events: unit.events,
    dependencies: unit.dependencies.map(path => qualifyDependency(project, moduleName, path)),
    input: answer.input,
    output: answer.output,
    serveMap: answer.serveMap,
    reads: answer.reads,
    writes: answer.writes,
    calls: answer.calls,
    checks: answer.checks,
    computes: answer.computes,
    errors: answer.errors,
    transaction: answer.transaction,
  };
  if (unit.artifactType === 'l1Usecase') body.serves = unit.serves;
  if (unit.artifactType === 'l1ScopeUsecase') {
    body.grant = unit.grant;
    body.entity = unit.entity;
  }
  const rel = `${USECASE_FOLDER}/${unit.name}.defs.ts`;
  return [
    `/// <mls fileReference="_${project}_/l1/${moduleName}/${rel}" enhancement="_blank"/>`,
    '',
    `export const definition = ${JSON.stringify(body, null, 2)} as const;`,
    '',
    'export default definition;',
    '',
  ].join('\n');
}

/** A def dependency is `_<project>_/<path>`. The unit lists `l1/..`, `l4/..` and use cases relative to the module. */
function qualifyDependency(project: number, moduleName: string, path: string): string {
  if (/^_\d+_\//u.test(path)) return path;
  if (path.startsWith('l1/') || path.startsWith('l4/')) return `_${project}_/${path}`;
  return `_${project}_/l1/${moduleName}/${path}`;
}

async function recordAccepted(project: number, moduleName: string, rel: string, text: string, name: string, all: readonly string[]): Promise<void> {
  const doc = await readStages(project, moduleName);
  const stage = doc.stages.find(item => item.n === 3);
  if (!stage) throw new Error(`stage 3 is not recorded for ${moduleName}.`);
  const byPath = new Map(stage.files.map(file => [file.path, file]));
  byPath.set(rel, { path: rel, sha256: await sha256Hex(text) });
  stage.files = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const done = new Set(stage.unitsDone ?? []);
  done.add(name);
  stage.unitsDone = [...done].sort((a, b) => a.localeCompare(b, 'en'));
  stage.complete = all.every(item => done.has(item));
  stage.finishedAt = new Date().toISOString();
  await writeStages(project, moduleName, doc);
}

async function remember(job: UsecaseJob, model: string, spent: number, gate: UnitRow['gate'], errors: string[]): Promise<void> {
  const report = await readReport(job.project, job.module);
  const units = report?.units ? [...report.units] : [];
  const row = units.find(item => item.name === job.unit);
  if (row) {
    row.model = model || row.model;
    row.cost += spent;
    row.calls += 1;
    row.gate = gate;
    row.errors = errors;
  } else {
    units.push({ name: job.unit, model, cost: spent, calls: 1, gate, errors });
  }
  const cost = units.reduce((sum, item) => sum + item.cost, 0);
  await writeReport(job.project, job.module, { ...blankReport(job.module, report), units, cost });
}

async function setQueue(project: number, moduleName: string, queue: string[], deferred?: string[]): Promise<void> {
  const report = await readReport(project, moduleName);
  await writeReport(project, moduleName, {
    ...blankReport(moduleName, report),
    queue,
    ...(deferred ? { deferred } : {}),
  });
}

function blankReport(moduleName: string, report: Stage3Report | null): Stage3Report {
  return {
    generatedBy: 'agentDefsL1',
    module: moduleName,
    units: report?.units ?? [],
    cost: report?.cost ?? 0,
    calls: report?.calls ?? 0,
    notes: report?.notes ?? [],
    task: report?.task ?? '',
    taskCalls: report?.taskCalls ?? 0,
    queue: report?.queue ?? [],
    deferred: report?.deferred ?? [],
  };
}

function usecaseStep(job: UsecaseJob): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: PLAN_ID,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify(job),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: PLAN_ID, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function parseJob(prompt: string): UsecaseJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Use-case step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.module === 'string' ? raw.module : '';
  const unit = typeof raw.unit === 'string' ? raw.unit : '';
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  const queue = Array.isArray(raw.queue) ? raw.queue.filter((item): item is string => typeof item === 'string') : [];
  const deferred = Array.isArray(raw.deferred) ? raw.deferred.filter((item): item is string => typeof item === 'string') : [];
  if (!moduleName || !unit || !Number.isInteger(project) || project <= 0) throw new Error('Use-case step prompt needs module, unit and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('Use-case step prompt needs attempt.');
  return { project, module: moduleName, unit, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer, queue, deferred };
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

function parsedAnswer(step: mls.msg.AIAgentStep): StageUsecaseAnswer {
  const payload = toolArguments(step);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error(`schema: ${WRITE_STAGE_USECASE} arguments must be an object.`);
  return payload as StageUsecaseAnswer;
}

function toolArguments(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error(`schema: the model returned no ${WRITE_STAGE_USECASE} payload.`);
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== WRITE_STAGE_USECASE) throw new Error(`schema: tool "${String(name)}" is not ${WRITE_STAGE_USECASE}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments;
  if (typeof candidate === 'string') return JSON.parse(candidate) as unknown;
  return candidate;
}

function rawAnswerText(step: mls.msg.AIAgentStep): string {
  try {
    return JSON.stringify(toolArguments(step) ?? '');
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function levelFiles(project: number, level: number, moduleName: string): StorFile[] {
  const found: StorFile[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || Number(file.level) !== level || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    if (folder !== moduleName && !folder.startsWith(`${moduleName}/`)) continue;
    found.push(file);
  }
  return found;
}

function relative(moduleName: string, file: StorFile): string {
  const folder = String(file.folder ?? '');
  const rest = folder === moduleName ? '' : folder.slice(moduleName.length + 1);
  const name = `${file.shortName ?? ''}${file.extension ?? ''}`;
  return rest ? `${rest}/${name}` : name;
}

function locate(project: number, moduleName: string, rel: string): FileInfo {
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? '' : rel.slice(0, slash);
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  return {
    project,
    level: 1,
    folder: dir ? `${moduleName}/${dir}` : moduleName,
    shortName: base.slice(0, dot),
    extension: base.slice(dot),
  };
}

async function readRel(project: number, moduleName: string, rel: string): Promise<string | undefined> {
  const info = locate(project, moduleName, rel);
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!existing || existing.status === 'deleted') return undefined;
  return readText(existing);
}

async function readStages(project: number, moduleName: string): Promise<StagesDocument> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(stagesInfo(project, moduleName))] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') throw new Error(`stages.json is missing for ${moduleName}.`);
  const parsed: unknown = JSON.parse(await readText(stored));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`stages.json is not an object for ${moduleName}.`);
  const doc = parsed as { module?: unknown; stages?: unknown };
  if (!Array.isArray(doc.stages)) throw new Error(`stages.json has no stages array for ${moduleName}.`);
  return { module: String(doc.module ?? ''), stages: doc.stages as StageRecord[] };
}

async function writeStages(project: number, moduleName: string, doc: StagesDocument): Promise<void> {
  await writeText(stagesInfo(project, moduleName), `${JSON.stringify(doc, null, 2)}\n`);
}

function stagesInfo(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stages', extension: '.json' };
}

function reportInfo(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' };
}

async function readReport(project: number, moduleName: string): Promise<Stage3Report | null> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(reportInfo(project, moduleName))] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') return null;
  const text = await readText(stored);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as Stage3Report;
}

async function writeReport(project: number, moduleName: string, report: Stage3Report): Promise<void> {
  await writeText(reportInfo(project, moduleName), `${JSON.stringify(report, null, 2)}\n`);
}

async function readAgentText(folder: string, shortName: string, extension: string): Promise<string> {
  const stored = mls.stor.files[mls.stor.getKeyToFile({ project: 102021, level: 2, folder, shortName, extension })] as StorFile | undefined;
  const text = stored ? await readText(stored) : '';
  if (!text) throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
  return text;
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

async function writeText(info: FileInfo, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created as StorFile;
  }
  await mls.stor.localStor.setContent(stored as unknown as mls.stor.IFileInfo, { contentType: 'string', content: text });
}

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  systemPrompt: string,
  humanPromptText: string,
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
    humanPrompt: humanPromptText,
    tools: [{ type: 'function', function: { name: WRITE_STAGE_USECASE, description: 'Submit one use-case body.', parameters: WRITE_STAGE_USECASE_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: WRITE_STAGE_USECASE } },
  } as mls.msg.AgentIntentPromptReady;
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

function updateStatus(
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
    ...(status === 'completed' ? { cleaner: 'input' as const } : {}),
    traceMsg,
  };
}
