/// <mls fileReference="_102021_/l2/agentNewReleaseL1/helpers/compare.ts" enhancement="_blank"/>

import {
  displayPath,
  fileExists,
  moduleFile,
  readSourceText,
  writeSourceText,
  type Ns5FileInfo,
} from '/_102035_/l2/solution/fs.js';
import { serverFillsField } from '/_102021_/l2/helpers/l1Defs/d1Legacy/domain30Gate.js';
import { keptLines } from '/_102021_/l2/agentNewReleaseL1/helpers/keptUsecases.js';
import { removeIndexed, undoPrepared, type PreparedRecord } from '/_102021_/l2/agentNewReleaseL1/helpers/undo.js';

export type CompareOutcome =
  | { ok: true; text: string }
  | { ok: false; kind: 'refused' | 'failed'; text: string };

type Verdict = 'igual' | 'mudou' | 'nova' | 'removida';

interface ListedFile {
  info: Ns5FileInfo;
  rel: string;
}

interface UnitRow {
  kind: string;
  id: string;
  verdict: Verdict;
  path: string;
  rel: string;
  /** Restore the old def and drop sibling sources. Set when old code cites a removed or reshaped field. */
  citeField?: { field: string; op: 'removed' | 'changed' };
  /** Restore the old def and drop sibling sources. Set when master 102021 lists the unit under `materialize`. */
  effortMaterialize?: boolean;
  /** Parenthetical after `mudou`, from a draft field the unit writes or calls. */
  draftNote?: string;
  /** d1_356: a system outside the app whose def kept every operation (it gained some, or only its settings moved): the declaration and the adapter that the materialize made for the new def stay (they are not dropped). */
  keepsOutputs?: boolean;
}

const SHAPE_KEYS = ['type', 'values', 'required', 'collection', 'to'] as const;

/** `@@agentNewReleaseL1 <module> /compare`. Restores the plan on every path and drops `_old` last. */
export async function compareModule(moduleName: string): Promise<CompareOutcome> {
  const project = mls.actualProject || 0;
  const oldRoot = `${moduleName}_old`;
  if (listUnder(project, oldRoot).length === 0) {
    return { ok: false, kind: 'refused', text: 'no prepared run' };
  }
  const gate = await generatorGate(moduleName);
  if (!gate.complete) {
    const undone = await undoPrepared(moduleName);
    if (!undone.ok) {
      const at = pathOfError(undone.text);
      return { ok: false, kind: 'failed', text: `${gate.reason}\nkept ${moduleName}_old: restore failed at ${at}` };
    }
    return { ok: false, kind: 'failed', text: gate.reason };
  }

  let lines: string[];
  try {
    const freshFiles = listUnder(project, moduleName).map(file => listedOf(file, moduleName)).filter((file): file is ListedFile => !!file);
    const oldFiles = listUnder(project, oldRoot).map(file => listedOf(file, oldRoot)).filter((file): file is ListedFile => !!file);
    const freshDefs = new Map(freshFiles.filter(file => isDef(file.rel)).map(file => [file.rel, file]));
    const oldDefs = new Map(oldFiles.filter(file => isDef(file.rel)).map(file => [file.rel, file]));
    const texts = new Map<string, string>();
    for (const file of [...freshDefs.values(), ...oldDefs.values()]) texts.set(storeKey(file.info), await readSourceText(file.info));
    const rows = rowsOf(moduleName, freshDefs, oldDefs, texts);
    await markCitedFields(moduleName, rows, oldFiles);
    await markDraftFields(moduleName, rows, oldFiles, texts);
    await markEffortMaterialize(moduleName, rows);
    const allEqual = rows.every(row => row.verdict === 'igual');
    const engineBack = workflowEngineBack(rows);
    const copies = await stageCopies(moduleName, rows, oldFiles, allEqual, engineBack);
    for (const copy of copies) await writeSourceText(copy.info, copy.text);
    for (const drop of dropsOf(rows, freshFiles, oldFiles, engineBack)) await removeIndexed(drop);
    const kept = await readKept(moduleName);
    await restorePlan(moduleName);
    lines = rows.map(row => lineOf(row));
    lines.push(...await effortLines(moduleName, rows));
    lines.push(...costLines(gate.report));
    lines.push(...keptLines(kept));
    lines.push('creation plan: written and undone', 'planner run: written and undone', `@@agentMaterializeL1 {"scope":"${moduleName}"}`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    // `_old` is the only good copy until the module is whole again. Put `l1/<mod>` and the plan back first, and drop `_old` only after that.
    const undone = await undoPrepared(moduleName);
    if (!undone.ok) {
      return { ok: false, kind: 'failed', text: `${reason}\nkept ${moduleName}_old: restore failed at ${pathOfError(undone.text)}` };
    }
    return { ok: false, kind: 'failed', text: `restored after ${reason}; creation plan: undone` };
  }

  // The module is final here. A failure while dropping `_old` leaves it, and the closure says so.
  try {
    for (const file of listUnder(project, oldRoot)) await removeIndexed(asInfo(file));
  } catch (error) {
    return { ok: false, kind: 'failed', text: `kept ${moduleName}_old: delete failed at ${pathOfError(error)}` };
  }
  return { ok: true, text: lines.join('\n') };
}

function lineOf(row: UnitRow): string {
  if (row.citeField) {
    const label = row.citeField.op === 'changed' ? 'changed field' : 'removed field';
    return `${row.kind} ${row.id}: ${row.verdict} (code cites ${label} ${row.citeField.field}) ${row.path}`;
  }
  if (row.effortMaterialize) return `${row.kind} ${row.id}: mudou (effort materialize) ${row.path}`;
  if (row.draftNote) return `${row.kind} ${row.id}: mudou (${row.draftNote}) ${row.path}`;
  return `${row.kind} ${row.id}: ${row.verdict} ${row.path}`;
}

function pathOfError(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  const at = /(?: at |: )(l\d\/\S+)/u.exec(detail);
  return at?.[1] || detail;
}

/** Parsed definition without model prose (`doc` at any depth) and without the envelope `status`. Keys are sorted. */
export function structureOf(source: string): unknown {
  return canonicalize(stripEnvelope(parseDefinition(source)));
}

function parseDefinition(source: string): Record<string, unknown> {
  const matched = source.match(/export const definition = (\{[\s\S]*\}) as const;/u);
  if (!matched) throw new Error('definition export is missing');
  const parsed = JSON.parse(matched[1]) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('definition is not an object');
  return parsed as Record<string, unknown>;
}

function stripEnvelope(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => stripDoc(item));
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'status') continue;
    out[key] = stripDoc(item);
  }
  return out;
}

function stripDoc(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => stripDoc(item));
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'doc') continue;
    out[key] = stripDoc(item);
  }
  return out;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => canonicalize(item));
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    out[key] = canonicalize((value as Record<string, unknown>)[key]);
  }
  return out;
}

async function generatorGate(moduleName: string): Promise<{ complete: boolean; reason: string; report: Record<string, unknown> | null }> {
  const reportInfo = defsFile(moduleName, 'report');
  const pipelineInfo = defsFile(moduleName, 'pipeline');
  const pipeline = fileExists(pipelineInfo) ? parseObject(await readSourceText(pipelineInfo)) : null;
  if (!fileExists(reportInfo)) return { complete: false, reason: pipelineReason(pipeline) || 'no generator report', report: null };
  const report = parseObject(await readSourceText(reportInfo));
  if (!report) return { complete: false, reason: pipelineReason(pipeline) || 'no generator report', report: null };
  if (report.outcome === 'complete' && report.defsStatus === 'complete') return { complete: true, reason: '', report };
  const blocking = typeof report.blocking === 'string' ? report.blocking.trim() : '';
  return { complete: false, reason: blocking || pipelineReason(pipeline) || 'no generator report', report };
}

function pipelineReason(pipeline: Record<string, unknown> | null): string {
  if (!pipeline) return '';
  const waiting = typeof pipeline.awaitingStep === 'string' ? pipeline.awaitingStep : '';
  const error = typeof pipeline.error === 'string' ? pipeline.error : '';
  return [waiting ? `awaitingStep ${waiting}` : '', error].filter(Boolean).join('; ');
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`agentNewReleaseL1 could not parse a generator file: ${reason}`);
    return null;
  }
}

function rowsOf(
  moduleName: string,
  fresh: Map<string, ListedFile>,
  previous: Map<string, ListedFile>,
  texts: Map<string, string>,
): UnitRow[] {
  const rels = [...new Set([...fresh.keys(), ...previous.keys()])].sort();
  return rels.map(rel => {
    const next = fresh.get(rel);
    const prior = previous.get(rel);
    const verdict: Verdict = !prior ? 'nova' : !next ? 'removida' : sameText(texts, next, prior) ? 'igual' : 'mudou';
    const sample = (next || prior) as ListedFile;
    const parsed = definitionOrNull(texts.get(storeKey(sample.info)) || '');
    const kind = typeof parsed?.artifactType === 'string' ? parsed.artifactType : 'def';
    const id = typeof parsed?.artifactId === 'string' ? parsed.artifactId : rel.split('/').pop()?.replace(/\.defs\.ts$/u, '') || 'unknown';
    const path = `l1/${moduleName}/${rel}`;
    if (kind === EXTERNAL_KIND && verdict === 'mudou' && next && prior && operationsKept(texts.get(storeKey(next.info)) || '', texts.get(storeKey(prior.info)) || '')) {
      return { kind, id, verdict, path, rel, keepsOutputs: true, draftNote: 'operations kept: the declaration and the adapter stay' };
    }
    return { kind, id, verdict, path, rel };
  });
}

/**
 * d1_356: the def of a system moved without taking an operation out or changing its direction (d1_357: the description is the L4's text, written by code), and its id, title and dependencies are the same (d1_379: the description of the system may move, it is prose): it gained operations
 * or only its settings moved. The declaration and the adapter that the materialize made for the new def (from the old files, by code and, for what code cannot answer, a repair) are the answer.
 */
export function operationsKept(next: string, prior: string): boolean {
  try {
    const left = structureOf(next) as { dependencies?: unknown; data?: Record<string, unknown> };
    const right = structureOf(prior) as { dependencies?: unknown; data?: Record<string, unknown> };
    const same = (key: string): boolean => JSON.stringify(left.data?.[key]) === JSON.stringify(right.data?.[key]);
    // d1_379: the description of the system is prose of the L4, like the description of an operation: it moving does not send the declaration back to nothing (its types are fixed by d1_257 only while the file is there).
    if (!same('systemId') || !same('title') || JSON.stringify(left.dependencies) !== JSON.stringify(right.dependencies)) return false;
    const rows = (value: unknown): Array<{ operationId?: unknown; direction?: unknown; description?: unknown }> => (Array.isArray(value) ? value.filter((row): row is { operationId?: unknown } => !!row && typeof row === 'object') : []);
    const have = rows(left.data?.operations);
    const old = rows(right.data?.operations);
    // d1_357 s2: the description of an operation is the L4's text; the declaration gets it by code. A description that moved is not an operation that changed.
    return old.length > 0 && old.every(row => have.some(next => next.operationId === row.operationId && next.direction === row.direction));
  } catch {
    return false;
  }
}

function sameText(texts: Map<string, string>, next: ListedFile, prior: ListedFile): boolean {
  try {
    const left = structureOf(texts.get(storeKey(next.info)) || '');
    const right = structureOf(texts.get(storeKey(prior.info)) || '');
    return JSON.stringify(left) === JSON.stringify(right);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`agentNewReleaseL1 could not compare ${next.rel}: ${reason}`);
    return false;
  }
}

function definitionOrNull(source: string): Record<string, unknown> | null {
  try {
    return parseDefinition(source);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`agentNewReleaseL1 could not read a definition: ${reason}`);
    return null;
  }
}

function isDef(rel: string): boolean {
  // `improve.defs.ts` at the root of the module is the notebook of the layer, not a def.
  return rel.endsWith('.defs.ts') && rel !== 'improve.defs.ts' && !rel.startsWith('pipeline/') && !rel.startsWith('materialization/');
}

const MASTER_PROJECT = '102021';
const ENGINE_REL = 'layer_1_external/adapters/workflow/engine.ts';
const TICK_REL = 'layer_1_external/adapters/persistence/moduleTick.ts';
const RUN_COST_ABSENT = 'run cost: not recorded by the defs generator; read it from the /run task';

/** Warning only. A missing or unreadable effort never changes what was restored. */
async function effortLines(moduleName: string, rows: readonly UnitRow[]): Promise<string[]> {
  const info = changeEffortOf(moduleName);
  if (!fileExists(info)) return [`effort check: not available (${displayPath(info)} not found)`];
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readSourceText(info));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`agentNewReleaseL1 could not read changeEffort.json: ${reason}`);
    return [`effort check: not available (${reason})`];
  }
  const listed = effortUnits(parsed);
  if (!listed) return ['effort check: not available (perItem is missing)'];
  if (!listed.sawMaster) return [`effort check: not available (no answer from master ${MASTER_PROJECT})`];
  const byPath = new Map(rows.map(row => [row.path, row]));
  const effortPaths = new Set(listed.units.map(unit => unit.path));
  for (const unit of listed.units) {
    if (unit.kind !== 'request') continue;
    for (const row of rows) {
      if (row.kind === 'controller' && row.id === unit.id) effortPaths.add(row.path);
    }
  }
  const lines: string[] = [];
  for (const row of rows) {
    if (row.verdict === 'igual') continue;
    if (effortPaths.has(row.path)) continue;
    lines.push(`effort missing: ${row.kind} ${row.id} ${row.path}: changed and not in the effort (defect)`);
  }
  const warned = new Set<string>();
  for (const unit of listed.units) {
    if (warned.has(unit.path)) continue;
    const row = byPath.get(unit.path);
    if (!row || row.verdict !== 'igual') continue;
    warned.add(unit.path);
    lines.push(`effort extra: ${unit.kind} ${unit.id} ${unit.path}: in the effort and unchanged (inefficiency)`);
  }
  if (lines.length === 0) return ['effort check: matches'];
  return lines;
}

/**
 * d1_356: the units the effort lists. The `merged` of the file is what the effort asks as a whole (a unit whose def regenerates is not listed twice, as `materialize`);
 * `perItem` is the working answer of each item of the change, where a unit that another item regenerates still shows as `materialize`. An effort of a change already
 * implemented keeps its `perItem` forever, so reading it makes the old change decide the new pass: the compare reads `merged`. A file with no `merged` (an older one) is read as before.
 */
function effortUnits(value: unknown): { sawMaster: boolean; units: MasterUnit[] } | null {
  const merged = value && typeof value === 'object' ? (value as { merged?: unknown }).merged : null;
  if (merged && typeof merged === 'object' && !Array.isArray(merged) && EFFORT_BUCKETS.some(bucket => Array.isArray((merged as Record<string, unknown>)[bucket]))) {
    const masters = (value as { masters?: unknown }).masters;
    const units: MasterUnit[] = [];
    for (const bucket of EFFORT_BUCKETS) {
      const list = (merged as Record<string, unknown>)[bucket];
      if (!Array.isArray(list)) continue;
      for (const unit of list) {
        if (!unit || typeof unit !== 'object') continue;
        const record = unit as { project?: unknown; kind?: unknown; id?: unknown; path?: unknown };
        if (String(record.project) !== MASTER_PROJECT || typeof record.path !== 'string' || !record.path) continue;
        units.push({ kind: typeof record.kind === 'string' ? record.kind : 'def', id: typeof record.id === 'string' ? record.id : 'unknown', path: record.path, bucket });
      }
    }
    const sawMaster = Array.isArray(masters) && masters.some(master => !!master && typeof master === 'object' && String((master as { project?: unknown }).project) === MASTER_PROJECT);
    return { sawMaster, units };
  }
  const perItem = perItemOf(value);
  return perItem ? masterUnits(perItem) : null;
}

function perItemOf(value: unknown): unknown[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const perItem = (value as { perItem?: unknown }).perItem;
  return Array.isArray(perItem) ? perItem : null;
}

const EFFORT_BUCKETS = ['create', 'regenerateDefs', 'remove', 'materialize'] as const;

type EffortBucket = typeof EFFORT_BUCKETS[number];

interface MasterUnit {
  kind: string;
  id: string;
  path: string;
  bucket: EffortBucket;
}

function masterUnits(perItem: readonly unknown[]): { sawMaster: boolean; units: MasterUnit[] } {
  const units: MasterUnit[] = [];
  let sawMaster = false;
  for (const row of perItem) {
    if (!row || typeof row !== 'object') continue;
    const answers = (row as { answers?: unknown }).answers;
    if (!Array.isArray(answers)) continue;
    for (const answer of answers) {
      if (!answer || typeof answer !== 'object') continue;
      const master = (answer as { master?: { project?: unknown } }).master;
      if (!master || String(master.project) !== MASTER_PROJECT) continue;
      sawMaster = true;
      for (const bucket of EFFORT_BUCKETS) {
        const list = (answer as Record<string, unknown>)[bucket];
        if (!Array.isArray(list)) continue;
        for (const unit of list) {
          if (!unit || typeof unit !== 'object') continue;
          const record = unit as { kind?: unknown; id?: unknown; path?: unknown };
          if (typeof record.path !== 'string' || !record.path) continue;
          units.push({
            kind: typeof record.kind === 'string' ? record.kind : 'def',
            id: typeof record.id === 'string' ? record.id : 'unknown',
            path: record.path,
            bucket,
          });
        }
      }
    }
  }
  return { sawMaster, units };
}

function costLines(report: Record<string, unknown> | null): string[] {
  const cost = report?.cost;
  if (!cost || typeof cost !== 'object' || Array.isArray(cost)) return [RUN_COST_ABSENT];
  const record = cost as { total?: unknown; byPhase?: unknown };
  if (record.total === undefined || !record.byPhase || typeof record.byPhase !== 'object' || Array.isArray(record.byPhase)) {
    return [RUN_COST_ABSENT];
  }
  const phases = Object.keys(record.byPhase).sort();
  const calls = phases.map(phase => {
    const row = (record.byPhase as Record<string, unknown>)[phase];
    const callsOf = row && typeof row === 'object' ? (row as { calls?: unknown; n?: unknown; cost?: unknown }) : {};
    const count = typeof callsOf.calls === 'number' ? callsOf.calls : typeof callsOf.n === 'number' ? callsOf.n : 0;
    const amount = typeof callsOf.cost === 'number' ? callsOf.cost : 0;
    return `${phase} ${count} $${amount}`;
  });
  return [`run cost: ${String(record.total)}`, `model calls: ${calls.join('; ')}`];
}

/** The workflow engine comes back only when every workflow def of the module is unchanged. */
function workflowEngineBack(rows: readonly UnitRow[]): boolean {
  const flows = rows.filter(row => row.kind === 'workflowProcess');
  return flows.length > 0 && flows.every(row => row.verdict === 'igual');
}

async function stageCopies(
  moduleName: string,
  rows: readonly UnitRow[],
  oldFiles: readonly ListedFile[],
  allEqual: boolean,
  engineBack: boolean,
): Promise<Array<{ info: Ns5FileInfo; text: string }>> {
  const wanted = new Set<string>();
  for (const row of rows) {
    if (row.citeField || row.effortMaterialize) {
      wanted.add(row.rel);
      continue;
    }
    if (row.verdict !== 'igual') continue;
    wanted.add(row.rel);
    const source = row.rel.replace(/\.defs\.ts$/u, '.ts');
    wanted.add(source);
    if (row.rel.includes('/controllers/')) wanted.add(source.replace(/\.ts$/u, '.test.ts'));
    // The def of a system outside the app writes two files, the declaration and the adapter (d1_208, d1_209): both come back with it.
    if (row.kind === EXTERNAL_KIND) wanted.add(adapterOf(source));
    const name = row.rel.split('/').pop()?.replace(/\.defs\.ts$/u, '') || '';
    for (const file of oldFiles) {
      if (!file.rel.startsWith('pipeline/agentMaterializeL1/')) continue;
      if (isSharedMaterialize(file.rel)) continue;
      if (namesUnit(file.rel, name) || (row.kind === EXTERNAL_KIND && namesUnit(file.rel, `${name}Adapter`))) wanted.add(file.rel);
    }
  }
  if (allEqual) {
    for (const file of oldFiles) {
      if (isSharedRestore(file.rel)) wanted.add(file.rel);
    }
  }
  if (engineBack) {
    wanted.add(ENGINE_REL);
    wanted.add(TICK_REL);
  }
  const copies: Array<{ info: Ns5FileInfo; text: string }> = [];
  for (const file of oldFiles) {
    if (!wanted.has(file.rel)) continue;
    copies.push({ info: onModule(file.info, `${moduleName}_old`, moduleName), text: await readSourceText(file.info) });
  }
  return copies;
}

function dropsOf(
  rows: readonly UnitRow[],
  freshFiles: readonly ListedFile[],
  oldFiles: readonly ListedFile[],
  engineBack: boolean,
): Ns5FileInfo[] {
  const drops: Ns5FileInfo[] = [];
  for (const row of rows) {
    if (row.verdict !== 'mudou' && row.verdict !== 'nova') continue;
    // d1_356: the declaration and the adapter made for a def that kept every operation are the answer: they stay.
    if (row.keepsOutputs) continue;
    const base = row.rel.replace(/\.defs\.ts$/u, '');
    for (const file of freshFiles) {
      if (file.rel === `${base}.ts` || file.rel === `${base}.test.ts`) drops.push(file.info);
      if (row.kind === EXTERNAL_KIND && file.rel === adapterOf(`${base}.ts`)) drops.push(file.info);
    }
  }
  const oldRels = new Set(oldFiles.map(file => file.rel));
  for (const file of freshFiles) {
    if (file.rel !== ENGINE_REL && file.rel !== TICK_REL) continue;
    if (!engineBack || !oldRels.has(file.rel)) drops.push(file.info);
  }
  return drops;
}

const EXTERNAL_KIND = 'externalConnection';

/** `<systemId>.ts` → `<systemId>Adapter.ts`. */
function adapterOf(declaration: string): string {
  return declaration.replace(/\.ts$/u, 'Adapter.ts');
}

function namesUnit(rel: string, unit: string): boolean {
  const file = rel.split('/').pop() || '';
  const stem = file.replace(/\.[^.]+$/u, '');
  return stem === unit || stem === `${unit}_code` || stem === `${unit}_cases`;
}

function isSharedMaterialize(rel: string): boolean {
  return rel === 'pipeline/agentMaterializeL1/registration.json'
    || rel === 'pipeline/agentMaterializeL1/report.json'
    || rel.startsWith('pipeline/agentMaterializeL1/seedRows/');
}

function isSharedRestore(rel: string): boolean {
  return isSharedMaterialize(rel) || rel.startsWith('materialization/') || rel.includes('/seedRows/');
}

async function readKept(moduleName: string): Promise<NonNullable<PreparedRecord['kept']>> {
  const prepared = preparedFile(moduleName);
  if (!fileExists(prepared)) return [];
  const record = JSON.parse(await readSourceText(prepared)) as PreparedRecord;
  return Array.isArray(record.kept) ? record.kept : [];
}

async function restorePlan(moduleName: string): Promise<void> {
  const prepared = preparedFile(moduleName);
  if (!fileExists(prepared)) throw new Error(`missing ${displayPath(prepared)}`);
  const record = JSON.parse(await readAt(prepared)) as PreparedRecord;
  await writeAt(l4File(moduleName, 'pool/l2/web', 'backend'), await readAt(savedFile(moduleName, 'pool/l2/web', 'backend')));
  await writeAt(l4File(moduleName, 'pool/l2/web', 'effort'), await readAt(savedFile(moduleName, 'pool/l2/web', 'effort')));
  const planner = l4File(moduleName, 'pool/l1', 'pipeline');
  if (record.plannerAbsent) {
    await removeIndexed(planner);
    return;
  }
  await writeAt(planner, await readAt(savedFile(moduleName, 'pool/l1', 'pipeline')));
}

async function readAt(info: Ns5FileInfo): Promise<string> {
  try {
    return await readSourceText(info);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason} at ${displayPath(info)}`);
  }
}

async function writeAt(info: Ns5FileInfo, text: string): Promise<void> {
  try {
    await writeSourceText(info, text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason} at ${displayPath(info)}`);
  }
}

async function markEffortMaterialize(moduleName: string, rows: UnitRow[]): Promise<void> {
  const info = changeEffortOf(moduleName);
  if (!fileExists(info)) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readSourceText(info));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`agentNewReleaseL1 could not read changeEffort.json for materialize: ${reason}`);
    return;
  }
  const listed = effortUnits(parsed);
  if (!listed) return;
  const paths = new Set<string>();
  for (const unit of listed.units) {
    if (unit.bucket !== 'materialize') continue;
    paths.add(unit.path);
    if (unit.kind !== 'request') continue;
    for (const row of rows) {
      if (row.kind === 'controller' && row.id === unit.id) paths.add(row.path);
    }
  }
  for (const row of rows) {
    if (row.verdict !== 'igual') continue;
    if (!paths.has(row.path)) continue;
    row.verdict = 'mudou';
    row.effortMaterialize = true;
  }
}

interface DraftFieldDiff { entityId: string; path: string; op: 'added' | 'changed' }

interface UsecaseWrite { entityId: string; operation: string; transitionRef: string }

/** New and reshaped entity fields from the domain drafts. `changeEffort` is not required. */
async function markDraftFields(
  moduleName: string,
  rows: UnitRow[],
  oldFiles: readonly ListedFile[],
  texts: Map<string, string>,
): Promise<void> {
  const fresh = await readDomainDraft(moduleName, moduleName);
  const prior = await readDomainDraft(moduleName, `${moduleName}_old`);
  if (!fresh || !prior) return;
  const diffs = fieldDiffs(prior, fresh);
  if (diffs.length === 0) return;
  const transitions = transitionPayloads(fresh);
  const writers = new Map<string, string>();
  for (const row of rows) {
    if (row.kind !== 'usecase') continue;
    const data = usecaseWrite(texts.get(defKey(moduleName, row.rel)) || '');
    if (!data || !writesEntity(data, transitions)) continue;
    const note = noteFor(diffs, data.entityId);
    if (note) writers.set(row.id, note);
  }
  if (writers.size === 0) return;
  const byRel = new Map(oldFiles.map(file => [file.rel, file]));
  for (const row of rows) {
    if (row.verdict !== 'igual') continue;
    const own = writers.get(row.id);
    if (row.kind === 'usecase' && own) {
      row.verdict = 'mudou';
      row.draftNote = own;
      continue;
    }
    const sourceRel = row.rel.replace(/\.defs\.ts$/u, '.ts');
    const testRel = row.rel.includes('/controllers/') ? sourceRel.replace(/\.ts$/u, '.test.ts') : '';
    const source = await textOf(byRel.get(sourceRel));
    const test = testRel ? await textOf(byRel.get(testRel)) : '';
    let called = '';
    for (const id of writers.keys()) {
      if (id === row.id) continue;
      if (!citesWholeWord(source, id) && !citesWholeWord(test, id)) continue;
      called = id;
      break;
    }
    if (!called) continue;
    row.verdict = 'mudou';
    row.draftNote = `calls ${called}`;
  }
}

function defKey(moduleName: string, rel: string): string {
  return storeKey({
    project: moduleFile(moduleName).project,
    level: 1,
    folder: `${moduleName}/${rel.slice(0, rel.lastIndexOf('/'))}`,
    shortName: rel.slice(rel.lastIndexOf('/') + 1).replace(/\.defs\.ts$/u, ''),
    extension: '.defs.ts',
  });
}

async function readDomainDraft(moduleName: string, root: string): Promise<Record<string, unknown> | null> {
  const info: Ns5FileInfo = {
    project: moduleFile(moduleName).project,
    level: 1,
    folder: `${root}/pipeline/agentDefsL1/drafts`,
    shortName: 'domain30',
    extension: '.json',
  };
  if (!fileExists(info)) return null;
  try {
    const parsed = JSON.parse(await readSourceText(info)) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`agentNewReleaseL1 could not read domain30.json for field cites: ${reason}`);
    return null;
  }
}

function fieldDiffs(prior: Record<string, unknown>, fresh: Record<string, unknown>): DraftFieldDiff[] {
  const before = fieldsByEntity(prior);
  const after = fieldsByEntity(fresh);
  const diffs: DraftFieldDiff[] = [];
  for (const [entityId, nextFields] of after) {
    const oldFields = before.get(entityId) || new Map<string, { derived: boolean; shape: string }>();
    for (const [path, field] of nextFields) {
      if (field.derived) continue;
      const previous = oldFields.get(path);
      if (!previous) diffs.push({ entityId, path, op: 'added' });
      else if (previous.derived || previous.shape !== field.shape) diffs.push({ entityId, path, op: 'changed' });
    }
  }
  return diffs;
}

function fieldsByEntity(domain: Record<string, unknown>): Map<string, Map<string, { derived: boolean; shape: string }>> {
  const out = new Map<string, Map<string, { derived: boolean; shape: string }>>();
  const entities = domain.entities;
  if (!Array.isArray(entities)) return out;
  const platform = new Set<string>();
  for (const entity of entities) {
    if (!entity || typeof entity !== 'object') continue;
    const record = entity as { entityId?: unknown; definition?: unknown };
    const data = definitionData(record.definition);
    const entityId = typeof record.entityId === 'string' && record.entityId
      ? record.entityId
      : typeof data?.entityId === 'string' ? data.entityId : '';
    if (entityId && data?.storageTarget === 'mdm') platform.add(entityId);
  }
  for (const entity of entities) {
    if (!entity || typeof entity !== 'object') continue;
    const record = entity as { entityId?: unknown; definition?: unknown };
    const data = definitionData(record.definition);
    const entityId = typeof record.entityId === 'string' && record.entityId
      ? record.entityId
      : typeof data?.entityId === 'string' ? data.entityId : '';
    if (!entityId || !data) continue;
    const fields = new Map<string, { derived: boolean; shape: string }>();
    collectFields(data.fields, '', fields, platform);
    out.set(entityId, fields);
  }
  return out;
}

function definitionData(definition: unknown): Record<string, unknown> | null {
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) return null;
  const data = (definition as { data?: unknown }).data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return data as Record<string, unknown>;
}

function collectFields(nodes: unknown, prefix: string, out: Map<string, { derived: boolean; shape: string }>, platform: ReadonlySet<string>): void {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const rec = node as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name : '';
    if (!name) continue;
    const path = prefix ? `${prefix}.${name}` : name;
    const shape: Record<string, unknown> = {};
    for (const key of SHAPE_KEYS) shape[key] = rec[key];
    const ref = typeof rec.ref === 'string' ? rec.ref : '';
    const type = typeof rec.type === 'string' ? rec.type : '';
    const filledBy = rec.filledBy;
    const userDoesNotSend = filledBy === 'system' || filledBy === 'platform' || filledBy === 'module';
    const system = userDoesNotSend && serverFillsField({ type, ref }, platform.has(ref));
    out.set(path, { derived: rec.derived === true || system, shape: JSON.stringify(shape) });
    if (Array.isArray(rec.fields)) collectFields(rec.fields, path, out, platform);
  }
}

function transitionPayloads(domain: Record<string, unknown>): Map<string, Map<string, readonly unknown[]>> {
  const out = new Map<string, Map<string, readonly unknown[]>>();
  const entities = domain.entities;
  if (!Array.isArray(entities)) return out;
  for (const entity of entities) {
    if (!entity || typeof entity !== 'object') continue;
    const record = entity as { entityId?: unknown; definition?: unknown };
    const data = definitionData(record.definition);
    const entityId = typeof record.entityId === 'string' && record.entityId
      ? record.entityId
      : typeof data?.entityId === 'string' ? data.entityId : '';
    if (!entityId || !data || !Array.isArray(data.transitions)) continue;
    const byId = new Map<string, readonly unknown[]>();
    for (const item of data.transitions) {
      if (!item || typeof item !== 'object') continue;
      const transition = item as { transitionId?: unknown; payload?: unknown };
      if (typeof transition.transitionId !== 'string' || !transition.transitionId) continue;
      byId.set(transition.transitionId, Array.isArray(transition.payload) ? transition.payload : []);
    }
    out.set(entityId, byId);
  }
  return out;
}

function usecaseWrite(source: string): UsecaseWrite | null {
  const parsed = definitionOrNull(source);
  const data = parsed?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const record = data as { entityId?: unknown; operation?: unknown; transitionRef?: unknown };
  if (typeof record.entityId !== 'string' || typeof record.operation !== 'string') return null;
  return {
    entityId: record.entityId,
    operation: record.operation,
    transitionRef: typeof record.transitionRef === 'string' ? record.transitionRef : '',
  };
}

function writesEntity(data: UsecaseWrite, transitions: Map<string, Map<string, readonly unknown[]>>): boolean {
  if (data.operation === 'create' || data.operation === 'update') return true;
  if (data.operation !== 'transition' || !data.transitionRef) return false;
  const payload = transitions.get(data.entityId)?.get(data.transitionRef);
  return !!payload && payload.length > 0;
}

function noteFor(diffs: readonly DraftFieldDiff[], entityId: string): string {
  const mine = diffs.filter(diff => diff.entityId === entityId).sort((left, right) => left.path.localeCompare(right.path));
  const picked = mine.find(diff => diff.op === 'added') || mine[0];
  if (!picked) return '';
  const label = picked.op === 'added' ? 'new field' : 'changed field';
  return `${label} ${picked.entityId}.${picked.path}`;
}

async function markCitedFields(moduleName: string, rows: UnitRow[], oldFiles: readonly ListedFile[]): Promise<void> {
  const hits = await fieldHits(moduleName);
  if (hits.length === 0) return;
  const byRel = new Map(oldFiles.map(file => [file.rel, file]));
  for (const row of rows) {
    if (row.verdict !== 'igual') continue;
    const sourceRel = row.rel.replace(/\.defs\.ts$/u, '.ts');
    const testRel = row.rel.includes('/controllers/') ? sourceRel.replace(/\.ts$/u, '.test.ts') : '';
    const source = await textOf(byRel.get(sourceRel));
    const test = testRel ? await textOf(byRel.get(testRel)) : '';
    const cited = hits.find(hit => citesWholeWord(source, hit.segment) || citesWholeWord(test, hit.segment));
    if (!cited) continue;
    row.verdict = 'mudou';
    row.citeField = { field: cited.segment, op: cited.op };
  }
}

async function textOf(file: ListedFile | undefined): Promise<string> {
  if (!file) return '';
  return readSourceText(file.info);
}

interface FieldHit { segment: string; op: 'removed' | 'changed' }

async function fieldHits(moduleName: string): Promise<FieldHit[]> {
  const info = changeEffortOf(moduleName);
  if (!fileExists(info)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readSourceText(info));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`agentNewReleaseL1 could not read changeEffort.json for field cites: ${reason}`);
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
  const items = (parsed as { request?: { items?: unknown } }).request?.items;
  if (!Array.isArray(items)) return [];
  const hits: FieldHit[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { kind?: unknown; op?: unknown; before?: unknown; after?: unknown; changeId?: unknown };
    if (rec.kind !== 'field') continue;
    const fieldId = fieldIdOf(rec);
    const segment = lastSegment(fieldId);
    if (!segment) continue;
    if (rec.op === 'removed') {
      hits.push({ segment, op: 'removed' });
      continue;
    }
    if (rec.op === 'changed' && shapeChanged(rec.before, rec.after)) hits.push({ segment, op: 'changed' });
  }
  return hits;
}

function fieldIdOf(rec: { before?: unknown; changeId?: unknown }): string {
  const before = rec.before && typeof rec.before === 'object' && !Array.isArray(rec.before)
    ? (rec.before as { fieldId?: unknown }).fieldId
    : undefined;
  if (typeof before === 'string' && before) return before;
  const changeId = typeof rec.changeId === 'string' ? rec.changeId : '';
  return changeId.startsWith('field:') ? changeId.slice('field:'.length) : changeId;
}

function lastSegment(path: string): string {
  const dot = path.lastIndexOf('.');
  return dot < 0 ? path : path.slice(dot + 1);
}

function citesWholeWord(text: string, segment: string): boolean {
  if (!segment || !text) return false;
  const escaped = segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Za-z0-9_$])${escaped}([^A-Za-z0-9_$]|$)`).test(text);
}

function shapeChanged(before: unknown, after: unknown): boolean {
  const left = before && typeof before === 'object' && !Array.isArray(before) ? before as Record<string, unknown> : {};
  const right = after && typeof after === 'object' && !Array.isArray(after) ? after as Record<string, unknown> : {};
  return SHAPE_KEYS.some(key => JSON.stringify(left[key]) !== JSON.stringify(right[key]));
}

function onModule(info: Ns5FileInfo, from: string, to: string): Ns5FileInfo {
  const folder = info.folder === from ? to : `${to}${info.folder.slice(from.length)}`;
  return { project: info.project, level: 1, folder, shortName: info.shortName, extension: info.extension };
}

function listedOf(file: mls.stor.IFileInfo, root: string): ListedFile | null {
  const info = asInfo(file);
  const folder = info.folder;
  if (folder !== root && !folder.startsWith(`${root}/`)) return null;
  const tail = folder === root ? '' : folder.slice(root.length + 1);
  const rel = tail ? `${tail}/${info.shortName}${info.extension}` : `${info.shortName}${info.extension}`;
  return { info, rel };
}

function storeKey(info: Ns5FileInfo): string {
  return `${info.project}|${info.level}|${info.folder}|${info.shortName}|${info.extension}`;
}

function defsFile(moduleName: string, shortName: string): Ns5FileInfo {
  return {
    project: moduleFile(moduleName).project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1`,
    shortName,
    extension: '.json',
  };
}

function preparedFile(moduleName: string): Ns5FileInfo {
  return {
    project: moduleFile(moduleName).project,
    level: 1,
    folder: `${moduleName}_old/pipeline/agentNewReleaseL1`,
    shortName: 'prepared',
    extension: '.json',
  };
}

function l4File(moduleName: string, tail: string, shortName: string): Ns5FileInfo {
  const base = moduleFile(moduleName);
  return { project: base.project, level: 4, folder: `${base.folder}/${tail}`, shortName, extension: '.json' };
}

function changeEffortOf(moduleName: string): Ns5FileInfo {
  const base = moduleFile(moduleName);
  return { project: base.project, level: base.level, folder: `${base.folder}/pool/l4`, shortName: 'changeEffort', extension: '.json' };
}

function savedFile(moduleName: string, tail: string, shortName: string): Ns5FileInfo {
  const base = moduleFile(moduleName);
  return {
    project: base.project,
    level: 1,
    folder: `${moduleName}_old/pipeline/agentNewReleaseL1/saved/l4/${base.folder}/${tail}`,
    shortName,
    extension: '.json',
  };
}

function listUnder(project: number, rootFolder: string): mls.stor.IFileInfo[] {
  const files: mls.stor.IFileInfo[] = [];
  for (const file of Object.values(mls.stor.files || {})) {
    if (!file || file.status === 'deleted') continue;
    if (Number(file.project) !== project || Number(file.level) !== 1) continue;
    const folder = String(file.folder || '');
    if (folder !== rootFolder && !folder.startsWith(`${rootFolder}/`)) continue;
    if (!file.shortName || !file.extension) continue;
    files.push(file);
  }
  return files;
}

function asInfo(file: mls.stor.IFileInfo): Ns5FileInfo {
  return {
    project: Number(file.project),
    level: Number(file.level) as 1,
    folder: String(file.folder || ''),
    shortName: String(file.shortName),
    extension: String(file.extension),
  };
}
