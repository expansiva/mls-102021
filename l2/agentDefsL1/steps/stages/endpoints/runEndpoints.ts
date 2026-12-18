/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.ts" enhancement="_blank"/>

import { requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { readL4Revision } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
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
import { askUnit } from '/_102021_/l2/helpers/waves/waves.js';
import { IMPROVE_PRIORITIES, type ImproveArtifact, type ImproveContribution, type ImprovePriority } from '/_102035_/l2/solution/improve/types.js';
import { readImproveStore, writeImproveContribution } from '/_102035_/l2/solution/improve/store.js';
import { improveSuggestionIdForReport } from '/_102035_/l2/solution/improve/model.js';

/** Hard stop before the next endpoint call. Read by the stage 3 hooks. */
export const ENDPOINT_COST_LIMIT = 2;

/** Model calls of one task. Read by the stage 3 hooks. */
export const ENDPOINT_CALL_LIMIT = 40;

const PLAN_ID = 'stage3-endpoint';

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
  signature: string;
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

/** Stage 3 runner. Writes the endpoint defs, then opens one model step per route that still needs one. */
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
      queue.push(route.routeId);
      continue;
    }
    const signature = await endpointSignature(route, loaded.inventory);
    const kept = rows.get(route.routeId);
    const accepted = kept?.gate === 'accepted' && (writtenNeeds.get(route.routeId)?.length ?? 0) > 0;
    if (accepted && kept.signature === signature) {
      done.push(route.routeId);
      continue;
    }
    if (request.unitsDone.includes(route.routeId) && accepted) {
      // A route the redo keeps stays accepted even when the package signature moved (an L4 change). Its prose stays in the def file.
      done.push(route.routeId);
      continue;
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
  const next = queue[0];
  const job: EndpointJob | undefined = next
    ? { project: request.project, module: request.moduleName, unit: next, attempt: 1, cost: 0, errors: [], previousAnswer: '', queue }
    : undefined;
  return {
    files,
    units: loaded.plan.routes.map(route => route.routeId),
    finishedUnits: done,
    ...(job ? { modelStep: endpointStep(job) } : {}),
  };
}

/** Counts one route call. At the ceiling, the step fails and the model is not called. */
export async function beforeStageEndpoint(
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

/** Gate, one repair, then a stop. An accepted answer rewrites the page def and opens the next route. */
export async function afterStageEndpoint(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: EndpointJob;
  try {
    job = parseJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const model = modelOf(step);
  const spent = attemptCost(step);
  const elapsed = await takeElapsed(job.project, job.module, job.unit);
  try {
    const loaded = await loadModule(job.project, job.module);
    const route = loaded.plan.routes.find(item => item.routeId === job.unit);
    if (!route) throw new Error(`runEndpoints: ${job.module} has no route ${job.unit}`);
    const parsed = readAnswer(step);
    const errors = parsed.answer ? checkEndpointAnswer(route, loaded.facts, parsed.answer) : parsed.errors;
    if (parsed.answer && !errors.length) {
      await acceptRoute(job, loaded, route, parsed.answer);
      const improveNote = await recordGaps(job, route.routeId, parsed.answer);
      await remember(job, model, spent, elapsed, 'accepted', [], improveNote);
      const rest = job.queue.filter(name => name !== route.routeId);
      await setQueue(job.project, job.module, rest);
      if (!rest.length) {
        return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${route.routeId}. Stage 3 of ${job.module} is closed.`)];
      }
      const next = endpointStep({ ...job, unit: rest[0] ?? '', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: rest });
      return [
        addStep(context, parentStep.stepId, next),
        updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted ${route.routeId}. Next: ${rest[0]}.`),
      ];
    }
    const report = await readReport(job.project, job.module);
    const previous = report?.units.find(item => item.name === job.unit);
    const calls = previous?.calls ?? job.attempt;
    const attempts = (previous?.attempts.length ?? 0) + 1;
    const verdict = askUnit({ calls, attempts });
    const gate = verdict.ask ? 'refused' : 'failed';
    await remember(job, model, spent, elapsed, gate, errors);
    if (!verdict.ask) {
      return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${errors.join('\n')}`)];
    }
    const next = endpointStep({ ...job, attempt: job.attempt + 1, cost: job.cost + spent, errors, previousAnswer: rawAnswerText(step) });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
    ];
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
async function recordGaps(job: EndpointJob, routeId: string, answer: EndpointAnswer): Promise<string | undefined> {
  if (answer.gaps.length === 0) return undefined;
  const reason = await recordModuleGaps({
    project: job.project,
    module: job.module,
    gaps: answer.gaps.flatMap(gap => gap.basedOn.map(name => ({
      name: `l4Gap.${name}`,
      text: gap.what,
      evidenceRefs: [routeId],
    }))),
  });
  if (!reason) return undefined;
  return `Improve was not written for ${routeId}: ${reason}`;
}

async function acceptRoute(
  job: EndpointJob,
  loaded: Loaded,
  route: EndpointRoutePlan,
  answer: EndpointAnswer,
): Promise<void> {
  const report = await readReport(job.project, job.module);
  const keep = new Set(loaded.plan.routes.filter(item => {
    if (item.routeId === route.routeId) return false;
    return report?.units.find(row => row.name === item.routeId)?.gate === 'accepted';
  }).map(item => item.routeId));
  const answers = await answersFor(job.project, job.module, loaded.plan, keep);
  answers.set(route.routeId, answer);
  const files = writeEndpointFiles(job.module, loaded.plan, loaded.inventory.grants, loaded.stage1, loaded.stage2, answers);
  for (const file of files) await writeText(locate(job.project, job.module, file.path), file.content);
  await recordFiles(job.project, job.module, files, route.routeId, loaded.plan.routes.map(item => item.routeId));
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
  await writeReport(job.project, job.module, {
    ...blankReport(job.module, report),
    calls: (report?.calls ?? 0) + 1,
    task: taskId,
    taskCalls: taskCalls + 1,
    taskCost,
    openAt: { name: job.unit, at: Date.now() },
  });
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
  return [promptReady(context, parentStep, step, hookSequential, system.trim(), humanPrompt(route, loaded, job))];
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

async function remember(
  job: EndpointJob,
  model: string,
  spent: number,
  elapsed: number,
  gate: UnitRow['gate'],
  errors: string[],
  note?: string,
): Promise<void> {
  const report = await readReport(job.project, job.module);
  const units = report?.units ? [...report.units] : [];
  const attempt = { n: job.attempt, errors: [...errors], cost: spent, model };
  const signature = await signatureOf(job);
  const row = units.find(item => item.name === job.unit);
  if (row) {
    row.model = model || row.model;
    row.cost += spent;
    row.calls += 1;
    row.ms = (row.ms ?? 0) + elapsed;
    row.gate = gate;
    row.errors = errors;
    row.attempts = [...(row.attempts ?? []), attempt];
    row.signature = signature || row.signature;
    row.packageChars = await packageCharsOf(job);
  } else {
    units.push({ name: job.unit, model, cost: spent, calls: 1, ms: elapsed, gate, errors, attempts: [attempt], signature, packageChars: await packageCharsOf(job) });
  }
  const cost = units.reduce((sum, item) => sum + item.cost, 0);
  const taskCost = (report?.taskCost ?? 0) + spent;
  const notes = mergeNotes(report?.notes ?? [], note ? [note] : []);
  await writeReport(job.project, job.module, { ...blankReport(job.module, report), units, cost, taskCost, notes, openAt: undefined });
}

async function signatureOf(job: EndpointJob): Promise<string> {
  const loaded = await loadModule(job.project, job.module);
  const route = loaded.plan.routes.find(item => item.routeId === job.unit);
  if (!route) return '';
  return endpointSignature(route, loaded.inventory);
}

async function packageCharsOf(job: EndpointJob): Promise<number> {
  const loaded = await loadModule(job.project, job.module);
  const route = loaded.plan.routes.find(item => item.routeId === job.unit);
  if (!route) return 0;
  return JSON.stringify(packageOf(route, loaded), null, 2).length;
}

async function setQueue(project: number, moduleName: string, queue: string[]): Promise<void> {
  const report = await readReport(project, moduleName);
  await writeReport(project, moduleName, { ...blankReport(moduleName, report), queue });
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
  };
}

function endpointStep(job: EndpointJob): mls.msg.AIAgentStep {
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

function parseJob(prompt: string): EndpointJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Endpoint step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.module === 'string' ? raw.module : '';
  const unit = typeof raw.unit === 'string' ? raw.unit : '';
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  const queue = Array.isArray(raw.queue) ? raw.queue.filter((item): item is string => typeof item === 'string') : [];
  if (!moduleName || !unit || !Number.isInteger(project) || project <= 0) throw new Error('Endpoint step prompt needs module, unit and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('Endpoint step prompt needs attempt.');
  return { project, module: moduleName, unit, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer, queue };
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

async function recordFiles(project: number, moduleName: string, files: readonly StageWrittenFile[], name: string, all: readonly string[]): Promise<void> {
  const doc = await readStages(project, moduleName);
  const stage = doc.stages.find(item => item.n === 3);
  if (!stage) throw new Error(`stage 3 is not recorded for ${moduleName}.`);
  const byPath = new Map(stage.files.map(file => [file.path, file]));
  for (const file of files) byPath.set(file.path, { path: file.path, sha256: await sha256Hex(file.content) });
  stage.files = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const done = new Set(stage.unitsDone ?? []);
  done.add(name);
  stage.unitsDone = [...done].sort((a, b) => a.localeCompare(b, 'en'));
  stage.complete = all.every(item => done.has(item));
  stage.finishedAt = new Date().toISOString();
  await writeStages(project, moduleName, doc);
}

async function takeElapsed(project: number, moduleName: string, unitName: string): Promise<number> {
  const report = await readReport(project, moduleName);
  if (!report?.openAt || report.openAt.name !== unitName) return 0;
  return Math.max(0, Date.now() - report.openAt.at);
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
  if (contributions.length > 0) await improveWriter(project, moduleName, contributions);
  const skippedText = skipped.length ? ` Left alone: ${skipped.join(', ')}.` : '';
  return `Improve: ${contributions.length} gap(s) written again as verified: ${contributions.map(row => row.cause).join(', ') || '(none)'}.${skippedText}`;
}
