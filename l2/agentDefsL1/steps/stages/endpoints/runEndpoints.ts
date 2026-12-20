/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.ts" enhancement="_blank"/>

import { requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { improveFileOf, readL4Revision } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { readInventoryFromRelease, readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { listAccepted, readBodies, readStage4 } from '/_102021_/l2/agentDefsL1/steps/stages/newRelease.js';
import { routeEntityScopes } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/routeScope.js';
import { sha256Hex, type StageRecord, type StageRunRequest, type StageRunResult, type StagesDocument, type StageWrittenFile } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { portsForEntity, readStageFiles, scopeContract, type StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { buildEndpointRequests, type EndpointPlan, type EndpointRoutePlan } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { writeEndpointFiles } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/writeEndpoints.js';
import {
  WRITE_ENDPOINT_NEEDS,
  WRITE_ENDPOINT_NEEDS_PARAMETERS,
  checkEndpointAnswer,
  citedInL4,
  l1PortBasedOn,
  l2AskedNames,
  endpointFacts,
  endpointSignature,
  parseEndpointAnswer,
  type EndpointAnswer,
  type EndpointFacts,
} from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointGate.js';
import { askUnit, MAX_WAVES, planWave, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';
import { IMPROVE_PRIORITIES, type ImproveArtifact, type ImproveContribution, type ImprovePriority } from '/_102035_/l2/solution/improve/types.js';
import { readImproveStore, writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import { improveSuggestionIdForReport } from '/_102035_/l2/solution/improve/model.js';

/** Hard stop before the next endpoint call. Read by the stage 3 hooks. */
export const ENDPOINT_COST_LIMIT = 2;

/** Model calls of one task. Read by the stage 3 hooks. */
export const ENDPOINT_CALL_LIMIT = 40;

const PLAN_ID = 'stage3-endpoint';
const JOIN_ID = 'stage3-join';
/** The host runs at most this many routes of one wave at once. A wave may pass the call ceiling by this many calls. */
const MAX_PARALLEL = 10;


interface EndpointJob {
  project: number;
  module: string;
  unit: string;
  attempt: number;
  cost: number;
  errors: string[];
  previousAnswer: string;
  queue: string[];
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
  ms: number;
  gate: 'accepted' | 'refused' | 'failed';
  errors: string[];
  attempts: UnitAttempt[];
  /** The signature with the L4 of every entity. A row from before `scopeSignature` is judged by it. */
  signature: string;
  /** The signature with the L4 of the entities the route uses, when the accepted stage 4 list says which. */
  scopeSignature?: string;
  /** Characters of the route package sent to the model. */
  packageChars?: number;
}

interface EndpointReport {
  generatedBy: 'agentDefsL1';
  /** Marks the report of this stage. The use-case stage kept the same file name before the order changed, and its rows are not these. */
  stage: 'endpoints';
  module: string;
  units: UnitRow[];
  cost: number;
  calls: number;
  notes: string[];
  openAt?: { name: string; at: number };
  task: string;
  taskCalls: number;
  /** USD spent by calls of `task`. A new task starts at 0. The cost ceiling reads this, not `cost`. */
  taskCost: number;
  queue: string[];
  /** Files this stage wrote outside `l1/<module>`. Absent when Improve was not written. */
  outside?: string[];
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

let improveReader: (project: number, moduleName: string) => Promise<ImproveArtifact> = readImproveStore;

/** A test gives the reader of the Improve store. The default is `readImproveStore`. */
export function useEndpointImproveReader(reader: ((project: number, moduleName: string) => Promise<ImproveArtifact>) | null): void {
  improveReader = reader ?? readImproveStore;
}

/**
 * Requirement of each report that already has an open suggestion on the current L4 id (`status: 'proposed'`).
 * A suggestion recorded on another id is not open: the stage may write the gap again on the current id.
 * A newer contribution overwrites title, motivation, priority and proposedChange, so a caller that already sees the key must not write it again.
 */
export async function openImproveKeys(project: number, moduleName: string): Promise<Set<string>> {
  const read = await readL4Revision(project, moduleName);
  const artifact = await improveReader(project, moduleName);
  const proposed = new Set(artifact.suggestions
    .filter(item => item.status === 'proposed' && item.baseRevision === read.revision)
    .map(item => item.id));
  const keys = new Set<string>();
  for (const report of artifact.reports) {
    if (proposed.has(improveSuggestionIdForReport(report.id))) keys.add(report.requirement);
  }
  return keys;
}

let improveWriter: (project: number, moduleName: string, contributions: readonly ImproveContribution[]) => Promise<unknown> = writeImproveContribution;

/** A test gives the writer of the Improve store. The default is `writeImproveContribution`. */
export function useEndpointImproveWriter(writer: ((project: number, moduleName: string, contributions: readonly ImproveContribution[]) => Promise<unknown>) | null): void {
  improveWriter = writer ?? writeImproveContribution;
}

/** Full route ids for `/stage <m> 3 redo`. Accepts `<module>.<page>.<route>` and `<page>.<route>`. */
export async function canonicalRedoRoutes(project: number, moduleName: string, named: readonly string[]): Promise<string[]> {
  const loaded = await loadModule(project, moduleName);
  const ids = loaded.plan.routes.map(route => route.routeId);
  return named.map(name => canonicalRoute(name, ids, moduleName));
}

function canonicalRoute(name: string, ids: readonly string[], moduleName: string): string {
  if (ids.includes(name)) return name;
  const withModule = `${moduleName}.${name}`;
  if (ids.includes(withModule)) return withModule;
  throw new Error(`unknown route ${name}`);
}

/** Stage 3 runner. Writes the endpoint defs, then opens one fan-out of the routes that still need a call, and the join that writes the shared state. */
export async function runEndpointsStage3(request: StageRunRequest): Promise<StageRunResult> {
  const loaded = await loadModule(request.project, request.moduleName);
  const ids = loaded.plan.routes.map(route => route.routeId);
  const redoIds = (request.redo ?? []).map(name => canonicalRoute(name, ids, request.moduleName));
  const redo = new Set(redoIds);
  const stored = await readReport(request.project, request.moduleName);
  // A start from the first route opens a new round: the rows stay only as the reuse key (signature and gate), with no cost, calls or attempts.
  // A redo keeps the previous cost so the ceiling covers the whole stage.
  const fresh = request.unitsDone.length === 0 && redo.size === 0;
  const prior: EndpointReport | null = stored && fresh ? roundStart(stored) : stored;
  const rows = new Map<string, UnitRow>((prior?.units ?? []).map(row => [row.name, row]));
  const done: string[] = [];
  const queue: string[] = [];
  // A row stands for the prose in the def file: a row whose route has no prose there is asked again, never kept empty.
  const writtenNeeds = await readWrittenNeeds(request.project, request.moduleName, loaded.plan);
  const scopes = await readScopes(request.project, request.moduleName, loaded);
  const base = diffBase(request.project, request.moduleName);
  for (const route of loaded.plan.routes) {
    if (redo.has(route.routeId)) {
      const row = rows.get(route.routeId);
      if (row) {
        row.gate = 'refused';
        row.errors = [];
        // The tries of the first round do not count against this one; the cost stays, so the ceiling covers the stage.
        row.calls = 0;
        row.attempts = [];
      }
      await deleteRouteFile(request.project, request.moduleName, route.routeId);
      queue.push(route.routeId);
      continue;
    }
    const kept = rows.get(route.routeId);
    const accepted = kept?.gate === 'accepted' && (writtenNeeds.get(route.routeId)?.length ?? 0) > 0;
    const keys = await signaturesOf(route, loaded.inventory, scopes.get(route.routeId));
    if (accepted && await rowIsCurrent(kept, route, keys, scopes.get(route.routeId), base)) {
      kept.signature = keys.signature;
      if (keys.scopeSignature !== undefined) kept.scopeSignature = keys.scopeSignature;
      done.push(route.routeId);
      continue;
    }
    if (request.unitsDone.includes(route.routeId) && accepted) {
      // A route the redo keeps stays accepted even when the package signature moved (an L4 change). Its prose stays in the def file.
      done.push(route.routeId);
      continue;
    }
    await deleteRouteFile(request.project, request.moduleName, route.routeId);
    // A kept row goes back to the queue (the signature moved, or the route was refused or failed). The old tries do not count again; the cost stays.
    if (kept) {
      kept.calls = 0;
      kept.attempts = [];
    }
    queue.push(route.routeId);
  }
  const answers = await answersFor(request.project, request.moduleName, loaded.plan, new Set(done));
  const files = writeEndpointFiles(request.moduleName, loaded.plan, loaded.inventory.grants, loaded.stage1, loaded.stage2, answers);
  await writeReport(request.project, request.moduleName, {
    ...blankReport(request.moduleName, prior),
    units: [...rows.values()],
    queue,
    notes: mergeNotes(prior?.notes ?? [], loaded.plan.routes.flatMap(route => route.divergences)),
  });
  const prompt = JSON.stringify({ project: request.project, module: request.moduleName, queue });
  return {
    files,
    units: loaded.plan.routes.map(route => route.routeId),
    finishedUnits: done,
    ...(queue.length ? { modelStep: stageFan(prompt, PLAN_ID, queue, stageJoin(prompt, JOIN_ID, PLAN_ID)) } : {}),
  };
}

/** Counts one route call on the route file. At the ceiling, the step fails and the model is not called. The shared report is not written here. */
export async function beforeStageEndpoint(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const joinWave = stage3JoinWave(step.planning?.planId || '');
  if (joinWave !== null) return openNextWave(context, parentStep, step, hookSequential, joinWave);
  try {
    const job = await jobOf(parentStep, step, args);
    if (!job) return [updateStatus(context, parentStep, step, hookSequential, 'completed', 'Stage 3 fan-out has no route on this step.')];
    const stopped = await guardCall(context, parentStep, step, hookSequential, job);
    if (stopped) return stopped;
    const file = await readRouteFile(job.project, job.module, job.unit);
    await writeRouteFile(job.project, job.module, job.unit, {
      ...blankRoute(file),
      calls: (file?.calls ?? 0) + 1,
      startedAt: Date.now(),
    });
    return await preparePrompt(context, parentStep, step, hookSequential, job);
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
}

/** Gate and the route file. The page def, the shared report, the stage record and Improve are written by `joinStageEndpoints`. */
export async function afterStageEndpoint(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: EndpointJob;
  try {
    const parsed = await jobOf(parentStep, step);
    if (!parsed) return [updateStatus(context, parentStep, step, hookSequential, 'failed', 'Stage 3 fan-out has no route on this step.')];
    job = parsed;
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const model = modelOf(step);
  const spent = attemptCost(step);
  try {
    const loaded = await loadModule(job.project, job.module);
    const route = loaded.plan.routes.find(item => item.routeId === job.unit);
    if (!route) throw new Error(`runEndpoints: ${job.module} has no route ${job.unit}`);
    const parsed = readAnswer(step);
    const errors = parsed.answer ? checkEndpointAnswer(route, loaded.facts, parsed.answer) : parsed.errors;
    const file = await readRouteFile(job.project, job.module, job.unit);
    const elapsed = file?.startedAt ? Math.max(0, Date.now() - file.startedAt) : 0;
    const attempt = { n: job.attempt, errors: [...errors], cost: spent, model, ms: elapsed };
    if (parsed.answer && !errors.length) {
      await writeRouteFile(job.project, job.module, job.unit, {
        ...blankRoute(file),
        gate: 'accepted',
        errors: [],
        attempts: [...(file?.attempts ?? []), attempt],
        calls: file?.calls ?? job.attempt,
        cost: (file?.cost ?? 0) + spent,
        model: model || file?.model || '',
        ms: (file?.ms ?? 0) + elapsed,
        needs: parsed.answer.needs,
        gaps: parsed.answer.gaps,
        raw: JSON.stringify(parsed.answer),
        improveAttempt: file?.improveAttempt,
      });
      return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${route.routeId}.`)];
    }
    const calls = file?.calls ?? job.attempt;
    const attempts = (file?.attempts.length ?? 0) + 1;
    const verdict = askUnit({ calls, attempts });
    const gate = verdict.ask ? 'refused' : 'failed';
    await writeRouteFile(job.project, job.module, job.unit, {
      ...blankRoute(file),
      gate,
      errors,
      attempts: [...(file?.attempts ?? []), attempt],
      calls,
      cost: (file?.cost ?? 0) + spent,
      model: model || file?.model || '',
      ms: (file?.ms ?? 0) + elapsed,
      raw: rawAnswerText(step),
      improveAttempt: file?.improveAttempt,
    });
    const trace = verdict.ask ? `Repair ${job.attempt}: ${errors.join(' | ')}` : `failed:\n${errors.join('\n')}`;
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', trace)];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

/** The rows of a finished round kept as the reuse key. The counts of the round start again. */
function roundStart(report: EndpointReport): EndpointReport {
  return {
    ...blankReport(report.module, null),
    notes: [],
    units: report.units
      .filter(row => row.gate === 'accepted')
      .map(row => ({
        name: row.name,
        model: '',
        cost: 0,
        calls: 0,
        ms: 0,
        gate: 'accepted' as const,
        errors: [],
        attempts: [],
        signature: row.signature,
        ...(row.scopeSignature !== undefined ? { scopeSignature: row.scopeSignature } : {}),
        ...(row.packageChars !== undefined ? { packageChars: row.packageChars } : {}),
      })),
  };
}

async function answersFor(project: number, moduleName: string, plan: EndpointPlan, keep: ReadonlySet<string>): Promise<Map<string, EndpointAnswer>> {
  const written = await readWrittenNeeds(project, moduleName, plan);
  const answers = new Map<string, EndpointAnswer>();
  for (const route of plan.routes) {
    const needs = keep.has(route.routeId) ? written.get(route.routeId) ?? [] : [];
    if (needs.length > 0) answers.set(route.routeId, { needs, gaps: [] });
  }
  return answers;
}

async function readWrittenNeeds(project: number, moduleName: string, plan: EndpointPlan): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const pages = new Set(plan.routes.map(route => route.pageId));
  for (const pageId of pages) {
    const stored = mls.stor.files[mls.stor.getKeyToFile(locate(project, moduleName, `layer_1_external/http_controllers/${pageId}.defs.ts`))] as StorFile | undefined;
    if (!stored || stored.status === 'deleted') continue;
    const match = /export const definition = (\{[\s\S]*\}) as const;/u.exec(await readText(stored));
    if (!match?.[1]) continue;
    let body: { routes?: Array<{ route?: unknown; needs?: unknown }> };
    try {
      body = JSON.parse(match[1]) as { routes?: Array<{ route?: unknown; needs?: unknown }> };
    } catch {
      continue;
    }
    for (const route of body.routes ?? []) {
      if (typeof route.route !== 'string' || !Array.isArray(route.needs)) continue;
      const needs = route.needs.filter((item): item is string => typeof item === 'string');
      out.set(route.route, needs);
    }
  }
  return out;
}

export interface ModuleGapInput {
  project: number;
  module: string;
  gaps: ReadonlyArray<{ name: string; text: string; evidenceRefs: readonly string[] }>;
}

/** One verified `moduleGap` per name. Stage 3 and stage 4 share this writer. A failure is the reason text; the caller still keeps the accepted answer. */
export async function recordModuleGaps(input: ModuleGapInput): Promise<string | undefined> {
  const read = await readL4Revision(input.project, input.module);
  if (!read.revision) return read.reason;
  let kept: Map<string, ImprovePriority>;
  try {
    kept = await suggestionPriorities(input.project, input.module);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  const seenAt = new Date().toISOString();
  const contributions: ImproveContribution[] = input.gaps.map(gap => ({
    moduleName: input.module,
    seenAt,
    baseRevision: read.revision,
    requirement: gap.name,
    target: gap.name,
    cause: gap.name,
    title: gap.text,
    motivation: gap.text,
    // The Improve merge writes the priority of the newest contribution. Keep the one already on this key.
    priority: kept.get(gap.name) ?? 'should',
    // The gate has just confirmed in code that the L4 does not hold this name. Improve makes a suggestion only from a verified module gap.
    verificationStatus: 'verified',
    classification: 'moduleGap',
    source: { producer: 'agentDefsL1', layer: 'L1', code: gap.name, authorId: 'agentDefsL1', evidenceRefs: [...gap.evidenceRefs] },
  }));
  try {
    await improveWriter(input.project, input.module, contributions);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** Priority already stored for a requirement. The merge in 102035 replaces it with the incoming one. */
async function suggestionPriorities(project: number, moduleName: string): Promise<Map<string, ImprovePriority>> {
  const artifact = await improveReader(project, moduleName);
  const out = new Map<string, ImprovePriority>();
  for (const report of artifact.reports) {
    const suggestion = artifact.suggestions.find(item => item.id === improveSuggestionIdForReport(report.id));
    if (!suggestion || !(IMPROVE_PRIORITIES as readonly string[]).includes(suggestion.priority)) continue;
    out.set(report.requirement, suggestion.priority);
  }
  return out;
}

/** One Improve row per missing name. A write failure is a note, and the route still stands. */
async function recordGaps(project: number, moduleName: string, routeId: string, answer: EndpointAnswer): Promise<string | undefined> {
  if (answer.gaps.length === 0) return undefined;
  const reason = await recordModuleGaps({
    project,
    module: moduleName,
    gaps: answer.gaps.flatMap(gap => gap.basedOn.map(name => ({
      name: `l4Gap.${name}`,
      text: gap.what,
      evidenceRefs: [routeId],
    }))),
  });
  if (!reason) return undefined;
  return `Improve was not written for ${routeId}: ${reason}`;
}

interface RouteAttempt {
  n: number;
  errors: string[];
  cost: number;
  model: string;
  ms: number;
}

interface RouteFile {
  gate: UnitRow['gate'] | 'pending';
  errors: string[];
  attempts: RouteAttempt[];
  calls: number;
  cost: number;
  model: string;
  ms: number;
  needs: string[];
  gaps: EndpointAnswer['gaps'];
  raw: string;
  /** Attempts already sent to Improve. The join is the only writer. */
  improveAttempt?: number;
  startedAt?: number;
}

/** One route the join still has to ask, with the refused text. */
export interface EndpointJoinNext {
  unit: string;
  attempt: number;
  errors: string[];
  previousAnswer: string;
}

export interface EndpointJoinResult {
  /** Refused routes with fewer than 2 attempts. Empty when the round is settled or the ceiling holds the wave. */
  next: EndpointJoinNext[];
  /** Set when the ceiling holds the next wave. A wave already opened is not stopped here. */
  stopped?: string;
}

/**
 * Single writer of the shared stage 3 state. Reads every route file and writes `stage3.json`, each page def once,
 * `stages.json` once, and the Improve gaps of newly accepted routes one route at a time.
 * The ceiling is checked here, before the next wave. A wave already opened is not cut, so it may pass the call ceiling by up to 10 calls.
 */
export async function joinStageEndpoints(project: number, moduleName: string, taskId: string, wave = 1): Promise<EndpointJoinResult> {
  const loaded = await loadModule(project, moduleName);
  const scopes = await readScopes(project, moduleName, loaded);
  const report = await readReport(project, moduleName);
  const files = await readRouteFiles(project, moduleName, loaded.plan.routes.map(route => route.routeId));
  const sameTask = !report?.task || report.task === taskId;
  let taskCalls = sameTask ? report?.taskCalls ?? 0 : 0;
  let taskCost = sameTask ? report?.taskCost ?? 0 : 0;
  let calls = report?.calls ?? 0;
  const units = [...(report?.units ?? [])];
  for (const route of loaded.plan.routes) {
    const file = files.get(route.routeId);
    if (!file || file.gate === 'pending') continue;
    let row = units.find(item => item.name === route.routeId);
    if (!row) {
      row = { name: route.routeId, model: '', cost: 0, calls: 0, ms: 0, gate: 'refused', errors: [], attempts: [], signature: '' };
      units.push(row);
    }
    const fresh = file.attempts.filter(attempt => !row.attempts.some(item => item.n === attempt.n));
    const deltaCalls = Math.max(0, file.calls - row.calls);
    row.calls += deltaCalls;
    calls += deltaCalls;
    taskCalls += deltaCalls;
    const spent = fresh.reduce((sum, attempt) => sum + attempt.cost, 0);
    row.cost += spent;
    taskCost += spent;
    row.ms += fresh.reduce((sum, attempt) => sum + attempt.ms, 0);
    row.attempts = [...row.attempts, ...fresh.map(attempt => ({ n: attempt.n, errors: attempt.errors, cost: attempt.cost, model: attempt.model }))];
    row.gate = file.gate;
    row.errors = file.errors;
    row.model = file.model || row.model;
    const keys = await signaturesOf(route, loaded.inventory, scopes.get(route.routeId));
    row.signature = keys.signature;
    if (keys.scopeSignature !== undefined) row.scopeSignature = keys.scopeSignature;
    else delete row.scopeSignature;
    row.packageChars = JSON.stringify(packageOf(route, loaded), null, 2).length;
  }
  const accepted = new Set(units.filter(row => row.gate === 'accepted').map(row => row.name));
  const answers = await answersFor(project, moduleName, loaded.plan, accepted);
  for (const route of loaded.plan.routes) {
    const file = files.get(route.routeId);
    if (!file || file.gate !== 'accepted' || file.needs.length === 0) continue;
    answers.set(route.routeId, { needs: file.needs, gaps: file.gaps });
  }
  const written = writeEndpointFiles(moduleName, loaded.plan, loaded.inventory.grants, loaded.stage1, loaded.stage2, answers);
  for (const file of written) await writeText(locate(project, moduleName, file.path), file.content);
  const done = loaded.plan.routes.filter(route => accepted.has(route.routeId)).map(route => route.routeId);
  if (written.length > 0) await recordFiles(project, moduleName, written, done, loaded.plan.routes.map(route => route.routeId));
  const notes = [...(report?.notes ?? [])];
  let wroteImprove = false;
  for (const route of loaded.plan.routes) {
    const file = files.get(route.routeId);
    if (!file || file.gate !== 'accepted') continue;
    if (file.improveAttempt === file.attempts.length) continue;
    const note = await recordGaps(project, moduleName, route.routeId, { needs: file.needs, gaps: file.gaps });
    if (note && !notes.includes(note)) notes.push(note);
    if (file.gaps.length > 0 && !note) wroteImprove = true;
    file.improveAttempt = file.attempts.length;
    await writeRouteFile(project, moduleName, route.routeId, file);
  }
  const cost = units.reduce((sum, row) => sum + row.cost, 0);
  const terminal = new Set(units.filter(row => row.gate === 'accepted' || row.gate === 'failed').map(row => row.name));
  const waveUnits: WaveUnit[] = loaded.plan.routes.map(route => {
    const file = files.get(route.routeId);
    const row = units.find(item => item.name === route.routeId);
    const gate = file?.gate ?? row?.gate;
    const status = gate === 'accepted' ? 'accepted' : gate === 'failed' ? 'failed' : gate === 'refused' ? 'repair' : 'pending';
    return { name: route.routeId, status, calls: file?.calls ?? row?.calls ?? 0, attempts: file?.attempts.length ?? row?.attempts.length ?? 0 };
  });
  let next: EndpointJoinNext[] = [];
  let stopped: string | undefined;
  const ceiling = taskCost >= ENDPOINT_COST_LIMIT || taskCalls >= ENDPOINT_CALL_LIMIT;
  if (ceiling) {
    stopped = taskCost >= ENDPOINT_COST_LIMIT
      ? `cost ${taskCost} reached the limit ${ENDPOINT_COST_LIMIT}`
      : `calls ${taskCalls} reached the limit ${ENDPOINT_CALL_LIMIT}`;
  } else {
    const room = Math.max(0, ENDPOINT_CALL_LIMIT - taskCalls);
    const planned = planWave(waveUnits, { wave, room, maxWaves: MAX_WAVES });
    if (planned.kind === 'ceiling') {
      stopped = `wave ceiling ${MAX_WAVES}: still open: ${planned.open.join(', ')}`;
    } else if (planned.kind === 'repair') {
      next = planned.run.map(name => {
        const file = files.get(name);
        return { unit: name, attempt: (file?.attempts.length ?? 0) + 1, errors: file?.errors ?? [], previousAnswer: file?.raw ?? '' };
      });
    }
  }
  const queue = [
    ...next.map(item => item.unit),
    ...loaded.plan.routes.map(route => route.routeId).filter(name => !terminal.has(name) && !next.some(item => item.unit === name)),
  ];
  const saved: EndpointReport = {
    ...blankReport(moduleName, report ?? null),
    units,
    cost,
    calls,
    notes: mergeNotes(notes, loaded.plan.routes.flatMap(route => route.divergences)),
    task: taskId,
    taskCalls,
    taskCost,
    queue,
    ...(wroteImprove || report?.outside?.length ? { outside: wroteImprove ? [improveFileOf(moduleName)] : report?.outside } : {}),
  };
  delete saved.openAt;
  await writeReport(project, moduleName, saved);
  return stopped ? { next, stopped } : { next };
}

/** Entities each route uses, from the accepted stage 4 list. Empty while there is no accepted list: every route then keeps every entity. */
async function readScopes(project: number, moduleName: string, loaded: Loaded): Promise<Map<string, string[]>> {
  const report = await readStage4(project, moduleName);
  if (!listAccepted(report)) return new Map();
  return routeEntityScopes(loaded.plan.routes, loaded.inventory, report?.list?.candidates ?? [], await readBodies(project, moduleName));
}

interface RouteKeys {
  signature: string;
  scopeSignature?: string;
}

async function signaturesOf(route: EndpointRoutePlan, inventory: ModuleInventory, scope: readonly string[] | undefined): Promise<RouteKeys> {
  const signature = await endpointSignature(route, inventory);
  return scope ? { signature, scopeSignature: await endpointSignature(route, inventory, undefined, scope) } : { signature };
}

/**
 * The inventory of the L4 the New Release diff starts from (`l4diff.json` names its release), read once and only when a row needs it.
 * Null when the diff or the copy of that release is not in the stor.
 */
function diffBase(project: number, moduleName: string): () => Promise<ModuleInventory | null> {
  let cached: Promise<ModuleInventory | null> | undefined;
  return () => {
    cached ??= (async () => {
      const file = mls.stor.files[mls.stor.getKeyToFile({ project, level: 4, folder: `${moduleName}/pool/l1/web`, shortName: 'l4diff', extension: '.json' } as FileInfo)] as StorFile | undefined;
      if (!file || file.status === 'deleted') return null;
      let baseId: unknown;
      try {
        baseId = ((JSON.parse(await readText(file)) as { revision?: { baseId?: unknown } }).revision ?? {}).baseId;
      } catch (error) {
        console.warn(`stage 3: ${moduleName}/pool/l1/web/l4diff.json was not read for its base release: ${error instanceof Error ? error.message : String(error)}`);
        return null;
      }
      return typeof baseId === 'string' && baseId !== '' ? readInventoryFromRelease(project, moduleName, baseId) : null;
    })();
    return cached;
  };
}

/**
 * A row is reused when the L4 the route uses has not moved. A row with `scopeSignature` is judged by it.
 * A row from before it keeps its old meaning (the L4 of every entity); when that moved, the row is still current if it was current
 * at the release the diff starts from and the entities the route uses are the same since then. Anything else asks again.
 */
async function rowIsCurrent(kept: UnitRow | undefined, route: EndpointRoutePlan, keys: RouteKeys, scope: readonly string[] | undefined, base: () => Promise<ModuleInventory | null>): Promise<boolean> {
  if (!kept) return false;
  if (kept.scopeSignature !== undefined) return keys.scopeSignature !== undefined && kept.scopeSignature === keys.scopeSignature;
  if (kept.signature === keys.signature) return true;
  if (!scope || keys.scopeSignature === undefined) return false;
  const before = await base();
  if (!before) return false;
  return kept.signature === await endpointSignature(route, before) && keys.scopeSignature === await endpointSignature(route, before, undefined, scope);
}

async function loadModule(project: number, moduleName: string): Promise<Loaded> {
  const inventory = await readInventoryFromStor(project, moduleName);
  const stageFiles = await readStageFiles(project, moduleName);
  const stage1 = stageFiles.filter(file => file.path.includes('/layer_3_domain/'));
  const stage2 = stageFiles.filter(file => file.path.includes('/layer_2_application/ports/'));
  const plan = buildEndpointRequests(inventory, stage1, stage2);
  return { inventory, stage1, stage2, plan, facts: endpointFacts(inventory, stage1, stage2) };
}

interface Loaded {
  inventory: ModuleInventory;
  stage1: StageUsecaseSourceFile[];
  stage2: StageUsecaseSourceFile[];
  plan: ReturnType<typeof buildEndpointRequests>;
  facts: EndpointFacts;
}

async function guardCall(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: EndpointJob,
): Promise<mls.msg.AgentIntent[] | null> {
  const report = await readReport(job.project, job.module);
  const taskId = context.task?.PK || '';
  const sameTask = !report?.task || report.task === taskId;
  const taskCalls = sameTask ? report?.taskCalls ?? 0 : 0;
  const taskCost = sameTask ? report?.taskCost ?? 0 : 0;
  if (taskCost >= ENDPOINT_COST_LIMIT || taskCalls >= ENDPOINT_CALL_LIMIT) {
    const reason = taskCost >= ENDPOINT_COST_LIMIT
      ? `cost ${taskCost} reached the limit ${ENDPOINT_COST_LIMIT}`
      : `calls ${taskCalls} reached the limit ${ENDPOINT_CALL_LIMIT}`;
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `stage 3 stopped before the call: ${reason}.`)];
  }
  return null;
}

async function preparePrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: EndpointJob,
): Promise<mls.msg.AgentIntent[]> {
  const loaded = await loadModule(job.project, job.module);
  const route = loaded.plan.routes.find(item => item.routeId === job.unit);
  if (!route) throw new Error(`runEndpoints: ${job.module} has no route ${job.unit}`);
  const system = await readAgentText('agentDefsL1/steps/stages/endpoints', 'promptStageEndpoint', '.md');
  return [promptReady(context, parentStep, step, hookSequential, system.trim(), humanPrompt(route, loaded, job), job.unit)];
}

function humanPrompt(route: EndpointRoutePlan, loaded: Loaded, job: EndpointJob): string {
  const pack = JSON.stringify(packageOf(route, loaded), null, 2);
  if (!job.errors.length) return pack;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${pack}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

const ACTOR_SESSION = 'actor and session come from ctx';
const WHOLE_ORGANIZATION = 'the whole organization: no actor restriction';

/** What the L2 contract says about the route: its JSDoc and its input and output types. The slices carry the code part; this is the words of the contract. */
function routeContract(routeId: string, loaded: Loaded): Record<string, unknown> {
  const found = loaded.inventory.routes.find(item => item.routeId === routeId)?.route;
  if (!found) return {};
  return {
    ...(found.jsdoc ? { jsdoc: { purpose: found.jsdoc.purpose ?? '', input: found.jsdoc.input ?? '', processing: found.jsdoc.processing ?? '', output: found.jsdoc.output ?? '' } } : {}),
    inputType: found.input,
    outputType: found.output,
    rules: found.rules,
  };
}

function packageOf(route: EndpointRoutePlan, loaded: Loaded): unknown {
  const linked = loaded.inventory.entities.map(item => ({
    entityId: item.entityId,
    fields: item.references.map(ref => ({ to: [ref.to] })),
  }));
  const portNames = [...new Set(loaded.facts.entities.flatMap(entity => portsForEntity(
    linked,
    loaded.stage2.map(file => file.path.split('/').pop()?.replace(/\.defs\.ts$/u, '') ?? ''),
    entity.entityId,
  )))];
  return {
    routeId: route.routeId,
    kind: route.kind,
    context: ACTOR_SESSION,
    contract: routeContract(route.routeId, loaded),
    slices: route.requests.map(request => ({
      key: request.needId,
      entity: request.entity ?? '',
      slice: request.slice ?? '',
      wants: request.wants,
      params: request.params.map(param => ({ name: param.name, dest: param.dest ?? '', ...(param.path ? { path: param.path } : {}) })),
      actorScope: actorScopeOf(request.mustCall ?? [], loaded),
      row: request.entity ? scopeContract(request.entity) : null,
    })),
    l4: loaded.facts.entities,
    ports: loaded.stage2.filter(file => portNames.some(name => file.path.endsWith(`/${name}.defs.ts`))).map(file => ({ path: file.path, text: file.text })),
  };
}

function actorScopeOf(mustCall: readonly string[], loaded: Loaded): Array<{ grantId: string; description: string }> | string {
  if (mustCall.length === 0) return WHOLE_ORGANIZATION;
  return mustCall.map(grantId => ({
    grantId,
    description: loaded.inventory.grants.find(grant => grant.grantId === grantId)?.scopeDescription ?? '',
  }));
}

function mergeNotes(...groups: ReadonlyArray<readonly string[]>): string[] {
  const out: string[] = [];
  for (const group of groups) for (const note of group) if (!out.includes(note)) out.push(note);
  return out;
}

function blankReport(moduleName: string, report: EndpointReport | null): EndpointReport {
  return {
    generatedBy: 'agentDefsL1',
    stage: 'endpoints',
    module: moduleName,
    units: report?.units ?? [],
    cost: report?.cost ?? 0,
    calls: report?.calls ?? 0,
    notes: report?.notes ?? [],
    ...(report?.openAt ? { openAt: report.openAt } : {}),
    task: report?.task ?? '',
    taskCalls: report?.taskCalls ?? 0,
    taskCost: report?.taskCost ?? 0,
    queue: report?.queue ?? [],
    ...(report?.outside?.length ? { outside: report.outside } : {}),
  };
}

/** `stage3-join`, `stage3-join-<wave>` and the same ids with `-again`. A fan-out child is not a join. */
function stage3JoinWave(plan: string): number | null {
  const match = /^stage3-join(?:-(\d+))?(?:-again)?$/u.exec(plan);
  if (!match) return null;
  return match[1] ? Number(match[1]) : 1;
}

/** The join of one wave. Opens the next fan-out only for routes still in repair, until the round settles or a ceiling holds it. */
async function openNextWave(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  wave: number,
): Promise<mls.msg.AgentIntent[]> {
  const raw: unknown = JSON.parse(step.prompt || parentStep.prompt || '{}');
  const body = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as { project?: unknown; module?: unknown } : {};
  const project = Number(body.project);
  const moduleName = typeof body.module === 'string' ? body.module : '';
  if (!moduleName || !Number.isInteger(project) || project <= 0) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', 'Stage 3 join needs module and project.')];
  }
  const joined = await joinStageEndpoints(project, moduleName, context.task?.PK || '', wave);
  if (joined.stopped || joined.next.length === 0) {
    return [updateStatus(context, parentStep, step, hookSequential, 'completed', joined.stopped ?? `Stage 3 of ${moduleName} is settled.`)];
  }
  const nextWave = wave + 1;
  const args = joined.next.map(item => item.unit);
  const prompt = JSON.stringify({ project, module: moduleName, queue: args });
  const fanId = `${PLAN_ID}-${nextWave}`;
  return [
    { ...addStep(context, parentStep.stepId, fanoutStep(prompt, fanId, args.length)), executionMode: { type: 'parallel', args, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
    addStep(context, parentStep.stepId, stageJoin(prompt, `${JOIN_ID}-${nextWave}`, fanId)),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair: ${args.join(', ')}`),
  ];
}

function fanoutStep(prompt: string, planId: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: { input: [{ type: 'system', content: '<!-- modelType: agent -->' }], cost: 0, trace: [`queued ${total} routes with maxParallel=${MAX_PARALLEL}`], payload: null },
    stepTitle: 'stage3 endpoints',
    status: 'in_progress',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: 'stage3 endpoints' },
    planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

function stageJoin(prompt: string, planId: string, dependsOn: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'stage3 join',
    status: 'waiting_dependency',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    planning: { planId, dependsOn: dependsOn ? [dependsOn] : [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

/** Fan-out step returned by the runner: the parallel mode sits on the step until `beforeStage` copies it onto the intent, and the join is the first next step. */
function stageFan(prompt: string, planId: string, args: readonly string[], join: mls.msg.AIAgentStep): mls.msg.AIAgentStep {
  const step = fanoutStep(prompt, planId, args.length) as mls.msg.AIAgentStep & { executionMode?: mls.msg.ExecutionMode };
  step.executionMode = { type: 'parallel', args: [...args], maxParallel: MAX_PARALLEL };
  step.nextSteps = [join];
  return step;
}

/** A fan-out child is `args`, a prompt that names `unit`, or a bare route id. The parent fan-out step carries the shared JSON and names no route. */
async function jobOf(parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, args?: string): Promise<EndpointJob | null> {
  const own = readPromptBody(step.prompt || '');
  const shared = readPromptBody(parentStep.prompt || '') ?? own;
  if (!shared) throw new Error('Endpoint step prompt must be a JSON object.');
  const bare = (step.prompt || '').trim();
  const unit = args?.trim() || (typeof own?.unit === 'string' ? own.unit : '') || (bare.startsWith('{') ? '' : bare);
  if (!unit) return null;
  const moduleName = typeof shared.module === 'string' ? shared.module : '';
  const project = Number(shared.project);
  if (!moduleName || !Number.isInteger(project) || project <= 0) throw new Error('Endpoint step prompt needs module and project.');
  const file = await readRouteFile(project, moduleName, unit);
  const repair = file?.gate === 'refused';
  const attempt = repair ? file.attempts.length + 1 : Number(own?.attempt ?? 1);
  const errors = repair ? file.errors : Array.isArray(own?.errors) ? own.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = repair ? file.raw : typeof own?.previousAnswer === 'string' ? own.previousAnswer : '';
  const queue = Array.isArray(shared.queue) ? shared.queue.filter((item): item is string => typeof item === 'string') : [];
  const cost = typeof own?.cost === 'number' ? own.cost : 0;
  return { project, module: moduleName, unit, attempt: Number.isInteger(attempt) && attempt >= 1 ? attempt : 1, cost, errors, previousAnswer, queue };
}

function readPromptBody(prompt: string): Record<string, unknown> | null {
  if (!prompt.startsWith('{')) return null;
  const parsed: unknown = JSON.parse(prompt);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as Record<string, unknown>;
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

function readAnswer(step: mls.msg.AIAgentStep): { answer?: EndpointAnswer; errors: string[] } {
  try {
    return { answer: parseEndpointAnswer(toolArguments(step)), errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : String(error)] };
  }
}

function rawAnswerText(step: mls.msg.AIAgentStep): string {
  try {
    return JSON.stringify(parseEndpointAnswer(toolArguments(step)));
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** The host stores the tool call as `payload[0].function.arguments`. `parseEndpointAnswer` reads that object. */
function toolArguments(step: mls.msg.AIAgentStep): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error(`schema: the model returned no ${WRITE_ENDPOINT_NEEDS} payload.`);
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== WRITE_ENDPOINT_NEEDS) throw new Error(`schema: tool "${String(name)}" is not ${WRITE_ENDPOINT_NEEDS}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments ?? root;
  if (typeof candidate === 'string') return JSON.parse(candidate) as unknown;
  return candidate;
}

async function recordFiles(project: number, moduleName: string, files: readonly StageWrittenFile[], names: readonly string[], all: readonly string[]): Promise<void> {
  const doc = await readStages(project, moduleName);
  const stage = doc.stages.find(item => item.n === 3);
  if (!stage) throw new Error(`stage 3 is not recorded for ${moduleName}.`);
  const byPath = new Map(stage.files.map(file => [file.path, file]));
  for (const file of files) byPath.set(file.path, { path: file.path, sha256: await sha256Hex(file.content) });
  stage.files = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const done = new Set(stage.unitsDone ?? []);
  for (const name of names) done.add(name);
  stage.unitsDone = [...done].sort((a, b) => a.localeCompare(b, 'en'));
  stage.complete = all.every(item => done.has(item));
  stage.finishedAt = new Date().toISOString();
  await writeStages(project, moduleName, doc);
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

/** `<page>.<route>` with the module prefix removed, dots as `--`. Studio splits a shortName on `.`. */
function routeFileShortName(moduleName: string, routeId: string): string {
  const prefix = `${moduleName}.`;
  const bare = routeId.startsWith(prefix) ? routeId.slice(prefix.length) : routeId;
  return bare.replaceAll('.', '--');
}

function routeInfo(project: number, moduleName: string, routeId: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1/stage3`, shortName: routeFileShortName(moduleName, routeId), extension: '.json' };
}

function blankRoute(file: RouteFile | null): RouteFile {
  return {
    gate: file?.gate ?? 'pending',
    errors: file?.errors ?? [],
    attempts: file?.attempts ?? [],
    calls: file?.calls ?? 0,
    cost: file?.cost ?? 0,
    model: file?.model ?? '',
    ms: file?.ms ?? 0,
    needs: file?.needs ?? [],
    gaps: file?.gaps ?? [],
    raw: file?.raw ?? '',
    ...(file?.improveAttempt !== undefined ? { improveAttempt: file.improveAttempt } : {}),
  };
}

async function readRouteFile(project: number, moduleName: string, routeId: string): Promise<RouteFile | null> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(routeInfo(project, moduleName, routeId))] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') return null;
  const text = await readText(stored);
  if (!text) return null;
  return parseRouteFile(text, routeId);
}

/** Route id comes from the plan. The file name is only the lookup key; `--` is not turned back into `.`. */
async function readRouteFiles(project: number, moduleName: string, routeIds: readonly string[]): Promise<Map<string, RouteFile>> {
  const out = new Map<string, RouteFile>();
  for (const routeId of routeIds) {
    const file = await readRouteFile(project, moduleName, routeId);
    if (file) out.set(routeId, file);
  }
  return out;
}

function parseRouteFile(text: string, routeId: string): RouteFile {
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`route file is not an object: ${routeId}`);
  const raw = parsed as Record<string, unknown>;
  const gate = raw.gate === 'accepted' || raw.gate === 'refused' || raw.gate === 'failed' || raw.gate === 'pending' ? raw.gate : 'pending';
  const attempts = Array.isArray(raw.attempts) ? raw.attempts.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    return [{
      n: Number(row.n),
      errors: Array.isArray(row.errors) ? row.errors.filter((error): error is string => typeof error === 'string') : [],
      cost: typeof row.cost === 'number' ? row.cost : 0,
      model: typeof row.model === 'string' ? row.model : '',
      ms: typeof row.ms === 'number' ? row.ms : 0,
    }];
  }) : [];
  const needs = Array.isArray(raw.needs) ? raw.needs.filter((item): item is string => typeof item === 'string') : [];
  const gaps = Array.isArray(raw.gaps) ? raw.gaps.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const gap = item as Record<string, unknown>;
    const basedOn = Array.isArray(gap.basedOn) ? gap.basedOn.filter((name): name is string => typeof name === 'string') : [];
    return typeof gap.what === 'string' ? [{ what: gap.what, basedOn }] : [];
  }) : [];
  return {
    gate,
    errors: Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [],
    attempts,
    calls: typeof raw.calls === 'number' ? raw.calls : 0,
    cost: typeof raw.cost === 'number' ? raw.cost : 0,
    model: typeof raw.model === 'string' ? raw.model : '',
    ms: typeof raw.ms === 'number' ? raw.ms : 0,
    needs,
    gaps,
    raw: typeof raw.raw === 'string' ? raw.raw : '',
    ...(typeof raw.improveAttempt === 'number' ? { improveAttempt: raw.improveAttempt } : {}),
    ...(typeof raw.startedAt === 'number' ? { startedAt: raw.startedAt } : {}),
  };
}

async function writeRouteFile(project: number, moduleName: string, routeId: string, file: RouteFile): Promise<void> {
  await writeText(routeInfo(project, moduleName, routeId), `${JSON.stringify(file, null, 2)}\n`);
}

async function deleteRouteFile(project: number, moduleName: string, routeId: string): Promise<void> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(routeInfo(project, moduleName, routeId))];
  if (!stored || stored.status === 'deleted') return;
  await mls.stor.localStor.setContent(stored, { contentType: 'string', content: null });
}

async function readReport(project: number, moduleName: string): Promise<EndpointReport | null> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(reportInfo(project, moduleName))] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') return null;
  const text = await readText(stored);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if ((parsed as { stage?: unknown }).stage !== 'endpoints') return null;
  const report = parsed as EndpointReport;
  for (const unit of report.units ?? []) delete (unit as { answer?: unknown }).answer;
  return report;
}

async function writeReport(project: number, moduleName: string, report: EndpointReport): Promise<void> {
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

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  systemPrompt: string,
  humanPromptText: string,
  routeId: string,
): mls.msg.AgentIntentPromptReady {
  requireDefsSystemPrompt(step.agentName || 'agentDefsL1', systemPrompt);
  return {
    type: 'prompt_ready',
    args: routeId,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt,
    humanPrompt: humanPromptText,
    tools: [{ type: 'function', function: { name: WRITE_ENDPOINT_NEEDS, description: 'Submit the endpoint needs of one route.', parameters: WRITE_ENDPOINT_NEEDS_PARAMETERS } }],
    toolChoice: { type: 'function', function: { name: WRITE_ENDPOINT_NEEDS } },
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

/**
 * `/stage <module> 3 improve`: no model. Writes again, as verified module gaps, the L4 gaps this stage reported earlier as not measured, so each one gets its suggestion.
 * Only a report of this producer whose name the L4 still does not hold, and that has no suggestion yet. Title and motivation stay as the model wrote them.
 */
export async function republishEndpointGaps(project: number, moduleName: string): Promise<string> {
  const read = await readL4Revision(project, moduleName);
  if (!read.revision) throw new Error(`Improve was not written: ${read.reason}`);
  const loaded = await loadModule(project, moduleName);
  const artifact = await improveReader(project, moduleName);
  const have = new Set(artifact.suggestions.map(suggestion => suggestion.id));
  const seenAt = new Date().toISOString();
  const contributions: ImproveContribution[] = [];
  const skipped: string[] = [];
  for (const report of artifact.reports) {
    const source = report.source.find(item => item.producer === 'agentDefsL1' && item.layer === 'L1');
    if (!source || !report.cause.startsWith('l4Gap.')) continue;
    if (have.has(improveSuggestionIdForReport(report.id))) continue;
    const name = report.cause.slice('l4Gap.'.length);
    if (l2AskedNames(loaded.plan.routes).has(name)) {
      skipped.push(`${report.cause} (a name the L2 asks for)`);
      continue;
    }
    if (l1PortBasedOn(loaded.facts, name)) {
      skipped.push(`${report.cause} (a port of the L1)`);
      continue;
    }
    if (citedInL4(loaded.facts, name)) {
      skipped.push(`${report.cause} (the L4 now holds it)`);
      continue;
    }
    contributions.push({
      moduleName,
      seenAt,
      baseRevision: read.revision,
      requirement: report.requirement,
      target: report.target,
      cause: report.cause,
      title: report.title,
      motivation: report.motivation,
      priority: 'should',
      verificationStatus: 'verified',
      classification: 'moduleGap',
      source,
    });
  }
  // No structured report of its own: the runner returns this string as the stage trace. The path is on that string only after a write.
  let writtenOutside = '';
  if (contributions.length > 0) {
    await improveWriter(project, moduleName, contributions);
    writtenOutside = ` ${improveFileOf(moduleName)}`;
    const current = await readReport(project, moduleName);
    if (current) await writeReport(project, moduleName, { ...current, outside: [improveFileOf(moduleName)] });
  }
  const skippedText = skipped.length ? ` Left alone: ${skipped.join(', ')}.` : '';
  return `Improve: ${contributions.length} gap(s) written again as verified: ${contributions.map(row => row.cause).join(', ') || '(none)'}.${skippedText}${writtenOutside}`;
}
