/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/loop.ts" enhancement="_blank"/>

/**
 * d1_473 s2b. One model call per adapter function. The table and the join stay code.
 * The model unit of the other layers is one def. Here the unit is one function, so this step
 * does not reuse modelWorkerAgent. The phase fans the functions out and stays open until the join,
 * the same barrier a usecase phase keeps by staying in_progress until its workers finish.
 * A fan-out child never adds a step and never returns failed. The join, which is not a child of
 * the fan-out, schedules the repair wave.
 */

import { m12AgentInteraction } from '/_102021_/l2/agentMaterializeL1/helpers/m12Alias.js';
import { loadStepPrompt, stepPrompt } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.js';

import type { AdapterFunction, L1AdapterDef, L1TableDef } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildFase2.js';
import {
  acceptedFunctionPath,
  allowedCalls,
  checkAdapterMethod,
  derivedEntityPaths,
  derivedLeafNames,
  methodCheckContext,
  type AdapterMethodCheck,
  defHash,
  defSlice,
  extractRuntimeSignatures,
  inputHash,
  declaredUnavailableMethod,
  writableFunction,
  onlyThrowsUnavailable,
  CALCULATED_DETAILS_NOTE,
  joinAdapter,
  isCodeWritten,
  reuseDecision,
  methodAtLine,
  methodHead,
  methodSource,
  type AcceptedFunction,
  type FunctionDefSlice,
  type JoinedMethod,
  type ReuseDecision,
} from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterMaterialize.js';
import { parseDefsText } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/assemblyFacts.js';
import { compileAdapterTree } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/strictCompile.js';
import { emitAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/adapterTestEmitter.js';
import { emitMdmAdapterTest, emitMdmRecordAdapterTest } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmAdapterTestEmitter.js';
import { emitTable, shouldWriteTable } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/tableEmitter.js';
import type { L1PortDef, PortField } from '/_102021_/l2/agentDefsL1/steps/stages/shared/buildPort.js';
import { adapterRelFolder, entityDefLocation, fieldsFromDomainText, isStagePortValue, moduleOntologyRef, rowTypeName } from '/_102021_/l2/agentMaterializeL1/hexagonal/portShape.js';
import type { M12RunArgs } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { readOptional, removeStorFile, sha256Text, storExists, writeText, writeUnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { infoOfRef, type M12FileInfo } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { fileRef } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import type { M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';

export const MAX_PARALLEL = 10;
export const PROGRESS_TITLE = '{{completed}}/{{total}} functions, failed {{failed}}';
export const DEFAULT_MAX_COST = 5;
import { askUnit, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';

export const CALLS_PER_FUNCTION = 4;
export const FAILURES_BEFORE_STOP = 2;
/** tsc refusals on one function. The 3rd call uses `reasoning`; the 4th refusal is `notGenerated`. */
export const COMPILE_STOP = 4;
export const COMPILE_REASONING_AFTER = 2;
/** Fan-out plus join, four times, so the 4th tsc try still has a wave. The join of wave 4 does not open a fifth. */
export const MAX_WAVES = 4;

export const ANSWER_TOOL = 'answerMethod';
export const ANSWER_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['answer'],
  properties: { answer: { type: 'string', description: 'The method only, async, with the port signature.' } },
};

const PROMPT_FOLDER = 'l1adapters06';

export function promptText(): string {
  return stepPrompt(PROMPT_FOLDER);
}

/** The fan-out child picks the alias on the system prompt of that call. Two tsc refusals select `reasoning`. */
export function promptFor(alias: 'code' | 'reasoning'): string {
  const prompt = stepPrompt(PROMPT_FOLDER);
  if (alias === 'code') return prompt;
  return prompt.replace('<!-- modelType: code -->', '<!-- modelType: reasoning -->');
}

export function functionArg(artifactId: string, functionName: string): string {
  return `${artifactId}.${functionName}`;
}

export function parseFunctionArg(arg: string): { artifactId: string; functionName: string } | null {
  const dot = arg.indexOf('.');
  if (dot <= 0 || dot !== arg.lastIndexOf('.')) return null;
  const artifactId = arg.slice(0, dot);
  const functionName = arg.slice(dot + 1);
  if (!/^[A-Za-z][A-Za-z0-9]*$/u.test(artifactId) || !/^[A-Za-z_][A-Za-z0-9_]*$/u.test(functionName)) return null;
  return { artifactId, functionName };
}

export function callLimitOf(functions: number): number {
  return functions * CALLS_PER_FUNCTION;
}

interface RunState {
  generatedBy: 'agentMaterializeL1';
  moduleName: string;
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  cost: number;
  maxCost: number;
  stoppedBy: '' | 'callLimit' | 'cost';
  wave: number;
  /** Why each function was kept or redone on this run (d1_473 s4i). */
  functions?: FunctionReason[];
  /** Functions of the adapters named in `refresh` + `only`. Later passes keep the list so the join rewrites those adapters. */
  refreshRedo?: string[];
  /**
   * Args whose first pass this run recorded `kept: no def record` (d1_473 s4j).
   * The next pass keeps that reason. The pass after that records `kept`.
   */
  stampNotice?: string[];
}

interface FunctionReason {
  arg: string;
  reason: string;
}

export interface AttemptNote {
  attempts: number;
  problems: string[];
  /** The input the attempts were made for. Attempts of another input (a changed prompt, entry or extract) do not count (d1_473 s4c). */
  inputHash?: string;
  /** Compile failures of this input. A passing check does not reset it, and it always rises (d1_473 s4g). */
  compileAttempts?: number;
  /** Hash of the method body the last join compiled. The same body joined again does not add a compile attempt (d1_497 s7b). */
  joinedHash?: string;
}

export interface ModelCallRow {
  arg: string;
  model: string;
  fallback: boolean;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  seconds: number;
  attempts: number;
  outcome: 'accepted' | 'repair' | 'refused';
  /** Why the answer was refused (repair and refused rows), so a repair is explained in the report. */
  problems?: string[];
}

interface CallLog {
  generatedBy: 'agentMaterializeL1';
  moduleName: string;
  calls: ModelCallRow[];
}

// The host line: `provider: openai model:gpt-6.1-terra alias:code user:'…' inputTokens:2810 outputTokens:48 totalTokens:2858 cost:$0.0037 llmTime: 00:00:02.762`.
// `totalTokens` sits between the output tokens and the cost (d1_473 s3: the first regex missed it and every call logged zero).
const TRACE_LINE = /provider:\s*\S+\s+model:\s*(\S+)[\s\S]*?inputTokens:\s*(\d+)\s+outputTokens:\s*(\d+)\s+(?:totalTokens:\s*\d+\s+)?cost:\$(\d+(?:\.\d+)?)\s+llmTime:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/u;

/** A trace entry can be a line, or a JSON text `{"trace":[…lines]}` (what the parent of a parallel call keeps). Both are read. */
function flattenTrace(trace: readonly string[]): string[] {
  const lines: string[] = [];
  for (const entry of trace) {
    if (entry.startsWith('{')) {
      try {
        const parsed: unknown = JSON.parse(entry);
        const inner = parsed && typeof parsed === 'object' ? (parsed as { trace?: unknown }).trace : undefined;
        if (Array.isArray(inner)) {
          for (const item of inner) if (typeof item === 'string') lines.push(item);
          continue;
        }
      } catch {
        // not JSON: the entry is read as a line below
      }
    }
    lines.push(entry);
  }
  return lines;
}

export function answeredTrace(trace: readonly string[]): Omit<ModelCallRow, 'arg' | 'attempts' | 'outcome'> | null {
  let answer: Omit<ModelCallRow, 'arg' | 'attempts' | 'outcome'> | null = null;
  let fallback = false;
  for (const line of flattenTrace(trace)) {
    if (/stage:\s*primary/u.test(line) && /ERROR\(/u.test(line)) fallback = true;
    if (/ERROR\(/u.test(line)) continue;
    const match = TRACE_LINE.exec(line);
    if (!match) continue;
    answer = {
      model: match[1] ?? '',
      fallback,
      inputTokens: Number(match[2]),
      outputTokens: Number(match[3]),
      cost: Number(match[4]),
      seconds: Number(match[5]) * 3600 + Number(match[6]) * 60 + Number(match[7]),
    };
  }
  return answer;
}

function file(project: number, moduleName: string, tail: string, shortName: string, extension: string): M12FileInfo {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentMaterializeL1/${tail}`, shortName, extension };
}

function adapterDef(unit: M12Unit): L1AdapterDef | null {
  if (unit.definition.artifactType !== 'l1Adapter') return null;
  return unit.definition as unknown as L1AdapterDef;
}

function tableDef(unit: M12Unit): L1TableDef | null {
  if (unit.definition.artifactType !== 'l1Table') return null;
  return unit.definition as unknown as L1TableDef;
}

async function readJson<T>(info: M12FileInfo): Promise<T | null> {
  const text = await readOptional(info);
  if (!text) return null;
  return JSON.parse(text) as T;
}

async function readState(project: number, moduleName: string): Promise<RunState | null> {
  return readJson<RunState>(file(project, moduleName, 'adapters', 'run', '.json'));
}

async function writeState(project: number, state: RunState): Promise<void> {
  await writeText(file(project, state.moduleName, 'adapters', 'run', '.json'), `${JSON.stringify(state, null, 2)}\n`);
}

/**
 * The report and `run.json` name every function. A run that has not opened yet still gets the list.
 * A `kept: no def record` written on the previous pass is not replaced by `kept` on this one.
 */
async function recordFunctions(project: number, moduleName: string, functions: FunctionReason[]): Promise<FunctionReason[]> {
  const state = await readState(project, moduleName);
  const notice = new Set(state?.stampNotice ?? []);
  const prior = state?.functions ?? [];
  const merged = functions.map(item => {
    const old = prior.find(row => row.arg === item.arg);
    if (notice.has(item.arg) && item.reason === 'kept' && old?.reason === 'kept: no def record') return old;
    return item;
  });
  const stampNotice = functions.filter(item => item.reason === 'kept: no def record').map(item => item.arg);
  const redoNow = functions.filter(item => item.reason.startsWith('redo: named in only')).map(item => item.arg);
  const refreshRedo = redoNow.length ? redoNow : state?.refreshRedo;
  if (state) {
    await writeState(project, { ...state, functions: merged, stampNotice, ...(refreshRedo ? { refreshRedo } : {}) });
  } else {
    await writeState(project, {
      generatedBy: 'agentMaterializeL1',
      moduleName,
      taskId: '',
      active: false,
      limit: 0,
      calls: 0,
      cost: 0,
      maxCost: 0,
      stoppedBy: '',
      wave: 0,
      functions: merged,
      stampNotice,
      ...(refreshRedo ? { refreshRedo } : {}),
    });
  }
  return merged;
}

async function readCalls(project: number, moduleName: string): Promise<ModelCallRow[]> {
  const log = await readJson<CallLog>(file(project, moduleName, 'adapters', 'calls', '.json'));
  return log?.calls ?? [];
}

async function writeCalls(project: number, moduleName: string, calls: ModelCallRow[]): Promise<void> {
  const body: CallLog = { generatedBy: 'agentMaterializeL1', moduleName, calls };
  await writeText(file(project, moduleName, 'adapters', 'calls', '.json'), `${JSON.stringify(body, null, 2)}\n`);
}

function attemptInfo(project: number, moduleName: string, entityId: string, functionName: string): M12FileInfo {
  return file(project, moduleName, `adapters/${entityId}/attempts`, functionName, '.json');
}

function acceptedInfo(project: number, moduleName: string, entityId: string, functionName: string): M12FileInfo {
  return file(project, moduleName, `adapters/${entityId}`, functionName, '.json');
}

export async function readAccepted(project: number, moduleName: string, entityId: string, functionName: string): Promise<AcceptedFunction | null> {
  return readJson<AcceptedFunction>(acceptedInfo(project, moduleName, entityId, functionName));
}

async function readAttempt(project: number, moduleName: string, entityId: string, functionName: string, hash: string): Promise<AttemptNote | null> {
  const note = await readJson<AttemptNote>(attemptInfo(project, moduleName, entityId, functionName));
  return note && note.inputHash === hash ? note : null;
}

function extractOf(family: 'tdm' | 'mdm'): { text: string; allowed: readonly string[] } {
  const signatures = extractRuntimeSignatures(family);
  const allowed = allowedCalls(family);
  return { text: `${signatures.text}\n${allowed.join('\n')}`, allowed };
}

export function hashOf(fn: AdapterFunction, family: 'tdm' | 'mdm'): string {
  const extract = extractOf(family);
  return inputHash(fn, extract.text, stepPrompt(PROMPT_FOLDER));
}

export interface FunctionWork {
  arg: string;
  artifactId: string;
  entityId: string;
  family: 'tdm' | 'mdm' | 'other';
  pending: boolean;
  fileKept: boolean;
  reason: string;
}

function tableFor(units: readonly M12Unit[], adapter: L1AdapterDef): L1TableDef | null {
  if (adapter.data.binding.kind !== 'table') return null;
  for (const unit of units) {
    const table = tableDef(unit);
    if (table && table.artifactId === adapter.data.binding.artifactId) return table;
  }
  return null;
}

function sliceOf(units: readonly M12Unit[], adapter: L1AdapterDef, fn: AdapterFunction): FunctionDefSlice {
  return defSlice(fn, adapter, tableFor(units, adapter));
}

/** A `.ts` already on disk is not a call. The reason still follows the def rule, and a body with no `defHash` is stamped. */
async function decideFunction(
  project: number,
  moduleName: string,
  units: readonly M12Unit[],
  adapter: L1AdapterDef,
  fn: AdapterFunction,
  targeted: boolean,
  dry = false,
): Promise<{ saved: AcceptedFunction | null; decision: ReuseDecision }> {
  const saved = await readAccepted(project, moduleName, adapter.data.entityId, fn.function);
  const slice = sliceOf(units, adapter, fn);
  const decision = reuseDecision(saved, slice, targeted);
  if (saved?.body && !decision.pending) {
    const problems = checkAdapterMethod(
      saved.body,
      writableFunction(fn, adapter, tableFor(units, adapter)),
      extractOf(familyOf(adapter) ?? 'tdm').allowed,
      await rowName(project, moduleName, adapter.data.entityId),
      methodCheckContext(adapter, fn),
      await methodExtra(project, moduleName, adapter, fn),
    );
    if (problems.length > 0) {
      const short = (problems[0] ?? '').replace(/[()]/gu, '').replace(/\s+/gu, ' ').trim().slice(0, 180);
      return { saved, decision: { pending: true, reason: `redo: check (${short})`, stamp: false } };
    }
  }
  if (decision.stamp && saved && !dry) {
    const stamped: AcceptedFunction = { ...saved, defHash: defHash(slice), defSlice: slice };
    await writeText(acceptedInfo(project, moduleName, adapter.data.entityId, fn.function), `${JSON.stringify(stamped, null, 2)}\n`);
  }
  return { saved, decision };
}

export interface AdapterRunMode {
  /** With `onlyAdapters`, redo every function of those adapters. A body with no hash is still stamped on the functions this run does not redo. */
  refresh?: boolean;
  /** Adapter artifact ids `refresh` redoes whole. */
  onlyAdapters?: readonly string[];
  /** List `would redo` / `kept` and write nothing. */
  dry?: boolean;
}

/**
 * A name that is not an adapter of the module is the refusal.
 * `refresh` without `only` (d1_479 s8c) is not a refusal: the step keeps every function and rewrites adapter tests whose text moved.
 * `unitsOnly` stays in the signature so a request that names other layers still reaches this step.
 */
export function refreshOnlyRefusal(units: readonly M12Unit[], onlyAdapters: readonly string[] | undefined, unitsOnly = false): string | null {
  void unitsOnly;
  if (!onlyAdapters?.length) return null;
  const known = new Set<string>();
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (adapter) known.add(adapter.artifactId);
  }
  const missing = onlyAdapters.filter(name => !known.has(name));
  return missing.length ? missing.join(', ') : null;
}

/** Functions the phase would send to the model. A `.ts` already on disk is kept and is not a call, unless `refresh`. */
export async function functionWork(project: number, moduleName: string, units: readonly M12Unit[], onlyFunction?: string, mode: AdapterRunMode = {}): Promise<FunctionWork[]> {
  await loadStepPrompt(PROMPT_FOLDER);
  const out: FunctionWork[] = [];
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (!adapter) continue;
    const kept = storExists(unit.output);
    for (const fn of adapter.data.functions) {
      const arg = functionArg(adapter.artifactId, fn.function);
      if (onlyFunction && arg !== onlyFunction) continue;
      const family = adapter.data.family === 'tdm' || adapter.data.family === 'mdm' ? adapter.data.family : 'other';
      if (family === 'other') {
        out.push({ arg, artifactId: adapter.artifactId, entityId: adapter.data.entityId, family, pending: false, fileKept: kept, reason: 'kept' });
        continue;
      }
      // d1_479 s8c: refresh without named adapters rewrites tests by code. No function is a model call.
      if (mode.refresh === true && !(mode.onlyAdapters ?? []).length) {
        out.push({ arg, artifactId: adapter.artifactId, entityId: adapter.data.entityId, family, pending: false, fileKept: kept, reason: 'kept' });
        continue;
      }
      const named = mode.refresh === true && (mode.onlyAdapters ?? []).includes(adapter.artifactId);
      if (named) {
        // A code-written method is rewritten with its adapter (`redo: named in only` keeps the join open) and is not a call.
        const code = isCodeWritten(adapter, fn);
        const reason = code
          ? (mode.dry ? 'code: rewritten by the join' : 'redo: named in only, written by the join')
          : (mode.dry ? 'would redo: named in only' : 'redo: named in only');
        out.push({ arg, artifactId: adapter.artifactId, entityId: adapter.data.entityId, family, pending: !code && mode.dry !== true, fileKept: kept, reason });
        continue;
      }
      // d1_559 s2: the join writes this method. No model call, and no accepted record.
      if (isCodeWritten(adapter, fn)) {
        out.push({ arg, artifactId: adapter.artifactId, entityId: adapter.data.entityId, family, pending: false, fileKept: kept, reason: 'code: written by the join' });
        continue;
      }
      const stopped = await compileStopReason(project, moduleName, adapter, fn);
      if (stopped) {
        out.push({ arg, artifactId: adapter.artifactId, entityId: adapter.data.entityId, family, pending: false, fileKept: kept, reason: `notGenerated: ${stopped}` });
        continue;
      }
      const { decision } = await decideFunction(project, moduleName, units, adapter, fn, arg === onlyFunction, mode.dry === true);
      const pending = !kept && decision.pending;
      const reason = kept && decision.pending ? fileKeptReason(decision.reason) : decision.reason;
      out.push({ arg, artifactId: adapter.artifactId, entityId: adapter.data.entityId, family, pending, fileKept: kept, reason });
    }
  }
  if (mode.dry) return out;
  const recorded = await recordFunctions(project, moduleName, out.map(item => ({ arg: item.arg, reason: item.reason })));
  for (const item of out) {
    const row = recorded.find(reason => reason.arg === item.arg);
    if (row) item.reason = row.reason;
  }
  return out;
}

async function compileStopReason(project: number, moduleName: string, adapter: L1AdapterDef, fn: AdapterFunction): Promise<string | null> {
  const family = familyOf(adapter);
  if (!family) return null;
  const note = await readAttempt(project, moduleName, adapter.data.entityId, fn.function, hashOf(fn, family));
  if ((note?.compileAttempts ?? 0) < COMPILE_STOP) return null;
  const reason = (note?.problems?.[0] ?? 'tsc refused').replace(/\s+/gu, ' ').trim();
  return reason || 'tsc refused';
}

/** The `.ts` stays. The report still names the def change instead of a bare `kept`. */
function fileKeptReason(decision: string): string {
  const keys = /def changed \(([^)]*)\)/u.exec(decision);
  if (keys) return `kept: file exists (def changed: ${keys[1]})`;
  return `kept: file exists (${decision.replace(/^redo: /u, '')})`;
}

export async function pendingAdapterArgs(project: number, moduleName: string, units: readonly M12Unit[], onlyFunction?: string): Promise<string[]> {
  const work = await functionWork(project, moduleName, units, onlyFunction);
  return work.filter(item => item.pending).map(item => item.arg);
}

/** Opens the count. The host creates the task after the first step, so the id may be empty here. The first counted call claims it. */
export async function openAdapterRun(run: M12RunArgs, taskId: string, functions: number): Promise<void> {
  const prior = await readState(run.project, run.module);
  const state: RunState = {
    generatedBy: 'agentMaterializeL1',
    moduleName: run.module,
    taskId,
    active: true,
    limit: run.calls !== undefined ? run.calls : callLimitOf(functions),
    calls: 0,
    cost: 0,
    maxCost: run.maxCost ?? DEFAULT_MAX_COST,
    stoppedBy: '',
    wave: 1,
    ...(prior?.functions ? { functions: prior.functions } : {}),
    ...(prior?.stampNotice ? { stampNotice: prior.stampNotice } : {}),
    ...(prior?.refreshRedo ? { refreshRedo: prior.refreshRedo } : {}),
  };
  await writeState(run.project, state);
  // A new run starts a new call log: the report names the calls of this run, not the history of the earlier ones.
  await writeCalls(run.project, run.module, []);
}

/** Prompts sent for one function and one input (d1_475): the child counts it before the prompt leaves, so a call in flight is visible. */
interface CallsNote {
  calls: number;
  inputHash: string;
  /** Task that sent these prompts (`adapters/run.json`). Missing, empty, or another task is a lost call (d1_497 s7b). */
  taskId?: string;
}

function callsInfo(project: number, moduleName: string, entityId: string, functionName: string): M12FileInfo {
  return file(project, moduleName, `adapters/${entityId}/calls`, functionName, '.json');
}

function resolveFunction(units: readonly M12Unit[], arg: string): { adapter: L1AdapterDef; fn: AdapterFunction; family: 'tdm' | 'mdm' } | null {
  const parsed = parseFunctionArg(arg);
  const unit = parsed ? units.find(item => item.unitId === parsed.artifactId) : undefined;
  const adapter = unit ? adapterDef(unit) : null;
  const fn = adapter?.data.functions.find(item => item.function === parsed?.functionName);
  const family = adapter?.data.family === 'tdm' || adapter?.data.family === 'mdm' ? adapter.data.family : null;
  return adapter && fn && family ? { adapter, fn, family } : null;
}

/**
 * Prompts that still count as sent. `calls > attempts` is in flight only for this task.
 * A note with no `taskId`, or with another task's id, is a call whose answer will never arrive:
 * the decision sees `calls === attempts`, so the function can be asked again (d1_497 s7b).
 */
function callsForDecision(note: CallsNote | null, hash: string, answers: number, taskId: string): number {
  const sent = note && note.inputHash === hash ? note.calls : 0;
  const calls = Math.max(sent, answers);
  if (calls <= answers) return calls;
  const noted = note?.taskId ?? '';
  if (!noted || noted !== taskId) return answers;
  return calls;
}

/** `calls` prompts sent and `attempts` answers read for the function and its current input. `calls > attempts` is a call in flight. */
export async function functionCounts(project: number, moduleName: string, units: readonly M12Unit[], arg: string): Promise<WaveUnit | null> {
  const found = resolveFunction(units, arg);
  if (!found) return null;
  const hash = hashOf(found.fn, found.family);
  const note = await readJson<CallsNote>(callsInfo(project, moduleName, found.adapter.data.entityId, found.fn.function));
  const attempt = await readAttempt(project, moduleName, found.adapter.data.entityId, found.fn.function, hash);
  const answers = attempt?.attempts ?? 0;
  const taskId = (await readState(project, moduleName))?.taskId ?? '';
  return {
    name: arg,
    status: attempt && attempt.attempts > 0 && attempt.problems.length > 0 ? 'repair' : 'pending',
    calls: callsForDecision(note, hash, answers, taskId),
    attempts: answers,
  };
}

/** Counts the prompt that is about to leave. Only the child of that function writes its file. */
export async function countFunctionCall(project: number, moduleName: string, units: readonly M12Unit[], arg: string): Promise<void> {
  const found = resolveFunction(units, arg);
  if (!found) return;
  const hash = hashOf(found.fn, found.family);
  const info = callsInfo(project, moduleName, found.adapter.data.entityId, found.fn.function);
  const counts = await functionCounts(project, moduleName, units, arg);
  const calls = (counts?.calls ?? 0) + 1;
  const taskId = (await readState(project, moduleName))?.taskId ?? '';
  await writeText(info, `${JSON.stringify({ calls, inputHash: hash, taskId }, null, 2)}\n`);
}

/** The function is asked, or waits for the answer in flight, or has used its calls. A function already refused by tsc may be asked until `COMPILE_STOP`. */
export async function askFunction(project: number, moduleName: string, units: readonly M12Unit[], arg: string): Promise<'ask' | 'waiting' | 'exhausted'> {
  const counts = await functionCounts(project, moduleName, units, arg);
  if (!counts) return 'ask';
  const verdict = askUnit(counts, await attemptCap(project, moduleName, units, arg));
  return verdict.ask ? 'ask' : verdict.why;
}

async function attemptCap(project: number, moduleName: string, units: readonly M12Unit[], arg: string): Promise<number> {
  const found = resolveFunction(units, arg);
  if (!found) return FAILURES_BEFORE_STOP;
  const note = await readAttempt(project, moduleName, found.adapter.data.entityId, found.fn.function, hashOf(found.fn, found.family));
  return (note?.compileAttempts ?? 0) > 0 ? COMPILE_STOP : FAILURES_BEFORE_STOP;
}

/** `reasoning` after two tsc refusals of this function. The first two calls stay on `code`. */
export async function promptAlias(project: number, moduleName: string, units: readonly M12Unit[], arg: string): Promise<'code' | 'reasoning'> {
  const found = resolveFunction(units, arg);
  if (!found) return 'code';
  const note = await readAttempt(project, moduleName, found.adapter.data.entityId, found.fn.function, hashOf(found.fn, found.family));
  return (note?.compileAttempts ?? 0) >= COMPILE_REASONING_AFTER ? 'reasoning' : 'code';
}

/**
 * The calls of a function are the round's (d1_475 s3b). `attempts.json` is history: an accepted function that is asked again (`only`, `redo: check`,
 * a def change that does not change the input) starts from zero, with the right to a repair. A function that failed twice with the same input stays
 * as it is; only `reopen` (`only` or `force`) opens it. A call in flight is never touched here.
 */
export async function resetFunctionRound(project: number, moduleName: string, units: readonly M12Unit[], arg: string, reopen: boolean): Promise<void> {
  const found = resolveFunction(units, arg);
  if (!found) return;
  const hash = hashOf(found.fn, found.family);
  const counts = await functionCounts(project, moduleName, units, arg);
  if (!counts || counts.calls > counts.attempts) return;
  const note = await readAttempt(project, moduleName, found.adapter.data.entityId, found.fn.function, hash);
  if (!note || note.attempts === 0) return;
  const failedTwice = note.problems.length > 0 && note.attempts >= FAILURES_BEFORE_STOP;
  if (failedTwice && !reopen) return;
  if (note.problems.length > 0 && note.attempts < FAILURES_BEFORE_STOP && !reopen) return;
  await writeText(attemptInfo(project, moduleName, found.adapter.data.entityId, found.fn.function), `${JSON.stringify({ attempts: 0, problems: [], inputHash: hash, compileAttempts: 0 }, null, 2)}\n`);
  await writeText(callsInfo(project, moduleName, found.adapter.data.entityId, found.fn.function), `${JSON.stringify({ calls: 0, inputHash: hash }, null, 2)}\n`);
}

/**
 * `"lost": "<Entity>Adapter.<function>"`: the answer of its prompt will never be read. The call stays counted, the lost answer takes one attempt,
 * and the function is asked again if it has an attempt left. Returns a refusal text, or null.
 */
export async function freeLostFunction(project: number, moduleName: string, units: readonly M12Unit[], arg: string): Promise<string | null> {
  const found = resolveFunction(units, arg);
  if (!found) return `lost=${arg} is not a function of this adapter.`;
  const counts = await functionCounts(project, moduleName, units, arg);
  if (!counts || counts.calls <= counts.attempts) return `lost=${arg}: no call in flight (calls ${counts?.calls ?? 0}, answers read ${counts?.attempts ?? 0}).`;
  const hash = hashOf(found.fn, found.family);
  const prior = await readAttempt(project, moduleName, found.adapter.data.entityId, found.fn.function, hash);
  await writeText(attemptInfo(project, moduleName, found.adapter.data.entityId, found.fn.function), `${JSON.stringify({ attempts: counts.calls, problems: ['the answer of the previous call was lost; answer again'], inputHash: hash, compileAttempts: prior?.compileAttempts ?? 0 }, null, 2)}\n`);
  return null;
}

/** The calls the round may still send: the `limit` of the state minus the calls sent. */
export async function roundRoom(project: number, moduleName: string): Promise<number> {
  const state = await readState(project, moduleName);
  return state ? state.limit - state.calls : Number.MAX_SAFE_INTEGER;
}

export type CallGate = 'call' | 'limit' | 'cost' | 'idle';

/**
 * Counts one call that is about to happen. Same claim as agentDefsL1 `countCall`: the task id is stored on the
 * first counted step, because on the real host the task does not exist when the run opens, and `--max-cost` does not stop the step.
 */
export async function gateCall(project: number, moduleName: string, taskId: string, stepId: number): Promise<CallGate> {
  const read = await readState(project, moduleName);
  if (!read || !read.active) return read?.stoppedBy === 'cost' ? 'cost' : read?.stoppedBy === 'callLimit' ? 'limit' : 'idle';
  if (read.taskId && taskId && read.taskId !== taskId) return 'idle';
  const state = read.taskId || !taskId ? read : { ...read, taskId };
  if (state.cost >= state.maxCost) {
    await writeState(project, { ...state, active: false, stoppedBy: 'cost', lastStep: stepId } as RunState);
    return 'cost';
  }
  if (state.calls >= state.limit) {
    await writeState(project, { ...state, active: false, stoppedBy: 'callLimit', lastStep: stepId } as RunState);
    return 'limit';
  }
  await writeState(project, { ...state, calls: state.calls + 1 });
  return 'call';
}

async function addCost(project: number, moduleName: string, cost: number): Promise<void> {
  const state = await readState(project, moduleName);
  if (!state) return;
  const next = { ...state, cost: state.cost + cost };
  if (next.cost >= next.maxCost) next.active = false;
  if (next.cost >= next.maxCost) next.stoppedBy = 'cost';
  await writeState(project, next);
}

/** The translators the class already has, by name. The model cannot guess `fromMdmVeiculo`: it is named after the target entity. */
function familyOf(adapter: L1AdapterDef): 'tdm' | 'mdm' | null {
  return adapter.data.family === 'tdm' || adapter.data.family === 'mdm' ? adapter.data.family : null;
}

/** Derived leaves and the other accepted bodies. Reads only. */
async function methodExtra(project: number, moduleName: string, adapter: L1AdapterDef, fn: AdapterFunction): Promise<AdapterMethodCheck> {
  const portText = await readOptional({ project, level: 1, folder: `${moduleName}/layer_2_application/ports`, shortName: `${adapter.data.entityId}Port`, extension: '.defs.ts' });
  const entityText = await readOptional({ project, level: 1, folder: `${moduleName}/layer_3_domain/entities`, shortName: adapter.data.entityId, extension: '.defs.ts' });
  const siblings: { name: string; body: string; returns: string }[] = [];
  for (const item of adapter.data.functions) {
    if (item.function === fn.function) continue;
    const saved = await readAccepted(project, moduleName, adapter.data.entityId, item.function);
    if (saved?.body) siblings.push({ name: item.function, body: saved.body, returns: item.returns });
  }
  const derivedFields = [...(portText ? derivedLeafNames(portText) : []), ...(entityText ? derivedEntityPaths(entityText) : [])];
  return { derivedFields, siblings };
}

function translatorsText(adapter: L1AdapterDef, row: string, stage: boolean): string {
  const data = adapter.data as { entityId: string; family: string; roleTag?: string; mdmTargets?: Array<{ entityId: string; roleTag?: string }> };
  if (data.family === 'mdm') {
    return [
      'Translators of this class (call them; the runtime details are flat, the record is nested):',
      `- this.fromMdm(read: MdmEntityReadResult): ${row}`,
      `- this.toMdmDetails(input: ${row}): MdmEntityCreateDetails`,
      '- this.toMdmPatch(patch, read): the flat patch for entity.update; read is the record just read',
      '- this.hasRole(read: MdmEntityReadResult): boolean',
      '- this.assertRole(read: MdmEntityReadResult): void',
    ].join('\n');
  }
  const targets = data.mdmTargets ?? [];
  const lines = targets.length > 0
    ? ['Translators of this class (call them; the runtime details are flat, the record is nested):']
    : ['Translators of this class:'];
  for (const target of targets) {
    lines.push(`- this.fromMdm${target.entityId}(read: MdmEntityReadResult): ${stage ? target.entityId : `${target.entityId}Record`}`);
    lines.push(`- this.hasRole${target.entityId}(read: MdmEntityReadResult): boolean`);
    lines.push(`- this.assertRole${target.entityId}(read: MdmEntityReadResult): void`);
  }
  if (adapter.data.binding.kind === 'table') {
    lines.push(`- this.tablePatch(existing, patch): Partial<${row}>. A table update is update(id, expectedVersion, patch) and a table delete is delete(id). Read with findOne({ where: { id } }) only for tablePatch and the 404. Write with this.repo.update({ where: { id, version: expectedVersion }, patch: this.tablePatch(existing, patch) }). The engine returns 409 when the version is not current. Never use the version of the row you read. A missing id throws AppError NOT_FOUND 404. repo.delete stays where: { id }. Another key is a read (locate_byColumn or read_byId) and then this id. existing is the row just read. A transition with expectedVersion is the same write, with the state field and its new value inside the patch.`);
  }
  if (lines.length === 1) return 'Translators of this class: none.';
  return lines.join('\n');
}

/** True when `arg` names a function of an adapter def. Translators (`fromMdm`, …) are not functions. */
export function isAdapterFunction(units: readonly M12Unit[], arg: string): boolean {
  const parsed = parseFunctionArg(arg);
  if (!parsed) return false;
  const unit = units.find(item => item.unitId === parsed.artifactId);
  const adapter = unit ? adapterDef(unit) : null;
  const fn = adapter?.data.functions.find(item => item.function === parsed.functionName);
  return !!fn && (adapter?.data.family === 'tdm' || adapter?.data.family === 'mdm');
}

export async function humanFor(project: number, moduleName: string, units: readonly M12Unit[], arg: string): Promise<string> {
  const parsed = parseFunctionArg(arg);
  if (!parsed) return `Unknown function ${arg}.`;
  const unit = units.find(item => item.unitId === parsed.artifactId);
  const adapter = unit ? adapterDef(unit) : null;
  const fn = adapter?.data.functions.find(item => item.function === parsed.functionName);
  if (!adapter || !fn || (adapter.data.family !== 'tdm' && adapter.data.family !== 'mdm')) return `No callable function ${arg}.`;
  const extract = extractOf(adapter.data.family);
  const portText = await readOptional({ project, level: 1, folder: `${moduleName}/layer_2_application/ports`, shortName: `${adapter.data.entityId}Port`, extension: '.defs.ts' });
  const tableText = adapter.data.binding.kind === 'table'
    ? await readOptional({ project, level: 1, folder: `${moduleName}/layer_1_external/persistence`, shortName: adapter.data.binding.artifactId, extension: '.defs.ts' })
    : null;
  const attempt = await readAttempt(project, moduleName, adapter.data.entityId, fn.function, hashOf(fn, adapter.data.family));
  const stage = await stagePort(project, moduleName, adapter.data.entityId);
  const row = rowTypeName(adapter.data.entityId, stage);
  const writable = writableFunction(fn, adapter, tableFor(units, adapter));
  const lines = [
    `Function: ${arg}`,
    `Signature (the first line of the answer, exactly as given, then the body): ${methodHead(fn, row)}`,
    `Entry: ${JSON.stringify(writable)}`,
    translatorsText(adapter, row, stage),
    'Runtime values use null for absent: where the port record or result has an optional field (nextCursor, loginEmail, …), convert with `?? undefined`; never assign a `string | null` to a `string | undefined`.',
    `Catalog: ${fn.catalog}`,
    `Writes: ${JSON.stringify(writable.writes ?? [])}`,
    writable === fn ? '' : CALCULATED_DETAILS_NOTE,
    `Binding: ${adapter.data.binding.kind === 'table' ? `table ${adapter.data.binding.artifactId}` : 'mdm facade'}`,
    adapter.data.roleTag ? `Role tag: ${adapter.data.roleTag}` : '',
    adapter.data.subtype ? `Subtype: ${adapter.data.subtype}` : '',
    'L4 description: the def carries the catalog sentence. It does not carry a separate description.',
    portText ? `Record def:\n${portText}` : 'Record def: not on disk.',
    tableText ? `Table def:\n${tableText}` : (adapter.data.binding.kind === 'mdm' ? 'Facade: ctx.mdm.' : 'Table def: not on disk.'),
    `Allowed calls:\n${extract.allowed.join('\n')}`,
    `Runtime signatures:\n${extract.text}`,
  ];
  if (attempt?.problems.length) lines.push(`Repair. The previous answer was refused:\n${attempt.problems.join('\n')}`);
  return lines.filter(line => line.length > 0).join('\n\n');
}

export function readAnswer(payload: unknown): string {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return '';
  const answer = (payload as { answer?: unknown }).answer;
  return typeof answer === 'string' ? answer : '';
}

export interface AcceptResult {
  outcome: 'accepted' | 'repair' | 'refused';
  problems: string[];
  attempts: number;
}

/** Checks one answer and stores it. Two failures leave the function without an accepted body. */
export async function acceptAnswer(project: number, moduleName: string, units: readonly M12Unit[], arg: string, source: string, trace: readonly string[], unusable = ''): Promise<AcceptResult> {
  const parsed = parseFunctionArg(arg);
  const unit = parsed ? units.find(item => item.unitId === parsed.artifactId) : undefined;
  const adapter = unit ? adapterDef(unit) : null;
  const fn = adapter?.data.functions.find(item => item.function === parsed?.functionName);
  const family = adapter?.data.family === 'tdm' || adapter?.data.family === 'mdm' ? adapter.data.family : null;
  const meta = answeredTrace(trace) ?? { model: '', fallback: false, inputTokens: 0, outputTokens: 0, cost: 0, seconds: 0 };
  if (!adapter || !fn || !family || !parsed) {
    await pushCall(project, moduleName, { ...meta, arg, attempts: FAILURES_BEFORE_STOP, outcome: 'refused', problems: [`${arg} is not a function of this adapter`] });
    await addCost(project, moduleName, meta.cost);
    return { outcome: 'refused', problems: [`${arg} is not a function of this adapter`], attempts: FAILURES_BEFORE_STOP };
  }
  // `unusable`: the model answered (and was paid) but no method came out of it; that is a failed attempt with its cost, never a silent skip.
  const problems = unusable ? [unusable] : checkAdapterMethod(
    source,
    writableFunction(fn, adapter, tableFor(units, adapter)),
    extractOf(family).allowed,
    await rowName(project, moduleName, adapter.data.entityId),
    methodCheckContext(adapter, fn),
    await methodExtra(project, moduleName, adapter, fn),
  );
  const hash = hashOf(fn, family);
  const prior = await readAttempt(project, moduleName, adapter.data.entityId, fn.function, hash);
  const attempts = (prior?.attempts ?? 0) + 1;
  if (problems.length === 0) {
    const slice = sliceOf(units, adapter, fn);
    const saved: AcceptedFunction = {
      body: source,
      inputHash: hash,
      attempts,
      model: meta.model,
      fallback: meta.fallback,
      cost: meta.cost,
      seconds: meta.seconds,
      defHash: defHash(slice),
      defSlice: slice,
    };
    await writeText(acceptedInfo(project, moduleName, adapter.data.entityId, fn.function), `${JSON.stringify(saved, null, 2)}\n`);
    await writeText(attemptInfo(project, moduleName, adapter.data.entityId, fn.function), `${JSON.stringify({ attempts, problems: [], inputHash: hash, compileAttempts: prior?.compileAttempts ?? 0, joinedHash: '' }, null, 2)}\n`);
    await pushCall(project, moduleName, { ...meta, arg, attempts, outcome: attempts > 1 ? 'accepted' : 'accepted' });
    await addCost(project, moduleName, meta.cost);
    return { outcome: 'accepted', problems: [], attempts };
  }
  await writeText(attemptInfo(project, moduleName, adapter.data.entityId, fn.function), `${JSON.stringify({ attempts, problems, inputHash: hash, compileAttempts: prior?.compileAttempts ?? 0 }, null, 2)}\n`);
  const outcome = attempts >= FAILURES_BEFORE_STOP ? 'refused' : 'repair';
  await pushCall(project, moduleName, { ...meta, arg, attempts, outcome, problems });
  await addCost(project, moduleName, meta.cost);
  return { outcome, problems, attempts };
}

async function pushCall(project: number, moduleName: string, row: ModelCallRow): Promise<void> {
  const calls = await readCalls(project, moduleName);
  calls.push(row);
  await writeCalls(project, moduleName, calls);
}

export function formatReport(moduleName: string, calls: readonly ModelCallRow[], missing: readonly string[], limit: number, stoppedBy: string, functions: readonly FunctionReason[] = []): string {
  const lines: string[] = [`# ${moduleName} adapter calls`];
  const fallbacks = calls.filter(call => call.fallback);
  if (fallbacks.length) {
    lines.push('', '## Reserve');
    for (const call of fallbacks) lines.push(`- ${call.arg} answered by reserve model ${call.model}`);
  }
  lines.push('', '## Calls');
  for (const call of calls) {
    lines.push(`- ${call.arg} model ${call.model} reserve ${call.fallback} in ${call.inputTokens} out ${call.outputTokens} cost ${call.cost} seconds ${call.seconds} attempts ${call.attempts} ${call.outcome}`);
    for (const problem of call.problems ?? []) lines.push(`  - ${problem}`);
  }
  const accepted = calls.filter(call => call.outcome === 'accepted').map(call => call.arg);
  const repaired = calls.filter(call => call.outcome === 'accepted' && call.attempts > 1).map(call => call.arg);
  const refused = calls.filter(call => call.outcome === 'refused').map(call => call.arg);
  lines.push(
    '',
    `Accepted: ${accepted.join(', ') || 'none'}`,
    `Repaired: ${repaired.join(', ') || 'none'}`,
    `Refused: ${refused.join(', ') || 'none'}`,
    `Missing: ${missing.join(', ') || 'none'}`,
    `Calls: ${calls.length} / ${limit}`,
    stoppedBy ? `Stopped: ${stoppedBy}` : 'Stopped: no',
  );
  if (functions.length) {
    lines.push('', '## Functions');
    for (const row of functions) lines.push(`- ${row.arg} ${row.reason}`);
  }
  return lines.join('\n');
}

interface CompileRequest {
  project: number;
  moduleName: string;
  artifactId: string;
  /** Folder of the adapter `.defs.ts`. */
  defFolder: string;
}

const COMPILE_ERROR = /^(.+)\((\d+),(\d+)\): error TS\d+:/u;

/** One compiler error, with the temporary directory removed. `line` is the line in the joined adapter. */
export function parseCompileErrors(text: string): { line: number; message: string }[] {
  const found: { line: number; message: string }[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const match = COMPILE_ERROR.exec(line);
    if (!match) continue;
    found.push({ line: Number(match[2]), message: line.slice(match[1].length).trim() });
  }
  return found;
}

interface StorSibling {
  project?: number;
  level?: number;
  folder?: string;
  shortName?: string;
  extension?: string;
  status?: string;
}

async function siblingSources(project: number, moduleName: string): Promise<{ rel: string; text: string }[]> {
  const folders = new Set([
    `${moduleName}/layer_2_application/ports`,
    `${moduleName}/layer_1_external/persistence`,
    `${moduleName}/layer_3_domain/entities`,
  ]);
  const index = mls.stor.files as Record<string, StorSibling>;
  const out: { rel: string; text: string }[] = [];
  for (const file of Object.values(index)) {
    if (!file || file.status === 'deleted' || file.project !== project || file.level !== 1) continue;
    if (!file.folder || !file.shortName || !folders.has(file.folder) || file.extension !== '.ts') continue;
    if (file.folder.endsWith('/persistence') && !file.shortName.endsWith('Table')) continue;
    const text = await readOptional({ project, level: 1, folder: file.folder, shortName: file.shortName, extension: '.ts' });
    if (text == null) continue;
    out.push({ rel: `${file.folder.slice(moduleName.length + 1)}/${file.shortName}.ts`, text });
  }
  return out;
}

async function compileJoinedReal(source: string, request: CompileRequest): Promise<string> {
  const siblings = await siblingSources(request.project, request.moduleName);
  return compileAdapterTree({
    moduleName: request.moduleName,
    adapterRel: `${adapterRelFolder(request.moduleName, request.defFolder)}/${request.artifactId}.ts`,
    source,
    siblings,
  });
}

let compileJoined = compileJoinedReal;

/** Tests pass a compiler that does not start tsc. */
export function useAdapterCompiler(fn: (source: string) => Promise<string>): void {
  compileJoined = (source) => fn(source);
}

/** Puts the module-tree compiler back after a test replaced it. */
export function useRealAdapterCompiler(): void {
  compileJoined = compileJoinedReal;
}

export interface JoinPlan {
  repair: string[];
  report: string;
  wrote: string[];
  missing: string[];
}

function assignCompileErrors(
  methods: readonly JoinedMethod[],
  hits: readonly { line: number; message: string }[],
  raw: string,
): { outside: string; byFunction: Map<string, string[]> } {
  const byFunction = new Map<string, string[]>();
  if (hits.length === 0) return { outside: raw.trim(), byFunction };
  const outside: string[] = [];
  for (const hit of hits) {
    const name = methodAtLine(methods, hit.line);
    if (!name) outside.push(hit.message);
    else {
      const list = byFunction.get(name) ?? [];
      list.push(hit.message);
      byFunction.set(name, list);
    }
  }
  return { outside: outside.join('\n'), byFunction };
}

async function markCompileCall(project: number, moduleName: string, arg: string, attempts: number, problems: string[]): Promise<void> {
  const calls = await readCalls(project, moduleName);
  const row = [...calls].reverse().find(call => call.arg === arg);
  if (!row) return;
  row.outcome = attempts >= FAILURES_BEFORE_STOP ? 'refused' : 'repair';
  row.problems = problems;
  row.attempts = attempts;
  await writeCalls(project, moduleName, calls);
}

/** The check refused the function twice and tsc was never involved: the function is a declared gap, whatever the join wrote after. */
function checkStopped(note: AttemptNote): boolean {
  return note.problems.length > 0 && note.attempts >= FAILURES_BEFORE_STOP && (note.compileAttempts ?? 0) === 0;
}

/** A tsc refusal that has not reached the stop. The stub on disk is not a finished adapter. */
async function compileOpen(project: number, moduleName: string, adapter: L1AdapterDef, fn: AdapterFunction): Promise<boolean> {
  const family = adapter.data.family === 'tdm' || adapter.data.family === 'mdm' ? adapter.data.family : null;
  if (!family || isCodeWritten(adapter, fn)) return false;
  const attempt = await readAttempt(project, moduleName, adapter.data.entityId, fn.function, hashOf(fn, family));
  if (!attempt || (attempt.compileAttempts ?? 0) >= COMPILE_STOP) return false;
  // A refusal the check closed stays open only until the join writes its method (the previous one or the declared error) and records `joinedHash`.
  if (checkStopped(attempt)) return attempt.joinedHash === undefined;
  // `joinedHash: ''` is a new answer still to be joined. An empty problem list here is that answer, not a finished file.
  return attempt.problems.length > 0 || attempt.joinedHash === '';
}

async function moduleErrorCode(project: number, moduleName: string): Promise<string> {
  const text = await readOptional({ project, level: 1, folder: `${moduleName}/layer_3_domain`, shortName: 'errors', extension: '.defs.ts' });
  const parsed = parseDefsText(text ?? '') as { data?: { errors?: Array<{ code?: unknown }> } } | null;
  const code = parsed?.data?.errors?.find(item => typeof item.code === 'string' && item.code)?.code;
  return typeof code === 'string' ? code : 'NOT_GENERATED';
}

/**
 * LEGACY. Reads the note that the join before d1_515 g1 cleaned: that join rewrote `problems: []` on every function of a compiled adapter,
 * the refused one included, so the refusal lived only in the round log (`calls.json`), which the next round rewrites.
 * What it left is exact: two attempts, no compile attempt, no problem, and no accepted answer for the current `inputHash`.
 * It does not match a function in flight, one with an accepted answer for this input, a note of another input, or a compile repair.
 */
export function refusalCleanedByOldJoin(attempt: AttemptNote | null, accepted: AcceptedFunction | null, hash: string, inFlight: boolean): boolean {
  if (!attempt || attempt.inputHash !== hash) return false;
  if (inFlight) return false;
  if (accepted?.inputHash === hash) return false;
  if ((attempt.compileAttempts ?? 0) >= 1) return false;
  return attempt.problems.length === 0 && attempt.attempts >= FAILURES_BEFORE_STOP;
}

/** A function the check or tsc has closed. It no longer blocks the adapter file. */
export async function declaredGap(project: number, moduleName: string, units: readonly M12Unit[], adapter: L1AdapterDef, fn: AdapterFunction): Promise<{ decided: boolean; cause: string }> {
  const family = familyOf(adapter);
  if (!family) return { decided: false, cause: '' };
  const arg = functionArg(adapter.artifactId, fn.function);
  const hash = hashOf(fn, family);
  const attempt = await readAttempt(project, moduleName, adapter.data.entityId, fn.function, hash);
  const calls = await readCalls(project, moduleName);
  const last = [...calls].reverse().find(call => call.arg === arg);
  const problems = attempt?.problems?.length ? attempt.problems : (last?.problems ?? []);
  const cause = (problems[0] ?? '').replace(/\s+/gu, ' ').trim();
  const checkStop = !!attempt && attempt.problems.length > 0 && attempt.attempts >= FAILURES_BEFORE_STOP;
  const compileStop = (attempt?.compileAttempts ?? 0) >= COMPILE_STOP;
  const refused = last?.outcome === 'refused';
  const counts = await functionCounts(project, moduleName, units, arg);
  const sent = await readJson<{ inputHash?: string }>(callsInfo(project, moduleName, adapter.data.entityId, fn.function));
  const inFlight = !!counts && counts.calls > counts.attempts && sent?.inputHash === hash;
  if (inFlight && !checkStop && !compileStop) return { decided: false, cause: '' };
  const legacy = refusalCleanedByOldJoin(attempt, await readAccepted(project, moduleName, adapter.data.entityId, fn.function), hash, inFlight);
  if (!checkStop && !compileStop && !refused && !legacy) return { decided: false, cause };
  return { decided: true, cause: cause || 'refused' };
}

/** d1_563: a file that still holds the declared gap of a method the code writes now is joined again from the saved bodies. No model call. */
function holdsGapCodeWrites(adapter: L1AdapterDef, fileText: string): boolean {
  return adapter.data.functions.some(fn => {
    if (!isCodeWritten(adapter, fn)) return false;
    const method = methodSource(fileText, fn.function);
    return !!method && method.includes(`${adapter.artifactId}.${fn.function} was not generated`) && onlyThrowsUnavailable(method);
  });
}

async function needsRepair(project: number, moduleName: string, units: readonly M12Unit[], adapter: L1AdapterDef, fn: AdapterFunction): Promise<boolean> {
  const family = adapter.data.family === 'tdm' || adapter.data.family === 'mdm' ? adapter.data.family : null;
  if (!family || isCodeWritten(adapter, fn)) return false;
  const { decision } = await decideFunction(project, moduleName, units, adapter, fn, false);
  if (decision.reason.startsWith('redo: check')) {
    const gap = await declaredGap(project, moduleName, units, adapter, fn);
    return !gap.decided;
  }
  if (!decision.pending) return false;
  const attempt = await readAttempt(project, moduleName, adapter.data.entityId, fn.function, hashOf(fn, family));
  return !!attempt && attempt.attempts > 0 && attempt.attempts < FAILURES_BEFORE_STOP && attempt.problems.length > 0;
}

export async function planJoin(project: number, moduleName: string, units: readonly M12Unit[], mode: AdapterRunMode = {}): Promise<JoinPlan> {
  const state = await readState(project, moduleName);
  const calls = await readCalls(project, moduleName);
  // d1_479 s8c: refresh without `only` rewrites adapter tests and does not open a join or a repair wave.
  if (mode.refresh === true && !(mode.onlyAdapters ?? []).length) {
    if (!mode.dry) await emitMovedAdapterTests(project, moduleName, units);
    const report = formatReport(moduleName, calls, [], state?.limit ?? 0, state?.stoppedBy ?? '', state?.functions ?? []);
    return { repair: [], report, wrote: [], missing: [] };
  }
  const repair: string[] = [];
  if (state?.active) {
    for (const unit of units) {
      const adapter = adapterDef(unit);
      if (!adapter) continue;
      if (storExists(unit.output)) {
        let open = false;
        for (const fn of adapter.data.functions) {
          if (await compileOpen(project, moduleName, adapter, fn)) open = true;
        }
        if (!open) continue;
      }
      for (const fn of adapter.data.functions) {
        if (await needsRepair(project, moduleName, units, adapter, fn)) repair.push(functionArg(adapter.artifactId, fn.function));
      }
    }
  }
  if (repair.length) {
    const report = formatReport(moduleName, calls, [], state?.limit ?? 0, state?.stoppedBy ?? '', state?.functions ?? []);
    if (!mode.dry) {
      await emitTdmAdapterTests(project, moduleName, units, state?.refreshRedo ?? []);
      await emitMdmAdapterTests(project, moduleName, units, state?.refreshRedo ?? []);
    }
    return { repair, report, wrote: [], missing: [] };
  }
  const missing: string[] = [];
  const notGenerated: string[] = [];
  const gapLines: string[] = [];
  const wrote: string[] = [];
  let generatorFault = '';
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (!adapter) continue;
    const refreshThis = (state?.refreshRedo ?? []).some(arg => arg.startsWith(`${adapter.artifactId}.`));
    let compileStillOpen = false;
    for (const fn of adapter.data.functions) {
      if (await compileOpen(project, moduleName, adapter, fn)) compileStillOpen = true;
    }
    if (storExists(unit.output) && !refreshThis && !compileStillOpen && !holdsGapCodeWrites(adapter, await readOptional(unit.output) ?? '')) {
      await writeUnitStatus(project, moduleName, { layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'reused', code: '', attempt: 0, diagnostic: 'kept: already exists', inputHash: '', outputs: {} });
      continue;
    }
    const bodies = new Map<string, string>();
    for (const fn of adapter.data.functions) {
      const family = adapter.data.family === 'tdm' || adapter.data.family === 'mdm' ? adapter.data.family : null;
      if (!family || isCodeWritten(adapter, fn)) continue;
      const { saved, decision } = await decideFunction(project, moduleName, units, adapter, fn, false);
      if (saved && !decision.pending) bodies.set(fn.function, saved.body);
    }
    const ports = new Map<string, string>();
    const own = await readOptional({ project, level: 1, folder: `${moduleName}/layer_2_application/ports`, shortName: `${adapter.data.entityId}Port`, extension: '.ts' });
    if (own) ports.set(adapter.data.entityId, own);
    for (const target of adapter.data.mdmTargets ?? []) {
      const text = await readOptional({ project, level: 1, folder: `${moduleName}/layer_2_application/ports`, shortName: `${target.entityId}Port`, extension: '.ts' });
      if (text) ports.set(target.entityId, text);
    }
    const entities = new Map<string, string>();
    const ownEntity = await readOptional({ project, level: 1, folder: `${moduleName}/layer_3_domain/entities`, shortName: adapter.data.entityId, extension: '.ts' });
    if (ownEntity) entities.set(adapter.data.entityId, ownEntity);
    for (const target of adapter.data.mdmTargets ?? []) {
      const text = await readOptional({ project, level: 1, folder: `${moduleName}/layer_3_domain/entities`, shortName: target.entityId, extension: '.ts' });
      if (text) entities.set(target.entityId, text);
    }
    let joined = joinAdapter(adapter, bodies, project, ports, entities, unit.def.folder);
    if ('missing' in joined) {
      const open: string[] = [];
      const decided: { name: string; cause: string; kept: boolean }[] = [];
      for (const name of joined.missing) {
        const fn = adapter.data.functions.find(item => item.function === name);
        const gap = fn ? await declaredGap(project, moduleName, units, adapter, fn) : { decided: false, cause: '' };
        if (!fn || !gap.decided) open.push(name);
        else decided.push({ name, cause: gap.cause, kept: false });
      }
      if (open.length) {
        for (const name of joined.missing) missing.push(functionArg(adapter.artifactId, name));
        await writeUnitStatus(project, moduleName, {
          layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'blocked', code: 'FUNCTION_MISSING', attempt: 0,
          diagnostic: `missing ${joined.missing.join(', ')}`, inputHash: '', outputs: {},
        });
        continue;
      }
      const current = await readOptional(unit.output) ?? '';
      const code = await moduleErrorCode(project, moduleName);
      const record = await rowName(project, moduleName, adapter.data.entityId);
      for (const gap of decided) {
        const fn = adapter.data.functions.find(item => item.function === gap.name);
        if (!fn) continue;
        const previous = methodSource(current, gap.name);
        if (previous) {
          bodies.set(gap.name, previous);
          gap.kept = true;
        } else bodies.set(gap.name, declaredUnavailableMethod(adapter.artifactId, fn, code, record));
      }
      const filled = joinAdapter(adapter, bodies, project, ports, entities, unit.def.folder);
      if ('missing' in filled) {
        for (const name of filled.missing) missing.push(functionArg(adapter.artifactId, name));
        await writeUnitStatus(project, moduleName, {
          layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'blocked', code: 'FUNCTION_MISSING', attempt: 0,
          diagnostic: `missing ${filled.missing.join(', ')}`, inputHash: '', outputs: {},
        });
        continue;
      }
      const keptNames = decided.filter(gap => gap.kept).map(gap => gap.name);
      if (keptNames.length) {
        const compiled = await compileJoined(filled.source, { project, moduleName, artifactId: adapter.artifactId, defFolder: unit.def.folder });
        if (compiled.trim()) {
          const assignedGap = assignCompileErrors(filled.methods, parseCompileErrors(compiled), compiled);
          const acceptedBlame = [...assignedGap.byFunction.keys()].filter(name => !keptNames.includes(name));
          if (!acceptedBlame.length) {
            for (const gap of decided) {
              if (!gap.kept) continue;
              const fn = adapter.data.functions.find(item => item.function === gap.name);
              if (!fn) continue;
              bodies.set(gap.name, declaredUnavailableMethod(adapter.artifactId, fn, code, record));
              gap.kept = false;
            }
          }
        }
      }
      for (const gap of decided) {
        const kind = gap.kept ? 'kept the previous version' : 'declared error';
        gapLines.push(`${adapter.artifactId}.${gap.name}: ${kind}: ${gap.cause}`);
      }
      const closed = joinAdapter(adapter, bodies, project, ports, entities, unit.def.folder);
      if ('missing' in closed) continue;
      joined = closed;
    }
    const compiler = await compileJoined(joined.source, { project, moduleName, artifactId: adapter.artifactId, defFolder: unit.def.folder });
    const hits = parseCompileErrors(compiler);
    if (!compiler.trim()) {
      if (refreshThis && (await readOptional(unit.output)) === joined.source) {
        await writeUnitStatus(project, moduleName, { layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'reused', code: '', attempt: 0, diagnostic: 'kept', inputHash: '', outputs: {} });
        continue;
      }
      const hash = await writeText(unit.output, joined.source);
      wrote.push(unit.outputRef);
      for (const fn of adapter.data.functions) {
        const family = adapter.data.family === 'tdm' || adapter.data.family === 'mdm' ? adapter.data.family : null;
        if (!family) continue;
        const attempt = await readAttempt(project, moduleName, adapter.data.entityId, fn.function, hashOf(fn, family));
        if (!attempt) continue;
        const joinedHash = await sha256Text(bodies.get(fn.function) ?? '');
        // Only an answer accepted for this input is joined as such. A refused function got the previous method or a declared error: its note keeps the refusal.
        const answered = (await readAccepted(project, moduleName, adapter.data.entityId, fn.function))?.inputHash === hashOf(fn, family);
        if (!answered) {
          if (attempt.joinedHash !== joinedHash) await writeText(attemptInfo(project, moduleName, adapter.data.entityId, fn.function), `${JSON.stringify({ ...attempt, joinedHash }, null, 2)}\n`);
          continue;
        }
        if (attempt.problems.length === 0 && attempt.joinedHash === joinedHash) continue;
        await writeText(attemptInfo(project, moduleName, adapter.data.entityId, fn.function), `${JSON.stringify({ ...attempt, problems: [], joinedHash }, null, 2)}\n`);
      }
      await writeUnitStatus(project, moduleName, {
        layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'done', code: '', attempt: 0,
        diagnostic: '', inputHash: '', outputs: { [fileRef(unit.output)]: hash },
      });
      continue;
    }
    const assigned = assignCompileErrors(joined.methods, hits, compiler);
    // A compile error inside a code-written method is a generator defect, like one inside a translator.
    const functionNames = new Set(adapter.data.functions.filter(item => !isCodeWritten(adapter, item)).map(item => item.function));
    const translatorHits = [...assigned.byFunction.entries()].filter(([name]) => !functionNames.has(name));
    if (translatorHits.length > 0) {
      generatorFault = `TRANSLATOR ${translatorHits.map(([name, problems]) => `${name}: ${problems.join(' ')}`).join(' | ')}`;
      repair.splice(0, repair.length);
      await writeUnitStatus(project, moduleName, {
        layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'blocked', code: 'COMPILE_IN_TRANSLATOR', attempt: 0,
        diagnostic: generatorFault, inputHash: '', outputs: {},
      });
      break;
    }
    if (assigned.outside) {
      generatorFault = assigned.outside;
      repair.splice(0, repair.length);
      await writeUnitStatus(project, moduleName, {
        layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'blocked', code: 'COMPILE_OUTSIDE_METHOD', attempt: 0,
        diagnostic: assigned.outside, inputHash: '', outputs: {},
      });
      break;
    }
    for (const [name, problems] of assigned.byFunction) {
      const arg = functionArg(adapter.artifactId, name);
      const compileFn = adapter.data.functions.find(item => item.function === name);
      const compileFamily = adapter.data.family === 'tdm' || adapter.data.family === 'mdm' ? adapter.data.family : null;
      const compileHash = compileFn && compileFamily ? hashOf(compileFn, compileFamily) : '';
      const attempt = await readAttempt(project, moduleName, adapter.data.entityId, name, compileHash);
      const body = bodies.get(name) ?? '';
      const joinedHash = await sha256Text(body);
      const priorAttempts = attempt?.compileAttempts ?? 0;
      const storedHash = attempt?.joinedHash;
      // No field and compileAttempts already set: a note from before joinedHash. Record the hash, do not add a failure.
      // An empty hash is a new answer (acceptAnswer): count this body once.
      const bump = storedHash ? storedHash !== joinedHash : storedHash === '' || priorAttempts === 0;
      const attempts = bump ? priorAttempts + 1 : priorAttempts;
      await writeText(attemptInfo(project, moduleName, adapter.data.entityId, name), `${JSON.stringify({ attempts: attempt?.attempts ?? attempts, problems, inputHash: compileHash, compileAttempts: attempts, joinedHash }, null, 2)}\n`);
      await removeStorFile(acceptedInfo(project, moduleName, adapter.data.entityId, name));
      await markCompileCall(project, moduleName, arg, attempts, problems);
      if (attempts >= COMPILE_STOP) {
        missing.push(arg);
        notGenerated.push(`notGenerated: ${arg} — ${problems.join(' ')}`);
      } else repair.push(arg);
    }
    const stoppedHere = [...assigned.byFunction.entries()].filter(([, problems]) => problems.length > 0);
    const fourth = [...assigned.byFunction.keys()].filter(name => missing.includes(functionArg(adapter.artifactId, name)));
    const code = await moduleErrorCode(project, moduleName);
    const record = await rowName(project, moduleName, adapter.data.entityId);
    for (const name of assigned.byFunction.keys()) {
      const fn = adapter.data.functions.find(item => item.function === name);
      if (fn) bodies.set(name, declaredUnavailableMethod(adapter.artifactId, fn, code, record));
    }
    const stubbed = joinAdapter(adapter, bodies, project, ports, entities, unit.def.folder);
    const outputs: Record<string, string> = {};
    if (!('missing' in stubbed)) {
      const hash = await writeText(unit.output, stubbed.source);
      if (!wrote.includes(unit.outputRef)) wrote.push(unit.outputRef);
      outputs[fileRef(unit.output)] = hash;
    }
    await writeUnitStatus(project, moduleName, {
      layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef,
      status: fourth.length ? 'failed' : 'blocked',
      code: fourth.length ? 'notGenerated' : 'COMPILE_FAILED',
      attempt: 0,
      diagnostic: stoppedHere.map(([name, problems]) => `${name}: ${problems.join(' ')}`).join(' | '),
      inputHash: '', outputs,
    });
  }
  const callsAfter = await readCalls(project, moduleName);
  const stoppedBy = generatorFault.startsWith('TRANSLATOR ')
    ? `COMPILE_IN_TRANSLATOR ${generatorFault.slice('TRANSLATOR '.length)}`
    : generatorFault
      ? `compile error outside a method (generator defect): ${generatorFault}`
      : (state?.stoppedBy ?? '');
  // d1_547 s5: a function whose body only answers unavailable is named. Nothing stops.
  const unavailable: string[] = [];
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (!adapter) continue;
    const current = await readOptional(unit.output) ?? '';
    for (const fn of adapter.data.functions) {
      const method = methodSource(current, fn.function);
      if (method && onlyThrowsUnavailable(method)) unavailable.push(`${adapter.artifactId}.${fn.function}: the body only throws unavailable`);
    }
  }
  const report = [formatReport(moduleName, callsAfter, missing, state?.limit ?? 0, stoppedBy, state?.functions ?? []), ...unavailable, ...notGenerated, ...gapLines].join('\n');
  await writeText(file(project, moduleName, 'adapters', 'report', '.json'), `${JSON.stringify({ text: report }, null, 2)}\n`);
  if (!mode.dry) {
    await emitTdmAdapterTests(project, moduleName, units, state?.refreshRedo ?? []);
    await emitMdmAdapterTests(project, moduleName, units, state?.refreshRedo ?? []);
  }
  return { repair, report, wrote, missing };
}

/** Lines a `refresh` dry run would print for adapter tests. Writes nothing. `rewriteMoved`: refresh without `only` (d1_479 s8c). */
export async function adapterTestDryLines(project: number, moduleName: string, units: readonly M12Unit[], refreshRedo: readonly string[], rewriteMoved = false): Promise<string[]> {
  const lines: string[] = [];
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (!adapter || adapter.data.family !== 'tdm' || adapter.data.binding.kind !== 'table') continue;
    const name = `${adapter.data.entityId}Adapter.test.ts`;
    const touched = adapter.data.functions.some(fn => refreshRedo.includes(functionArg(adapter.artifactId, fn.function)));
    if (!rewriteMoved && !touched) {
      lines.push(`${name}: kept`);
      continue;
    }
    const source = await tdmAdapterTestSource(project, moduleName, units, adapter);
    const testInfo = adapterTestInfo(project, adapter, unit.def.folder);
    const current = storExists(testInfo) ? await readOptional(testInfo) : null;
    lines.push(!source || source === current ? `${name}: kept` : `${name}: would redo: ${rewriteMoved ? 'the test moved' : 'the def moved'}`);
  }
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (!adapter) continue;
    const mdm = adapter.data.family === 'mdm';
    const record = adapter.data.family === 'tdm' && !!adapter.data.mdmTargets?.length
      && adapter.data.functions.some(fn => fn.capability === 'read.mdmRecord');
    if (!mdm && !record) continue;
    const name = mdm ? `${adapter.data.entityId}Adapter.test.ts` : `${adapter.data.entityId}AdapterMdmRecord.test.ts`;
    if (!rewriteMoved && !namedInRefresh(adapter, refreshRedo)) {
      lines.push(`${name}: kept`);
      continue;
    }
    const loaded = await readPortFields(project, moduleName, adapter.data.entityId);
    const source = loaded
      ? (mdm
        ? emitMdmAdapterTest({ adapter, fields: loaded.fields, project, folder: unit.def.folder }).source
        : emitMdmRecordAdapterTest({ adapter, fields: loaded.fields, project, folder: unit.def.folder }).source)
      : null;
    const testInfo: M12FileInfo = {
      project, level: 1, folder: unit.def.folder,
      shortName: mdm ? `${adapter.data.entityId}Adapter` : `${adapter.data.entityId}AdapterMdmRecord`,
      extension: '.test.ts',
    };
    const current = storExists(testInfo) ? await readOptional(testInfo) : null;
    lines.push(!source || source === current ? `${name}: kept` : `${name}: would redo: ${rewriteMoved ? 'the test moved' : 'named in only'}`);
  }
  return lines;
}

/** d1_479 s8c. Refresh without `only`: rewrite every adapter test whose emitted text differs. No model call. */
async function emitMovedAdapterTests(project: number, moduleName: string, units: readonly M12Unit[]): Promise<void> {
  await emitTdmAdapterTests(project, moduleName, units, [], true);
  await emitMdmAdapterTests(project, moduleName, units, [], true);
}

function namedInRefresh(adapter: L1AdapterDef, refreshRedo: readonly string[]): boolean {
  return adapter.data.functions.some(fn => refreshRedo.includes(functionArg(adapter.artifactId, fn.function)));
}

async function readPortValue(project: number, moduleName: string, entityId: string): Promise<unknown | null> {
  const portText = await readOptional({
    project, level: 1, folder: `${moduleName}/layer_2_application/ports`, shortName: `${entityId}Port`, extension: '.defs.ts',
  });
  if (!portText) return null;
  const start = portText.indexOf('= ');
  const end = portText.indexOf(' as const', start);
  if (start < 0 || end < 0) return null;
  return JSON.parse(portText.slice(start + 2, end)) as unknown;
}

async function stagePort(project: number, moduleName: string, entityId: string): Promise<boolean> {
  return isStagePortValue(await readPortValue(project, moduleName, entityId));
}

async function rowName(project: number, moduleName: string, entityId: string): Promise<string> {
  return rowTypeName(entityId, await stagePort(project, moduleName, entityId));
}

async function readPortFields(project: number, moduleName: string, entityId: string): Promise<{ stage: boolean; fields: PortField[] } | null> {
  const port = await readPortValue(project, moduleName, entityId);
  if (!port) return null;
  if (isStagePortValue(port)) {
    const entityDef = (port as { data: { entityDef?: string } }).data.entityDef ?? '';
    const where = entityDefLocation(entityDef);
    const text = where
      ? await readOptional({ project, level: 1, folder: where.folder, shortName: where.shortName, extension: '.defs.ts' })
      : null;
    const ontologyRef = text ? moduleOntologyRef(text, entityId) : null;
    const ontologyInfo = ontologyRef ? infoOfRef(ontologyRef, project) : null;
    const ontologyText = ontologyInfo ? await readOptional(ontologyInfo) : null;
    return { stage: true, fields: text ? fieldsFromDomainText(text, ontologyText ?? undefined) : [] };
  }
  const fields = (port as L1PortDef).data?.record?.fields;
  if (!fields) return null;
  return { stage: false, fields };
}

function adapterTestInfo(project: number, adapter: L1AdapterDef, folder: string): M12FileInfo {
  return {
    project, level: 1, folder, shortName: `${adapter.data.entityId}Adapter`, extension: '.test.ts',
  };
}

async function tdmAdapterTestSource(project: number, moduleName: string, units: readonly M12Unit[], adapter: L1AdapterDef): Promise<string | null> {
  if (adapter.data.binding.kind !== 'table') return null;
  const tables = new Map<string, L1TableDef>();
  for (const unit of units) {
    const table = tableDef(unit);
    if (table) tables.set(table.artifactId, table);
  }
  const table = tables.get(adapter.data.binding.artifactId);
  if (!table) return null;
  const loaded = await readPortFields(project, moduleName, adapter.data.entityId);
  if (!loaded) return null;
  const unit = units.find(item => adapterDef(item)?.artifactId === adapter.artifactId);
  return emitAdapterTest({ adapter, table, fields: loaded.fields, project, domainType: loaded.stage, folder: unit?.def.folder });
}

/** After the join, a tdm adapter that already has a `.ts` gets a test per function. An existing test is rewritten when `refresh` redid one of its functions and the text moved. */
async function emitTdmAdapterTests(project: number, moduleName: string, units: readonly M12Unit[], refreshRedo: readonly string[], rewriteMoved = false): Promise<void> {
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (!adapter || adapter.data.family !== 'tdm' || adapter.data.binding.kind !== 'table') continue;
    if (!storExists(unit.output)) continue;
    const touched = rewriteMoved || namedInRefresh(adapter, refreshRedo);
    const testInfo = adapterTestInfo(project, adapter, unit.def.folder);
    if (storExists(testInfo) && !touched) continue;
    const source = await tdmAdapterTestSource(project, moduleName, units, adapter);
    if (!source) continue;
    if (storExists(testInfo) && (await readOptional(testInfo)) === source) continue;
    await writeText(testInfo, source);
  }
}

/** After the join, an mdm adapter (and a tdm `read.mdmRecord`) that already has a `.ts` gets a test. An existing test is rewritten when `refresh` redid one of its functions and the text moved. */
async function emitMdmAdapterTests(project: number, moduleName: string, units: readonly M12Unit[], refreshRedo: readonly string[], rewriteMoved = false): Promise<void> {
  for (const unit of units) {
    const adapter = adapterDef(unit);
    if (!adapter || !storExists(unit.output)) continue;
    const loaded = await readPortFields(project, moduleName, adapter.data.entityId);
    if (!loaded) continue;
    const touched = rewriteMoved || namedInRefresh(adapter, refreshRedo);
    if (adapter.data.family === 'mdm') {
      const testInfo: M12FileInfo = {
        project, level: 1, folder: unit.output.folder, shortName: `${adapter.data.entityId}Adapter`, extension: '.test.ts',
      };
      if (storExists(testInfo) && !touched) continue;
      const source = emitMdmAdapterTest({ adapter, fields: loaded.fields, project, folder: unit.def.folder }).source;
      if (storExists(testInfo) && (await readOptional(testInfo)) === source) continue;
      await writeText(testInfo, source);
      continue;
    }
    if (adapter.data.family !== 'tdm' || !adapter.data.mdmTargets?.length) continue;
    if (!adapter.data.functions.some(fn => fn.capability === 'read.mdmRecord')) continue;
    const testInfo: M12FileInfo = {
      project, level: 1, folder: unit.output.folder, shortName: `${adapter.data.entityId}AdapterMdmRecord`, extension: '.test.ts',
    };
    if (storExists(testInfo) && !touched) continue;
    const source = emitMdmRecordAdapterTest({ adapter, fields: loaded.fields, project, folder: unit.def.folder }).source;
    if (storExists(testInfo) && (await readOptional(testInfo)) === source) continue;
    await writeText(testInfo, source);
  }
}

export async function emitTables(project: number, moduleName: string, units: readonly M12Unit[]): Promise<string[]> {
  const lines: string[] = [];
  for (const unit of units) {
    const table = tableDef(unit);
    if (!table) continue;
    const defsExists = storExists(unit.def);
    const tsExists = storExists(unit.output);
    if (!shouldWriteTable({ defsExists, tsExists })) {
      const hash = tsExists ? await sha256Text(await readOptional(unit.output) ?? '') : '';
      if (tsExists) await writeUnitStatus(project, moduleName, { layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'reused', code: '', attempt: 0, diagnostic: 'kept: already exists', inputHash: '', outputs: { [fileRef(unit.output)]: hash } });
      lines.push(`${unit.unitId}: kept: already exists`);
      continue;
    }
    const emitted = emitTable(table, project);
    const hash = await writeText(unit.output, emitted.source);
    await writeUnitStatus(project, moduleName, { layer: 'l1adapters', unitId: unit.unitId, defRef: unit.defRef, status: 'done', code: '', attempt: 0, diagnostic: emitted.report.join('; '), inputHash: '', outputs: { [fileRef(unit.output)]: hash } });
    lines.push(`${unit.unitId}: ${unit.outputRef}`);
  }
  return lines;
}

/**
 * The fan-out parent. The host refuses an update-status of a parallel child, and does not start the child model call,
 * when the parent has progress and no interaction (the real host, d1_473 s3: HTTP 409 "Parallel parent step has no
 * interaction"). The interaction below is the shape agentNewSolution5 and the old defs agent proved.
 */
export function fanoutStep(agentName: string, planId: string, prompt: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: m12AgentInteraction([`queued ${total} functions with maxParallel=${MAX_PARALLEL}`]),
    stepTitle: PROGRESS_TITLE,
    status: 'in_progress',
    nextSteps: [],
    agentName,
    prompt,
    rags: [],
    onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: PROGRESS_TITLE },
    planning: { planId, dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

export function joinStep(agentName: string, planId: string, dependsOn: string, prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'Join adapter methods',
    status: 'waiting_dependency',
    nextSteps: [],
    agentName,
    prompt,
    rags: [],
    planning: { planId, dependsOn: [dependsOn], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

/** The path the s2a record uses, kept next to the stor file this step writes. */
export function acceptedPath(moduleName: string, entityId: string, functionName: string): string {
  return acceptedFunctionPath(moduleName, entityId, functionName);
}
