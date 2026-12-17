/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/runStage.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';

const V1_CONTROLLERS = 'layer_1_external/adapters/http/controllers';
const STAGES_FOLDER = 'pipeline/agentDefsL1';
const STAGES_NAME = 'stages';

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
  /** Stage 3 route ids `/stage <m> 3 redo` sends back to the model. Absent on a normal start. */
  redo?: readonly string[];
}

export interface StageRunResult {
  files: StageWrittenFile[];
  /** Set when the stage runs one unit at a time. */
  units?: readonly string[];
  /** Units finished in this call. Defaults to every id in `units`. */
  finishedUnits?: readonly string[];
  /** Model step the stage still needs. Read by `beforeStage`, which plants it after the code part. */
  modelStep?: mls.msg.AIAgentStep;
}

export type StageRunner = (request: StageRunRequest) => Promise<StageRunResult>;

/**
 * Stage 1. The domain writer lives in `runDomain`: code only.
 * Stage 2 lives in `runPorts`: code only.
 * Stage 3 lives in `runEndpoints`: code writes the endpoint defs, then one model step per route.
 * Stage 4 lives in `runUsecases`: code opens one model step per unit.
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

/** Stage 4. The use-case writer lives in `runUsecases`. Read by `/stage 4`. */
export async function runStage4(request: StageRunRequest): Promise<StageRunResult> {
  const { runUsecasesStage3 } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.js');
  return runUsecasesStage3(request);
}

const runners = new Map<number, StageRunner>([[1, runStage1], [2, runStage2], [3, runStage3], [4, runStage4]]);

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
  if (text.includes('agendaClinica')) {
    return refusalIntents(agent, context, 'Refused: agendaClinica is outside /rebuild and /stage. Nothing was deleted.');
  }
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
      : await runStage(project, moduleName, Number(body.stage), body.reopen === true, body.redo ?? [], body.keepNext === true, body.improve === true);
    const done = updateStatus(context, parentStep, step, hookSequential, 'completed', outcome.trace);
    // The new step goes in before this one completes: once it completes with nothing pending, the host closes the root step and refuses a child (HTTP 409, measured 16/12).
    return outcome.modelStep ? [addHookStep(context, outcome.modelStep), done] : [done];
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
  /** `/stage <m> 3 improve`: no model; writes the gaps of stage 3 to Improve again. */
  improve?: boolean;
  /** Units `/stage <m> 3 redo` or `/stage <m> 4 redo` drops from `unitsDone`. A stage 4 name may be a body or an entity. Empty when the command is not redo. */
  redo?: string[];
}

interface StageOutcome {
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

async function runStage(project: number, moduleName: string, stage: number, reopen: boolean, redo: readonly string[] = [], keepNext = false, improve = false): Promise<StageOutcome> {
  return executeStage(project, moduleName, stage, reopen, redo, keepNext, improve);
}

async function executeStage(project: number, moduleName: string, stage: number, reopen: boolean, redo: readonly string[] = [], keepNext = false, improve = false): Promise<StageOutcome> {
  const doc = await readStages(project, moduleName);
  if (doc.module !== moduleName) throw new Error(`stages.json module is ${doc.module}, expected ${moduleName}.`);
  if (improve) {
    const done = doc.stages.find(item => item.n === stage && item.stale !== true && item.complete !== false);
    if (!done) throw new Error(`stage ${stage} is not recorded as complete; run it before /stage ${stage} improve.`);
    const { republishEndpointGaps } = await import('/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js');
    return { trace: await republishEndpointGaps(project, moduleName) };
  }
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
  const mine = recorded.find(item => item.n === stage && item.stale !== true);
  const staleMine = recorded.find(item => item.n === stage && item.stale === true);
  const last = recorded.filter(item => item.stale !== true).reduce((max, item) => Math.max(max, item.n), 0);
  if (mine && stage !== last && !reopen && redo.length === 0) {
    throw new Error(`stage ${stage} is already recorded and is not the last stage. Pass reopen to run it again.`);
  }
  const runner = runners.get(stage);
  if (!runner) throw new Error(`stage ${stage} is not implemented yet`);
  if (stage === 4) {
    const { readStageFiles } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.js');
    const { endpointDefsAreProse, PROSE_ENDPOINT_STAGE4 } = await import('/_102021_/l2/agentDefsL1/steps/stages/decide/endpointRequests4.js');
    if (endpointDefsAreProse(await readStageFiles(project, moduleName))) throw new Error(PROSE_ENDPOINT_STAGE4);
  }
  const removed: string[] = [];
  let pendingLater: number[] = [];
  let refreshNote = '';
  let resume = Boolean(mine && mine.complete === false && stage === last && !reopen && redo.length === 0);
  let stage3Redo: string[] = [];
  if (redo.length > 0) {
    if (reopen) throw new Error('redo and reopen are different commands.');
    if (!mine || stage !== last) throw new Error(`stage ${stage} redo is only for the last stage.`);
    if (stage === 3) {
      const { canonicalRedoRoutes } = await import('/_102021_/l2/agentDefsL1/steps/stages/endpoints/runEndpoints.js');
      stage3Redo = await canonicalRedoRoutes(project, moduleName, redo);
      const drop = new Set(stage3Redo);
      mine.unitsDone = (mine.unitsDone ?? []).filter(id => !drop.has(id));
      mine.complete = false;
      mine.finishedAt = new Date().toISOString();
      resume = true;
    } else {
      const { refreshKeptStage3, decisionEntityNames, releaseEntityDecisions } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runUsecases.js');
      const knownEntities = await decisionEntityNames(project, moduleName);
      const entityRedo = redo.filter(name => knownEntities.has(name));
      const bodyNames = redo.filter(name => !knownEntities.has(name));
      if (bodyNames.length === 0 && entityRedo.length === 0) {
        throw new Error(`redo names a unit that is not in the map: ${redo.join(', ')}`);
      }
      // Body names first: the refresh reads the decisions still on disk. An entity name is not a body.
      const prepared = bodyNames.length > 0
        ? await refreshKeptStage3(project, moduleName, bodyNames)
        : { redo: [] as string[], paths: [] as string[], written: [] as Array<{ path: string; content: string }>, notes: [] as string[] };
      const drop = new Set(prepared.redo);
      if (entityRedo.length > 0) {
        await releaseEntityDecisions(project, moduleName, entityRedo);
        for (const name of entityRedo) drop.add(name);
        drop.add('decisions');
      }
      for (const rel of prepared.paths) {
        if (await deleteRel(project, moduleName, rel)) removed.push(rel);
      }
      const keptFiles = (mine.files ?? []).filter(file => !prepared.paths.includes(file.path));
      for (const file of prepared.written) {
        await writeText(locate(project, moduleName, file.path), file.content);
        const sha256 = await sha256Hex(file.content);
        const row = keptFiles.find(item => item.path === file.path);
        if (row) row.sha256 = sha256;
        else keptFiles.push({ path: file.path, sha256 });
      }
      keptFiles.sort((a, b) => a.path.localeCompare(b.path, 'en'));
      mine.files = keptFiles;
      mine.unitsDone = (mine.unitsDone ?? []).filter(id => !drop.has(id));
      mine.complete = false;
      mine.finishedAt = new Date().toISOString();
      refreshNote = prepared.notes.length ? ` Refresh: ${prepared.notes.join(' | ')}.` : '';
      resume = true;
    }
  }
  if (!resume && (mine || reopen)) {
    const falling = recorded.filter(item => item.n >= stage);
    // `reopen keep`: only this stage loses its files. A later stage keeps its files and its record, marked pending (not complete).
    for (const item of keepNext ? falling.filter(row => row.n === stage) : falling) {
      for (const file of item.files) {
        if (await deleteRel(project, moduleName, file.path)) removed.push(file.path);
      }
    }
    doc.stages = keepNext
      ? recorded.filter(item => item.n !== stage).map(item => item.n > stage ? { ...item, complete: false, stale: true } : item)
      : recorded.filter(item => item.n < stage);
    if (keepNext) pendingLater = doc.stages.filter(item => item.n > stage).map(item => item.n);
  }
  const unitsDone = resume && mine?.unitsDone ? [...mine.unitsDone] : [];
  const result = await runner({ project, moduleName, unitsDone, ...(stage3Redo.length > 0 ? { redo: stage3Redo } : {}) });
  const written = await writeResultFiles(project, moduleName, result.files);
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
  return {
    trace: `Stage ${stage} written for ${moduleName}: ${entry.files.length} file(s).${dropped}${refreshNote}${pending}`,
    modelStep: result.modelStep,
  };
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
  return entry;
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

async function writeResultFiles(project: number, moduleName: string, files: readonly StageWrittenFile[]): Promise<StageFileRecord[]> {
  const records: StageFileRecord[] = [];
  for (const file of files) {
    assertRel(file.path);
    await writeText(locate(project, moduleName, file.path), file.content);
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
    if (file.extension !== '.defs.ts') continue;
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

function moduleFiles(project: number, moduleName: string): StorFile[] {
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

function locate(project: number, moduleName: string, rel: string): FileInfo {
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

async function readText(file: StorFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}

type Parsed =
  | { ok: true; command: 'rebuild' | 'stage'; moduleName: string; stage?: number; reopen?: boolean; keepNext?: boolean; improve?: boolean; redo?: string[] }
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
  if (extra[0] === 'improve') {
    if (stageText !== '3' || extra.length > 1) return { ok: false, message: 'improve is only for stage 3: /stage <module> 3 improve.' };
    return { ok: true, command: 'stage', moduleName, stage: 3, improve: true };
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

function opened(agent: IAgentMeta, context: mls.msg.ExecutionContext, parsed: { command: 'rebuild' | 'stage'; moduleName: string; stage?: number; reopen?: boolean; keepNext?: boolean; improve?: boolean; redo?: string[] }): mls.msg.AgentIntentAddMessageAI {
  const redo = parsed.redo && parsed.redo.length > 0 ? ` redo ${parsed.redo.join(',')}` : '';
  const label = parsed.command === 'rebuild' ? '/rebuild' : `/stage ${parsed.stage}${parsed.reopen ? ' reopen' : ''}${parsed.keepNext ? ' keep' : ''}${parsed.improve ? ' improve' : ''}${redo}`;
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
