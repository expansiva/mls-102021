/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.ts" enhancement="_blank"/>

import { m12AgentInteraction } from '/_102021_/l2/agentMaterializeL1/helpers/m12Alias.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { ATTEMPTS_PER_UNIT, askUnit, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';
import type { L1PortDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import type { L1DerivedDef } from '/_102021_/l2/helpers/l1Defs/derivedDef.js';
import { compileUsecaseTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/usecaseCompile.js';
import { emitDerivedFile } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/derivedEmitter.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import type { EndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/runEndpoints.js';
import { fieldsFromDomainText } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import { checkDerivedBody, recordFieldPaths } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/checkDerivedBody.js';
import { derivedPackage, readDerivedAnswer, type DerivedAnswer } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derivedPackage.js';

export { ANSWER_SCHEMA, ANSWER_TOOL } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/derivedPackage.js';

export const MAX_PARALLEL = 10;
export const MAX_WAVES = 3;
/** The cost ceiling of a round, in USD, when the command gives none. */
export const DEFAULT_MAX_COST = 3;
export const PROGRESS_TITLE = '{{completed}}/{{total}} derived, failed {{failed}}';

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

const runRef = (moduleName: string): string => `${moduleName}/pipeline/agentMaterializeL1/derived/_run.json`;
const unitRef = (moduleName: string, entityId: string): string => `${moduleName}/pipeline/agentMaterializeL1/derived/${entityId}.json`;
export const derivedFileRef = (moduleName: string, entityId: string): string => `${moduleName}/layer_2_application/derived/${entityId}Derived.ts`;

async function readJson<T>(io: EndpointsIo, ref: string): Promise<T | null> {
  const text = await io.read(ref);
  if (text === null) return null;
  try { return JSON.parse(text) as T; } catch { return null; }
}
const writeJson = (io: EndpointsIo, ref: string, value: unknown): Promise<void> => io.write(ref, `${JSON.stringify(value, null, 2)}\n`);

export interface DerivedDefs {
  defs: Map<string, { def: L1DerivedDef; hash: string }>;
}

export async function loadDerivedDefs(io: EndpointsIo, moduleName: string): Promise<DerivedDefs> {
  const defs = new Map<string, { def: L1DerivedDef; hash: string }>();
  for (const ref of (await io.list(`${moduleName}/layer_2_application/derived`)).filter(item => item.endsWith('Derived.defs.ts'))) {
    const text = await io.read(ref);
    const def = parseDefsText(text ?? '') as L1DerivedDef | null;
    if (def?.artifactType === 'l1Derived' && def.entityId) defs.set(def.entityId, { def, hash: packageHash(JSON.stringify(def)) });
  }
  return { defs };
}

const fresh = (hash: string): UnitFile => ({ defHash: hash, calls: 0, attempts: 0, status: 'pending', problems: [], body: '', helpers: '', unexplained: [], cost: 0, model: '' });

/** The record of an entity for its def as it is now. The hash only resets this record; it never decides to rewrite the `.ts`. */
export async function readUnit(io: EndpointsIo, moduleName: string, entityId: string, hash: string): Promise<UnitFile> {
  const saved = await readJson<UnitFile>(io, unitRef(moduleName, entityId));
  return saved && saved.defHash === hash ? saved : fresh(hash);
}

/** `force` or `only` asks again: the record of the entity starts over, unless a call is still in flight. */
export async function resetDerivedRound(io: EndpointsIo, moduleName: string, entityId: string, reopen: boolean, taskId = ''): Promise<void> {
  const found = (await loadDerivedDefs(io, moduleName)).defs.get(entityId);
  if (!found || !reopen) return;
  const unit = await readUnit(io, moduleName, entityId, found.hash);
  if (callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId) > unit.attempts) return;
  await writeJson(io, unitRef(moduleName, entityId), fresh(found.hash));
}

export function waveUnit(entityId: string, unit: UnitFile): WaveUnit {
  return { name: entityId, status: unit.status, calls: unit.calls, attempts: unit.attempts };
}

export interface DerivedWork {
  name: string;
  pending: boolean;
  reason: string;
}

/** `onlyUnits` reopens the named entities on the first wave (`reopenNamed`). A later wave leaves them closed. */
export interface NamedUnits {
  onlyUnits?: readonly string[];
  reopenNamed?: boolean;
  dry?: boolean;
}

function namedOpen(name: string, only: string | undefined, pick?: NamedUnits): boolean {
  return only === name || (pick?.reopenNamed === true && (pick.onlyUnits ?? []).includes(name));
}

/**
 * What the round has to ask. A `<Entity>Derived.ts` that exists is not made again (Wagner, 25/10): no hash, date or receipt.
 * A def with no `computed` field is not asked: the assembly already fills `platform` and `gap`. `force` does not reopen it.
 * `force` asks again what exists, what failed and what stopped. `only` is the entity id (`onlyFunction`).
 * `onlyUnits` does the same for each named entity, on the first wave only.
 */
export async function derivedWork(io: EndpointsIo, moduleName: string, force: boolean, only?: string, pick?: NamedUnits): Promise<DerivedWork[]> {
  const { defs } = await loadDerivedDefs(io, moduleName);
  const rows: DerivedWork[] = [];
  for (const [name, { def, hash }] of [...defs].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    if (only && only !== name) continue;
    if (!def.fields.some(field => field.answer === 'computed')) {
      rows.push({ name, pending: false, reason: 'kept: no computed field' });
      continue;
    }
    const unit = await readUnit(io, moduleName, name, hash);
    const exists = (await io.read(derivedFileRef(moduleName, name))) !== null;
    const open = namedOpen(name, only, pick);
    if (exists && !force && !open) rows.push({ name, pending: false, reason: 'kept: file exists' });
    else if (unit.status === 'stopped' && !force && !open) rows.push({ name, pending: false, reason: `stopped: the def does not explain ${unit.unexplained.join(', ')}` });
    else if (unit.status === 'failed' && !force && !open) rows.push({ name, pending: false, reason: 'failed: not asked again (force opens it)' });
    else rows.push({ name, pending: true, reason: pick?.dry && (pick.onlyUnits ?? []).includes(name) ? 'would reopen: named in only' : 'pending' });
  }
  return rows;
}

export async function openRun(io: EndpointsIo, moduleName: string, taskId: string, limit: number, maxCost: number): Promise<void> {
  await writeJson(io, runRef(moduleName), { taskId, active: true, limit, calls: 0, cost: 0, maxCost, stoppedBy: '' } satisfies RunFile);
}

export async function readRun(io: EndpointsIo, moduleName: string): Promise<RunFile | null> {
  return readJson<RunFile>(io, runRef(moduleName));
}

/** `calls > attempts` is in flight only while this task's `_run.json` is active. Any other run counts as `calls === attempts` (d1_508 s2). */
export function callsForDecision(calls: number, attempts: number, run: RunFile | null, taskId: string): number {
  if (calls <= attempts) return calls;
  if (run?.active === true && run.taskId !== '' && run.taskId === taskId) return calls;
  return attempts;
}

/** Writes that decision onto the record, so the next run does not see a call that already ended. */
export async function releaseLostCall(io: EndpointsIo, moduleName: string, entityId: string, taskId: string): Promise<void> {
  const found = (await loadDerivedDefs(io, moduleName)).defs.get(entityId);
  if (!found) return;
  const unit = await readUnit(io, moduleName, entityId, found.hash);
  const seen = callsForDecision(unit.calls, unit.attempts, await readRun(io, moduleName), taskId);
  if (seen === unit.calls) return;
  await writeJson(io, unitRef(moduleName, entityId), { ...unit, calls: seen });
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
async function addCost(io: EndpointsIo, moduleName: string, cost: number): Promise<void> {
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

export async function unitCounts(io: EndpointsIo, moduleName: string, entityId: string): Promise<WaveUnit | null> {
  const found = (await loadDerivedDefs(io, moduleName)).defs.get(entityId);
  return found ? waveUnit(entityId, await readUnit(io, moduleName, entityId, found.hash)) : null;
}

export async function askDerived(io: EndpointsIo, moduleName: string, entityId: string): Promise<'ask' | 'waiting' | 'exhausted'> {
  const counts = await unitCounts(io, moduleName, entityId);
  if (!counts) return 'ask';
  const verdict = askUnit(counts);
  return verdict.ask ? 'ask' : verdict.why;
}

export async function countDerivedCall(io: EndpointsIo, moduleName: string, entityId: string): Promise<void> {
  const found = (await loadDerivedDefs(io, moduleName)).defs.get(entityId);
  if (!found) return;
  const unit = await readUnit(io, moduleName, entityId, found.hash);
  await writeJson(io, unitRef(moduleName, entityId), { ...unit, calls: unit.calls + 1 });
}

/** The facts the package and the compiler need: the port files the def cites and the text of the rules. */
export async function moduleFacts(io: EndpointsIo, project: number, moduleName: string): Promise<{
  ports: Record<string, L1PortDef>;
  /** `<Entity>Port.ts` text, for the record-field conference. The package does not read it. */
  portTexts: Record<string, string>;
  rules: Record<string, string>;
  siblings: Array<{ rel: string; text: string }>;
  missing: string[];
}> {
  const missing: string[] = [];
  const siblings: Array<{ rel: string; text: string }> = [];
  const ports: Record<string, L1PortDef> = {};
  const portTexts: Record<string, string> = {};
  for (const ref of (await io.list(`${moduleName}/layer_2_application/ports`)).filter(item => item.endsWith('Port.defs.ts'))) {
    const entity = ref.split('/').pop()!.replace(/Port\.defs\.ts$/u, '');
    const defText = await io.read(ref);
    const parsed = defText === null ? null : parseDefsText(defText) as L1PortDef | null;
    if (!parsed || parsed.artifactType !== 'l1Port') missing.push(ref);
    else ports[entity] = parsed;
    const ts = ref.replace(/\.defs\.ts$/u, '.ts');
    const text = await io.read(ts);
    if (text === null) { missing.push(ts); continue; }
    siblings.push({ rel: ts.slice(`${moduleName}/`.length), text });
    portTexts[entity] = text;
  }
  const rules = ((parseDefsText((await io.read(`l4/${moduleName}/rules.defs.ts`)) ?? '') as { rules?: Record<string, string> } | null)?.rules ?? {});
  void project;
  return { ports, portTexts, rules, siblings, missing };
}

export const REPAIR_HEAD = 'Repair. The previous answer was refused:';

/** The text of one call: the package and, in a repair, the exact errors and the answer that earned them. */
export async function humanFor(io: EndpointsIo, project: number, moduleName: string, entityId: string): Promise<string> {
  const found = (await loadDerivedDefs(io, moduleName)).defs.get(entityId);
  if (!found) throw new Error(`${entityId} is not a derived def of ${moduleName}`);
  const facts = await moduleFacts(io, project, moduleName);
  const text = derivedPackage({ def: found.def, project, moduleName, ports: facts.ports, rules: facts.rules });
  const unit = await readUnit(io, moduleName, entityId, found.hash);
  if (unit.status !== 'repair' || !unit.problems.length) return text;
  return `${text}\n\n# ${REPAIR_HEAD}\n${unit.problems.join('\n')}\n\n# The previous body\n\`\`\`ts\n${unit.body}\n\`\`\`\n\n# The previous helpers\n\`\`\`ts\n${unit.helpers}\n\`\`\``;
}

export type DerivedCompiler = (input: { project: number; moduleName: string; derivedRel: string; source: string; siblings: Array<{ rel: string; text: string }> }) => string;
let compiler: DerivedCompiler = (input) => compileUsecaseTree({ ...input, usecaseRel: input.derivedRel });
export function useDerivedCompiler(fn: DerivedCompiler): void { compiler = fn; }
export function useRealDerivedCompiler(): void { compiler = (input) => compileUsecaseTree({ ...input, usecaseRel: input.derivedRel }); }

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

/**
 * The answer of one derived def: read, conferred by code, joined, compiled. The file is written only when all of it holds.
 * A problem is kept with its exact text for the repair. An answer that names a field the def does not explain STOPS the unit.
 */
export async function acceptDerived(io: EndpointsIo, project: number, moduleName: string, entityId: string, payload: unknown, trace: readonly string[]): Promise<AcceptResult> {
  const found = (await loadDerivedDefs(io, moduleName)).defs.get(entityId);
  if (!found) return { outcome: 'failed', attempts: 0, problems: [`${entityId} is not a derived def of ${moduleName}`] };
  const unit = await readUnit(io, moduleName, entityId, found.hash);
  const paid = traceCost(trace);
  await addCost(io, moduleName, paid.cost);
  const base: UnitFile = { ...unit, attempts: unit.attempts + 1, cost: unit.cost + paid.cost, model: paid.model || unit.model };
  const refuse = async (problems: string[], answer?: DerivedAnswer): Promise<AcceptResult> => {
    const failed = base.attempts >= ATTEMPTS_PER_UNIT;
    await writeJson(io, unitRef(moduleName, entityId), { ...base, status: failed ? 'failed' : 'repair', problems, ...(answer ? { body: answer.body, helpers: answer.helpers } : {}) });
    return { outcome: failed ? 'failed' : 'repair', attempts: base.attempts, problems };
  };
  let answer: DerivedAnswer;
  try { answer = readDerivedAnswer(payload); } catch (error) { return refuse([`no usable answer: ${error instanceof Error ? error.message : String(error)}`]); }
  if (answer.unexplained.length) {
    const problems = [`STOPPED ${entityId}: the def does not explain ${answer.unexplained.join(', ')}`];
    await writeJson(io, unitRef(moduleName, entityId), { ...base, status: 'stopped', problems, unexplained: answer.unexplained, body: answer.body, helpers: answer.helpers });
    return { outcome: 'stopped', attempts: base.attempts, problems };
  }
  const facts = await moduleFacts(io, project, moduleName);
  const portName = `${entityId}Port`;
  const portText = facts.portTexts[entityId];
  // An empty field list turns the conference off. A missing port is the environment, not a bad answer: fail the unit, do not repair.
  const stopPort = async (why: string): Promise<AcceptResult> => {
    const problems = [`${portName}: ${why}`];
    await writeJson(io, unitRef(moduleName, entityId), { ...base, status: 'failed', problems, body: answer.body, helpers: answer.helpers });
    return { outcome: 'failed', attempts: base.attempts, problems };
  };
  if (!portText?.trim()) return stopPort('the port file is missing, so the record fields are not conferred');
  const domain = !new RegExp(String.raw`export interface ${entityId}Record\b`, 'u').test(portText);
  let recordPaths = recordFieldPaths(portText, entityId);
  if (recordPaths.length === 0) {
    const entityText = await io.read(`${moduleName}/layer_3_domain/entities/${entityId}.defs.ts`);
    recordPaths = entityText ? fieldsFromDomainText(entityText).map(field => field.name) : [];
  }
  if (recordPaths.length === 0) return stopPort('the port has no record fields, so the conference does not run');
  const conferred = checkDerivedBody(found.def, answer, recordPaths);
  if (conferred.length) return refuse(conferred, answer);
  if (facts.missing.length) return refuse([`the files of the module are not all in place: ${facts.missing.join(', ')}`], answer);
  const source = emitDerivedFile(found.def, answer, project, moduleName, domain);
  const errors = compiler({ project, moduleName, derivedRel: `layer_2_application/derived/${entityId}Derived.ts`, source, siblings: facts.siblings });
  if (errors) return refuse(errors.split('\n').filter(Boolean), answer);
  await io.write(derivedFileRef(moduleName, entityId), source);
  await writeJson(io, unitRef(moduleName, entityId), { ...base, status: 'accepted', problems: [], body: answer.body, helpers: answer.helpers });
  return { outcome: 'accepted', attempts: base.attempts, problems: [] };
}

/** The entities the round has to ask again (a refused answer with an attempt left). */
export async function repairList(io: EndpointsIo, moduleName: string): Promise<{ repair: string[]; report: string }> {
  const { defs } = await loadDerivedDefs(io, moduleName);
  const lines: string[] = [];
  const repair: string[] = [];
  for (const [name, { hash }] of [...defs].sort(([left], [right]) => left.localeCompare(right, 'en'))) {
    const unit = await readUnit(io, moduleName, name, hash);
    lines.push(`${name}: ${unit.status} (calls ${unit.calls}, answers ${unit.attempts}, cost ${unit.cost.toFixed(4)})${unit.problems.length && unit.status !== 'accepted' ? `\n    ${unit.problems.join('\n    ')}` : ''}`);
    if (unit.status === 'repair' && unit.attempts < ATTEMPTS_PER_UNIT) repair.push(name);
  }
  return { repair, report: lines.join('\n') };
}

export function fanoutStep(agentName: string, planId: string, prompt: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0,
    interaction: m12AgentInteraction([`queued ${total} derived with maxParallel=${MAX_PARALLEL}`]),
    stepTitle: PROGRESS_TITLE, status: 'in_progress', nextSteps: [], agentName, prompt, rags: [], onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: PROGRESS_TITLE },
    planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

export function joinStep(agentName: string, planId: string, dependsOn: string, prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent', stepId: 0, interaction: null, stepTitle: 'Join the derived fields', status: 'waiting_dependency', nextSteps: [], agentName, prompt, rags: [],
    planning: { planId, dependsOn: [dependsOn], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}
