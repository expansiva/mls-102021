/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/newRelease.ts" enhancement="_blank"/>

import { readImproveNotes } from '/_102035_/l2/solution/improve/notes.js';
import { L4_DIFF_KINDS, L4_DIFF_OPS, L4_DIFF_SCHEMA, type L4DiffItem, type L4DiffKind, type L4DiffOp } from '/_102035_/l2/solution/poolPlan.js';
import { parseDefObject } from '/_102021_/l2/agentDefsL1/steps/stages/domain/buildDomain.js';
import { folderFor } from '/_102021_/l2/agentDefsL1/steps/stages/layout.js';
import { readTaskWork, unitsOfTasks, type TaskWork } from '/_102021_/l2/agentDefsL1/steps/stages/taskWork.js';
import type { StageOutcome } from '/_102021_/l2/agentDefsL1/steps/stages/runStage.js';

const DIFF_SCHEMA = L4_DIFF_SCHEMA;
const ENTITY_KINDS = new Set<L4DiffKind>(['entity', 'field', 'transition']);

export interface NewReleaseHooks {
  executeStage: (
    project: number,
    moduleName: string,
    stage: number,
    reopen: boolean,
    redo?: readonly string[],
    keepNext?: boolean,
    ask?: readonly string[],
  ) => Promise<StageOutcome>;
  restoreStaleStage: (project: number, moduleName: string, stage: number) => Promise<void>;
}

interface StoredFile {
  project?: number | string;
  level?: number | string;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
  getValueInfo?: () => Promise<{ content?: unknown }>;
  getContent?: () => Promise<unknown>;
}

export interface Touch {
  item: string;
  units: string[];
}

type NewReleaseState = 'repeat' | 'done';

export interface Stage4Report {
  list?: {
    create?: Array<{ name?: string }>;
    candidates?: Array<{ route?: string; usecases?: string[] }>;
  };
  units?: Array<{ name?: string; gate?: string }>;
  queue?: string[];
  /** With `backend.json`, `work` identifies the tasks and `routes` are the ones already sent to the model for it. */
  newRelease?: { diff?: L4DiffItem[]; routes?: string[]; needsBefore?: Record<string, string[]>; state?: NewReleaseState; work?: string; touched?: Touch[] };
  [key: string]: unknown;
}

/**
 * `/stage <module> newRelease`. Stages 1–3 run by the existing stage command. Stage 4 redoes only some bodies: with
 * `backend.json`, the ones the tasks reach (`taskWork.ts`); without it, the ones the L4 diff touches and the ones with a `must` note.
 */
export async function runNewReleaseStages(project: number, moduleName: string, hooks: NewReleaseHooks): Promise<StageOutcome> {
  await markNewReleaseOpen(project, moduleName);
  const diff = await readDiff(project, moduleName);
  const work = await readTaskWork(project, moduleName, diff);
  await hooks.executeStage(project, moduleName, 1, true, [], true);
  await hooks.executeStage(project, moduleName, 2, false);
  const needsBefore = work ? new Map<string, string[]>() : await readRouteNeeds(project, moduleName);
  const asked = work ? await askedRoutes(project, moduleName, work) : [];
  const stage3 = work
    ? await hooks.executeStage(project, moduleName, 3, false, [], false, work.routes.filter(route => !asked.includes(route)))
    : await hooks.executeStage(project, moduleName, 3, false);
  // Kept by task set: a second run of the same tasks does not send again a route whose prose it already got.
  if (work) await rememberAsked(project, moduleName, work, [...asked, ...work.routes, ...await readStage3Queue(project, moduleName)]);
  if (stage3.modelStep) {
    // The next run finds stage 3 closed with an empty queue. The routes it redid stay in stage4.json, with the prose they had, until a run uses them.
    if (!work) await rememberRoutes(project, moduleName, await readStage3Queue(project, moduleName), needsBefore);
    return finishNewRelease(project, moduleName, { ...stage3, trace: `${stage3.trace} New release waits for stage 3 before any body.` }, 'repeat');
  }
  const report = await readStage4(project, moduleName);
  if (!listAccepted(report)) {
    const listed = await hooks.executeStage(project, moduleName, 4, false);
    return finishNewRelease(project, moduleName, { ...listed, trace: `${listed.trace} New release opened the use-case list once.` }, 'repeat');
  }
  if (work) {
    const { newRoutesListStep, routesWithoutCases } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js');
    // The list is asked before anything leaves: a case of a retired route is still there for a new one to take.
    const fresh = await routesWithoutCases(project, moduleName);
    if (fresh.length) {
      const trace = `${stage3.trace} New release asks the use cases of the new route(s): ${fresh.join(', ')}.`;
      return finishNewRelease(project, moduleName, { trace, modelStep: newRoutesListStep(project, moduleName, fresh) }, 'repeat');
    }
    return redoByTasks(project, moduleName, hooks, diff, work);
  }
  if (sameDiff(report?.newRelease?.diff, diff)) {
    await hooks.restoreStaleStage(project, moduleName, 4);
    const closed = await closeWithoutRedo(project, moduleName, hooks, `New release for ${moduleName}: 0 unit(s). The same diff is already recorded.`);
    return finishNewRelease(project, moduleName, closed, closed.modelStep ? 'repeat' : 'done');
  }
  const queued = new Set([...await readStage3Queue(project, moduleName), ...(report?.newRelease?.routes ?? [])]);
  // A route back in the queue pulls its candidates only when its prose changed. One with no prose recorded before counts as changed.
  const routes = routesWithNewNeeds(queued, report?.newRelease?.needsBefore, await readRouteNeeds(project, moduleName));
  const bodies = await readBodies(project, moduleName);
  const touched = touchItems(diff, bodies, report, routes);
  const units = [...new Set([...touched.flatMap(item => item.units), ...await mustCases(project, moduleName, report)])];
  await hooks.restoreStaleStage(project, moduleName, 4);
  const outcome = units.length > 0
    ? await hooks.executeStage(project, moduleName, 4, false, units)
    : await closeWithoutRedo(project, moduleName, hooks, `Stage 4 of ${moduleName} has no touched body.`);
  await writeNewRelease(project, moduleName, diff, touched);
  const listed = units.length ? units.join(', ') : 'none';
  // A body still pending from an earlier run keeps the release open, as by tasks.
  return finishNewRelease(project, moduleName, { ...outcome, trace: `${outcome.trace} New release touched: ${listed}.` }, !units.length && outcome.modelStep ? 'repeat' : 'done');
}

/**
 * Stage 4 with no body to redo. Stage 3 may have rewritten the page defs, so their use cases are written back by code.
 * A body still in the queue goes to the model instead: that run closes the stage.
 */
async function closeWithoutRedo(project: number, moduleName: string, hooks: NewReleaseHooks, trace: string): Promise<StageOutcome> {
  if ((await readStage4(project, moduleName))?.queue?.length) return hooks.executeStage(project, moduleName, 4, false);
  const { closeListedCases } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js');
  const errors = await closeListedCases(project, moduleName);
  if (errors.length) throw new Error(`Stage 4 of ${moduleName} was not closed:\n${errors.join('\n')}`);
  return { trace };
}

/** Stage 4 of a module with `backend.json`. The retired routes leave first. With no body to redo, the page defs and the record are still closed by code. */
async function redoByTasks(project: number, moduleName: string, hooks: NewReleaseHooks, diff: readonly L4DiffItem[], work: TaskWork): Promise<StageOutcome> {
  const { retireRoutes } = await import('/_102021_/l2/agentDefsL1/steps/stages/usecases/runCases.js');
  const retired = await retireRoutes(project, moduleName);
  const report = await readStage4(project, moduleName);
  const asked = report?.newRelease?.routes ?? [];
  const same = report?.newRelease?.touched !== undefined && sameDiff(report.newRelease.diff, diff);
  const touched = same ? [] : unitsOfTasks(work, asked, await readBodies(project, moduleName), report);
  const units = [...new Set(touched.flatMap(item => item.units))].sort((a, b) => a.localeCompare(b, 'en'));
  await hooks.restoreStaleStage(project, moduleName, 4);
  let outcome: StageOutcome;
  if (units.length > 0) {
    outcome = await hooks.executeStage(project, moduleName, 4, false, units);
  } else {
    outcome = await closeWithoutRedo(project, moduleName, hooks, same
      ? `New release for ${moduleName}: 0 unit(s). The same tasks are already recorded.`
      : `Stage 4 of ${moduleName} has no body to redo.`);
  }
  if (!same) await writeNewRelease(project, moduleName, diff, touched, { work: work.key, routes: asked });
  const listed = units.length ? units.join(', ') : 'none';
  const lines = work.lines.map(line => `\n${line}`).join('');
  const left = retired.routes.length
    ? ` Retired route(s): ${retired.routes.join(', ')}. Removed use case(s): ${retired.cases.join(', ') || 'none'}; page(s): ${retired.pages.join(', ') || 'none'}.`
    : '';
  // With a body still to write, the release is not done: the next run finds the same tasks and says so.
  return finishNewRelease(project, moduleName, { ...outcome, trace: `${outcome.trace} New release touched: ${listed}.${left}${lines}` }, outcome.modelStep ? 'repeat' : 'done');
}

/** The routes already sent to the model for these same tasks. Another task set starts with none. */
async function askedRoutes(project: number, moduleName: string, work: TaskWork): Promise<string[]> {
  const record = (await readStage4(project, moduleName))?.newRelease;
  return record?.work === work.key ? record.routes ?? [] : [];
}

async function rememberAsked(project: number, moduleName: string, work: TaskWork, routes: readonly string[]): Promise<void> {
  const current = await readStage4(project, moduleName) ?? {};
  const kept = current.newRelease?.work === work.key ? current.newRelease : { state: current.newRelease?.state };
  const next = { ...current, newRelease: { ...kept, work: work.key, routes: [...new Set(routes)].sort((a, b) => a.localeCompare(b, 'en')) } };
  await writeStored(stage4Info(project, moduleName), `${JSON.stringify(next, null, 2)}\n`);
}

/** A round that has not reached `done` must not keep a previous `done`. Written before `readDiff`, so a throw still leaves `repeat`. */
async function markNewReleaseOpen(project: number, moduleName: string): Promise<void> {
  await writeNewReleaseState(project, moduleName, 'repeat');
}

/** Last line of every return, and `newRelease.state` on the stage 4 report. Written after the report's other fields. */
async function finishNewRelease(project: number, moduleName: string, outcome: StageOutcome, state: NewReleaseState): Promise<StageOutcome> {
  await writeNewReleaseState(project, moduleName, state);
  return { ...outcome, trace: `${outcome.trace}\nnewRelease: ${state}` };
}

async function writeNewReleaseState(project: number, moduleName: string, state: NewReleaseState): Promise<void> {
  const current = await readStage4(project, moduleName) ?? {};
  const next = { ...current, newRelease: { ...current.newRelease, state } };
  await writeStored(stage4Info(project, moduleName), `${JSON.stringify(next, null, 2)}\n`);
}

export function listAccepted(report: Stage4Report | undefined): boolean {
  if (!report?.list || !Array.isArray(report.list.create)) return false;
  return report.units?.some(row => row.name === 'list' && row.gate === 'accepted') === true;
}

function sameDiff(stored: L4DiffItem[] | undefined, diff: readonly L4DiffItem[]): boolean {
  if (!stored) return false;
  return JSON.stringify(stored) === JSON.stringify(diff);
}

function touchItems(
  diff: readonly L4DiffItem[],
  bodies: ReadonlyMap<string, Record<string, unknown>>,
  report: Stage4Report | undefined,
  routes: ReadonlySet<string>,
): Touch[] {
  const listed = new Set((report?.list?.create ?? []).map(item => item.name).filter((name): name is string => typeof name === 'string'));
  const byRoute = new Set<string>();
  for (const candidate of report?.list?.candidates ?? []) {
    if (typeof candidate.route !== 'string' || !routeHit(candidate.route, routes)) continue;
    for (const name of candidate.usecases ?? []) {
      if (typeof name === 'string' && listed.has(name)) byRoute.add(name);
    }
  }
  return diff.map(item => {
    const ports = itemPorts(item);
    const rules = itemRules(item);
    const units = [...listed].filter(name => byRoute.has(name) || bodyHit(bodies.get(name), ports, rules)).sort((a, b) => a.localeCompare(b, 'en'));
    return { item: item.changeId, units };
  });
}

/** Listed use cases with a `must` note in the L1 notebook: the L4 may have changed for them without the diff reaching the body. */
async function mustCases(project: number, moduleName: string, report: Stage4Report | undefined): Promise<string[]> {
  const notes = (await readImproveNotes(project, moduleName, 1))?.notes ?? [];
  const must = new Set(notes.filter(note => note.importance === 'must').map(note => note.where));
  return (report?.list?.create ?? [])
    .map(item => item.name)
    .filter((name): name is string => typeof name === 'string' && must.has(name))
    .sort((a, b) => a.localeCompare(b, 'en'));
}

function itemPorts(item: L4DiffItem): Set<string> {
  if (!ENTITY_KINDS.has(item.kind) || item.entity === '') return new Set();
  return new Set([`${item.entity}Port`]);
}

function itemRules(item: L4DiffItem): Set<string> {
  if (item.kind !== 'rule' || !item.changeId.startsWith('rule:')) return new Set();
  const id = item.changeId.slice('rule:'.length);
  return id ? new Set([id]) : new Set();
}

function bodyHit(body: Record<string, unknown> | undefined, ports: ReadonlySet<string>, rules: ReadonlySet<string>): boolean {
  if (!body) return false;
  for (const row of rows(body.reads).concat(rows(body.writes))) {
    if (typeof row.port === 'string' && ports.has(row.port)) return true;
  }
  for (const row of rows(body.rules)) {
    if (typeof row.rule === 'string' && rules.has(row.rule)) return true;
  }
  return false;
}

function rows(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item));
}

export function routeHit(route: string, routes: ReadonlySet<string>): boolean {
  for (const queued of routes) {
    if (queued === route || queued.endsWith(`.${route}`) || route.endsWith(`.${queued}`)) return true;
  }
  return false;
}

/** Ids of the L4 rules the diff takes out. None for a module with no `l4diff.json`. */
export async function readRetiredRules(project: number, moduleName: string): Promise<string[]> {
  const text = await readDiffText(project, moduleName);
  if (text === undefined) return [];
  return parseDiff(text, moduleName).filter(item => item.op === 'removed').flatMap(item => [...itemRules(item)]);
}

function readDiffText(project: number, moduleName: string): Promise<string | undefined> {
  return readStored({ project, level: 4, folder: `${moduleName}/pool/l1/web`, shortName: 'l4diff', extension: '.json' });
}

async function readDiff(project: number, moduleName: string): Promise<L4DiffItem[]> {
  const text = await readDiffText(project, moduleName);
  if (text === undefined) throw new Error(`l4diff.json is missing for ${moduleName}. Nothing was run.`);
  return parseDiff(text, moduleName);
}

function parseDiff(text: string, moduleName: string): L4DiffItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`l4diff.json is not JSON for ${moduleName}: ${message}. Nothing was run.`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`l4diff.json is not an object for ${moduleName}. Nothing was run.`);
  }
  const body = parsed as { schemaVersion?: unknown; items?: unknown };
  if (body.schemaVersion !== DIFF_SCHEMA) {
    throw new Error(`l4diff.json schema is ${String(body.schemaVersion)}, expected ${DIFF_SCHEMA}. Nothing was run.`);
  }
  if (!Array.isArray(body.items)) throw new Error(`l4diff.json has no items array for ${moduleName}. Nothing was run.`);
  return body.items.map((item, index) => readItem(item, index));
}

function readItem(value: unknown, index: number): L4DiffItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`l4diff.json item ${index} is not an object. Nothing was run.`);
  }
  const row = value as { changeId?: unknown; kind?: unknown; op?: unknown; entity?: unknown; source?: unknown };
  const kind = asKind(row.kind);
  if (!kind) throw new Error(`l4diff.json has an unknown kind: ${String(row.kind)}. Nothing was run.`);
  const op = asOp(row.op);
  if (!op) throw new Error(`l4diff.json item ${index} has an unknown op: ${String(row.op)}. Nothing was run.`);
  if (typeof row.changeId !== 'string' || typeof row.entity !== 'string' || typeof row.source !== 'string') {
    throw new Error(`l4diff.json item ${index} needs changeId, entity and source. Nothing was run.`);
  }
  return { changeId: row.changeId, kind, op, entity: row.entity, source: row.source };
}

function asKind(value: unknown): L4DiffKind | undefined {
  return typeof value === 'string' && (L4_DIFF_KINDS as readonly string[]).includes(value) ? value as L4DiffKind : undefined;
}

function asOp(value: unknown): L4DiffOp | undefined {
  return typeof value === 'string' && (L4_DIFF_OPS as readonly string[]).includes(value) ? value as L4DiffOp : undefined;
}

export async function readBodies(project: number, moduleName: string): Promise<Map<string, Record<string, unknown>>> {
  const found = new Map<string, Record<string, unknown>>();
  const prefix = `${moduleName}/layer_2_application/usecases`;
  for (const file of Object.values(mls.stor.files as Record<string, StoredFile | undefined>)) {
    if (!file || Number(file.project) !== project || Number(file.level) !== 1 || file.status === 'deleted') continue;
    const folder = String(file.folder ?? '');
    if (folder !== prefix && !folder.startsWith(`${prefix}/`)) continue;
    if (folder.includes('/scopes')) continue;
    if (file.extension !== '.defs.ts') continue;
    const text = await readText(file);
    const path = `${folder}/${file.shortName}${file.extension}`;
    const body = asRecord(parseDefObject(text, path));
    if (body.artifactType !== 'l1Usecase' || typeof body.name !== 'string' || body.name === '') continue;
    found.set(body.name, body);
  }
  return found;
}

async function readStage3Queue(project: number, moduleName: string): Promise<Set<string>> {
  const text = await readStored({ project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage3', extension: '.json' });
  if (text === undefined) return new Set();
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return new Set();
  const queue = (parsed as { queue?: unknown }).queue;
  if (!Array.isArray(queue)) return new Set();
  return new Set(queue.filter((item): item is string => typeof item === 'string'));
}

export async function readStage4(project: number, moduleName: string): Promise<Stage4Report | undefined> {
  const text = await readStored({ project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' });
  if (text === undefined) return undefined;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  return parsed as Stage4Report;
}

/** Adds the routes stage 3 sent to the model to `stage4.json`. Without a stage 4 report there is nothing to attach them to. */
async function rememberRoutes(project: number, moduleName: string, queued: ReadonlySet<string>, needs: ReadonlyMap<string, string[]>): Promise<void> {
  const current = await readStage4(project, moduleName);
  if (!current || queued.size === 0) return;
  const routes = [...new Set([...(current.newRelease?.routes ?? []), ...queued])].sort((a, b) => a.localeCompare(b, 'en'));
  // The first snapshot of a route wins: a later run sees the prose the model wrote, not the one it replaced.
  const needsBefore: Record<string, string[]> = {};
  for (const route of queued) {
    const prose = needsOfRoute(needs, route);
    if (prose) needsBefore[route] = prose;
  }
  const next = { ...current, newRelease: { ...current.newRelease, routes, needsBefore: { ...needsBefore, ...current.newRelease?.needsBefore } } };
  await writeStored(stage4Info(project, moduleName), `${JSON.stringify(next, null, 2)}\n`);
}

/** `needs` of each route, from the page defs of the controllers folder. A page that cannot be read adds nothing. */
async function readRouteNeeds(project: number, moduleName: string): Promise<Map<string, string[]>> {
  const found = new Map<string, string[]>();
  const folder = `${moduleName}/${folderFor('httpController').folder}`;
  for (const file of Object.values(mls.stor.files as Record<string, StoredFile | undefined>)) {
    if (!file || Number(file.project) !== project || Number(file.level) !== 1 || file.status === 'deleted') continue;
    if (file.folder !== folder || file.extension !== '.defs.ts') continue;
    let page: Record<string, unknown>;
    try {
      page = asRecord(parseDefObject(await readText(file), `${folder}/${file.shortName}.defs.ts`));
    } catch (error) {
      console.warn(`newRelease: ${folder}/${file.shortName}.defs.ts was not read for the needs of its routes: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    for (const row of rows(page.routes)) {
      if (typeof row.route !== 'string' || !Array.isArray(row.needs)) continue;
      found.set(row.route, row.needs.filter((item): item is string => typeof item === 'string'));
    }
  }
  return found;
}

/** The prose of a route by its name, as the def writes it or as the queue names it (the same suffix rule as `routeHit`). */
function needsOfRoute(needs: ReadonlyMap<string, string[]>, route: string): string[] | undefined {
  for (const [name, prose] of needs) {
    if (name === route || name.endsWith(`.${route}`) || route.endsWith(`.${name}`)) return prose;
  }
  return undefined;
}

/** Queued routes whose prose is not the one recorded before stage 3 ran. */
function routesWithNewNeeds(queued: ReadonlySet<string>, before: Record<string, string[]> | undefined, now: ReadonlyMap<string, string[]>): Set<string> {
  const changed = new Set<string>();
  for (const route of queued) {
    const was = before?.[route];
    const is = needsOfRoute(now, route);
    if (!was || !is || JSON.stringify(was) !== JSON.stringify(is)) changed.add(route);
  }
  return changed;
}

/** By diff, the routes are consumed: they were used for this `touched`. By tasks, they stay with the task set. */
async function writeNewRelease(
  project: number,
  moduleName: string,
  diff: readonly L4DiffItem[],
  touched: readonly Touch[],
  tasks?: { work: string; routes: string[] },
): Promise<void> {
  const current = await readStage4(project, moduleName) ?? {};
  const next = { ...current, newRelease: { diff, touched, ...tasks } };
  await writeStored(stage4Info(project, moduleName), `${JSON.stringify(next, null, 2)}\n`);
}

function stage4Info(project: number, moduleName: string): FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'stage4', extension: '.json' };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

interface FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

async function readStored(info: FileInfo): Promise<string | undefined> {
  const existing = mls.stor.files[mls.stor.getKeyToFile(info)] as StoredFile | undefined;
  if (!existing || existing.status === 'deleted') return undefined;
  return readText(existing);
}

async function writeStored(info: FileInfo, text: string): Promise<void> {
  const key = mls.stor.getKeyToFile(info);
  let stored = mls.stor.files[key] as StoredFile | undefined;
  if (!stored || stored.status === 'deleted') {
    const created = await mls.stor.addOrUpdateFile({ ...info, versionRef: '0' });
    if (!created) throw new Error(`agentDefsL1 could not create ${info.folder}/${info.shortName}${info.extension}`);
    stored = created as StoredFile;
  }
  await mls.stor.localStor.setContent(stored as unknown as mls.stor.IFileInfo, { contentType: 'string', content: text });
}

async function readText(file: StoredFile): Promise<string> {
  if (file.getValueInfo) {
    const local = await file.getValueInfo();
    if (typeof local?.content === 'string') return local.content;
  }
  if (!file.getContent) return '';
  const content = await file.getContent();
  return typeof content === 'string' ? content : '';
}
