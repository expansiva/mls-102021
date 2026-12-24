/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/runStage.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { dropTsOfMovedDef, rememberRemovedDef } from '/_102021_/l2/agentDefsL1/steps/stages/defWriter.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

const V1_CONTROLLERS = 'layer_1_external/adapters/http/controllers';
const STAGES_FOLDER = 'pipeline/agentDefsL1';
const STAGES_NAME = 'stages';

export interface StorFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

export interface StageFileRecord {
  path: string;
  sha256: string;
}

export interface StageRecord {
  n: number;
  files: StageFileRecord[];
  finishedAt: string;
  /** Unit ids finished so far. Read by the next `/stage` of this same stage. */
  unitsDone?: string[];
  /** False while units remain. Read by `/stage` before it accepts the next stage. */
  complete?: boolean;
  /** Set by `reopen keep` on a later stage: its files stay, but it is pending and no longer counts as the last stage. Running it again rebuilds it. */
  stale?: boolean;
  /** Notes from this run. Absent when the stage reported none. */
  notes?: string[];
  /** Files this run wrote outside `l1/<module>`. Absent when none were written. */
  outside?: string[];
}

export interface StagesDocument {
  module: string;
  stages: StageRecord[];
}

export interface StageWrittenFile {
  /** Path under `l1/<module>/`, no leading slash. */
  path: string;
  content: string;
}

export interface StageRunRequest {
  project: number;
  moduleName: string;
  /** Unit ids already stored on this stage. Empty when the stage starts over. */
  unitsDone: readonly string[];
  /** Stage 3 route ids, or stage 4 use-case names, `/stage <m> redo` sends back to the model. Absent on a normal start. */
  redo?: readonly string[];
  /**
   * Stage 3 of a New Release chosen by tasks: the route ids to send to the model. A route with no prose goes too;
   * every other one keeps its prose, even when its signature moved. Absent on any other run.
   */
  ask?: readonly string[];
}

export interface StageRunResult {
  files: StageWrittenFile[];
  /** Set when the stage runs one unit at a time. */
  units?: readonly string[];
  /** Units finished in this call. Defaults to every id in `units`. */
  finishedUnits?: readonly string[];
  /** Model step the stage still needs. Read by `beforeStage`, which plants it after the code part. */
  modelStep?: mls.msg.AIAgentStep;
  /** One line per declared gap. The stage still writes its files. */
  notes?: readonly string[];
  /** Paths written outside `l1/<module>`, such as the Improve file. */
  outside?: readonly string[];
}

export type StageRunner = (request: StageRunRequest) => Promise<StageRunResult>;

/**
 * Stage 1. The domain writer lives in `runDomain`: code only.
 * Stage 2 lives in `runPorts`: code only.
 * Stage 3 lives in `runEndpoints`: code writes the endpoint defs, then one fan-out of the routes that still need a call.
 * Stage 4 lives in `runCases`: one list call, then one body call per new use case.
 * Stage 5 lives in `runPersistence`: code only.
 * Stage 6 lives in `runAssembly`: code only.
 */
export async function runStage1(request: StageRunRequest): Promise<StageRunResult> {
  const { runDomainStage1 } = await import('/_102021_/l2/agentDefsL1/steps/stages/domain/runDomain.js');
  return runDomainStage1(request);
}

/** Stage 2. The port writer lives in `runPorts`: code only. Read by `/stage 2`. */
export async function runStage2(request: StageRunRequest): Promise<StageRunResult> {
  const { runPortsStage2 } = await import('/_102021_/l2/agentDefsL1/steps/stages/ports/runPorts.js');
  return runPortsStage2(request);
}

/** Stage 3. The endpoint writer lives in `runEndpoints`. Read by `/stage 3`. */
export async function runStage3(request: StageRunRequest): Promise<StageRunResult> {
  const { runEndpointsStage3 } = await import('/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js');
  return runEndpointsStage3(request);
}

/** Stage 4. The use-case writer lives in `runCases`. Read by `/stage 4`. */
export async function runStage4(request: StageRunRequest): Promise<StageRunResult> {
  const { runCasesStage4 } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js');
  return runCasesStage4(request);
}

/** Stage 5. The persistence writer lives in `runPersistence`: code only. Read by `/stage 5`. */
export async function runStage5(request: StageRunRequest): Promise<StageRunResult> {
  const { runPersistenceStage5 } = await import('/_102021_/l2/agentDefsL1/steps/stages/persistence/runPersistence.js');
  return runPersistenceStage5(request);
}

/** Stage 6. The assembly writer lives in `runAssembly`: code only. Read by `/stage 6`. */
export async function runStage6(request: StageRunRequest): Promise<StageRunResult> {
  const { runAssemblyStage6 } = await import('/_102021_/l2/agentDefsL1/steps/stages/assembly/runAssembly.js');
  return runAssemblyStage6(request);
}

const runners = new Map<number, StageRunner>([[1, runStage1], [2, runStage2], [3, runStage3], [4, runStage4], [5, runStage5], [6, runStage6]]);

/** Tests replace a stage writer and restore it. Production keeps `runStage1` on stage 1. */
export function bindStageRunner(stage: number, runner: StageRunner | undefined): () => void {
  const previous = runners.get(stage);
  if (runner) runners.set(stage, runner);
  else runners.delete(stage);
  return () => {
    if (previous) runners.set(stage, previous);
    else runners.delete(stage);
  };
}

export function isRebuildCommand(value: string): boolean {
  const tokens = tokenize(value);
  return tokens[0] === '/rebuild' || tokens[1] === '/rebuild';
}

export function isStageCommand(value: string): boolean {
  const tokens = tokenize(value);
  return tokens[0] === '/stage' || tokens[1] === '/stage';
}

export async function startStageCommand(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const text = userPrompt || '';
  const parsed = parseCommand(text);
  if (!parsed.ok) return refusalIntents(agent, context, parsed.message);
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  if (parsed.command === 'rebuild') {
    const v1 = await v1Mark(project, parsed.moduleName);
    if (v1) return refusalIntents(agent, context, `Refused: ${parsed.moduleName} is a v1 module (${v1}). Nothing was deleted.`);
  }
  const step: mls.msg.AIAgentStep = {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: parsed.command,
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ ...parsed, project }),
    rags: [],
    onFailure: 'wait_after_prompt',
    planning: { planId: parsed.command, dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
  return [opened(agent, context, parsed), addStep(context, step)];
}

export async function beforeStage(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const raw: unknown = JSON.parse(step.prompt || '{}');
  const body = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as StagePrompt : {};
  const moduleName = String(body.moduleName ?? '');
  const project = Number(body.project);
  try {
    const outcome = body.command === 'rebuild'
      ? await runRebuild(project, moduleName)
      : body.newRelease === true
        ? await runNewRelease(project, moduleName)
        : await runStage(project, moduleName, Number(body.stage), body.reopen === true, body.redo ?? [], body.keepNext === true);
    const done = updateStatus(context, parentStep, step, hookSequential, 'completed', outcome.trace);
    // The new step goes in before this one completes: once it completes with nothing pending, the host closes the root step and refuses a child (HTTP 409, measured 16/12).
    const planted = plantStageModel(context, outcome.modelStep);
    return planted.length ? [...planted, done] : [done];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [updateStatus(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

interface StagePrompt {
  command?: 'rebuild' | 'stage';
  moduleName?: string;
  project?: number;
  stage?: number;
  reopen?: boolean;
  /** `reopen keep`: only the reopened stage loses its files; the later stages stay recorded and pending. */
  keepNext?: boolean;
  /** `/stage <m> newRelease`: stages 1–3 by code, then stage 4 redo of the bodies the L4 diff touches. */
  newRelease?: boolean;
  /** Units `/stage <m> 3 redo` or `/stage <m> 4 redo` drops from `unitsDone`. Empty when the command is not redo. */
  redo?: string[];
}

export interface StageOutcome {
  trace: string;
  modelStep?: mls.msg.AIAgentStep;
}

async function runRebuild(project: number, moduleName: string): Promise<StageOutcome> {
  const mark = await v1Mark(project, moduleName);
  if (mark) throw new Error(`Refused: ${moduleName} is a v1 module (${mark}). Nothing was deleted.`);
  await deleteModuleTree(project, moduleName);
  await writeStages(project, moduleName, { module: moduleName, stages: [] });
  const outcome = await executeStage(project, moduleName, 1, false);
  return { ...outcome, trace: `Rebuilt ${moduleName}. ${outcome.trace}` };
}

async function runStage(project: number, moduleName: string, stage: number, reopen: boolean, redo: readonly string[] = [], keepNext = false): Promise<StageOutcome> {
  let remounted = '';
  if (await isFinishedAndCleaned(project, moduleName)) {
    if (!reopen && redo.length === 0) return { trace: `nothing to do: the defs of ${moduleName} are finished; /rebuild starts over` };
    remounted = `${await remountRecord(project, moduleName)}\n`;
  }
  const ran = await executeStage(project, moduleName, stage, reopen, redo, keepNext);
  const outcome = { ...ran, trace: `${remounted}${ran.trace}` };
  if (outcome.modelStep || !await isFinished(project, moduleName)) return outcome;
  return { ...outcome, trace: `${outcome.trace}\n${await removeAgentFolder(project, moduleName)}` };
}

/** `removeAgentFolder` took the record of a finished module: the commands that redo a part of it write it again from the defs. */
async function remountRecord(project: number, moduleName: string): Promise<string> {
  const { rebuildStageRecord } = await import('/_102021_/l2/agentDefsL1/steps/stages/rebuildRecord.js');
  return rebuildStageRecord(project, moduleName);
}

/** A finished module has the assembly def and no `stages.json`: `removeAgentFolder` took it. */
async function isFinishedAndCleaned(project: number, moduleName: string): Promise<boolean> {
  const stages = mls.stor.files[mls.stor.getKeyToFile(stagesInfo(project, moduleName))] as StorFile | undefined;
  if (stages && stages.status !== 'deleted') return false;
  return await readRel(project, moduleName, `${folderFor('assembly').folder}/assembly.defs.ts`) !== undefined;
}

/** Stages 1 to 6 recorded, none pending or stale, and no use case left not generated. */
async function isFinished(project: number, moduleName: string): Promise<boolean> {
  const { stages } = await readStages(project, moduleName);
  if (![1, 2, 3, 4, 5, 6].every(n => stages.some(item => item.n === n))) return false;
  if (stages.some(item => item.complete === false || item.stale === true)) return false;
  const text = await readRel(project, moduleName, `${STAGES_FOLDER}/stage4.json`);
  if (text === undefined) return true;
  const report = JSON.parse(text) as { notGenerated?: unknown[] };
  return !report.notGenerated?.length;
}

/**
 * Deletes the files of this agent's pipeline folder, then the empty folders where the host can.
 * `stages.json` goes last, so a fall in the middle can still be resumed. The notebook sits beside this folder and stays.
 */
async function removeAgentFolder(project: number, moduleName: string): Promise<string> {
  const { stages } = await readStages(project, moduleName);
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  const folder = `${moduleName}/${STAGES_FOLDER}`;
  const isStages = (file: StorFile): boolean => file.folder === folder && file.shortName === STAGES_NAME && file.extension === '.json';
  const files = moduleFiles(project, moduleName)
    .filter(file => file.folder === folder || String(file.folder ?? '').startsWith(`${folder}/`))
    .sort((a, b) => Number(isStages(a)) - Number(isStages(b)));
  const removed: string[] = [];
  for (const file of files) {
    removed.push(`${String(file.folder).slice(moduleName.length + 1)}/${file.shortName}${file.extension}`);
    await deleteFile(file as unknown as mls.stor.IFileInfo);
  }
  const summary = stages.map(item => [`Stage ${item.n}: ${item.files.length} file(s).`, ...(item.notes ?? [])].join('\n'));
  return [
    `The defs of ${moduleName} are finished. Removed: ${removed.sort((a, b) => a.localeCompare(b, 'en')).join(', ')}.`,
    await removeEmptyFolders(project, moduleName),
    ...summary,
  ].join('\n');
}

/** The host keeps a folder that still holds a file and returns those files; `pipeline/` stays while the notebook is in it. */
async function removeEmptyFolders(project: number, moduleName: string): Promise<string> {
  const { hostRemoveDir } = await import('/_102035_/l2/solution/fs.js');
  const removeDir = hostRemoveDir();
  if (!removeDir) return 'Folders not removed (this program cannot remove folders).';
  const lines: string[] = [];
  for (const folder of [STAGES_FOLDER, 'pipeline']) {
    const held = await removeDir(project, 1, `${moduleName}/${folder}`);
    if (held.length) {
      lines.push(`Folder ${folder}/ kept, it holds: ${held.join(', ')}.`);
      break;
    }
    lines.push(`Folder ${folder}/ removed.`);
  }
  return lines.join(' ');
}

async function runNewRelease(project: number, moduleName: string): Promise<StageOutcome> {
  // Before `markNewReleaseOpen`, which writes `stage4.json`: the remounted record has to be there first.
  const remounted = await isFinishedAndCleaned(project, moduleName) ? `${await remountRecord(project, moduleName)}\n` : '';
  const { runNewReleaseStages } = await import('/_102021_/l2/agentDefsL1/steps/stages/newRelease.js');
  const outcome = await runNewReleaseStages(project, moduleName, {
    executeStage,
    restoreStaleStage,
  });
  return { ...outcome, trace: `${remounted}${outcome.trace}` };
}

/** Runs one recorded stage. `newRelease` calls this; it does not copy the stage runners. */
export async function executeStage(project: number, moduleName: string, stage: number, reopen: boolean, redo: readonly string[] = [], keepNext = false, ask?: readonly string[]): Promise<StageOutcome> {
  const doc = await readStages(project, moduleName);
  if (doc.module !== moduleName) throw new Error(`stages.json module is ${doc.module}, expected ${moduleName}.`);
  const recorded = doc.stages.filter(item => Number.isInteger(item.n));
  const previous = recorded.filter(item => item.n < stage);
  const expected = stage - 1;
  if (stage > 1) {
    const prior = previous.find(item => item.n === expected);
    if (!prior || prior.complete === false) throw new Error(`stage ${expected} is not recorded.`);
  }
  const drifted = await changedFile(project, moduleName, previous);
  if (drifted) throw new Error(`stage ${drifted.stage} file changed: ${drifted.path}`);
  const usecaseFolder = folderFor('usecase').folder;
  const oldUsecaseStage = recorded.some(item => item.n === 3 && item.files.some(file => file.path === usecaseFolder || file.path.startsWith(`${usecaseFolder}/`)));
  if (stage >= 3 && oldUsecaseStage && !(stage === 3 && reopen)) {
    throw new Error('stage 3 in this module holds use cases (the old order). Run /stage <module> 3 reopen first.');
  }
  let mine = recorded.find(item => item.n === stage && item.stale !== true);
  const staleMine = recorded.find(item => item.n === stage && item.stale === true);
  const last = recorded.filter(item => item.stale !== true).reduce((max, item) => Math.max(max, item.n), 0);
  if (mine && stage !== last && !reopen && redo.length === 0) {
    throw new Error(`stage ${stage} is already recorded and is not the last stage. Pass reopen to run it again.`);
  }
  const runner = runners.get(stage);
  if (!runner) throw new Error(`stage ${stage} is not implemented yet`);
  const removed: string[] = [];
  let pendingLater: number[] = [];
  let resume = Boolean(mine && mine.complete === false && stage === last && !reopen && redo.length === 0);
  let redoNames: string[] = [];
  if (redo.length > 0) {
    if (reopen) throw new Error('redo and reopen are different commands.');
    // A stage the stage before it made stale can still redo named units: the other units stay (the runner keeps them by signature or `unitsDone`).
    if (!mine && staleMine) {
      delete staleMine.stale;
      mine = staleMine;
    }
    if (!mine) throw new Error(`stage ${stage} is not recorded as complete; run it before /stage ${stage} redo.`);
    if (stage === 3) {
      const { canonicalRedoRoutes } = await import('/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js');
      redoNames = await canonicalRedoRoutes(project, moduleName, redo);
    } else if (stage === 4) {
      const { canonicalRedoCases } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js');
      redoNames = await canonicalRedoCases(project, moduleName, redo);
    } else {
      throw new Error(`stage ${stage} redo is not supported.`);
    }
    const drop = new Set(redoNames);
    mine.unitsDone = (mine.unitsDone ?? []).filter(id => !drop.has(id));
    mine.complete = false;
    mine.finishedAt = new Date().toISOString();
    staleLaterStages(recorded, stage);
    resume = true;
  }
  if (!resume && (mine || reopen)) {
    const falling = recorded.filter(item => item.n >= stage);
    // `reopen keep`: only this stage loses its files. A later stage keeps its files and its record, marked pending (not complete).
    for (const item of keepNext ? falling.filter(row => row.n === stage) : falling) {
      for (const file of item.files) {
        // The def is written again by this stage or a later one: its `.ts` is judged against what the def was before this delete (d1_516).
        await rememberRemovedDef(project, moduleName, file.path);
        if (await deleteRel(project, moduleName, file.path)) removed.push(file.path);
      }
    }
    doc.stages = keepNext
      ? recorded.filter(item => item.n !== stage).map(item => item.n > stage ? { ...item, complete: false, stale: true } : item)
      : recorded.filter(item => item.n < stage);
    if (keepNext) pendingLater = doc.stages.filter(item => item.n > stage).map(item => item.n);
    if (stage === 4 && await deleteRel(project, moduleName, 'pipeline/agentDefsL1/stage4.json')) {
      removed.push('pipeline/agentDefsL1/stage4.json');
    }
  }
  const unitsDone = resume && mine?.unitsDone ? [...mine.unitsDone] : [];
  const result = await runner({ project, moduleName, unitsDone, ...(redoNames.length > 0 ? { redo: redoNames } : {}), ...(ask ? { ask } : {}) });
  const written = await writeResultFiles(project, moduleName, result.files, removed);
  // A stale rerun keeps the old files through the runner (it reuses them by signature). Drop only paths the new output left out. A throw above leaves the stale record untouched.
  if (!resume && staleMine && !reopen) {
    const kept = new Set(written.map(file => file.path));
    for (const file of staleMine.files) {
      if (kept.has(file.path)) continue;
      if (await deleteRel(project, moduleName, file.path)) removed.push(file.path);
    }
  }
  const entry = resume && mine ? mergeEntry(mine, written, result) : freshEntry(stage, written, result);
  const rest = doc.stages.filter(item => item.n !== stage);
  rest.push(entry);
  rest.sort((a, b) => a.n - b.n);
  doc.stages = rest;
  await writeStages(project, moduleName, doc);
  const dropped = (removed.length ? ` Removed: ${removed.join(', ')}.` : '') + (pendingLater.length ? ` Later stages kept and pending: ${pendingLater.join(', ')}.` : '');
  const pending = entry.complete === false ? ` Pending units: ${pendingUnits(entry, result).join(', ')}.` : '';
  const notes = result.notes?.length ? `\n${result.notes.join('\n')}` : '';
  return {
    trace: `Stage ${stage} written for ${moduleName}: ${entry.files.length} file(s).${dropped}${pending}${notes}`,
    modelStep: result.modelStep,
  };
}

/** The stages after `stage` keep their files and their record but are marked stale: they run again from what `stage` writes. */
export function staleLaterStages(recorded: StageRecord[], stage: number): void {
  for (const item of recorded) {
    if (item.n <= stage) continue;
    item.complete = false;
    item.stale = true;
  }
}

function freshEntry(stage: number, written: StageFileRecord[], result: StageRunResult): StageRecord {
  const units = normalizeUnits(result);
  const finished = units ? finishedNow(units, [], result) : undefined;
  const entry: StageRecord = {
    n: stage,
    files: written,
    finishedAt: new Date().toISOString(),
  };
  if (units && finished) {
    entry.unitsDone = finished;
    entry.complete = finished.length === units.length;
  }
  rememberStageNotes(entry, result);
  return entry;
}

function mergeEntry(current: StageRecord, written: StageFileRecord[], result: StageRunResult): StageRecord {
  const byPath = new Map(current.files.map(file => [file.path, file]));
  for (const file of written) byPath.set(file.path, file);
  const units = normalizeUnits(result);
  const done = units ? finishedNow(units, current.unitsDone ?? [], result) : undefined;
  const entry: StageRecord = {
    n: current.n,
    files: [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path, 'en')),
    finishedAt: new Date().toISOString(),
  };
  if (units && done) {
    entry.unitsDone = done;
    entry.complete = done.length === units.length;
  }
  rememberStageNotes(entry, result);
  return entry;
}

function rememberStageNotes(entry: StageRecord, result: StageRunResult): void {
  if (result.notes?.length) entry.notes = [...result.notes];
  if (result.outside?.length) entry.outside = [...result.outside];
}

function normalizeUnits(result: StageRunResult): string[] | undefined {
  if (!result.units) return undefined;
  return [...new Set(result.units)].sort((a, b) => a.localeCompare(b, 'en'));
}

function finishedNow(units: readonly string[], already: readonly string[], result: StageRunResult): string[] {
  const claimed = result.finishedUnits ? result.finishedUnits : units;
  const known = new Set(units);
  const done = new Set(already);
  for (const id of claimed) {
    if (!known.has(id)) throw new Error(`stage runner finished an unknown unit: ${id}`);
    done.add(id);
  }
  return [...done].sort((a, b) => a.localeCompare(b, 'en'));
}

function pendingUnits(entry: StageRecord, result: StageRunResult): string[] {
  const units = result.units ? [...result.units] : [];
  const done = new Set(entry.unitsDone ?? []);
  return units.filter(id => !done.has(id));
}

async function changedFile(project: number, moduleName: string, stages: readonly StageRecord[]): Promise<{ stage: number; path: string } | undefined> {
  for (const stage of stages) {
    if (stage.complete === false) continue;
    for (const file of stage.files) {
      const text = await readRel(project, moduleName, file.path);
      if (text === undefined) return { stage: stage.n, path: file.path };
      if (await sha256Hex(text) !== file.sha256) return { stage: stage.n, path: file.path };
    }
  }
  return undefined;
}

/** `dropped` receives the `.ts` files deleted because their def moved (`dropTsOfMovedDef`). */
async function writeResultFiles(project: number, moduleName: string, files: readonly StageWrittenFile[], dropped: string[] = []): Promise<StageFileRecord[]> {
  const records: StageFileRecord[] = [];
  for (const file of files) {
    assertRel(file.path);
    // A file already equal to the output is not rewritten, but it stays recorded: the stage owns every file it returns.
    if (await readRel(project, moduleName, file.path) !== file.content) {
      const gone = await dropTsOfMovedDef(project, moduleName, file.path, file.content);
      if (gone) dropped.push(gone);
      await writeText(locate(project, moduleName, file.path), file.content);
    }
    records.push({ path: file.path, sha256: await sha256Hex(file.content) });
  }
  records.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return records;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function v1Mark(project: number, moduleName: string): Promise<string | undefined> {
  const prefix = `${moduleName}/${V1_CONTROLLERS}`;
  for (const file of moduleFiles(project, moduleName)) {
    const folder = String(file.folder ?? '');
    if (folder === prefix || folder.startsWith(`${prefix}/`)) return V1_CONTROLLERS;
    // `improve.defs.ts` at the root of the module is the notebook of the layer, not a def.
    if (file.extension !== '.defs.ts' || (folder === moduleName && file.shortName === 'improve')) continue;
    const text = await readText(file);
    if (/"artifactType"\s*:\s*"usecase"/u.test(text)) return 'artifactType "usecase"';
  }
  return undefined;
}

async function deleteModuleTree(project: number, moduleName: string): Promise<void> {
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  for (const file of moduleFiles(project, moduleName)) {
    await deleteFile(file as unknown as mls.stor.IFileInfo);
  }
}

async function deleteRel(project: number, moduleName: string, rel: string): Promise<boolean> {
  const { deleteFile } = await import('/_102027_/l2/libStor.js');
  const info = locate(project, moduleName, rel);
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!existing || existing.status === 'deleted') return false;
  await deleteFile(existing as unknown as mls.stor.IFileInfo);
  return true;
}

export function moduleFiles(project: number, moduleName: string): StorFile[] {
  const found: StorFile[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 1) continue;
    const folder = String(file.folder ?? '');
    if (folder !== moduleName && !folder.startsWith(`${moduleName}/`)) continue;
    found.push(file);
  }
  return found;
}

/** Drops `stale` on one stage so `/stage 4 redo` can name bodies. The files stay. */
export async function restoreStaleStage(project: number, moduleName: string, stage: number): Promise<void> {
  const doc = await readStages(project, moduleName);
  let changed = false;
  doc.stages = doc.stages.map(item => {
    if (item.n !== stage || item.stale !== true) return item;
    changed = true;
    const restored: StageRecord = { ...item };
    delete restored.stale;
    return restored;
  });
  if (changed) await writeStages(project, moduleName, doc);
}

async function readStages(project: number, moduleName: string): Promise<StagesDocument> {
  const info = stagesInfo(project, moduleName);
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!existing || existing.status === 'deleted') throw new Error(`stages.json is missing for ${moduleName}. Run /rebuild first.`);
  const text = await readText(existing);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`stages.json is not JSON for ${moduleName}: ${message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`stages.json is not an object for ${moduleName}.`);
  const body = parsed as { module?: unknown; stages?: unknown };
  if (!Array.isArray(body.stages)) throw new Error(`stages.json has no stages array for ${moduleName}.`);
  return { module: String(body.module ?? ''), stages: body.stages as StageRecord[] };
}

async function writeStages(project: number, moduleName: string, doc: StagesDocument): Promise<void> {
  const text = `${JSON.stringify(doc, null, 2)}\n`;
  await writeText(stagesInfo(project, moduleName), text);
}

function stagesInfo(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/${STAGES_FOLDER}`, shortName: STAGES_NAME, extension: '.json' };
}

interface FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

export function locate(project: number, moduleName: string, rel: string): FileInfo {
  assertRel(rel);
  const slash = rel.lastIndexOf('/');
  const dir = slash < 0 ? '' : rel.slice(0, slash);
  const base = slash < 0 ? rel : rel.slice(slash + 1);
  const dot = base.indexOf('.');
  if (dot <= 0) throw new Error(`stage file needs an extension: ${rel}`);
  return {
    project,
    level: 1,
    folder: dir ? `${moduleName}/${dir}` : moduleName,
    shortName: base.slice(0, dot),
    extension: base.slice(dot),
  };
}

function assertRel(rel: string): void {
  if (!rel || rel.startsWith('/') || rel.split('/').some(part => part === '' || part === '.' || part === '..')) {
    throw new Error(`stage file path is not under the module: ${rel}`);
  }
}

async function readRel(project: number, moduleName: string, rel: string): Promise<string | undefined> {
  const info = locate(project, moduleName, rel);
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!existing || existing.status === 'deleted') return undefined;
  return readText(existing);
}

export async function writeText(info: FileInfo, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key] as StorFile | undefined;
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created as StorFile;
  }
  await mls.stor.localStor.setContent(stored as unknown as mls.stor.IFileInfo, { contentType: 'string', content: text });
}

export async function readText(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

type Parsed =
  | { ok: true; command: 'rebuild' | 'stage'; moduleName: string; stage?: number; reopen?: boolean; keepNext?: boolean; newRelease?: boolean; redo?: string[] }
  | { ok: false; message: string };

function parseCommand(value: string): Parsed {
  const tokens = tokenize(value);
  // `/rebuild <module>` and `<module> /rebuild` are the same command; the arguments of `/stage` follow the module either way.
  const commandAt = tokens[0] === '/rebuild' || tokens[0] === '/stage' ? 0 : 1;
  const command = tokens[commandAt];
  const moduleName = tokens[commandAt === 0 ? 1 : 0] ?? '';
  if (!moduleName) return { ok: false, message: 'Module is missing. Pass @@agentDefsL1 <module> /rebuild or /stage <n>.' };
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) return { ok: false, message: `Invalid module name: ${moduleName}` };
  if (command === '/rebuild') {
    if (tokens.length > 2) return { ok: false, message: `Unexpected extra argument: ${tokens.slice(2).join(' ')}.` };
    return { ok: true, command: 'rebuild', moduleName };
  }
  const stageText = tokens[2] ?? '';
  if (stageText === 'newRelease') {
    if (tokens.length > 3) return { ok: false, message: `Unexpected extra argument: ${tokens.slice(3).join(' ')}.` };
    return { ok: true, command: 'stage', moduleName, newRelease: true };
  }
  if (!/^[1-7]$/u.test(stageText)) return { ok: false, message: `Stage must be from 1 to 7. Got: ${stageText || '(missing)'}.` };
  const extra = tokens.slice(3);
  if (extra[0] === 'redo') {
    if (stageText !== '3' && stageText !== '4') return { ok: false, message: 'redo is only for stage 3 or 4.' };
    const names = extra.slice(1).join(',').split(',').map(name => name.trim()).filter(Boolean);
    if (names.length === 0) {
      const list = stageText === '3'
        ? 'redo needs the route list: /stage <module> 3 redo <r1,r2>.'
        : 'redo needs the unit list: /stage <module> 4 redo <u1,u2>.';
      return { ok: false, message: list };
    }
    return { ok: true, command: 'stage', moduleName, stage: Number(stageText), redo: names };
  }
  const keepNext = extra[0] === 'reopen' && extra[1] === 'keep';
  if (extra.length > (keepNext ? 2 : 1) || (extra.length >= 1 && extra[0] !== 'reopen')) {
    return { ok: false, message: `Unexpected extra argument: ${extra.join(' ')}.` };
  }
  return { ok: true, command: 'stage', moduleName, stage: Number(stageText), reopen: extra[0] === 'reopen', ...(keepNext ? { keepNext: true } : {}) };
}

function tokenize(value: string): string[] {
  return String(value || '').replace(/@@agentDefsL1/giu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}

function opened(agent: IAgentMeta, context: mls.msg.ExecutionContext, parsed: { command: 'rebuild' | 'stage'; moduleName: string; stage?: number; reopen?: boolean; keepNext?: boolean; newRelease?: boolean; redo?: string[] }): mls.msg.AgentIntentAddMessageAI {
  const redo = parsed.redo && parsed.redo.length > 0 ? ` redo ${parsed.redo.join(',')}` : '';
  const label = parsed.newRelease
    ? 'newRelease'
    : parsed.command === 'rebuild' ? '/rebuild' : `/stage ${parsed.stage}${parsed.reopen ? ' reopen' : ''}${parsed.keepNext ? ' keep' : ''}${redo}`;
  return {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentDefsL1 deterministic bootstrap. The root LLM is skipped.' },
        { type: 'human', content: `${parsed.moduleName} ${label}` },
      ],
      taskTitle: `defs ${parsed.moduleName} ${label}`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: {
        taskName: 'agentDefsL1',
        flowName: 'agentDefsL1',
        moduleName: parsed.moduleName,
        command: parsed.command,
      },
    },
  };
}

function addStep(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: '',
    threadId: context.message.threadId,
    taskId: '',
    parentStepId: 1,
    step,
  };
}

/**
 * Plants the model step. A stage 3 fan-out carries `executionMode` and its join in `nextSteps`;
 * both have to be intents or the host runs one route and never joins.
 */
function plantStageModel(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep | undefined): mls.msg.AgentIntent[] {
  if (!step) return [];
  const extra = step as mls.msg.AIAgentStep & { executionMode?: mls.msg.ExecutionMode };
  const joins = (step.nextSteps ?? []).filter((item): item is mls.msg.AIAgentStep =>
    item.type === 'agent' && !!item.planning?.planId?.startsWith('stage3-join'));
  const fanStep = { ...step, nextSteps: [] } as mls.msg.AIAgentStep & { executionMode?: mls.msg.ExecutionMode };
  const fan = addHookStep(context, fanStep);
  if (extra.executionMode) fan.executionMode = extra.executionMode;
  return [fan, ...joins.map(item => addHookStep(context, item))];
}

/** A step added from inside a hook carries the ids of its message and task; only the opening of a command uses blank ids. */
function addHookStep(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    parentStepId: 1,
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
