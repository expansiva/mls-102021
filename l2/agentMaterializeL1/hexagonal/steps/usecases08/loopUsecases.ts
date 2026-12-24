/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/loopUsecases.ts" enhancement="_blank"/>

import { m12AgentInteraction } from '/_102021_/l2/agentMaterializeL1/helpers/m12Alias.js';
import { stepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { ATTEMPTS_PER_UNIT, askUnit, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';
import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import type { L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { emitUsecaseFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseTypes.js';
import { adapterDefRefs, derivedFieldRefs, parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { checkUsecaseAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/checkUsecase.js';
import { ANSWER_TOOL, checkStageUsecase, cursorPortKeys, emitStageNotGenerated, emitStageUsecaseFile, isStageUsecase, readUsecaseAnswer, refusalTexts, stageEntitiesOf, stageUsecasePackage, typesTextOf, usesMoney, STAGE_USECASE_SCHEMA_V3, usecasePackage, type StageUsecaseDef, type UsecaseAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

export { ANSWER_SCHEMA, ANSWER_TOOL } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/usecasePackage.js';

export const MAX_PARALLEL = 10;
/** Four waves so the 4th tsc refusal of a stage use case still runs. */
export const MAX_WAVES = 4;
/** tsc refusals on one stage use case. The 3rd call uses `reasoning`; the 4th refusal is `notGenerated`. */
export const COMPILE_STOP = 4;
export const COMPILE_REASONING_AFTER = 2;

const PROMPT_FOLDER = 'usecases08';

/** The fan-out child picks the alias. Two tsc refusals of a stage use case select `reasoning`. */
export function promptFor(alias: 'code' | 'reasoning'): string {
  const prompt = stepPrompt(PROMPT_FOLDER);
  if (alias === 'code') return prompt;
  return prompt.replace('<!-- modelType: code -->', '<!-- modelType: reasoning -->');
}
/** The cost ceiling of a round, in USD, when the command gives none. */
export const DEFAULT_MAX_COST = 3;
export const PROGRESS_TITLE = '{{completed}}/{{total}} use cases, failed {{failed}}';

export interface UnitFile {
  defHash: string;
  /** Prompts sent for this def. The child counts it before the prompt leaves, so a call in flight is visible. */
  calls: number;
  /** Answers read. */
  attempts: number;
  status: 'pending' | 'repair' | 'accepted' | 'failed' | 'stopped';
  problems: string[];
  /** What the last answer was, so that a repair shows it back with the exact errors. */
  body: string;
  helpers: string;
  unexplained: string[];
  cost: number;
  model: string;
  /** tsc refusals of a stage use case. Absent on the older record. */
  compileAttempts?: number;
  /** Set when the 4th tsc refusal wrote the declared error. The report shows it. */
  reportNote?: string;
  /** The task that last asked this record. A failure note of another task is work again. */
  runTask?: string;
  /** The failure note is kept while the use case is asked again, until an answer closes it. */
  retrying?: boolean;
}

export interface RunFile {
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  cost: number;
  maxCost: number;
  stoppedBy: string;
}

const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/usecases/_run.json`;
const unitRef = (moduleName: string, name: string): string => `${moduleName}/pipeline/agentMaterializeL1/usecases/${name}.json`;
export const usecaseFileRef = (moduleName: string, name: string): string => `${moduleName}/layer_2_application/usecases/${name}.ts`;

async function readJson<T>(io: EndpointsIo, ref: string): Promise<T | null> {
  const text = await io.read(ref);
  if (text === null) return null;
  try { return JSON.parse(text) as T; } catch { return null; }
}
const writeJson = (io: EndpointsIo, ref: string, value: unknown): Promise<void> => io.write(ref, `${JSON.stringify(value, null, 2)}\n`);

export interface UsecaseDefs {
  defs: Map<string, { def: L1UsecaseDef | StageUsecaseDef; hash: string }>;
}

/** d1_547. A def this loader cannot read stops with its file and version: skipping it would leave the route as not generated, in silence. */
export async function loadUsecaseDefs(io: EndpointsIo, moduleName: string): Promise<UsecaseDefs> {
  const defs = new Map<string, { def: L1UsecaseDef | StageUsecaseDef; hash: string }>();
  for (const ref of (await io.list(`${moduleName}/layer_2_application/usecases`)).filter(item => item.endsWith('.defs.ts'))) {
    const text = (await io.read(ref)) ?? '';
    const parsed = parseDefsText(text) as { artifactType?: unknown; schemaVersion?: unknown; usecaseId?: unknown } | null;
    if (!parsed) throw new Error(`use case def ${ref} could not be read`);
    if (isStageUsecase(parsed)) {
      const def: StageUsecaseDef = parsed.schemaVersion === STAGE_USECASE_SCHEMA_V3 ? { ...parsed, types: typesTextOf(text) } : parsed;
      defs.set(def.name, { def, hash: packageHash(JSON.stringify(def)) });
      continue;
    }
    if (parsed.artifactType !== 'l1Usecase') continue;
    const version = typeof parsed.schemaVersion === 'string' ? parsed.schemaVersion : '';
    const older = typeof parsed.usecaseId === 'string' && parsed.usecaseId !== '' && (!version || /-d1v\d+$/u.test(version));
    if (older) {
      const def = parsed as unknown as L1UsecaseDef;
      defs.set(def.usecaseId, { def, hash: packageHash(JSON.stringify(def)) });
    } else throw new Error(`use case def ${ref} has a version this materializer does not read: ${version || '(none)'}`);
  }
  return { defs };
}

const fresh = (hash: string): UnitFile => ({ defHash: hash, calls: 0, attempts: 0, status: 'pending', problems: [], body: '', helpers: '', unexplained: [], cost: 0, model: '' });

/** The record of a use case for its def as it is now: a def that changed starts from zero. */
export async function readUnit(io: EndpointsIo, moduleName: string, name: string, hash: string): Promise<UnitFile> {
  const saved = await readJson<UnitFile>(io, unitRef(moduleName, name));
  return saved && saved.defHash === hash ? saved : fresh(hash);
}

export function waveUnit(name: string, unit: UnitFile): WaveUnit {
  return { name, status: unit.status, calls: unit.calls, attempts: unit.attempts };
}

export interface UsecaseWork {
  name: string;
  pending: boolean;
  reason: string;
}

/** `onlyUnits` reopens the named use cases on the first wave (`reopenNamed`). A later wave leaves them closed. */
export interface NamedUnits {
  onlyUnits?: readonly string[];
  reopenNamed?: boolean;
  dry?: boolean;
  taskId?: string;
}

const failureNoted = (unit: UnitFile | null): boolean => unit?.reportNote?.startsWith('notGenerated:') === true;

function namedOpen(name: string, only: string | undefined, pick?: NamedUnits): boolean {
  return only === name || (pick?.reopenNamed === true && (pick.onlyUnits ?? []).includes(name));
}

/**
 * A failure record (`notGenerated:`) of another task is work again, with the file on disk. A def that says `notGenerated` is never asked.
 * What the round has to ask, and why the rest is not asked. `force` asks again what exists, what failed and what stopped. `onlyUnits` does the same for each named use case, on the first wave only. */
export async function usecaseWork(io: EndpointsIo, moduleName: string, force: boolean, only?: string, pick?: NamedUnits): Promise<UsecaseWork[]> {
  const { defs } = await loadUsecaseDefs(io, moduleName);
  const rows: UsecaseWork[] = [];
  for (const [name, { def, hash }] of [...defs].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    if (only && only !== name) continue;
    const unit = await readUnit(io, moduleName, name, hash);
    const recorded = await readJson<UnitFile>(io, unitRef(moduleName, name));
    const exists = (await io.read(usecaseFileRef(moduleName, name))) !== null;
    const open = namedOpen(name, only, pick);
    const refusedByDef = isStageUsecase(def) && def.notGenerated === true;
    const retry = !refusedByDef && failureNoted(recorded) && (recorded?.retrying === true || (recorded?.runTask ?? '') !== (pick?.taskId ?? ''));
    if (exists && !force && !open && !retry) {
      const stale = recorded && recorded.defHash !== hash;
      rows.push({ name, pending: false, reason: stale ? `kept: file exists (def changed since it was written: ${usecaseFileRef(moduleName, name)} is old; ask for it to be redone)` : 'kept: file exists' });
    } else if (refusedByDef && !force && !open) rows.push({ name, pending: false, reason: 'not asked: the def says notGenerated' });
    else if (unit.status === 'stopped' && !force && !open) rows.push({ name, pending: false, reason: `stopped: the def does not explain ${unit.unexplained.join(', ')}` });
    else if (unit.status === 'failed' && !force && !open) rows.push({ name, pending: false, reason: 'failed: not asked again (force opens it)' });
    else rows.push({ name, pending: true, reason: pick?.dry && (pick.onlyUnits ?? []).includes(name) ? 'would reopen: named in only' : 'pending' });
  }
  return rows;
}

/**
 * A stage use case already `failed` or `stopped`, with no `.ts`, becomes the declared stub.
 * An `accepted` record whose note is `notGenerated:` and whose `.ts` is not that stub is rewritten
 * from the note, with no model call. A def marked `notGenerated` was written by the model and stays.
 * `pending` and `repair` stay as they are. The older def shape has no stub.
 */
export async function stubClosedStage(io: EndpointsIo, project: number, moduleName: string): Promise<void> {
  const { defs } = await loadUsecaseDefs(io, moduleName);
  for (const [name, { def, hash }] of defs) {
    if (!isStageUsecase(def)) continue;
    const ref = usecaseFileRef(moduleName, name);
    const text = await io.read(ref);
    if (text === null) {
      const unit = await readUnit(io, moduleName, name, hash);
      if (def.notGenerated !== true && unit.status !== 'failed' && unit.status !== 'stopped') continue;
      await writeStageStub(io, project, moduleName, name, def, unit, def.notGenerated === true ? ['the def says notGenerated'] : unit.problems);
      continue;
    }
    if (def.notGenerated === true) continue;
    const unit = await readUnit(io, moduleName, name, hash);
    if (unit.status !== 'accepted') continue;
    const prefix = `notGenerated: ${name}: `;
    const note = unit.reportNote ?? '';
    if (!note.startsWith(prefix)) continue;
    const next = emitStageNotGenerated(def, project, moduleName, note.slice(prefix.length));
    if (text === next) continue;
    await io.write(ref, next);
  }
}

async function writeStageStub(
  io: EndpointsIo,
  project: number,
  moduleName: string,
  name: string,
  def: StageUsecaseDef,
  base: UnitFile,
  problems: string[],
): Promise<AcceptResult> {
  const reason = problems.join(' ');
  const reportNote = `notGenerated: ${name}: ${reason}`;
  await io.write(usecaseFileRef(moduleName, name), emitStageNotGenerated(def, project, moduleName, reason));
  await writeJson(io, unitRef(moduleName, name), { ...base, status: 'accepted', problems, reportNote, retrying: undefined });
  return { outcome: 'accepted', attempts: base.attempts, problems: [reportNote] };
}

export async function openRun(io: EndpointsIo, moduleName: string, taskId: string, limit: number, maxCost: number): Promise<void> {
  await writeJson(io, runRef(moduleName), { taskId, active: true, limit, calls: 0, cost: 0, maxCost, stoppedBy: '' } satisfies RunFile);
}

export async function readRun(io: EndpointsIo, moduleName: string): Promise<RunFile | null> {
  return readJson<RunFile>(io, runRef(moduleName));
}

/**
 * Prompts that still count as sent. `calls > attempts` is in flight only while this task's `_run.json` is active.
 * Any other run is a call whose answer will never arrive: the decision sees `calls === attempts` (d1_508 s2).
 */
export function callsForDecision(calls: number, attempts: number, run: RunFile | null, taskId: string): number {
  if (calls <= attempts) return calls;
  if (run?.active === true && run.taskId !== '' && run.taskId === taskId) return calls;
  return attempts;
}

/** Writes the decision above onto the record, so the next run does not see a call that already ended. */
export async function releaseLostCall(io: EndpointsIo, moduleName: string, name: string, taskId: string): Promise<void> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  if (!found) return;
  const unit = await readUnit(io, moduleName, name, found.hash);
  const seen = callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId);
  if (seen === unit.calls) return;
  await writeJson(io, unitRef(moduleName, name), { ...unit, calls: seen });
}

export async function roundRoom(io: EndpointsIo, moduleName: string): Promise<number> {
  const run = await readJson<RunFile>(io, runRef(moduleName));
  return run ? run.limit - run.calls : Number.MAX_SAFE_INTEGER;
}

export type CallGate = 'call' | 'limit' | 'cost' | 'idle';

/** Counts one call that is about to happen. The task id is stored on the first counted step. */
export async function gateCall(io: EndpointsIo, moduleName: string, taskId: string): Promise<CallGate> {
  const read = await readJson<RunFile>(io, runRef(moduleName));
  if (!read || !read.active) return read?.stoppedBy === 'cost' ? 'cost' : read?.stoppedBy === 'callLimit' ? 'limit' : 'idle';
  if (read.taskId && taskId && read.taskId !== taskId) return 'idle';
  const run = read.taskId || !taskId ? read : { ...read, taskId };
  if (run.cost >= run.maxCost) { await writeJson(io, runRef(moduleName), { ...run, active: false, stoppedBy: 'cost' }); return 'cost'; }
  if (run.calls >= run.limit) { await writeJson(io, runRef(moduleName), { ...run, active: false, stoppedBy: 'callLimit' }); return 'limit'; }
  await writeJson(io, runRef(moduleName), { ...run, calls: run.calls + 1 });
  return 'call';
}

/** Adds one paid answer to `_run.json`. At `maxCost` the round stops and the next call does not leave. */
export async function addCost(io: EndpointsIo, moduleName: string, cost: number): Promise<void> {
  if (!Number.isFinite(cost) || cost <= 0) return;
  const run = await readJson<RunFile>(io, runRef(moduleName));
  if (!run) return;
  const next = { ...run, cost: run.cost + cost };
  if (next.cost >= next.maxCost) {
    next.active = false;
    next.stoppedBy = 'cost';
  }
  await writeJson(io, runRef(moduleName), next);
}

export async function unitCounts(io: EndpointsIo, moduleName: string, name: string): Promise<WaveUnit | null> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  return found ? waveUnit(name, await readUnit(io, moduleName, name, found.hash)) : null;
}

export async function askUsecase(io: EndpointsIo, moduleName: string, name: string): Promise<'ask' | 'waiting' | 'exhausted'> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  if (!found) return 'ask';
  const unit = await readUnit(io, moduleName, name, found.hash);
  const cap = isStageUsecase(found.def) && (unit.compileAttempts ?? 0) > 0 ? COMPILE_STOP : ATTEMPTS_PER_UNIT;
  const verdict = askUnit(waveUnit(name, unit), cap);
  return verdict.ask ? 'ask' : verdict.why;
}

/** `reasoning` after two tsc refusals of this stage use case. The first two calls stay on `code`. */
export async function promptAlias(io: EndpointsIo, moduleName: string, name: string): Promise<'code' | 'reasoning'> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  if (!found || !isStageUsecase(found.def)) return 'code';
  const unit = await readUnit(io, moduleName, name, found.hash);
  return (unit.compileAttempts ?? 0) >= COMPILE_REASONING_AFTER ? 'reasoning' : 'code';
}

export async function countUsecaseCall(io: EndpointsIo, moduleName: string, name: string, taskId = ''): Promise<void> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  if (!found) return;
  const unit = await readUnit(io, moduleName, name, found.hash);
  await writeJson(io, unitRef(moduleName, name), { ...unit, calls: unit.calls + 1, runTask: taskId });
}

/**
 * The round starts a def from zero when it is asked on purpose (`only` or `force`), failed in an earlier run or has an accepted
 * record and no file; it keeps the history when it is only a repair. The failure note stays until an answer closes it.
 */
export async function resetUsecaseRound(io: EndpointsIo, moduleName: string, name: string, reopen: boolean, taskId = ''): Promise<void> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  if (!found) return;
  const unit = await readUnit(io, moduleName, name, found.hash);
  const saved = await readJson<UnitFile>(io, unitRef(moduleName, name));
  const noted = failureNoted(saved);
  if (!reopen && !noted && unit.status !== 'accepted') return;
  if (callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId) > unit.attempts) return;
  const retry = noted && saved ? { reportNote: saved.reportNote, retrying: true } : {};
  await writeJson(io, unitRef(moduleName, name), { ...fresh(found.hash), runTask: taskId, ...retry });
}

/** The facts of the module the package and the compiler need, read from its files. */
export async function moduleFacts(io: EndpointsIo, project: number, moduleName: string): Promise<{
  ports: Record<string, L1PortDef>;
  events: Array<{ eventId: string; entityId: string }>;
  rules: Record<string, string>;
  /** L4 field descriptions, by `<Entity>.<path>`. */
  fields: Record<string, string>;
  /** `userLanguage` of `module.defs.ts`. */
  userLanguage: string | undefined;
  siblings: Array<{ rel: string; text: string }>;
  missing: string[];
}> {
  const missing: string[] = [];
  const siblings: Array<{ rel: string; text: string }> = [];
  const ports: Record<string, L1PortDef> = {};
  const take = async (ref: string): Promise<string | null> => {
    const text = await io.read(ref);
    if (text === null) { missing.push(ref); return null; }
    siblings.push({ rel: ref.slice(`${moduleName}/`.length), text });
    return text;
  };
  for (const ref of (await io.list(`${moduleName}/layer_2_application/ports`)).filter(item => item.endsWith('Port.defs.ts'))) {
    const entity = ref.split('/').pop()!.replace(/Port\.defs\.ts$/u, '');
    const defText = await io.read(ref);
    const parsed = defText === null ? null : parseDefsText(defText) as L1PortDef | null;
    if (!parsed || parsed.artifactType !== 'l1Port') missing.push(ref);
    else ports[entity] = parsed;
    await take(ref.replace(/\.defs\.ts$/u, '.ts'));
  }
  for (const ref of await adapterDefRefs(io, moduleName)) await take(ref.replace(/\.defs\.ts$/u, '.ts'));
  for (const ref of (await io.list(`${moduleName}/layer_1_external/persistence`)).filter(item => item.endsWith('Table.defs.ts'))) await take(ref.replace(/\.defs\.ts$/u, '.ts'));
  await take(`${moduleName}/layer_1_external/assembly.ts`);
  // d1_547 s4: the assembly of a v3 module imports it; a module without it is not missing anything here.
  if ((await io.read(`${moduleName}/layer_1_external/refusalMessages.ts`)) !== null) await take(`${moduleName}/layer_1_external/refusalMessages.ts`);
  const integration = parseDefsText((await io.read(`l4/${moduleName}/integration.defs.ts`)) ?? '') as { outbound?: Array<{ kind?: string; event?: string; on?: string }> } | null;
  const events = (integration?.outbound ?? []).filter(item => item.kind === 'event' && item.event).map(item => ({ eventId: String(item.event), entityId: String(item.on ?? '').split('.')[0] ?? '' }));
  const rules = ((parseDefsText((await io.read(`l4/${moduleName}/rules.defs.ts`)) ?? '') as { rules?: Record<string, string> } | null)?.rules ?? {});
  const fields: Record<string, string> = {};
  for (const folder of [`l4/${moduleName}`, `l4/${moduleName}/ontology`]) {
    for (const ref of await io.list(folder)) {
      const entity = parseDefsText((await io.read(ref)) ?? '') as { entityId?: unknown; record?: { fields?: Record<string, unknown> } } | null;
      if (typeof entity?.entityId === 'string') fieldDescriptions(entity.entityId, entity.record?.fields ?? null, '', fields);
    }
  }
  const moduleDef = parseDefsText((await io.read(`l4/${moduleName}/module.defs.ts`)) ?? '') as { userLanguage?: unknown } | null;
  const userLanguage = typeof moduleDef?.userLanguage === 'string' ? moduleDef.userLanguage : undefined;
  void project;
  return { ports, events, rules, fields, userLanguage, siblings, missing };
}

/** Descriptions of the fields of one L4 entity, keyed `<Entity>.<path>`. A field with no description is left out. */
function fieldDescriptions(entityId: string, fields: Record<string, unknown> | null, prefix: string, out: Record<string, string>): void {
  if (!fields) return;
  for (const [name, raw] of Object.entries(fields)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    if (typeof row.type !== 'string') continue;
    const path = prefix ? `${prefix}.${name}` : name;
    if (typeof row.description === 'string' && row.description.trim()) out[`${entityId}.${path}`] = row.description;
    const nested = row.fields;
    fieldDescriptions(entityId, nested && typeof nested === 'object' && !Array.isArray(nested) ? nested as Record<string, unknown> : null, path, out);
  }
}

export const REPAIR_HEAD = 'Repair. The previous answer was refused:';

/** The text of one call: the package and, in a repair, the exact errors and the answer that earned them. */
export async function humanFor(io: EndpointsIo, project: number, moduleName: string, name: string): Promise<string> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  if (!found) throw new Error(`${name} is not a use case def of ${moduleName}`);
  const facts = await moduleFacts(io, project, moduleName);
  const text = isStageUsecase(found.def)
    ? await stageText(io, project, moduleName, found.def)
    : usecasePackage({ def: found.def, project, moduleName, ports: facts.ports, events: facts.events, rules: facts.rules, fields: facts.fields, userLanguage: facts.userLanguage });
  const unit = await readUnit(io, moduleName, name, found.hash);
  if (unit.status !== 'repair' || !unit.problems.length) return text;
  return `${text}\n\n# ${REPAIR_HEAD}\n${unit.problems.join('\n')}\n\n# The previous body\n\`\`\`ts\n${unit.body}\n\`\`\`\n\n# The previous helpers\n\`\`\`ts\n${unit.helpers}\n\`\`\``;
}

export type UsecaseCompiler = (input: { project: number; moduleName: string; usecaseRel: string; source: string; siblings: Array<{ rel: string; text: string }> }) => string;
let compiler: UsecaseCompiler = compileUsecaseTree;
export function useUsecaseCompiler(fn: UsecaseCompiler): void { compiler = fn; }
export function useRealUsecaseCompiler(): void { compiler = compileUsecaseTree; }

export interface AcceptResult {
  outcome: 'accepted' | 'repair' | 'failed' | 'stopped';
  attempts: number;
  problems: string[];
}

/** The cost line the host writes in the trace of an answered step. */
const TRACE_LINE = /provider:\s*\S+\s+model:\s*(\S+)[\s\S]*?cost:\$(\d+(?:\.\d+)?)/u;
export function traceCost(trace: readonly string[]): { model: string; cost: number } {
  let found = { model: '', cost: 0 };
  for (const line of trace) {
    const match = TRACE_LINE.exec(line);
    if (match && !/ERROR\(/u.test(line)) found = { model: match[1] ?? '', cost: Number(match[2]) };
  }
  return found;
}

interface StageBundle {
  l4ByEntity: Record<string, string>;
  rulesText: string;
  portsTs: Record<string, string>;
  domainTs: Record<string, string>;
  errorsTs: string;
  siblings: Array<{ rel: string; text: string }>;
  entities: string[];
}

async function stageBundle(io: EndpointsIo, moduleName: string, def: StageUsecaseDef): Promise<StageBundle> {
  const portsByArtifact: Record<string, string> = {};
  const portsTs: Record<string, string> = {};
  const siblings: Array<{ rel: string; text: string }> = [];
  for (const ref of (await io.list(`${moduleName}/layer_2_application/ports`)).filter(item => item.endsWith('Port.defs.ts'))) {
    const parsed = parseDefsText((await io.read(ref)) ?? '') as { artifactId?: string; data?: { entity?: string } } | null;
    if (parsed?.artifactId && parsed.data?.entity) portsByArtifact[parsed.artifactId] = parsed.data.entity;
    const tsRef = ref.replace(/\.defs\.ts$/u, '.ts');
    const ts = await io.read(tsRef);
    if (ts !== null) {
      const fileName = tsRef.split('/').pop() ?? tsRef;
      portsTs[fileName] = ts;
      siblings.push({ rel: tsRef.slice(`${moduleName}/`.length), text: ts });
    }
  }
  const indexRef = `${moduleName}/layer_2_application/ports/Ports.ts`;
  const index = await io.read(indexRef);
  if (index !== null) {
    portsTs['Ports.ts'] = index;
    siblings.push({ rel: 'layer_2_application/ports/Ports.ts', text: index });
  }
  const entities = stageEntitiesOf(def, portsByArtifact);
  const l4ByEntity: Record<string, string> = {};
  const domainTs: Record<string, string> = {};
  for (const entity of entities) {
    l4ByEntity[entity] = (await io.read(`l4/${moduleName}/ontology/${entity}.defs.ts`)) ?? '';
    const domainRef = `${moduleName}/layer_3_domain/entities/${entity}.ts`;
    const domain = await io.read(domainRef);
    if (domain !== null) {
      domainTs[`${entity}.ts`] = domain;
      siblings.push({ rel: `layer_3_domain/entities/${entity}.ts`, text: domain });
    }
  }
  const errorsTs = (await io.read(`${moduleName}/layer_3_domain/errors.ts`)) ?? '';
  if (errorsTs) siblings.push({ rel: 'layer_3_domain/errors.ts', text: errorsTs });
  const rulesText = (await io.read(`l4/${moduleName}/rules.defs.ts`)) ?? '';
  return { l4ByEntity, rulesText, portsTs, domainTs, errorsTs, siblings, entities };
}

async function stageText(io: EndpointsIo, project: number, moduleName: string, def: StageUsecaseDef): Promise<string> {
  const bundle = await stageBundle(io, moduleName, def);
  return stageUsecasePackage({
    def, project, moduleName,
    l4ByEntity: bundle.l4ByEntity,
    rulesText: bundle.rulesText,
    portsTs: bundle.portsTs,
    domainTs: bundle.domainTs,
    errorsTs: bundle.errorsTs,
  });
}

async function cursorFnsOf(io: EndpointsIo, moduleName: string): Promise<ReadonlySet<string>> {
  const rows: { entity?: unknown; functions?: unknown }[] = [];
  for (const ref of (await io.list(`${moduleName}/layer_2_application/ports`)).filter(item => item.endsWith('.defs.ts'))) {
    const parsed = parseDefsText((await io.read(ref)) ?? '') as { data?: { entity?: unknown; functions?: unknown } } | null;
    if (parsed?.data) rows.push(parsed.data);
  }
  return cursorPortKeys(rows);
}

async function acceptStage(
  io: EndpointsIo,
  project: number,
  moduleName: string,
  name: string,
  def: StageUsecaseDef,
  hash: string,
  base: UnitFile,
  answer: UsecaseAnswer,
  refuse: (problems: string[], answer?: UsecaseAnswer) => Promise<AcceptResult>,
): Promise<AcceptResult> {
  void hash;
  const conferred = checkStageUsecase(def, answer, await cursorFnsOf(io, moduleName));
  if (conferred.length) return refuse(conferred, answer);
  const bundle = await stageBundle(io, moduleName, def);
  const absent = bundle.entities.filter(entity => !bundle.domainTs[`${entity}.ts`]);
  if (absent.length) return refuse([`the type of ${absent.join(', ')} is not written yet`], answer);
  const source = emitStageUsecaseFile(def, project, moduleName, answer.body, answer.helpers, usesMoney(def, bundle.l4ByEntity));
  const errors = compiler({ project, moduleName, usecaseRel: `layer_2_application/usecases/${name}.ts`, source, siblings: bundle.siblings });
  if (errors) {
    const compileAttempts = (base.compileAttempts ?? 0) + 1;
    const problems = errors.split('\n').filter(Boolean);
    if (compileAttempts >= COMPILE_STOP) {
      const reason = problems.join(' ');
      const reportNote = `notGenerated: ${name}: ${reason}`;
      await io.write(usecaseFileRef(moduleName, name), emitStageNotGenerated(def, project, moduleName, reason));
      await writeJson(io, unitRef(moduleName, name), { ...base, retrying: undefined, status: 'accepted', problems: [], compileAttempts, reportNote, body: answer.body, helpers: answer.helpers });
      return { outcome: 'accepted', attempts: base.attempts, problems: [reportNote] };
    }
    await writeJson(io, unitRef(moduleName, name), { ...base, status: 'repair', problems, compileAttempts, body: answer.body, helpers: answer.helpers });
    return { outcome: 'repair', attempts: base.attempts, problems };
  }
  await io.write(usecaseFileRef(moduleName, name), source);
  await writeJson(io, unitRef(moduleName, name), { ...base, reportNote: undefined, retrying: undefined, status: 'accepted', problems: [], body: answer.body, helpers: answer.helpers, compileAttempts: base.compileAttempts ?? 0 });
  return { outcome: 'accepted', attempts: base.attempts, problems: [] };
}

/**
 * The answer of one use case: read, conferred by code, joined, compiled; the file is written only when all of it holds. A problem is kept with its exact text for the repair.
 * An answer that names a field the def does not explain STOPS the unit (the def is what gets fixed), it is not repaired.
 */
export async function acceptUsecase(io: EndpointsIo, project: number, moduleName: string, name: string, payload: unknown, trace: readonly string[]): Promise<AcceptResult> {
  const found = (await loadUsecaseDefs(io, moduleName)).defs.get(name);
  if (!found) return { outcome: 'failed', attempts: 0, problems: [`${name} is not a use case def of ${moduleName}`] };
  const unit = await readUnit(io, moduleName, name, found.hash);
  const paid = traceCost(trace);
  await addCost(io, moduleName, paid.cost);
  const base: UnitFile = { ...unit, attempts: unit.attempts + 1, cost: unit.cost + paid.cost, model: paid.model || unit.model };
  const refuse = async (problems: string[], answer?: UsecaseAnswer): Promise<AcceptResult> => {
    const failed = base.attempts >= ATTEMPTS_PER_UNIT;
    const recorded: UnitFile = { ...base, problems, ...(answer ? { body: answer.body, helpers: answer.helpers } : {}) };
    if (failed && isStageUsecase(found.def)) return writeStageStub(io, project, moduleName, name, found.def, recorded, problems);
    await writeJson(io, unitRef(moduleName, name), { ...recorded, status: failed ? 'failed' : 'repair' });
    return { outcome: failed ? 'failed' : 'repair', attempts: base.attempts, problems };
  };
  let answer: UsecaseAnswer;
  try { answer = readUsecaseAnswer(payload); } catch (error) { return refuse([`no usable answer: ${error instanceof Error ? error.message : String(error)}`]); }
  if (answer.unexplained.length) {
    const problems = [`STOPPED ${name}: the def does not explain ${answer.unexplained.join(', ')}`];
    const recorded: UnitFile = { ...base, problems, unexplained: answer.unexplained, body: answer.body, helpers: answer.helpers };
    if (isStageUsecase(found.def)) return writeStageStub(io, project, moduleName, name, found.def, recorded, problems);
    await writeJson(io, unitRef(moduleName, name), { ...recorded, status: 'stopped' });
    return { outcome: 'stopped', attempts: base.attempts, problems };
  }
  if (isStageUsecase(found.def)) return acceptStage(io, project, moduleName, name, found.def, found.hash, base, answer, refuse);
  const conferred = checkUsecaseAnswer(found.def, answer, await derivedFieldRefs(io, moduleName));
  if (conferred.length) return refuse(conferred, answer);
  const facts = await moduleFacts(io, project, moduleName);
  if (facts.missing.length) return refuse([`the files of the module are not all in place: ${facts.missing.join(', ')} (run the steps of the ports, the adapters and the endpoints first)`], answer);
  const source = emitUsecaseFile(found.def, answer, project, moduleName, refusalTexts(facts));
  const errors = compiler({ project, moduleName, usecaseRel: `layer_2_application/usecases/${name}.ts`, source, siblings: facts.siblings });
  if (errors) return refuse(errors.split('\n').filter(Boolean), answer);
  await io.write(usecaseFileRef(moduleName, name), source);
  await writeJson(io, unitRef(moduleName, name), { ...base, reportNote: undefined, retrying: undefined, status: 'accepted', problems: [], body: answer.body, helpers: answer.helpers });
  return { outcome: 'accepted', attempts: base.attempts, problems: [] };
}

/** The use cases the round has to ask again (a refused answer with an attempt left). */
export async function repairList(io: EndpointsIo, moduleName: string): Promise<{ repair: string[]; report: string }> {
  const { defs } = await loadUsecaseDefs(io, moduleName);
  const lines: string[] = [];
  const repair: string[] = [];
  for (const [name, { hash }] of [...defs].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const unit = await readUnit(io, moduleName, name, hash);
    const note = unit.reportNote ? `\n    ${unit.reportNote}` : '';
    lines.push(`${name}: ${unit.status} (calls ${unit.calls}, answers ${unit.attempts}, cost ${unit.cost.toFixed(4)})${unit.problems.length && unit.status !== 'accepted' ? `\n    ${unit.problems.join('\n    ')}` : ''}${note}`);
    if (unit.status === 'repair' && unit.attempts < ATTEMPTS_PER_UNIT) repair.push(name);
  }
  return { repair, report: lines.join('\n') };
}

export function fanoutStep(agentName: string, planId: string, prompt: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0,
    interaction: m12AgentInteraction([`queued ${total} use cases with maxParallel=${MAX_PARALLEL}`]),
    stepTitle: PROGRESS_TITLE, status: 'in_progress', nextSteps: [], agentName, prompt, rags: [], onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: PROGRESS_TITLE },
    planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

export function joinStep(agentName: string, planId: string, dependsOn: string, prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0, interaction: null, stepTitle: 'Join the use cases', status: 'waiting_dependency', nextSteps: [], agentName, prompt, rags: [],
    planning: { planId, dependsOn: [dependsOn], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

export { ANSWER_TOOL as TOOL_NAME };
