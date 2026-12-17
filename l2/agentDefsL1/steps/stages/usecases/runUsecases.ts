/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.ts" enhancement="_blank"/>

import { requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import { readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { sha256Hex, type StageRecord, type StageRunRequest, type StageRunResult, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { closeStage4, type CloseUnit } from '/_102021_/l2/agentDefsL1/steps/stages/decide/closeStage4.js';
import { readEndpointRequests, type EndpointSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js';
import { unitsFromDecisions, type KeptDecision } from '/_102021_/l2/agentDefsL1/steps/stages/decide/unitsFromDecisions.js';
import { derivedRulesOf } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import {
  applyBffMap,
  actorRulesText,
  assembleCodeMap,
  bffMapCatalogText,
  buildBffMap,
  buildUsecaseCatalog,
  checkActorRules,
  catalogBuildOf,
  catalogFactsOf,
  portsForEntity,
  checkCodeBffMap,
  dependenciesForAnswer,
  scopeContract,
  usecaseRel,
  WRITE_ACTOR_RULES,
  WRITE_ACTOR_RULES_PARAMETERS,
  type ActorRuleLink,
  type BffMap,
  type BuiltBffRoutes,
  type MappedUsecaseUnit,
  type StageUsecaseSourceFile,
  type StageUsecaseUnit,
  type UsecaseCatalog,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';
import { WRITE_BFF_MAP, WRITE_BFF_MAP_PARAMETERS, checkBffMap } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bffMapGate.js';
import {
  STAGE_USECASE_SCHEMA,
  WRITE_STAGE_USECASE,
  WRITE_STAGE_USECASE_PARAMETERS,
  checkStageUsecase,
  usecaseI18nKey,
  type StageUsecaseAnswer,
  type StageUsecaseError,
  type StageUsecaseGateFacts,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/usecaseGate.js';

/** Hard stop before the next model call of stage 4. Read by the stage 4 hooks. */
export const USECASE_STAGE_COST_LIMIT = 3.5;

/** Model calls of one stage 4 task. */
export const USECASE_STAGE_CALL_LIMIT = 40;

/** Same ceiling as `USECASE_STAGE_COST_LIMIT`. The old name stays so existing readers compile. */
export const STAGE3_COST_LIMIT = USECASE_STAGE_COST_LIMIT;

/** Same ceiling as `USECASE_STAGE_CALL_LIMIT`. */
export const STAGE3_CALL_LIMIT = USECASE_STAGE_CALL_LIMIT;

const PLAN_ID = 'stage3-usecase';
const MAP_PLAN_ID = 'stage3-bffmap';
const MAP_UNIT = 'bffMap';
const ACTOR_PLAN_ID = 'stage3-actorRules';
const ACTOR_UNIT = 'actorRules';
const USECASE_FOLDER = folderFor('usecase').folder;

interface MapJob {
  project: number;
  module: string;
  attempt: number;
  cost: number;
  errors: string[];
  previousAnswer: string;
  queue: string[];
}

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

interface UnitAttempt {
  n: number;
  errors: string[];
  cost: number;
  model: string;
}

interface UnitRow {
  name: string;
  model: string;
  cost: number;
  calls: number;
  /** Milliseconds from the start of the step to the end of the step, summed over attempts. */
  ms: number;
  gate: 'accepted' | 'refused' | 'deferred';
  /** Last attempt. Each attempt stays in `attempts`. */
  errors: string[];
  attempts: UnitAttempt[];
}

export interface Stage3Report {
  generatedBy: 'agentDefsL1';
  module: string;
  units: UnitRow[];
  cost: number;
  calls: number;
  notes: string[];
  /** Accepted map. A resume that already has it does not call the model again. */
  bffMap?: BffMap;
  /** Set on reports written by the decision start. A file without it is not this stage. */
  stage?: 'usecases';
  /** Candidates the filter kept, one list per request key. */
  candidates?: Record<string, string[]>;
  /** Accepted decisions. The body units are built from these. */
  decisions?: KeptDecision[];
  /** Close of stage 4. `true` when every check passed, otherwise the errors. The stage stays completed. */
  closed?: true | string[];
  /** Step that is in flight. Cleared when the step ends. */
  openAt?: { name: string; at: number };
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

/** Rewrites code fields of the units `/stage 3 redo` keeps, and adds a kept unit the new gate refuses to the redo list. No model call. */
export async function refreshKeptStage3(
  project: number,
  moduleName: string,
  named: readonly string[],
): Promise<{ redo: string[]; paths: string[]; written: Array<{ path: string; content: string }>; notes: string[] }> {
  const loaded = await load(project, moduleName);
  const known = new Set(loaded.units.map(unit => unit.name));
  const missing = named.filter(name => !known.has(name));
  if (missing.length > 0) throw new Error(`redo names a unit that is not in the map: ${missing.join(', ')}`);
  const drop = new Set(named);
  const notes: string[] = [];
  const written: Array<{ path: string; content: string }> = [];
  for (const unit of loaded.units) {
    if (drop.has(unit.name)) continue;
    const rel = unitRel(unit);
    const text = await readRel(project, moduleName, rel);
    if (text === undefined) continue;
    const parsed = parseDef(text);
    const answer = parsed ? answerFromDef(parsed) : null;
    const errors = answer
      ? checkStageUsecase(unit as StageUsecaseUnit, await gateFacts(project, moduleName, loaded.inventory, loaded.catalog, unit, loaded.units), answer)
      : ['the kept def is not a definition object'];
    if (errors.length > 0) {
      drop.add(unit.name);
      notes.push(`refresh: ${unit.name} refused: ${errors.join(' | ')}`);
      continue;
    }
    const content = renderDef(project, moduleName, unit, answer!, dependenciesForAnswer(loaded.catalog, unit, answer!));
    written.push({ path: rel, content });
  }
  if (notes.length > 0) {
    const prior = await readReport(project, moduleName);
    await writeReport(project, moduleName, { ...blankReport(moduleName, prior), notes: mergeNotes(prior?.notes ?? [], notes) });
  }
  const redo = [...drop].sort((a, b) => a.localeCompare(b, 'en'));
  return { redo, paths: redo.map(name => usecaseRel(name)), written, notes };
}

function answerFromDef(body: Record<string, unknown>): StageUsecaseAnswer {
  const errors = Array.isArray(body.errors)
    ? body.errors.flatMap(item => {
      if (!item || typeof item !== 'object') return [];
      const error = item as StageUsecaseError;
      return [{ code: String(error.code ?? ''), category: String(error.category ?? ''), defaultTextEn: String(error.defaultTextEn ?? '') }];
    })
    : [];
  return {
    input: arrayOf(body.input),
    output: arrayOf(body.output),
    reads: arrayOf(body.reads),
    writes: arrayOf(body.writes),
    calls: arrayOf(body.calls),
    checks: arrayOf(body.checks),
    computes: arrayOf(body.computes),
    errors,
    transaction: body.transaction === true,
    serves: servesFromDef(body.serves),
  };
}

function servesFromDef(value: unknown): StageUsecaseAnswer['serves'] {
  if (!Array.isArray(value)) return [];
  const rows: NonNullable<StageUsecaseAnswer['serves']> = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { needId?: unknown; key?: unknown; args?: unknown };
    const key = typeof row.needId === 'string' ? row.needId : typeof row.key === 'string' ? row.key : '';
    const args: Array<{ param: string; input: string }> = [];
    if (row.args && typeof row.args === 'object' && !Array.isArray(row.args)) {
      for (const [param, input] of Object.entries(row.args as Record<string, unknown>)) {
        args.push({ param, input: typeof input === 'string' ? input : '' });
      }
    }
    rows.push({ key, args });
  }
  return rows;
}

function arrayOf<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

/** Stage 4 runner. Endpoint defs open the filter and the decision. A module without them still opens the BFF map. */
export async function runUsecasesStage3(request: StageRunRequest): Promise<StageRunResult> {
  const stageFiles = await readStageFiles(request.project, request.moduleName);
  const hasEndpoints = stageFiles.some(file => file.path.includes('layer_1_external/http_controllers/') && file.path.endsWith('.defs.ts'));
  if (hasEndpoints) {
    const { openStage4 } = await import('/_102021_/l2/agentDefsL1/steps/stages/decide/runDecide.js');
    return openStage4(request);
  }
  const done = new Set(request.unitsDone);
  const prior = done.size === 0 ? null : await readReport(request.project, request.moduleName);
  if (!prior?.bffMap) return openMapOrCode(request);
  const loaded = await load(request.project, request.moduleName);
  const names = loaded.units.map(unit => unit.name);
  const queue = pendingNames(names, done, prior);
  await writeReport(request.project, request.moduleName, {
    ...blankReport(request.moduleName, prior),
    notes: prior.notes,
    queue,
    deferred: prior.deferred,
  });
  const next = queue[0];
  const job: UsecaseJob | undefined = next
    ? { project: request.project, module: request.moduleName, unit: next, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue, deferred: prior.deferred }
    : undefined;
  return {
    files: [],
    units: [MAP_UNIT, ...names],
    finishedUnits: [...request.unitsDone],
    ...(job ? { modelStep: usecaseStep(job) } : {}),
  };
}

/** A code map with no leftover route skips the map model. Actor rules are a separate call. Leftover routes keep today's map call. */
async function openMapOrCode(request: StageRunRequest): Promise<StageRunResult> {
  const catalog = await readCatalog(request.project, request.moduleName);
  const stageFiles = await readStageFiles(request.project, request.moduleName);
  const built = buildBffMap(
    catalog,
    await readContractFiles(request.project, request.moduleName),
    stageFiles.filter(file => file.path.includes('/layer_3_domain/')),
  );
  if (built.leftover.length > 0) {
    await writeReport(request.project, request.moduleName, {
      ...blankReport(request.moduleName, null),
      queue: [MAP_UNIT],
    });
    return {
      files: [],
      units: [MAP_UNIT],
      finishedUnits: [...request.unitsDone],
      modelStep: mapStep({ project: request.project, module: request.moduleName, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: [MAP_UNIT] }),
    };
  }
  if (catalog.rules.length > 0 && catalog.scopes.length > 0) {
    await writeReport(request.project, request.moduleName, {
      ...blankReport(request.moduleName, null),
      queue: [ACTOR_UNIT],
    });
    return {
      files: [],
      units: [ACTOR_UNIT],
      finishedUnits: [...request.unitsDone],
      modelStep: actorStep({ project: request.project, module: request.moduleName, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: [ACTOR_UNIT] }),
    };
  }
  return storeCodeMap(request.project, request.moduleName, catalog, built, [], []);
}

/** Counts the actor-rule call. At the ceiling, the step fails and the model is not called. */
export async function beforeStageActorRules(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const job = parseMapJob(step.prompt || '');
    const stopped = await guardCall(context, parentStep, step, hookSequential, job.project, job.module, ACTOR_UNIT);
    if (stopped) return stopped;
    const catalog = await readCatalog(job.project, job.module);
    const system = await readAgentText('agentDefsL1/steps/stages/usecases', 'promptActorRules', '.md');
    return [actorPromptReady(context, parentStep, step, hookSequential, system.trim(), actorHuman(catalog, job))];
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** One repair. Accepted: store the code map and open the first body. */
export async function afterStageActorRules(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: MapJob;
  try {
    job = parseMapJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const model = modelOf(step);
  const spent = attemptCost(step);
  const elapsed = await takeElapsed(job.project, job.module, ACTOR_UNIT);
  try {
    const catalog = await readCatalog(job.project, job.module);
    const stageFiles = await readStageFiles(job.project, job.module);
    const built = buildBffMap(catalog, await readContractFiles(job.project, job.module), stageFiles.filter(file => file.path.includes('/layer_3_domain/')));
    const parsed = parsedActor(step);
    const errors = parsed.links ? checkActorRules(catalog, parsed.links) : parsed.errors;
    if (!errors.length && parsed.links) {
      const opened = await storeCodeMap(job.project, job.module, catalog, built, parsed.links, []);
      await remember(job.project, job.module, ACTOR_UNIT, job.attempt, model, spent, elapsed, 'accepted', []);
      if (!opened.modelStep) {
        return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted the actor rules. Stage 3 of ${job.module} has no use-case units.`)];
      }
      return [
        addStep(context, parentStep.stepId, opened.modelStep),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted the actor rules. Next: ${opened.modelStep.stepTitle}.`),
      ];
    }
    await remember(job.project, job.module, ACTOR_UNIT, job.attempt, model, spent, elapsed, 'refused', errors);
    if (job.attempt >= 2) {
      return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`)];
    }
    const next = actorStep({ ...job, attempt: job.attempt + 1, cost: job.cost + spent, errors, previousAnswer: rawActorText(step) });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

async function storeCodeMap(
  project: number,
  moduleName: string,
  catalog: UsecaseCatalog,
  built: BuiltBffRoutes,
  actor: readonly ActorRuleLink[],
  notes: string[],
): Promise<StageRunResult> {
  const map = assembleCodeMap(catalog, built, actor);
  const errors = checkCodeBffMap(catalog, map);
  if (errors.length) throw new Error(errors.join('\n'));
  const builtUnits = applyBffMap(catalog, map);
  const names = builtUnits.units.map(unit => unit.name);
  const prior = await readReport(project, moduleName);
  await writeReport(project, moduleName, {
    ...blankReport(moduleName, prior),
    bffMap: map,
    notes: mergeNotes(prior?.notes ?? [], notes, builtUnits.notes),
    queue: names,
    units: [
      ...(prior?.units ?? []).filter(unit => unit.name !== MAP_UNIT),
      { name: MAP_UNIT, model: 'code', cost: 0, calls: 0, ms: 0, gate: 'accepted', errors: [], attempts: [] },
    ],
  });
  await markMapDone(project, moduleName);
  const job: UsecaseJob | undefined = names[0]
    ? { project, module: moduleName, unit: names[0], attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: names, deferred: [] }
    : undefined;
  return {
    files: [],
    units: [MAP_UNIT, ...names],
    finishedUnits: [MAP_UNIT],
    ...(job ? { modelStep: usecaseStep(job) } : {}),
  };
}

async function readContractFiles(project: number, moduleName: string): Promise<StageUsecaseSourceFile[]> {
  const found: StageUsecaseSourceFile[] = [];
  for (const file of levelFiles(project, 2, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.startsWith('web/contracts/') || !rel.endsWith('.defs.ts')) continue;
    found.push({ path: `l2/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return found;
}

function actorHuman(catalog: UsecaseCatalog, job: MapJob): string {
  const pack = actorRulesText(catalog);
  if (!job.errors.length) return pack;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${pack}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

function actorStep(job: MapJob): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: ACTOR_PLAN_ID,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify(job),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: ACTOR_PLAN_ID, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function parsedActor(step: mls.msg.AIAgentStep): { links?: ActorRuleLink[]; errors: string[] } {
  try {
    const payload = actorArguments(step);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error(`schema: ${WRITE_ACTOR_RULES} arguments must be an object.`);
    const grants = (payload as { grants?: unknown }).grants;
    return { links: namedRows(grants, 'grantId', 'rules', WRITE_ACTOR_RULES).map(row => ({ grantId: row.id, rules: row.list })), errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : String(error)] };
  }
}

function actorArguments(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error(`schema: the model returned no ${WRITE_ACTOR_RULES} payload.`);
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== WRITE_ACTOR_RULES) throw new Error(`schema: tool "${String(name)}" is not ${WRITE_ACTOR_RULES}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments;
  if (typeof candidate === 'string') return JSON.parse(candidate) as unknown;
  return candidate;
}

function rawActorText(step: mls.msg.AIAgentStep): string {
  try {
    return JSON.stringify(actorArguments(step) ?? '');
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function actorPromptReady(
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
    tools: [{ type: 'function', function: { name: WRITE_ACTOR_RULES, description: 'Submit which rules are the data scope of each custom grant.', parameters: WRITE_ACTOR_RULES_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: WRITE_ACTOR_RULES } },
  } as mls.msg.AgentIntentPromptReady;
}

/** Counts the map call. At the ceiling, the step fails and the model is not called. */
export async function beforeStageBffMap(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  try {
    const job = parseMapJob(step.prompt || '');
    const stopped = await guardCall(context, parentStep, step, hookSequential, job.project, job.module, MAP_UNIT);
    if (stopped) return stopped;
    const catalog = await readCatalog(job.project, job.module);
    const system = await readAgentText('agentDefsL1/steps/stages/usecases', 'promptBffMap', '.md');
    return [mapPromptReady(context, parentStep, step, hookSequential, system.trim(), mapHuman(catalog, job))];
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** One repair. Accepted: store the map and open the first body. Refused twice: the stage stops. */
export async function afterStageBffMap(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: MapJob;
  try {
    job = parseMapJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const model = modelOf(step);
  const spent = attemptCost(step);
  const elapsed = await takeElapsed(job.project, job.module, MAP_UNIT);
  try {
    const catalog = await readCatalog(job.project, job.module);
    const parsed = parsedMap(step);
    const checked = parsed.map ? checkBffMap(catalog, parsed.map) : { errors: parsed.errors, notes: [] as string[] };
    const errors = checked.errors;
    if (!errors.length && parsed.map) {
      const built = applyBffMap(catalog, parsed.map);
      const names = built.units.map(unit => unit.name);
      await remember(job.project, job.module, MAP_UNIT, job.attempt, model, spent, elapsed, 'accepted', []);
      const prior = await readReport(job.project, job.module);
      await writeReport(job.project, job.module, {
        ...blankReport(job.module, prior),
        bffMap: parsed.map,
        notes: mergeNotes(prior?.notes ?? [], checked.notes, built.notes),
        queue: names,
      });
      await markMapDone(job.project, job.module);
      if (!names.length) {
        return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted the BFF map. Stage 3 of ${job.module} has no use-case units.`)];
      }
      const next = usecaseStep({ project: job.project, module: job.module, unit: names[0] ?? '', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: names, deferred: [] });
      return [
        addStep(context, parentStep.stepId, next),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted the BFF map. Next: ${names[0]}.`),
      ];
    }
    await remember(job.project, job.module, MAP_UNIT, job.attempt, model, spent, elapsed, 'refused', errors);
    if (job.attempt >= 2) {
      return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`)];
    }
    const next = mapStep({ ...job, attempt: job.attempt + 1, cost: job.cost + spent, errors, previousAnswer: rawMapText(step) });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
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
    const stopped = await guardCall(context, parentStep, step, hookSequential, job.project, job.module, job.unit);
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
  const elapsed = await takeElapsed(job.project, job.module, job.unit);
  try {
    const loaded = await load(job.project, job.module);
    const unit = loaded.units.find(item => item.name === job.unit);
    if (!unit) throw new Error(`runUsecases: ${job.module} has no unit ${job.unit}`);
    const ordering = unwrittenCalls(unit, loaded.units, await writtenNames(job.project, job.module), parsedCalls(step));
    const gateErrors = answerGateErrors(step, unit, await gateFacts(job.project, job.module, loaded.inventory, loaded.catalog, unit, loaded.units));
    const orderingOnly = isOrderingOnly(job, ordering, gateErrors);
    const errors = orderingOnly ? ordering : [...ordering, ...gateErrors];
    if (!errors.length) {
      const answer = parsedAnswer(step);
      const text = renderDef(job.project, job.module, unit, answer, dependenciesForAnswer(loaded.catalog, unit, answer));
      const rel = unitRel(unit);
      await writeText(locate(job.project, job.module, rel), text);
      await recordAccepted(job.project, job.module, rel, text, unit.name, loaded.units.map(item => item.name));
      await remember(job.project, job.module, job.unit, job.attempt, model, spent, elapsed, 'accepted', []);
      const rest = job.queue.filter(name => name !== unit.name);
      await setQueue(job.project, job.module, rest);
      if (!rest.length) {
        const note = await applyClose(job.project, job.module);
        return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${unit.name}. Stage 4 of ${job.module} is closed. ${note}`)];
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
      await remember(job.project, job.module, job.unit, job.attempt, model, spent, elapsed, 'deferred', ordering);
      await setQueue(job.project, job.module, rest, deferred);
      const next = usecaseStep({ ...job, unit: rest[0] ?? unit.name, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: rest, deferred });
      return [
        addStep(context, parentStep.stepId, next),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `Deferred ${unit.name}: ${ordering.join(' | ')}`),
      ];
    }
    await remember(job.project, job.module, job.unit, job.attempt, model, spent, elapsed, 'refused', errors);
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
  project: number,
  moduleName: string,
  unitName: string,
): Promise<mls.msg.AgentIntent[] | null> {
  const report = await readReport(project, moduleName);
  const taskId = context.task?.PK || '';
  const sameTask = !report?.task || report.task === taskId;
  const taskCalls = sameTask ? report?.taskCalls ?? 0 : 0;
  const cost = report?.cost ?? 0;
  if (cost >= USECASE_STAGE_COST_LIMIT || taskCalls >= USECASE_STAGE_CALL_LIMIT) {
    const reason = cost >= USECASE_STAGE_COST_LIMIT
      ? `cost ${cost} reached the limit ${USECASE_STAGE_COST_LIMIT}`
      : `calls ${taskCalls} reached the limit ${USECASE_STAGE_CALL_LIMIT}`;
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `stage 3 stopped before the call: ${reason}.`)];
  }
  await writeReport(project, moduleName, {
    ...blankReport(moduleName, report),
    calls: (report?.calls ?? 0) + 1,
    task: taskId,
    taskCalls: taskCalls + 1,
    openAt: { name: unitName, at: Date.now() },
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
  const written = [
    ...await writtenBodies(job.project, job.module, calledNames(unit)),
    ...await moduleRuleSignatures(job.project, job.module, loaded.units, unit.rules.calls),
  ];
  return [promptReady(context, parentStep, step, hookSequential, system.trim(), humanPrompt(unit.package, written, job))];
}

function humanPrompt(packText: string, written: readonly string[], job: UsecaseJob): string {
  const bodies = written.length ? `\n# Written use cases this unit calls\n${written.join('\n')}\n` : '';
  if (!job.errors.length) return `${packText}${bodies}`;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${packText}${bodies}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

function calledNames(unit: MappedUsecaseUnit): string[] {
  return [...unit.rules.calls, ...unit.scopes];
}

const DECISIONS_UNIT = 'decisions';

/** Adds one stage-4 unit to `unitsDone`. Does not mark the stage complete. */
export async function markStage4Done(project: number, moduleName: string, name: string): Promise<void> {
  const doc = await readStages(project, moduleName);
  const stage = doc.stages.find(item => item.n === 4);
  if (!stage) throw new Error(`stage 4 is not recorded for ${moduleName}.`);
  const done = new Set(stage.unitsDone ?? []);
  done.add(name);
  stage.unitsDone = [...done].sort((a, b) => a.localeCompare(b, 'en'));
  stage.complete = false;
  stage.finishedAt = new Date().toISOString();
  await writeStages(project, moduleName, doc);
}

/** Writes the body queue from the accepted decisions and plants the first body step. */
export async function openDecisionBodies(project: number, moduleName: string): Promise<mls.msg.AIAgentStep | undefined> {
  const loaded = await load(project, moduleName);
  const names = loaded.units.map(unit => unit.name);
  const prior = await readReport(project, moduleName);
  await writeReport(project, moduleName, {
    ...blankReport(moduleName, prior),
    stage: 'usecases',
    queue: names,
  });
  await markStage4Done(project, moduleName, DECISIONS_UNIT);
  const first = names[0];
  if (!first) return undefined;
  return usecaseStep({
    project,
    module: moduleName,
    unit: first,
    attempt: 1,
    cost: 0,
    errors: [],
    previousAnswer: '',
    queue: names,
    deferred: prior?.deferred ?? [],
  });
}

async function load(project: number, moduleName: string): Promise<{ inventory: ModuleInventory; catalog: UsecaseCatalog; units: MappedUsecaseUnit[] }> {
  const inventory = await readInventoryFromStor(project, moduleName);
  const report = await readReport(project, moduleName);
  const catalog = await readCatalog(project, moduleName);
  const decisions = (report?.stage === 'usecases' ? report.decisions : undefined) ?? [];
  if (decisions.length > 0) {
    const stageFiles = await readStageFiles(project, moduleName);
    const stage1 = stageFiles.filter(file => file.path.includes('/layer_3_domain/'));
    const stage2 = stageFiles.filter(file => file.path.includes('/layer_2_application/ports/'));
    const stored = catalogBuildOf(catalog);
    const derivedRuleIds = [...new Set([...derivedRulesOf(stage1, stage2).values()].flat())];
    return {
      inventory,
      catalog,
      units: unitsFromDecisions({
        moduleName: stored.moduleName,
        facts: stored.facts,
        grants: stored.grants,
        routes: catalog.routes,
        rules: catalog.rules,
        scopes: catalog.scopes,
        derivedRuleIds,
      }, readEndpointRequests(stageFiles), decisions),
    };
  }
  if (!report?.bffMap) throw new Error(`runUsecases: ${moduleName} has no accepted BFF map`);
  return { inventory, catalog, units: applyBffMap(catalog, report.bffMap).units };
}

async function readCatalog(project: number, moduleName: string): Promise<UsecaseCatalog> {
  const inventory = await readInventoryFromStor(project, moduleName);
  const stageFiles = await readStageFiles(project, moduleName);
  const stage1 = stageFiles.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = stageFiles.filter(file => file.path.includes('/layer_2_application/ports/'));
  return buildUsecaseCatalog(inventory, await readJourneyFiles(project, moduleName), stage1, stage2);
}

export async function readStageFiles(project: number, moduleName: string): Promise<StageUsecaseSourceFile[]> {
  const found: StageUsecaseSourceFile[] = [];
  for (const file of levelFiles(project, 1, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.endsWith('.defs.ts')) continue;
    found.push({ path: `l1/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return found;
}

async function readJourneyFiles(project: number, moduleName: string): Promise<StageUsecaseSourceFile[]> {
  const found: StageUsecaseSourceFile[] = [];
  for (const file of levelFiles(project, 4, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.startsWith('journeys/') || !rel.endsWith('.defs.ts')) continue;
    found.push({ path: `l4/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return found;
}

function mapHuman(catalog: UsecaseCatalog, job: MapJob): string {
  const pack = bffMapCatalogText(catalog);
  if (!job.errors.length) return pack;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${pack}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

async function takeElapsed(project: number, moduleName: string, unitName: string): Promise<number> {
  const report = await readReport(project, moduleName);
  if (!report?.openAt || report.openAt.name !== unitName) return 0;
  return Math.max(0, Date.now() - report.openAt.at);
}

async function markMapDone(project: number, moduleName: string): Promise<void> {
  const doc = await readStages(project, moduleName);
  const stage = doc.stages.find(item => item.n === 4);
  if (!stage) throw new Error(`stage 4 is not recorded for ${moduleName}.`);
  const done = new Set(stage.unitsDone ?? []);
  done.add(MAP_UNIT);
  stage.unitsDone = [...done].sort((a, b) => a.localeCompare(b, 'en'));
  stage.complete = false;
  stage.finishedAt = new Date().toISOString();
  await writeStages(project, moduleName, doc);
}

function pendingNames(names: readonly string[], done: ReadonlySet<string>, report: Stage3Report | null): string[] {
  const remaining = names.filter(name => !done.has(name));
  const queued = (report?.queue ?? []).filter(name => remaining.includes(name));
  for (const name of remaining) if (!queued.includes(name)) queued.push(name);
  return queued;
}

async function gateFacts(
  project: number,
  moduleName: string,
  inventory: ModuleInventory,
  catalog: UsecaseCatalog,
  unit: MappedUsecaseUnit,
  units: readonly MappedUsecaseUnit[],
): Promise<StageUsecaseGateFacts> {
  const facts = catalogFactsOf(catalog);
  const ruleUsecases = units.filter(item => item.artifactType === 'l1RuleUsecase').map(item => item.name);
  const served = unit.artifactType === 'l1Usecase' ? await servedOf(project, moduleName, unit.serves ?? []) : undefined;
  const calleeInputs: Record<string, Array<{ name: string; type: string }>> = {};
  for (const item of units) {
    if (item.artifactType !== 'l1RuleUsecase' && item.artifactType !== 'l1ScopeUsecase') continue;
    const text = await readRel(project, moduleName, unitRel(item));
    if (text === undefined) continue;
    const key = item.artifactType === 'l1ScopeUsecase' ? `scope:${item.grant ?? item.name}` : item.name;
    calleeInputs[key] = inputFields(text);
  }
  return {
    ports: (facts?.ports ?? []).flatMap(port => port.functions.map(fn => ({
      port: port.port,
      function: fn.name,
      ...(fn.writeFields ? { writeFields: fn.writeFields } : {}),
    }))),
    unitPorts: portsForEntity(facts?.entities ?? [], (facts?.ports ?? []).map(port => port.port), unit.entity ?? ''),
    fixedCodes: facts?.errorCodes ?? [],
    moduleRuleIds: inventory.rules.map(rule => rule.ruleId),
    sessionActor: facts?.sessionActor ?? [],
    ruleUsecases,
    moduleName: facts?.moduleName,
    ...(served ? { served } : {}),
    internalRules: ruleUsecases,
    calleeInputs,
  };
}

async function servedOf(project: number, moduleName: string, keys: readonly string[]): Promise<StageUsecaseGateFacts['served']> {
  const wanted = new Set(keys);
  const files: Array<{ path: string; text: string }> = [];
  for (const file of levelFiles(project, 1, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.includes('layer_1_external/http_controllers/') || !rel.endsWith('.defs.ts')) continue;
    files.push({ path: rel, text: await readText(file) });
  }
  return readEndpointRequests(files)
    .filter(request => wanted.has(request.key))
    .map(request => ({
      key: request.key,
      params: request.params.map(param => ({ name: param.name, dest: param.dest })),
      rules: request.rules,
      mustCall: request.mustCall,
      entity: request.entity,
      slice: request.slice,
    }));
}

function inputFields(text: string): Array<{ name: string; type: string }> {
  const parsed = parseDef(text);
  if (!Array.isArray(parsed?.input)) return [];
  const fields: Array<{ name: string; type: string }> = [];
  for (const item of parsed.input) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (typeof row.name !== 'string' || typeof row.type !== 'string') continue;
    fields.push({ name: row.name, type: row.type });
  }
  return fields;
}

function unwrittenCalls(unit: MappedUsecaseUnit, units: readonly MappedUsecaseUnit[], written: ReadonlySet<string>, calls: readonly string[]): string[] {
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

function answerGateErrors(step: mls.msg.AIAgentStep, unit: MappedUsecaseUnit, facts: StageUsecaseGateFacts): string[] {
  try {
    return checkStageUsecase(unit as StageUsecaseUnit, facts, parsedAnswer(step));
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

async function writtenNames(project: number, moduleName: string): Promise<Set<string>> {
  const names = new Set<string>();
  for (const file of levelFiles(project, 1, moduleName)) {
    const rel = relative(moduleName, file);
    if (!rel.startsWith(`${USECASE_FOLDER}/`) || !rel.endsWith('.defs.ts')) continue;
    const base = rel.slice(USECASE_FOLDER.length + 1, -'.defs.ts'.length);
    names.add(base.startsWith('scopes/') ? `scope:${base.slice('scopes/'.length)}` : base);
  }
  return names;
}

async function writtenBodies(project: number, moduleName: string, names: readonly string[]): Promise<string[]> {
  const lines: string[] = [];
  for (const name of names) {
    const rel = usecaseRel(name);
    const text = await readRel(project, moduleName, rel);
    if (text === undefined) continue;
    lines.push(`${name} output: ${listOf(text, 'output')}`);
  }
  return lines;
}

/** Signatures of module rule use cases already written, except those `rules.calls` already lists. */
async function moduleRuleSignatures(
  project: number,
  moduleName: string,
  units: readonly MappedUsecaseUnit[],
  listed: readonly string[],
): Promise<string[]> {
  const skip = new Set(listed);
  const lines: string[] = [];
  for (const item of units) {
    if (item.artifactType !== 'l1RuleUsecase' || skip.has(item.name)) continue;
    const text = await readRel(project, moduleName, usecaseRel(item.name));
    if (text === undefined) continue;
    lines.push(`${item.name} input: ${listOf(text, 'input')} output: ${listOf(text, 'output')}`);
  }
  return lines;
}

function listOf(text: string, key: 'input' | 'output'): string {
  const parsed = parseDef(text);
  const value = parsed?.[key];
  return JSON.stringify(value ?? []);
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

function unitRel(unit: MappedUsecaseUnit): string {
  if (unit.artifactType === 'l1ScopeUsecase') return usecaseRel(`scope:${unit.grant ?? unit.name}`);
  return usecaseRel(unit.name);
}

export function renderDef(project: number, moduleName: string, unit: MappedUsecaseUnit, answer: StageUsecaseAnswer, dependencies: readonly string[]): string {
  const scope = unit.artifactType === 'l1ScopeUsecase';
  const contract = scope ? scopeContract(unit.entity ?? '') : null;
  const body: Record<string, unknown> = {
    schemaVersion: STAGE_USECASE_SCHEMA,
    artifactType: unit.artifactType,
    name: scope ? (unit.grant ?? unit.name) : unit.name,
    rules: unit.rules,
    scopes: unit.scopes,
    events: unit.events,
    dependencies: dependencies.map(path => qualifyDependency(project, moduleName, path)),
    input: contract ? contract.input : answer.input,
    output: contract ? contract.output : answer.output,
    reads: answer.reads,
    writes: answer.writes,
    calls: answer.calls,
    checks: answer.checks,
    computes: answer.computes,
    errors: answer.errors.map(error => ({ ...error, i18nKey: usecaseI18nKey(moduleName, error.code) })),
    transaction: answer.transaction,
  };
  if (unit.artifactType === 'l1Usecase') {
    body.serves = (answer.serves ?? []).map(row => ({
      endpoint: unit.serveRoutes?.[row.key] ?? '',
      needId: row.key,
      args: Object.fromEntries(row.args.map(arg => [arg.param, arg.input])),
    }));
  }
  if (unit.artifactType === 'l1ScopeUsecase') {
    body.grant = unit.grant;
    body.entity = unit.entity;
    body.appliesTo = unit.appliesTo ?? [];
    body.passThroughFor = unit.passThroughFor ?? [];
  }
  const rel = unitRel(unit);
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

/** Writes the route calls, refreshes the stage 3 hashes, and stores the close on the report. */
async function applyClose(project: number, moduleName: string): Promise<string> {
  const doc = await readStages(project, moduleName);
  const stage3 = doc.stages.find(item => item.n === 3);
  const listed = new Set((stage3?.files ?? []).map(file => file.path));
  const endpointFiles: EndpointSourceFile[] = [];
  for (const rel of [...listed].sort((a, b) => a.localeCompare(b, 'en'))) {
    if (!rel.includes('layer_1_external/http_controllers/') || !rel.endsWith('.defs.ts')) continue;
    const text = await readRel(project, moduleName, rel);
    if (text !== undefined) endpointFiles.push({ path: rel, text });
  }
  const loaded = await load(project, moduleName);
  const units: CloseUnit[] = [];
  for (const unit of loaded.units) {
    const rel = unitRel(unit);
    const text = await readRel(project, moduleName, rel);
    const parsed = text === undefined ? null : parseDef(text);
    units.push(closeUnitOf(unit.name, rel, parsed));
  }
  const result = closeStage4(endpointFiles, readEndpointRequests(endpointFiles), units);
  for (const file of result.files) await writeText(locate(project, moduleName, file.path), file.content);
  if (stage3) {
    for (const file of result.files) {
      const row = stage3.files.find(item => item.path === file.path);
      if (row) row.sha256 = await sha256Hex(file.content);
    }
    await writeStages(project, moduleName, doc);
  }
  const report = await readReport(project, moduleName);
  await writeReport(project, moduleName, {
    ...blankReport(moduleName, report),
    closed: result.errors.length ? result.errors : true,
    notes: mergeNotes(report?.notes ?? [], result.errors),
  });
  return result.errors.length ? `Close notes: ${result.errors.join(' | ')}` : 'Close wrote the route calls.';
}

function closeUnitOf(name: string, file: string, parsed: Record<string, unknown> | null): CloseUnit {
  const serves = Array.isArray(parsed?.serves) ? parsed.serves : [];
  return {
    name,
    file,
    writes: Array.isArray(parsed?.writes) ? parsed.writes : [],
    transaction: parsed?.transaction === true,
    serves: serves.flatMap(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const row = item as Record<string, unknown>;
      const key = typeof row.needId === 'string' ? row.needId : '';
      if (!key) return [];
      const args = row.args && typeof row.args === 'object' && !Array.isArray(row.args) ? row.args as Record<string, string> : {};
      return [{ key, args }];
    }),
  };
}

async function recordAccepted(project: number, moduleName: string, rel: string, text: string, name: string, all: readonly string[]): Promise<void> {
  const doc = await readStages(project, moduleName);
  const stage = doc.stages.find(item => item.n === 4);
  if (!stage) throw new Error(`stage 4 is not recorded for ${moduleName}.`);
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

async function remember(
  project: number,
  moduleName: string,
  unitName: string,
  attemptN: number,
  model: string,
  spent: number,
  elapsed: number,
  gate: UnitRow['gate'],
  errors: string[],
): Promise<void> {
  const report = await readReport(project, moduleName);
  const units = report?.units ? [...report.units] : [];
  const attempt = { n: attemptN, errors: [...errors], cost: spent, model };
  const row = units.find(item => item.name === unitName);
  if (row) {
    row.model = model || row.model;
    row.cost += spent;
    row.calls += 1;
    row.ms = (row.ms ?? 0) + elapsed;
    row.gate = gate;
    row.errors = errors;
    row.attempts = [...(row.attempts ?? []), attempt];
  } else {
    units.push({ name: unitName, model, cost: spent, calls: 1, ms: elapsed, gate, errors, attempts: [attempt] });
  }
  const cost = units.reduce((sum, item) => sum + item.cost, 0);
  await writeReport(project, moduleName, { ...blankReport(moduleName, report), units, cost, openAt: undefined });
}

async function setQueue(project: number, moduleName: string, queue: string[], deferred?: string[]): Promise<void> {
  const report = await readReport(project, moduleName);
  await writeReport(project, moduleName, {
    ...blankReport(moduleName, report),
    queue,
    ...(deferred ? { deferred } : {}),
  });
}

/** Keeps notes already on the report, then appends new ones once. */
function mergeNotes(...groups: ReadonlyArray<readonly string[]>): string[] {
  const out: string[] = [];
  for (const group of groups) {
    for (const note of group) {
      if (!out.includes(note)) out.push(note);
    }
  }
  return out;
}

function blankReport(moduleName: string, report: Stage3Report | null): Stage3Report {
  return {
    generatedBy: 'agentDefsL1',
    module: moduleName,
    units: report?.units ?? [],
    cost: report?.cost ?? 0,
    calls: report?.calls ?? 0,
    notes: report?.notes ?? [],
    ...(report?.bffMap ? { bffMap: report.bffMap } : {}),
    ...(report?.stage ? { stage: report.stage } : {}),
    ...(report?.candidates ? { candidates: report.candidates } : {}),
    ...(report?.decisions ? { decisions: report.decisions } : {}),
    ...(report?.closed !== undefined ? { closed: report.closed } : {}),
    ...(report?.openAt ? { openAt: report.openAt } : {}),
    task: report?.task ?? '',
    taskCalls: report?.taskCalls ?? 0,
    queue: report?.queue ?? [],
    deferred: report?.deferred ?? [],
  };
}

function mapStep(job: MapJob): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: MAP_PLAN_ID,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify(job),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: MAP_PLAN_ID, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function parseMapJob(prompt: string): MapJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('BFF map step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.module === 'string' ? raw.module : '';
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  const queue = Array.isArray(raw.queue) ? raw.queue.filter((item): item is string => typeof item === 'string') : [MAP_UNIT];
  if (!moduleName || !Number.isInteger(project) || project <= 0) throw new Error('BFF map step prompt needs module and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('BFF map step prompt needs attempt.');
  return { project, module: moduleName, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer, queue };
}

function parsedMap(step: mls.msg.AIAgentStep): { map?: BffMap; errors: string[] } {
  try {
    const payload = mapArguments(step);
    return { map: asBffMap(payload), errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : String(error)] };
  }
}

function asBffMap(value: unknown): BffMap {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`schema: ${WRITE_BFF_MAP} arguments must be an object.`);
  const raw = value as Record<string, unknown>;
  return {
    routes: namedRows(raw.routes, 'routeId', 'usecases').map(row => ({ routeId: row.id, usecases: row.list })),
    rules: namedRows(raw.rules, 'ruleId', 'usecases').map(row => ({ ruleId: row.id, usecases: row.list })),
    scopes: namedRows(raw.scopes, 'grantId', 'calledBy').map(row => ({ grantId: row.id, calledBy: row.list })),
  };
}

function namedRows(value: unknown, idKey: string, listKey: string, tool = WRITE_BFF_MAP): Array<{ id: string; list: string[] }> {
  if (!Array.isArray(value)) throw new Error(`schema: ${tool} needs ${idKey} rows.`);
  return value.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`schema: ${tool} row is not an object.`);
    const row = item as Record<string, unknown>;
    const id = row[idKey];
    const list = row[listKey];
    if (typeof id !== 'string' || !Array.isArray(list) || list.some(name => typeof name !== 'string')) {
      throw new Error(`schema: ${tool} row needs ${idKey} and ${listKey}.`);
    }
    return { id, list: list.filter((name): name is string => typeof name === 'string') };
  });
}

function mapArguments(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error(`schema: the model returned no ${WRITE_BFF_MAP} payload.`);
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== WRITE_BFF_MAP) throw new Error(`schema: tool "${String(name)}" is not ${WRITE_BFF_MAP}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments;
  if (typeof candidate === 'string') return JSON.parse(candidate) as unknown;
  return candidate;
}

function rawMapText(step: mls.msg.AIAgentStep): string {
  try {
    return JSON.stringify(mapArguments(step) ?? '');
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function usecaseStep(job: UsecaseJob): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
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
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' };
}

/** A `stage4.json` without `stage: 'usecases'` is ignored. The previous report of this file is not this stage. */
export async function readUsecaseReport(project: number, moduleName: string): Promise<Stage3Report | null> {
  const report = await readReport(project, moduleName);
  if (!report || report.stage !== 'usecases') return null;
  return report;
}

/** Writes the stage 4 report and marks it as this stage. */
export async function writeUsecaseReport(project: number, moduleName: string, report: Stage3Report): Promise<void> {
  await writeReport(project, moduleName, { ...report, stage: 'usecases' });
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

function mapPromptReady(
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
    tools: [{ type: 'function', function: { name: WRITE_BFF_MAP, description: 'Submit the BFF map for this module.', parameters: WRITE_BFF_MAP_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: WRITE_BFF_MAP } },
  } as mls.msg.AgentIntentPromptReady;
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
