/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.ts" enhancement="_blank"/>

import { dropTsOfMovedDef } from '/_102021_/l2/agentDefsL1/steps/stages/defWriter.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import { readRetiredRules } from '/_102021_/l2/agentDefsL1/steps/stages/newRelease.js';
import { requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { levelFiles, readStageFiles, readText, type StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/stageSupport.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { planOfPages, readInventoryFromStor, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { interfacesNamedBy } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { continueLine, endDirectStep, sha256Hex, stageGap, type StageRecord, type StageRunRequest, type StageRunResult, type StagesDocument } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';
import { USECASE_SCHEMA, WRITE_STAGE_USECASE, WRITE_STAGE_USECASE_PARAMETERS, parseUsecaseAnswer, type UsecaseAnswer } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.js';
import { checkUsecaseBody, normalizeUsecaseBody } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyGate.js';
import { bodyGateFacts, renderBodyPackage, unknownRuleIds, type BodyPackageInput, type BodyRouteContract, type BodySourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyPackage.js';
import { deriveBody, renderNotGeneratedDef, renderUsecaseDef, type UsecaseNeeds } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/bodyDerive.js';
import { nameMainInterface } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/outputTypes.js';
import {
  WRITE_BUSINESS_CASES,
  WRITE_BUSINESS_CASES_PARAMETERS,
  buildBusinessCasesPackage,
  checkBusinessCases,
  parseBusinessCases,
  renderBusinessCasesPackage,
  type BusinessCasesAnswer,
} from '/_102021_/l2/agentDefsL1/steps/stages/usecases/businessCases.js';
import { closeCases, refreshHashes, type CloseCandidate } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/closeCases.js';
import { askUnit } from '/_102021_/l2/helpers/waves/waves.js';
import { readImproveNotes, replaceImproveNotes, type ImproveNote, type ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';

const PLAN_LIST = 'stage4-list';
const PLAN_BODY = 'stage4-body';
const NOT_DEFINED = 'This operation is not defined yet.';
/** This agent in the L1 notebook (`l1/<module>/pipeline/improveNotes.json`). */
const NOTES_PRODUCER = 'agentDefsL1';
const NOTES_LAYER = 1;
/** `where` of a note about a table. It is not of a use case. */
const TABLE_WHERE = 'table:';
/** Subject of the note the code writes for a use case left not generated. */
const NOT_GENERATED_SUBJECT = 'useCaseNotGenerated';
const SAME_MATTER = 'same matter noted by:';

interface CasesJob {
  project: number;
  module: string;
  kind: 'list' | 'body';
  unit: string;
  attempt: number;
  cost: number;
  errors: string[];
  previousAnswer: string;
  queue: string[];
  /** A list call of a New Release: only these routes and the cases they ask enter the accepted list. */
  newRoutes?: string[];
  /** The run goes to the end: the close of the stage plants the next one. */
  direct?: boolean;
}

interface UnitAttempt {
  n: number;
  errors: string[];
  cost: number;
  model: string;
}

export interface UnitRow {
  name: string;
  model: string;
  cost: number;
  calls: number;
  ms: number;
  gate: 'accepted' | 'refused' | 'failed' | 'notGenerated';
  errors: string[];
  attempts: UnitAttempt[];
  packageChars?: number;
}

export interface CasesReport {
  generatedBy: 'agentDefsL1';
  stage: 'cases';
  module: string;
  units: UnitRow[];
  list?: BusinessCasesAnswer;
  notGenerated: Array<{ name: string; reason: string }>;
  cost: number;
  calls: number;
  notes: string[];
  openAt?: { name: string; at: number };
  task: string;
  taskCalls: number;
  /** USD spent by calls of `task`. A new task starts at 0. */
  taskCost: number;
  queue: string[];
  /** Written by `/stage <m> newRelease`. The runner keeps it on every rewrite of this file. */
  newRelease?: unknown;
}

interface FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

interface StorFile {
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

interface Loaded {
  controllers: StageUsecaseSourceFile[];
  usecases: StageUsecaseSourceFile[];
  l4: BodySourceFile[];
  models: BodySourceFile[];
  ports: BodySourceFile[];
  pages: string[];
  /** Actors of each route id, from the L2 contract. */
  routeActors: Map<string, string[]>;
  /** Contract of each route id: input, output and the interfaces they cite. */
  routeContracts: Map<string, BodyRouteContract>;
  inventory: ModuleInventory;
  /** Rules the New Release takes out of the L4. */
  retiredRules: string[];
}

/** Names from `list.create`, in that order, with no repeats. A name outside the list is refused. */
export async function canonicalRedoCases(project: number, moduleName: string, names: readonly string[]): Promise<string[]> {
  const report = await readReport(project, moduleName);
  const listAccepted = Boolean(report?.list) && report?.units.some(row => row.name === 'list' && row.gate === 'accepted') === true;
  if (!report?.list || !listAccepted) {
    throw new Error(`stage 4 has no accepted list: run /stage ${moduleName} 4 reopen`);
  }
  const order = report.list.create.map(item => item.name);
  const known = new Set(order);
  const missing = [...new Set(names.filter(name => !known.has(name)))];
  if (missing.length > 0) throw new Error(`redo names a use case that is not in the list: ${missing.join(', ')}`);
  const wanted = new Set(names);
  return order.filter(name => wanted.has(name));
}

/** Routes of the module with no row in the accepted list: the ones the contracts brought after it. */
export async function routesWithoutCases(project: number, moduleName: string): Promise<string[]> {
  const report = await readReport(project, moduleName);
  if (!report?.list) throw new Error(`runCases: ${moduleName} has no accepted list`);
  const known = new Set(report.list.candidates.map(item => item.route));
  const inventory = await readInventoryFromStor(project, moduleName);
  return inventory.routes.map(item => item.routeId).filter(route => !known.has(route)).sort((a, b) => a.localeCompare(b, 'en'));
}

/** The list call for routes added to a finished list. The defs on disk go as the existing use cases. */
export function newRoutesListStep(project: number, moduleName: string, newRoutes: readonly string[]): mls.msg.AIAgentStep {
  return casesStep({ project, module: moduleName, kind: 'list', unit: 'list', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: ['list'], newRoutes: [...newRoutes] });
}

export interface Retired {
  routes: string[];
  cases: string[];
  pages: string[];
}

/**
 * The routes of the list that left the contracts. Their rows leave; a use case that had a route and has none now leaves
 * with its def, its `.ts` and its notes, and so does a page with no route. No model call.
 */
export async function retireRoutes(project: number, moduleName: string): Promise<Retired> {
  const report = await readReport(project, moduleName);
  if (!report?.list) throw new Error(`runCases: ${moduleName} has no accepted list`);
  const inventory = await readInventoryFromStor(project, moduleName);
  const live = new Set(inventory.routes.map(item => item.routeId));
  const gone = report.list.candidates.filter(item => !live.has(item.route));
  if (!gone.length) return { routes: [], cases: [], pages: [] };
  const kept = report.list.candidates.filter(item => live.has(item.route));
  const served = new Set(kept.flatMap(item => item.usecases));
  const cases = [...new Set(gone.flatMap(item => item.usecases).filter(name => !served.has(name)))].sort((a, b) => a.localeCompare(b, 'en'));
  const livePages = new Set(inventory.routes.map(item => item.pageId));
  const pages = [...new Set(gone.map(item => item.route.split('.')[1] ?? '').filter(page => page !== '' && !livePages.has(page)))].sort((a, b) => a.localeCompare(b, 'en'));
  for (const name of cases) await deleteUnit(project, moduleName, `${folderFor('usecase').folder}/${name}.defs.ts`);
  for (const page of pages) await deleteUnit(project, moduleName, `${folderFor('httpController').folder}/${page}.defs.ts`);
  const left = new Set(cases);
  await dropNotes(project, moduleName, where => left.has(where));
  // Written last: after a fall in the middle the rows are still there and the next run removes the rest.
  await writeReport(project, moduleName, {
    ...blankReport(moduleName, report),
    list: { create: report.list.create.filter(item => !left.has(item.name)), candidates: kept },
    units: report.units.filter(row => !left.has(row.name)),
    notGenerated: report.notGenerated.filter(item => !left.has(item.name)),
    queue: report.queue.filter(name => !left.has(name)),
  });
  return { routes: gone.map(item => item.route).sort((a, b) => a.localeCompare(b, 'en')), cases, pages };
}

/** The def and the `.ts` beside it. */
async function deleteUnit(project: number, moduleName: string, rel: string): Promise<void> {
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  const info = locate(project, moduleName, rel);
  for (const extension of ['.defs.ts', '.ts']) {
    const file = mls.stor.files[mls.stor.getKeyToFile({ ...info, extension })] as StorFile | undefined;
    if (file && file.status !== 'deleted') await deleteFile(file as unknown as mls.stor.IFileInfo);
  }
}

/** Stage 4 runner. The list is the first model step. Files are written by the hooks, after an accepted answer. */
export async function runCasesStage4(request: StageRunRequest): Promise<StageRunResult> {
  const redo = request.redo ?? [];
  if (redo.length > 0) return openRedo(request, redo);
  const report = await readReport(request.project, request.moduleName);
  const accepted = report?.units.find(row => row.name === 'list' && row.gate === 'accepted');
  if (!report?.list || !accepted) {
    await dropCaseNotes(request.project, request.moduleName);
    const queue = ['list'];
    // A list refused once before a fall keeps its try: one more, not two.
    const refusedOnce = request.resume === true ? report?.units.find(row => row.name === 'list' && row.gate === 'refused') : undefined;
    await writeReport(request.project, request.moduleName, { ...blankReport(request.moduleName, refusedOnce ? report : null), queue });
    return {
      files: [],
      units: ['list'],
      finishedUnits: [],
      modelStep: casesStep({
        project: request.project,
        module: request.moduleName,
        kind: 'list',
        unit: 'list',
        ...nextTry(refusedOnce),
        cost: 0,
        queue,
      }),
    };
  }
  const pending = report.queue.filter(name => name !== 'list');
  if (!pending.length) {
    if (!request.resume) throw new Error(`stage 4 of ${request.moduleName} has an accepted list and no pending use case but is not closed. Run /stage ${request.moduleName} 4 redo <u1,u2> to redo only the named use cases, or /stage ${request.moduleName} 4 reopen to redo and pay for all of them.`);
    // A fall after the last body: every answer is on disk and only the code part of the close is left.
    return { files: [], close: () => closeByCode(request.project, request.moduleName) };
  }
  return {
    files: [],
    units: ['list', ...pending],
    finishedUnits: ['list'],
    modelStep: casesStep({
      project: request.project,
      module: request.moduleName,
      kind: 'body',
      unit: pending[0] ?? '',
      ...nextTry(report.units.find(row => row.name === pending[0])),
      cost: 0,
      queue: pending,
    }),
  };
}

/**
 * The request of a unit taken up again. One refused before the fall carries its errors; the refused answer is not on disk.
 * A unit never asked, or opened by `redo`, has no error and gets the first request.
 */
function nextTry(row: UnitRow | undefined): Pick<CasesJob, 'attempt' | 'errors' | 'previousAnswer'> {
  if (row?.gate !== 'refused' || !row.errors.length) return { attempt: 1, errors: [], previousAnswer: '' };
  return { attempt: row.attempts.length + 1, errors: [...row.errors], previousAnswer: '' };
}

/** True when the accepted list has no use case left to ask. */
export async function casesAwaitClose(project: number, moduleName: string): Promise<boolean> {
  const report = await readReport(project, moduleName);
  return Boolean(report?.list) && report?.units.some(row => row.name === 'list' && row.gate === 'accepted') === true && !report.queue.some(name => name !== 'list');
}

async function closeByCode(project: number, moduleName: string): Promise<string> {
  const closed = await closeAndTell(project, moduleName);
  if (closed.errors.length) throw new Error(`Stage 4 of ${moduleName} was not closed:\n${closed.errors.join('\n')}\nRun /stage ${moduleName} 4 reopen.`);
  return closed.trace;
}

/** Redo keeps the accepted list and rewrites only the named bodies. The previous cost of each row stays. */
async function openRedo(request: StageRunRequest, redo: readonly string[]): Promise<StageRunResult> {
  const names = await canonicalRedoCases(request.project, request.moduleName, redo);
  const report = await readReport(request.project, request.moduleName);
  if (!report?.list) throw new Error(`stage 4 has no accepted list: run /stage ${request.moduleName} 4 reopen`);
  const wanted = new Set(names);
  // All at once, before any body: a case that ends not generated keeps no old note, and one redone case does not read the old decision of another.
  await dropNotes(request.project, request.moduleName, where => wanted.has(where));
  const units = report.units.map(row => wanted.has(row.name)
    ? { ...row, calls: 0, attempts: [], gate: 'refused' as const, errors: [] }
    : row);
  for (const name of names) {
    if (units.some(row => row.name === name)) continue;
    units.push({ name, model: '', cost: 0, calls: 0, ms: 0, gate: 'refused', errors: [], attempts: [] });
  }
  await writeReport(request.project, request.moduleName, {
    ...blankReport(request.moduleName, report),
    units,
    notGenerated: report.notGenerated.filter(item => !wanted.has(item.name)),
    queue: [...names],
  });
  const all = report.list.create.map(item => item.name);
  return {
    files: [],
    units: ['list', ...all],
    finishedUnits: ['list', ...all.filter(name => !wanted.has(name))],
    modelStep: casesStep({
      project: request.project,
      module: request.moduleName,
      kind: 'body',
      unit: names[0] ?? '',
      attempt: 1,
      cost: 0,
      errors: [],
      previousAnswer: '',
      queue: [...names],
    }),
  };
}

/** Counts one call on the stage report, before the model is asked. */
export async function beforeStageCases(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: CasesJob | undefined;
  try {
    job = parseJob(step.prompt || '');
    await countCall(context, job);
    return await preparePrompt(context, parentStep, step, hookSequential, job);
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', thrown(error, job))];
  }
}

function thrown(error: unknown, job: CasesJob | undefined): string {
  const message = error instanceof Error ? error.message : String(error);
  return job?.direct ? `${message}\n${continueLine(job.module)}` : message;
}

/** One repair, then a stop for the list. A body refused twice is recorded as not generated and the queue continues. */
export async function afterStageCases(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  let job: CasesJob;
  try {
    job = parseJob(step.prompt || '');
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', error instanceof Error ? error.message : String(error))];
  }
  const model = modelOf(step);
  const spent = attemptCost(step);
  const elapsed = await takeElapsed(job.project, job.module, job.unit);
  try {
    if (job.kind === 'list') return await afterList(context, parentStep, step, hookSequential, job, model, spent, elapsed);
    return await afterBody(context, parentStep, step, hookSequential, job, model, spent, elapsed);
  } catch (error) {
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', thrown(error, job))];
  }
}

async function afterList(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: CasesJob,
  model: string,
  spent: number,
  elapsed: number,
): Promise<mls.msg.AgentIntent[]> {
  const loaded = await load(job.project, job.module);
  const parsed = readList(step);
  const pkg = buildBusinessCasesPackage(loaded.controllers, loaded.usecases, loaded.l4);
  const errors = parsed.answer ? checkBusinessCases(pkg, loaded.pages, parsed.answer) : parsed.errors;
  if (parsed.answer && !errors.length) {
    const answer = parsed.answer;
    // The gate, the list and the queue go in one write: a fall never leaves an accepted list that is not there.
    if (job.newRoutes) {
      const list = (await readReport(job.project, job.module))?.list;
      if (!list) throw new Error(`runCases: ${job.module} has no accepted list`);
      const added = addToList(list, job.newRoutes, answer);
      await remember(job, model, spent, elapsed, 'accepted', errors, [], () => ({ list: added.list }));
      return [updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted the list for the new route(s). New use case(s): ${added.names.join(', ') || 'none'}.`)];
    }
    const queue = answer.create.map(item => item.name);
    await remember(job, model, spent, elapsed, 'accepted', errors, [], () => ({ list: answer, queue }));
    if (!queue.length) return closeStage(context, parentStep, step, hookSequential, job, 'Accepted the list.');
    const next = casesStep({ ...job, kind: 'body', unit: queue[0] ?? '', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Accepted the list. Next: ${queue[0]}.`),
    ];
  }
  return repairOrFail(context, parentStep, step, hookSequential, job, model, spent, elapsed, errors);
}

/** Only the rows of the new routes and the new cases they name enter; every other row of the list stays. Returns the list and those cases. */
function addToList(list: BusinessCasesAnswer, newRoutes: readonly string[], answer: BusinessCasesAnswer): { list: BusinessCasesAnswer; names: string[] } {
  const fresh = new Set(newRoutes);
  const rows = answer.candidates.filter(item => fresh.has(item.route));
  const named = new Set(rows.flatMap(item => item.usecases));
  const create = answer.create.filter(item => named.has(item.name));
  return {
    list: { create: [...list.create, ...create], candidates: [...list.candidates, ...rows] },
    names: create.map(item => item.name),
  };
}

async function afterBody(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: CasesJob,
  model: string,
  spent: number,
  elapsed: number,
): Promise<mls.msg.AgentIntent[]> {
  const loaded = await load(job.project, job.module);
  const report = await readReport(job.project, job.module);
  if (!report?.list) throw new Error(`runCases: ${job.module} has no accepted list`);
  const parsed = readBody(step, job.unit);
  const notebook = await readNotebook(job.project, job.module);
  const input = bodyInput(job, loaded, report.list, notebook);
  const errors = parsed.answer ? checkUsecaseBody(bodyGateFacts(input), parsed.answer, job.unit) : parsed.errors;
  if (parsed.answer && !errors.length) {
    await writeBody(job, loaded, report.list, notebook, parsed.answer);
    const refused = await writeCaseNotes(job, parsed.answer.notes);
    // The gate and the queue go in one write: a fall never leaves an accepted case to be asked again.
    await remember(job, model, spent, elapsed, 'accepted', [], refused, saved => ({
      queue: restOf(job),
      notGenerated: saved.notGenerated.filter(item => item.name !== job.unit),
    }));
    return advance(context, parentStep, step, hookSequential, job, `Accepted ${job.unit}.${refused.map(line => ` ${line}.`).join('')}`);
  }
  const previous = report.units.find(item => item.name === job.unit);
  const calls = previous?.calls ?? job.attempt;
  const attempts = (previous?.attempts.length ?? 0) + 1;
  const verdict = askUnit({ calls, attempts });
  if (verdict.ask) {
    await remember(job, model, spent, elapsed, 'refused', errors);
    const next = casesStep({ ...job, attempt: job.attempt + 1, cost: job.cost + spent, errors, previousAnswer: rawAnswerText(step) });
    return [
      addStep(context, parentStep.stepId, next),
      updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
    ];
  }
  const reason = errors.join(' | ');
  const created = report.list.create.find(item => item.name === job.unit);
  const rendered = renderNotGeneratedDef(job.project, job.module, job.unit, created?.description ?? '', routeNeeds(report.list, loaded, job.unit), NOT_DEFINED);
  await dropTsOfMovedDef(job.project, job.module, modulePath(job.module, rendered.path), rendered.content);
  await writeText(locate(job.project, job.module, modulePath(job.module, rendered.path)), rendered.content);
  await remember(job, model, spent, elapsed, 'notGenerated', errors, [], saved => ({
    queue: restOf(job),
    notGenerated: [...saved.notGenerated.filter(item => item.name !== job.unit), { name: job.unit, reason }],
  }));
  return advance(context, parentStep, step, hookSequential, job, `Not generated: ${job.unit} (${reason}).`);
}

async function advance(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: CasesJob,
  trace: string,
): Promise<mls.msg.AgentIntent[]> {
  const rest = restOf(job);
  if (!rest.length) return closeStage(context, parentStep, step, hookSequential, job, trace);
  const next = casesStep({ ...job, kind: 'body', unit: rest[0] ?? '', attempt: 1, cost: 0, errors: [], previousAnswer: '', queue: rest });
  return [
    addStep(context, parentStep.stepId, next),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `${trace} Next: ${rest[0]}.`),
  ];
}

function restOf(job: CasesJob): string[] {
  return job.queue.filter(name => name !== job.unit);
}

async function closeStage(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: CasesJob,
  trace: string,
): Promise<mls.msg.AgentIntent[]> {
  const closed = await closeAndTell(job.project, job.module);
  if (closed.errors.length) {
    // Continuing would close by code again and stop at the same place: the way out is the reopen.
    const next = job.direct ? `\nRun @@agentDefsL1 ${job.module} /stage 4 reopen.` : '';
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', `failed:\n${closed.errors.join('\n')}${next}`)];
  }
  if (job.direct) return endDirectStep(context, parentStep, step, hookSequential, job.project, job.module, 4, `${trace} ${closed.trace}`);
  return [updateStatus(context, parentStep, step, hookSequential, 'completed', `${trace} ${closed.trace}`)];
}

/** Closes stage 4 by code and says how: what was not generated, what left and which matters repeat. */
async function closeAndTell(project: number, moduleName: string): Promise<{ errors: string[]; trace: string }> {
  const report = await readReport(project, moduleName);
  if (!report?.list) throw new Error(`runCases: ${moduleName} has no accepted list`);
  const sameMatter = sameMatterLines(await readNotebook(project, moduleName));
  const gone: string[] = [];
  const errors = await closeListedCases(project, moduleName, gone);
  if (errors.length) return { errors, trace: '' };
  const notes = [...report.notes.filter(line => !line.startsWith(SAME_MATTER)), ...sameMatter];
  await writeReport(project, moduleName, { ...blankReport(moduleName, report), notes });
  const pending = report.notGenerated ?? [];
  const tail = (pending.length
    ? ` Not generated: ${pending.map(item => `${item.name} (${item.reason})`).join('; ')}`
    : '') + (gone.length ? ` Removed: ${gone.join(', ')}.` : '');
  return { errors: [], trace: `Stage 4 of ${moduleName} is closed.${tail}${sameMatter.map(line => ` ${line}.`).join('')}` };
}

/**
 * The code part of closing stage 4, with no model call: each page def gets the use cases of its routes, and
 * `stages.json` records stage 4 complete. Returns what keeps it from closing; then nothing is written.
 * A page def that changed loses its `.ts`, and `removed` receives it.
 */
export async function closeListedCases(project: number, moduleName: string, removed: string[] = []): Promise<string[]> {
  const loaded = await load(project, moduleName);
  const report = await readReport(project, moduleName);
  if (!report?.list) throw new Error(`runCases: ${moduleName} has no accepted list`);
  const usecaseFiles = loaded.usecases.map(file => modulePath(moduleName, file.path)).filter(path => path.includes('/usecases/'));
  const closed = closeCases(loaded.controllers, report.list.candidates as CloseCandidate[], usecaseFiles);
  if (closed.errors.length) return closed.errors;
  // Before `stages.json` marks the stage complete: a fall in between closes it again and the note is there.
  await writeNotGeneratedNotes(project, moduleName, report.notGenerated ?? []);
  for (const file of closed.files) {
    const dropped = await dropTsOfMovedDef(project, moduleName, file.path, file.content);
    if (dropped) removed.push(dropped);
    await writeText(locate(project, moduleName, file.path), file.content);
  }
  const doc = await readStages(project, moduleName);
  const stage3 = doc.stages.find(item => item.n === 3);
  if (!stage3) throw new Error(`stage 3 is not recorded for ${moduleName}.`);
  const refreshed = await refreshHashes(stage3, closed.files);
  const index = doc.stages.findIndex(item => item.n === 3);
  doc.stages[index] = refreshed;
  const written = await writtenUsecaseFiles(project, moduleName, report.list.create.map(item => item.name));
  const stage4: StageRecord = {
    n: 4,
    files: written,
    finishedAt: new Date().toISOString(),
    unitsDone: ['list', ...report.list.create.map(item => item.name)],
    complete: true,
  };
  const at = doc.stages.findIndex(item => item.n === 4);
  if (at < 0) doc.stages.push(stage4);
  else doc.stages[at] = stage4;
  await writeStages(project, moduleName, doc);
  return [];
}

async function repairOrFail(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: CasesJob,
  model: string,
  spent: number,
  elapsed: number,
  errors: string[],
): Promise<mls.msg.AgentIntent[]> {
  const report = await readReport(job.project, job.module);
  const previous = report?.units.find(item => item.name === job.unit);
  const calls = previous?.calls ?? job.attempt;
  const attempts = (previous?.attempts.length ?? 0) + 1;
  const verdict = askUnit({ calls, attempts });
  await remember(job, model, spent, elapsed, verdict.ask ? 'refused' : 'failed', errors);
  if (!verdict.ask) {
    const gap = job.direct ? await stageGap(job.project, job.module, 4) : undefined;
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', gap ?? `failed:\n${errors.join('\n')}`)];
  }
  const next = casesStep({ ...job, attempt: job.attempt + 1, cost: job.cost + spent, errors, previousAnswer: rawAnswerText(step) });
  return [
    addStep(context, parentStep.stepId, next),
    updateStatus(context, parentStep, step, hookSequential, 'completed', `Repair ${job.attempt}: ${errors.join(' | ')}`),
  ];
}

async function writeBody(job: CasesJob, loaded: Loaded, list: BusinessCasesAnswer, notebook: readonly ImproveNote[], answer: UsecaseAnswer): Promise<void> {
  const created = list.create.find(item => item.name === job.unit);
  const index = loaded.ports.find(file => file.path.endsWith('/Ports.defs.ts'));
  if (!index) throw new Error(`runCases: ${job.module} has no Ports.defs.ts`);
  const facts = bodyGateFacts(bodyInput(job, loaded, list, notebook));
  const normalized = normalizeUsecaseBody(facts, answer);
  const derived = deriveBody(job.project, job.module, normalized, loaded.ports, index, { l4: loaded.l4, plan: loaded.inventory.plan });
  const rendered = renderUsecaseDef(job.project, job.module, job.unit, created?.description ?? '', routeNeeds(list, loaded, job.unit), normalized, derived, facts.entityIds);
  await dropTsOfMovedDef(job.project, job.module, modulePath(job.module, rendered.path), rendered.content);
  await writeText(locate(job.project, job.module, modulePath(job.module, rendered.path)), rendered.content);
}

/** The notes on disk now. No file is an empty notebook; a file that cannot be read throws. */
async function readNotebook(project: number, moduleName: string): Promise<ImproveNote[]> {
  return (await readImproveNotes(project, moduleName, NOTES_LAYER))?.notes ?? [];
}

/**
 * Replaces the notes of this use case, also with an empty list, so a redone case loses the old ones.
 * One line per note the notebook refused. Takes the module writer lock: never call it inside one.
 */
async function writeCaseNotes(job: CasesJob, notes: ImproveNoteDraft[]): Promise<string[]> {
  try {
    const result = await replaceImproveNotes(job.project, job.module, NOTES_LAYER, { producer: NOTES_PRODUCER, units: [{ where: job.unit, notes }] });
    return result.refused.map(item => `notebook refused a note of ${item.where}: ${item.note.subject} (${item.reason})`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`the notebook was not written for ${job.unit}: ${message}`, { cause: error });
  }
}

/** Stage 4 from zero decides every use case again: their notes leave. The notes of the tables stay. */
async function dropCaseNotes(project: number, moduleName: string): Promise<void> {
  await dropNotes(project, moduleName, where => !where.startsWith(TABLE_WHERE));
}

/** Removes, in one write, the notes of this agent whose `where` leaves. Nothing to remove writes nothing. */
async function dropNotes(project: number, moduleName: string, leaves: (where: string) => boolean): Promise<void> {
  const wheres = new Set((await readNotebook(project, moduleName))
    .filter(note => note.producer === NOTES_PRODUCER && leaves(note.where))
    .map(note => note.where));
  if (!wheres.size) return;
  await replaceImproveNotes(project, moduleName, NOTES_LAYER, { producer: NOTES_PRODUCER, units: [...wheres].map(where => ({ where, notes: [] })) });
}

/** One line per matter that more than one `where` noted. */
function sameMatterLines(notes: readonly ImproveNote[]): string[] {
  const matters = new Map<string, Set<string>>();
  for (const note of notes.filter(item => !isNotGeneratedNote(item))) matters.set(note.subject, (matters.get(note.subject) ?? new Set<string>()).add(note.where));
  return [...matters]
    .filter(([, wheres]) => wheres.size > 1)
    .sort((a, b) => a[0].localeCompare(b[0], 'en'))
    .map(([subject, wheres]) => `${SAME_MATTER} ${subject} — ${[...wheres].sort((a, b) => a.localeCompare(b, 'en')).join(', ')}`);
}

/** Says only that the generator failed. No body call reads it: it is no decision about the business. */
function isNotGeneratedNote(note: ImproveNote): boolean {
  return note.producer === NOTES_PRODUCER && note.origin === 'code' && note.subject === NOT_GENERATED_SUBJECT;
}

/**
 * One note per use case left not generated, written when stage 4 closes, after the last body. `importance` is `none`: the
 * Improve ignores it, so it never turns into a change of the L4. An accepted redo of the case replaces it, by `where`.
 * A case that has its note keeps it: a record written again from the defs no longer has the reason.
 */
async function writeNotGeneratedNotes(project: number, moduleName: string, notGenerated: CasesReport['notGenerated']): Promise<void> {
  if (!notGenerated.length) return;
  const noted = new Set((await readNotebook(project, moduleName)).filter(isNotGeneratedNote).map(note => note.where));
  const units = notGenerated
    .filter(item => !noted.has(item.name))
    .map(item => ({ where: item.name, origin: 'code' as const, notes: [notGeneratedDraft(item.name, item.reason)] }));
  if (!units.length) return;
  const result = await replaceImproveNotes(project, moduleName, NOTES_LAYER, { producer: NOTES_PRODUCER, units });
  if (result.refused.length) throw new Error(`the notebook refused the note of ${result.refused.map(item => `${item.where} (${item.reason})`).join(', ')}`);
}

function notGeneratedDraft(name: string, reason: string): ImproveNoteDraft {
  return {
    subject: NOT_GENERATED_SUBJECT,
    l4Names: [],
    l4Says: 'Nothing: this is not a matter of the L4.',
    decided: `The generator could not write the use case ${name}: ${reason}. There is nothing to change in the L4.`,
    ifWrong: 'The routes of this use case answer that the operation is not defined.',
    l4ShouldSay: '',
    importance: 'none',
  };
}

function bodyInput(job: CasesJob, loaded: Loaded, list: BusinessCasesAnswer, notebook: readonly ImproveNote[]): BodyPackageInput {
  const created = list.create.find(item => item.name === job.unit);
  const routes = routeNeeds(list, loaded, job.unit).map(item => {
    const contract = loaded.routeContracts.get(item.route);
    return {
      route: item.route,
      actors: loaded.routeActors.get(item.route) ?? [],
      needs: item.needs.join(' '),
      ...(contract ? { contract } : {}),
    };
  });
  const others = [
    ...list.create.filter(item => item.name !== job.unit).map(item => ({ name: item.name, description: item.description })),
    ...loaded.usecases.map(file => usecaseNameOf(file)).filter(item => item.name !== '' && item.name !== job.unit),
  ];
  const onDisk = loaded.usecases.find(file => usecaseNameOf(file).name === job.unit);
  // A def of an older form is not a model to follow.
  const current = onDisk && asRecord(parseDefObject(onDisk.text, onDisk.path)).schemaVersion === USECASE_SCHEMA ? onDisk.text : undefined;
  const served = new Set(routes.map(item => item.route));
  const plan = planOfPages(loaded.inventory, loaded.inventory.routes.filter(item => served.has(item.routeId)).map(item => item.pageId));
  return {
    moduleName: job.module,
    usecase: { name: job.unit, description: created?.description ?? '' },
    routes,
    others,
    l4Files: loaded.l4,
    modelFiles: loaded.models,
    portFiles: loaded.ports,
    notebook: notebook.filter(note => !isNotGeneratedNote(note)),
    ...(current ? { current } : {}),
    ...(loaded.retiredRules.length ? { retiredRules: loaded.retiredRules } : {}),
    ...(plan ? { plan } : {}),
  };
}

function routesFor(list: BusinessCasesAnswer, name: string): string[] {
  return list.candidates.filter(item => item.usecases.includes(name)).map(item => item.route);
}

/** The routes the use case serves, each with the needs its controller lists. */
function routeNeeds(list: BusinessCasesAnswer, loaded: Loaded, name: string): UsecaseNeeds[] {
  return routesFor(list, name).map(route => ({ route, needs: loaded.controllers.flatMap(file => needsOf(file, route)) }));
}

function needsOf(file: StageUsecaseSourceFile, routeId: string): string[] {
  if (!file.path.includes('layer_1_external/http_controllers/')) return [];
  const body = asRecord(parseDefObject(file.text, file.path));
  const routes = Array.isArray(body.routes) ? body.routes : [];
  const found: string[] = [];
  for (const item of routes) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const route = item as { route?: unknown; needs?: unknown };
    if (route.route !== routeId || !Array.isArray(route.needs)) continue;
    found.push(...route.needs.filter((need): need is string => typeof need === 'string'));
  }
  return found;
}

function usecaseNameOf(file: StageUsecaseSourceFile): { name: string; description: string } {
  if (!file.path.includes('/usecases/') || file.path.includes('/usecases/scopes/')) return { name: '', description: '' };
  const body = asRecord(parseDefObject(file.text, file.path));
  if (body.artifactType !== 'l1Usecase') return { name: '', description: '' };
  const name = typeof body.name === 'string' ? body.name : '';
  const description = typeof body.description === 'string' ? body.description : '';
  return { name, description };
}

async function load(project: number, moduleName: string): Promise<Loaded> {
  const stage = await readStageFiles(project, moduleName);
  const controllers = stage.filter(file => file.path.includes('layer_1_external/http_controllers/') && file.path.endsWith('.defs.ts'));
  const usecases = stage.filter(file => file.path.includes('/layer_2_application/usecases/') && file.path.endsWith('.defs.ts'));
  const models = stage.filter(file => file.path.includes('/layer_3_domain/'));
  const ports = stage.filter(file => file.path.includes('/layer_2_application/ports/'));
  const l4 = await readLevel(project, moduleName, 4);
  const inventory = await readInventoryFromStor(project, moduleName);
  const routeActors = new Map(inventory.routes.map(item => [item.routeId, item.route.access.actors]));
  const routeContracts = new Map(inventory.routes.map(item => [item.routeId, {
    input: item.route.input,
    output: item.route.output,
    interfaces: interfacesNamedBy(item.route.input, item.route.output, item.projections),
  }]));
  const retiredRules = await readRetiredRules(project, moduleName);
  return { controllers, usecases, l4, models, ports, pages: pagesOf(controllers), routeActors, routeContracts, inventory, retiredRules };
}

function pagesOf(controllers: readonly StageUsecaseSourceFile[]): string[] {
  const pages: string[] = [];
  for (const file of controllers) {
    const body = asRecord(parseDefObject(file.text, file.path));
    if (typeof body.page === 'string' && body.page !== '') pages.push(body.page);
  }
  return pages;
}

async function readLevel(project: number, moduleName: string, level: number): Promise<BodySourceFile[]> {
  const found: BodySourceFile[] = [];
  for (const file of levelFiles(project, level, moduleName)) {
    const folder = String((file as { folder?: string }).folder ?? '');
    // The L4 of the module is its root, `ontology/` and `journeys/`. The revision copies under `pipeline/`, `pool/` and `tobe/` are not the L4 of now (the inventory reads it the same way).
    if (level === 4 && folder !== moduleName && folder !== `${moduleName}/ontology` && folder !== `${moduleName}/journeys`) continue;
    const rest = folder === moduleName ? '' : folder.slice(moduleName.length + 1);
    const name = `${(file as { shortName?: string }).shortName ?? ''}${(file as { extension?: string }).extension ?? ''}`;
    const rel = rest ? `${rest}/${name}` : name;
    if (!rel.endsWith('.defs.ts')) continue;
    found.push({ path: `l${level}/${moduleName}/${rel}`, text: await readText(file) });
  }
  found.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return found;
}

async function countCall(context: mls.msg.ExecutionContext, job: CasesJob): Promise<void> {
  const report = await readReport(job.project, job.module);
  const taskId = context.task?.PK || '';
  const sameTask = !report?.task || report.task === taskId;
  const taskCalls = sameTask ? report?.taskCalls ?? 0 : 0;
  const taskCost = sameTask ? report?.taskCost ?? 0 : 0;
  await writeReport(job.project, job.module, {
    ...blankReport(job.module, report),
    calls: (report?.calls ?? 0) + 1,
    task: taskId,
    taskCalls: taskCalls + 1,
    taskCost,
    openAt: { name: job.unit, at: Date.now() },
  });
}

async function preparePrompt(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  job: CasesJob,
): Promise<mls.msg.AgentIntent[]> {
  const loaded = await load(job.project, job.module);
  if (job.kind === 'list') {
    const system = await readAgentText('agentDefsL1/steps/stages/usecases', 'promptStageBusinessCases', '.md');
    const pkg = buildBusinessCasesPackage(loaded.controllers, loaded.usecases, loaded.l4);
    return [promptReady(context, parentStep, step, hookSequential, system.trim(), humanPrompt(renderBusinessCasesPackage(pkg), job), WRITE_BUSINESS_CASES, 'Submit the business-case list.', WRITE_BUSINESS_CASES_PARAMETERS)];
  }
  const report = await readReport(job.project, job.module);
  if (!report?.list) throw new Error(`runCases: ${job.module} has no accepted list`);
  const system = await readAgentText('agentDefsL1/steps/stages/usecases', 'promptStageUsecaseBody', '.md');
  const input = bodyInput(job, loaded, report.list, await readNotebook(job.project, job.module));
  await noteUnknownRules(job, unknownRuleIds(input));
  const text = renderBodyPackage(input);
  return [promptReady(context, parentStep, step, hookSequential, system.trim(), humanPrompt(text, job), WRITE_STAGE_USECASE, 'Submit one use case body.', WRITE_STAGE_USECASE_PARAMETERS)];
}

/** A rule the package cannot quote is a note of the stage, once per id. */
async function noteUnknownRules(job: CasesJob, ids: readonly string[]): Promise<void> {
  if (!ids.length) return;
  const report = await readReport(job.project, job.module);
  const notes = mergeNotes(report?.notes ?? [], ids.map(id => `rule in neither the module nor the platform catalog: ${id}`));
  await writeReport(job.project, job.module, { ...blankReport(job.module, report), notes });
}

function humanPrompt(pack: string, job: CasesJob): string {
  if (!job.errors.length) return pack;
  const errors = job.errors.map(error => `- ${error}`).join('\n');
  return `${pack}\n# Previous answer (refused)\n${job.previousAnswer}\n# Repair ${job.attempt - 1}\nThe previous answer was refused. Fix every line.\n${errors}\n`;
}

async function remember(
  job: CasesJob,
  model: string,
  spent: number,
  elapsed: number,
  gate: UnitRow['gate'],
  errors: string[],
  refusedNotes: readonly string[] = [],
  also: (saved: CasesReport) => Partial<CasesReport> = () => ({}),
): Promise<void> {
  const report = await readReport(job.project, job.module);
  const units = report?.units ? [...report.units] : [];
  const attempt = { n: job.attempt, errors: [...errors], cost: spent, model };
  const chars = await packageCharsOf(job);
  const row = units.find(item => item.name === job.unit);
  if (row) {
    row.model = model || row.model;
    row.cost += spent;
    row.calls += 1;
    row.ms = (row.ms ?? 0) + elapsed;
    row.gate = gate;
    row.errors = errors;
    row.attempts = [...(row.attempts ?? []), attempt];
    row.packageChars = chars;
  } else {
    units.push({ name: job.unit, model, cost: spent, calls: 1, ms: elapsed, gate, errors, attempts: [attempt], packageChars: chars });
  }
  const cost = units.reduce((sum, item) => sum + item.cost, 0);
  const taskCost = (report?.taskCost ?? 0) + spent;
  const notes = mergeNotes(report?.notes ?? [], refusedNotes);
  const saved = blankReport(job.module, report);
  await writeReport(job.project, job.module, { ...saved, units, cost, taskCost, notes, openAt: undefined, ...also(saved) });
}

async function packageCharsOf(job: CasesJob): Promise<number> {
  const loaded = await load(job.project, job.module);
  if (job.kind === 'list') {
    return renderBusinessCasesPackage(buildBusinessCasesPackage(loaded.controllers, loaded.usecases, loaded.l4)).length;
  }
  const report = await readReport(job.project, job.module);
  if (!report?.list) return 0;
  return renderBodyPackage(bodyInput(job, loaded, report.list, await readNotebook(job.project, job.module))).length;
}

function mergeNotes(...groups: ReadonlyArray<readonly string[]>): string[] {
  const out: string[] = [];
  for (const group of groups) for (const note of group) if (note && !out.includes(note)) out.push(note);
  return out;
}

function blankReport(moduleName: string, report: CasesReport | null): CasesReport {
  return {
    generatedBy: 'agentDefsL1',
    stage: 'cases',
    module: moduleName,
    units: report?.units ?? [],
    ...(report?.list ? { list: report.list } : {}),
    notGenerated: report?.notGenerated ?? [],
    cost: report?.cost ?? 0,
    calls: report?.calls ?? 0,
    notes: report?.notes ?? [],
    ...(report?.openAt ? { openAt: report.openAt } : {}),
    task: report?.task ?? '',
    taskCalls: report?.taskCalls ?? 0,
    taskCost: report?.taskCost ?? 0,
    queue: report?.queue ?? [],
    ...(report?.newRelease !== undefined ? { newRelease: report.newRelease } : {}),
  };
}

function casesStep(job: CasesJob): mls.msg.AIAgentStep {
  const planId = job.kind === 'list' ? PLAN_LIST : PLAN_BODY;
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

function parseJob(prompt: string): CasesJob {
  const parsed: unknown = JSON.parse(String(prompt || ''));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Cases step prompt must be a JSON object.');
  const raw = parsed as Record<string, unknown>;
  const moduleName = typeof raw.module === 'string' ? raw.module : '';
  const unit = typeof raw.unit === 'string' ? raw.unit : '';
  const kind = raw.kind === 'list' || raw.kind === 'body' ? raw.kind : undefined;
  const project = Number(raw.project);
  const attempt = Number(raw.attempt);
  const cost = Number(raw.cost);
  const errors = Array.isArray(raw.errors) ? raw.errors.filter((item): item is string => typeof item === 'string') : [];
  const previousAnswer = typeof raw.previousAnswer === 'string' ? raw.previousAnswer : '';
  const queue = Array.isArray(raw.queue) ? raw.queue.filter((item): item is string => typeof item === 'string') : [];
  if (!moduleName || !unit || !kind || !Number.isInteger(project) || project <= 0) throw new Error('Cases step prompt needs module, unit, kind and project.');
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error('Cases step prompt needs attempt.');
  const newRoutes = Array.isArray(raw.newRoutes) ? raw.newRoutes.filter((item): item is string => typeof item === 'string') : undefined;
  return { project, module: moduleName, kind, unit, attempt, cost: Number.isFinite(cost) ? cost : 0, errors, previousAnswer, queue, ...(newRoutes ? { newRoutes } : {}), ...(raw.direct === true ? { direct: true } : {}) };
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

function readList(step: mls.msg.AIAgentStep): { answer?: BusinessCasesAnswer; errors: string[] } {
  try {
    return { answer: parseBusinessCases(toolPayload(step, WRITE_BUSINESS_CASES)), errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : String(error)] };
  }
}

/** The answer the gate checks and the def keeps: the main interface already carries the name of the use case, and the session actor, which the code adds, is not in the input. */
function readBody(step: mls.msg.AIAgentStep, usecase: string): { answer?: UsecaseAnswer; errors: string[] } {
  try {
    const answer = parseUsecaseAnswer(toolPayload(step, WRITE_STAGE_USECASE));
    const input = answer.input.filter(field => field.name !== 'actor' || field.type !== 'SessionActor');
    return { answer: { ...answer, input, output: nameMainInterface(answer.output, usecase) }, errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : String(error)] };
  }
}

function rawAnswerText(step: mls.msg.AIAgentStep): string {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  try {
    return JSON.stringify(value ?? null);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function toolPayload(step: mls.msg.AIAgentStep, tool: string): unknown {
  const value = (step.interaction as { payload?: unknown[] } | null)?.payload?.[0];
  if (value === undefined || value === null) throw new Error(`schema: the model returned no ${tool} payload.`);
  const root = typeof value === 'object' ? value as Record<string, unknown> : {};
  const fn = root.function as { name?: unknown; arguments?: unknown } | undefined;
  const flexible = root.result as { toolName?: unknown; arguments?: unknown } | undefined;
  const name = root.type === 'flexible' ? flexible?.toolName : fn?.name;
  if (name && name !== tool) throw new Error(`schema: tool "${String(name)}" is not ${tool}.`);
  const candidate = root.type === 'flexible' ? flexible?.arguments : fn?.arguments ?? root.arguments ?? root;
  if (typeof candidate === 'string') return JSON.parse(candidate) as unknown;
  return candidate;
}

async function writtenUsecaseFiles(project: number, moduleName: string, names: readonly string[]): Promise<Array<{ path: string; sha256: string }>> {
  const files: Array<{ path: string; sha256: string }> = [];
  for (const name of names) {
    const path = `layer_2_application/usecases/${name}.defs.ts`;
    const stored = mls.stor.files[mls.stor.getKeyToFile(locate(project, moduleName, path))] as StorFile | undefined;
    if (!stored || stored.status === 'deleted') throw new Error(`runCases: ${path} was not written`);
    files.push({ path, sha256: await sha256Hex(await readText(stored)) });
  }
  return files.sort((a, b) => a.path.localeCompare(b.path, 'en'));
}

function modulePath(moduleName: string, filePath: string): string {
  const prefix = `l1/${moduleName}/`;
  return filePath.startsWith(prefix) ? filePath.slice(prefix.length) : filePath;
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
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' };
}

async function readReport(project: number, moduleName: string): Promise<CasesReport | null> {
  const stored = mls.stor.files[mls.stor.getKeyToFile(reportInfo(project, moduleName))] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') return null;
  const text = await readText(stored);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if ((parsed as { stage?: unknown }).stage !== 'cases') return null;
  return parsed as CasesReport;
}

async function writeReport(project: number, moduleName: string, report: CasesReport): Promise<void> {
  await writeText(reportInfo(project, moduleName), `${JSON.stringify(report, null, 2)}\n`);
}

async function readAgentText(folder: string, shortName: string, extension: string): Promise<string> {
  const stored = mls.stor.files[mls.stor.getKeyToFile({ project: 102021, level: 2, folder, shortName, extension })] as StorFile | undefined;
  const text = stored ? await readText(stored) : '';
  if (!text) throw new Error(`agentDefsL1 file not found: ${folder}/${shortName}${extension}`);
  return text;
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
  tool: string,
  description: string,
  parameters: unknown,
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
    tools: [{ type: 'function', function: { name: tool, description, parameters } }],
    toolChoice: { type: 'function', function: { name: tool } },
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

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}
