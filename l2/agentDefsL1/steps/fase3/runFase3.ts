/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/runFase3.ts" enhancement="_blank"/>

import type { IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { DEFS_FANOUT_CONTENT, requireDefsSystemPrompt } from '/_102021_/l2/agentDefsL1/defsAlias.js';
import { refusalIntents } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';
import { missingDerived, missingDerivedText } from '/_102021_/l2/agentDefsL1/steps/derived/derivedState.js';
import { buildAssemblyDef, checkAssemblyDef, renderAssemblyDef } from '/_102021_/l2/helpers/l1Defs/assemblyDef.js';
import { findRoute, readInventoryFromRelease, readInventoryFromStor, readL4Texts, readOutsideTexts, type InventoryRoute, type ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { renderL4Inventory } from '/_102021_/l2/agentDefsL1/steps/routePackage.js';
import { answeredCall } from '/_102021_/l2/agentDefsL1/steps/run/callLog.js';
import { legacyDefFiles } from '/_102021_/l2/helpers/l1Defs/l1DefsValidate.js';
import { L1_DEFS_SCHEMA_VERSION, type L1Authority, type L1Call, type L1EndpointDef, type L1NamedDef, type L1Need, type L1Unavailable, type L1UsecaseDef } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { askUnit, inFlight, MAX_WAVES, planWave, roundSettled, waitingReason, wantsAgain, type WaveUnit } from '/_102021_/l2/helpers/waves/waves.js';
import { closeRoute } from '/_102021_/l2/agentDefsL1/steps/fase3/join4.js';
import { l4NamesFrom, removeStaleDefs } from '/_102021_/l2/agentDefsL1/steps/publish/runPublish.js';
import { readL4Revision, reportToImprove, type Fase3ImproveReport } from '/_102021_/l2/agentDefsL1/steps/fase3/improveReport.js';
import { contractShape, routeSliceInput, sliceChanges, sliceOf, unionInput, usecaseSliceInput, type Slice } from '/_102021_/l2/agentDefsL1/steps/fase3/l4Slice.js';
import { computedLines, computedWarnings, derivedWarnings, settleLines } from '/_102021_/l2/agentDefsL1/steps/fase3/report.js';
import { describeChange, needContent, settleAnswer, type SettleResult } from '/_102021_/l2/agentDefsL1/steps/fase3/settle.js';
import { gapFamily, generationUnfinishedOf, groupGaps, l4KindsOf, l4WordsOf, groupOf, missingDefinitionOf, type GapGroup4, type L4Kinds, type RouteGap } from '/_102021_/l2/agentDefsL1/steps/fase3/improveGroups.js';
import {
  WRITE_DECISION,
  decisionParameters,
  checkDecision,
  decisionReport,
  parseWriteDecision,
  renderDecisionPackage,
  type CatalogUsecase,
  type DecisionGap,
  type DecisionNeed,
  type DecisionRow,
  type GapGroup,
  type PurposePair,
} from '/_102021_/l2/agentDefsL1/steps/fase3/decide.js';
import {
  WRITE_NEEDS,
  WRITE_NEEDS_PARAMETERS,
  checkNeeds,
  isHeldLeaf,
  heldNames,
  unavailableNote,
  endpointFile,
  needsFacts,
  parseWriteNeeds,
  renderEndpoint,
  renderNeedsPackage,
  routeReuseKey,
  stampGapCause,
  type PortFunction,
} from '/_102021_/l2/agentDefsL1/steps/stages/shared/needs.js';
import {
  WRITE_USECASE,
  WRITE_USECASE_PARAMETERS,
  checkUsecase,
  parseWriteUsecase,
  renderUsecase,
  renderUsecasePackage,
  reviewUsecase,
  usecaseFacts,
  usecaseReport,
} from '/_102021_/l2/agentDefsL1/steps/fase3/usecases.js';

const MAX_PARALLEL = 10;
const MARK = '"generatedBy": "agentDefsL1"';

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

export interface Fase3RouteRow {
  routeId: string;
  page: string;
  key: string;
  reason: 'new' | 'kept' | 'redo: package changed' | 'redo: target';
  status: 'pending' | 'accepted' | 'kept' | 'repair' | 'failed' | 'unavailable';
  attempts: number;
  /** How many times step 4 sent this route back to step 1. */
  returns?: number;
  ready?: boolean;
  errors: string[];
  needs?: L1Need[];
  gaps?: L1EndpointDef['gaps'];
  calls?: L1Call[];
  output?: Record<string, string>;
  authority?: L1Authority[];
  unavailable?: L1Unavailable;
  model?: string;
  cost?: number;
  /** Model calls of this route, summed from its own file. Not the endpoint `calls` list. */
  modelCalls?: number;
  /** d1_476: the direct slice of the L4 of the answer kept here, and the L4 revision it was given on. */
  slice?: Slice;
  l4Revision?: string;
  /** The form of the contract the answer was given on (`contractShape`). */
  shape?: string;
  /** How the answer of a route asked again was settled against the earlier one. */
  settle?: RouteSettle;
}

export interface RouteSettle {
  keep: 'prior' | 'new';
  contentSame: boolean;
  hadGap: boolean;
  directChanges: string[];
  withoutDirectCause: boolean;
  changedNeeds: string[];
  /** `found`: the slice of before came from the slice recorded or from the copy of the L4 of that revision; `missing`: there was none, and everything counts as changed. */
  before: 'recorded' | 'copy' | 'same L4' | 'missing';
  /** `keep=<route>` gave the earlier answer back. */
  explicit?: boolean;
  /** The form of the contract: `same`, `changed`, or `unknown` (no record: the first half of the old key decided). `text`: only the comment of the contract changed. */
  contract?: 'same' | 'changed' | 'unknown';
  contractText?: boolean;
  /** What moved in the answer, by need, for the report. */
  diff?: string[];
}

/** The earlier answer of a route, kept in its unit while a new one is asked (`keep=<route>` gives it back). */
export interface PriorAnswer {
  needs: L1Need[];
  gaps: NonNullable<L1EndpointDef['gaps']>;
  slice?: Slice;
  revision: string;
  /** The form of the contract of the earlier answer, and the contract half of its key (contract text and form). */
  shape?: string;
  contractKey?: string;
}

export interface Fase3UsecaseRow {
  name: string;
  reason: 'new' | 'extend' | 'kept';
  status: 'pending' | 'accepted' | 'kept' | 'repair' | 'failed';
  attempts: number;
  errors: string[];
  model?: string;
  cost?: number;
  /** Model calls of this use case, summed from its own file. */
  modelCalls?: number;
  /** Settled by an earlier round and kept by this one: its calls are not this round's (the cap counts the round's own). */
  carried?: boolean;
  /** d1_476: why it is asked again (`extend`) although its decision holds. */
  redo?: string;
  def?: L1UsecaseDef;
}

export interface Fase3State {
  generatedBy: 'agentDefsL1';
  moduleName: string;
  taskId: string;
  active: boolean;
  limit: number;
  calls: number;
  /** Set when the call limit stops the round. */
  stopped?: string;
  /** `/fase3 calls=<n>`: the model calls this round may send. The `limit` is this number. */
  cap?: number;
  /** The wave a repair join schedules next, per kind of unit. Written only once a repair wave was scheduled. */
  /** `joinWaited`: the wave whose join returned `wait` (d1_477 s1kba). The last child to read an answer clears it and schedules that join again. */
  waves?: { routes?: number; usecases?: number; joinWaited?: number };
  /** d1_476 s5: lines of the report that are about the round, not about a unit. */
  notes?: string[];
  /** `/fase3 noimprove`: the round does not write the Improve; the report of the round carries what it would have written. */
  noImprove?: boolean;
  /** What step 4 reported to the Improve of the L4 (the groups of the missing things, the readings and why nothing was written, when it was not). */
  improve?: Fase3ImproveReport;
  /** Use cases of the module that no route `ready` calls any more, removed by the generator at step 4. */
  removed?: Array<{ name: string; cost: number; calls: number }>;
  /** Units freed with `lost=`: the call of each stays counted as paid and its answer is not read. */
  lost?: string[];
  lastStep: number;
  project: number;
  /** `/fase3 <route>`: step 1 of this route only. No decision, no use cases, no step 4. */
  only?: string;
  /** `/fase3 until=needs|decide`: stop after step 1, or after the decision (step 2). A later run resumes from the saved state. */
  until?: 'needs' | 'decide';
  routes: Fase3RouteRow[];
  decision?: Fase3Decision;
  usecases?: Fase3UsecaseRow[];
  /** d1_476: the L4 revision of this round (the answers kept or given now are on it), and the one the answers of the round before were on. */
  l4Revision?: string;
  fromL4Revision?: string;
  /** d1_476 s3: the decision is asked again only for these needs (`endpoint\nneedId`); the others keep the decision they have. */
  reopen?: { keys: string[]; attempts: number; errors: string[] };
}

export interface Fase3Decision {
  status: 'accepted' | 'repair' | 'failed';
  attempts: number;
  errors: string[];
  decisions: DecisionRow[];
  samePurposePairs: PurposePair[];
  /** Step 2: the gaps of step 1 grouped by what is missing (one cause each). */
  gapGroups?: GapGroup[];
  /** The needs the decision was made on: `endpoint\nneedId` → hash of the need. A later round keeps the decision while the needs of the routes without a gap are the same. */
  basis?: Record<string, string>;
  /** 2: the basis is the content of the needs (d1_476); an earlier one was made with the purpose in it and is made again. */
  basisV?: number;
  /** The decision of an earlier round, kept by this one: its calls are not this round's (the cap counts the round's own). */
  carried?: boolean;
  model?: string;
  cost?: number;
}

export function isFase3Command(value: string): boolean {
  return tokenize(value)[1] === '/fase3';
}

/** Step 1 only. Opens the fan-out of routes that are not reused, then the join. */
export async function startFase3(agent: IAgentMeta, context: mls.msg.ExecutionContext, userPrompt: string): Promise<mls.msg.AgentIntent[]> {
  const tokens = tokenize(userPrompt);
  if (!tokens[0]) return refusalIntents(agent, context, 'Module is missing. Pass @@agentDefsL1 <module> /fase3.');
  // `routes=<id>,<id>` names the routes to redo (the others keep their saved answer).
  // `usecases=<id>,<id>` names the use cases to redo (step 1 and the decision do not run; the others stay, even when the conference of now would refuse them).
  // `dry` plans the round and sends nothing.
  const bareOption = tokens[2] === 'dry' || tokens[2] === 'redecide' || tokens[2] === 'noimprove' || /^keep=\S+$/u.test(tokens[2] ?? '') || /^calls=\d+$/u.test(tokens[2] ?? '') || /^lost=\S+$/u.test(tokens[2] ?? '') || /^routes=\S+$/u.test(tokens[2] ?? '') || /^usecases=\S+$/u.test(tokens[2] ?? '');
  const options = tokens.slice(bareOption ? 2 : 3);
  const namedArg = options.find(item => item.startsWith('routes='));
  const usecasesArg = options.find(item => item.startsWith('usecases='));
  const dry = options.includes('dry');
  // `redecide` drops the saved decision: the decision is asked again even when every route is kept.
  const redecide = options.includes('redecide');
  // `noimprove`: the round does not write the Improve of the L4; the report of the round says what it would have written.
  const noImprove = options.includes('noimprove');
  // `calls=<n>` caps the model calls of the round (`calls=0`: none). The agent stops with the reason instead of asking the model.
  const capArg = options.find(item => /^calls=\d+$/u.test(item));
  const cap = capArg ? Number(capArg.slice('calls='.length)) : undefined;
  // `lost=<unit>,<unit>`: the task that held the answer of that unit's prompt is gone. Explicit, never automatic: the call stays counted as paid, the unit is freed to be asked once more.
  const lostArg = options.find(item => /^lost=\S+$/u.test(item));
  // `keep=<route>,<route>`: the route keeps its earlier answer (d1_476): explicit and recorded, after the report said its content changed with no direct cause.
  const keepArg = options.find(item => /^keep=\S+$/u.test(item));
  const keepNames = keepArg ? keepArg.slice('keep='.length).split(',').filter(Boolean) : [];
  const lostNames = lostArg ? lostArg.slice('lost='.length).split(',').filter(Boolean) : [];
  const unknownOption = options.find(item => item !== 'dry' && item !== 'redecide' && item !== 'noimprove' && !/^keep=\S+$/u.test(item) && !item.startsWith('routes=') && !item.startsWith('usecases=') && !/^calls=\d+$/u.test(item) && !/^lost=\S+$/u.test(item));
  if (unknownOption) return refusalIntents(agent, context, `Unexpected extra argument: ${unknownOption}. Options: dry, redecide, noimprove, keep=, routes=, usecases=, calls=, lost=.`);
  if (namedArg && usecasesArg) return refusalIntents(agent, context, '`usecases=` and `routes=` name one step each: use one of them.');
  // A dry run writes nothing, and freeing a lost unit writes its file: the two do not go together.
  if (dry && lostArg) return refusalIntents(agent, context, '`dry` writes nothing and `lost=` frees a unit: use one of them.');
  const moduleName = tokens[0];
  const replay = tokens[2] === 'replay';
  const stage = /^until=(needs|decide)$/u.exec(tokens[2] ?? '');
  const until = stage ? (stage[1] as 'needs' | 'decide') : undefined;
  const only = stage || replay || bareOption ? '' : tokens[2] ?? '';
  if (!/^[a-z][A-Za-z0-9]*$/u.test(moduleName)) return refusalIntents(agent, context, `Invalid module name: ${moduleName}`);
  const project = Number(mls.actualProject || 0);
  if (!Number.isInteger(project) || project <= 0) return refusalIntents(agent, context, 'No open project.');
  const legacy = await readLegacy(project, moduleName);
  if (legacy.length) {
    return refusalIntents(agent, context, `fase3 refuses defs without status: ${legacy.join(', ')}`);
  }
  const inventory = await readInventoryFromStor(project, moduleName);
  // d1_477 s1d: a derived field the record does not carry, with nobody to explain it, would come back empty and no error: the phase does not start for it.
  const unexplained = await missingDerived(project, moduleName, inventory);
  if (unexplained.length) return refusalIntents(agent, context, missingDerivedText(moduleName, unexplained));
  const l4Text = reuseBasis(inventory, await readPorts(project, moduleName));
  const previous = await readState(project, moduleName);
  const lost = await freeLostUnits(project, moduleName, lostNames, inventory, previous);
  if (typeof lost === 'string') return refusalIntents(agent, context, lost);
  if (keepNames.length && !dry) {
    const refused = await keepEarlierAnswers(project, moduleName, keepNames, previous);
    if (refused) return refusalIntents(agent, context, refused);
  }
  // `usecases=` redoes only the named use cases. Step 1 and the decision do not run; a name that is not a use case of the decision stops the round before any call.
  if (usecasesArg) return startNamedUsecases(agent, context, moduleName, project, previous, usecasesArg, dry, cap, noImprove, lost);
  if (replay) return replayRoutes(agent, context, inventory, previous, moduleName, project);
  if (only && !inventory.routes.some(item => item.routeId === only)) return refusalIntents(agent, context, `Unknown route: ${only}`);
  const named = new Set((namedArg ?? '').slice('routes='.length).split(',').filter(Boolean));
  const missing = [...named].filter(id => !inventory.routes.some(item => item.routeId === id));
  if (missing.length) return refusalIntents(agent, context, `Unknown route: ${missing.join(', ')}`);
  const routes = inventory.routes
    .filter(item => !only || item.routeId === only)
    .map(item => routeRow(item.routeId, item.pageId, routeReuseKey(contractSlice(item), l4Text), previous, Boolean(only) || named.has(item.routeId), { legacyKey: routeReuseKey(contractSliceLegacy(item), l4Text), shape: contractShape(item) }));
  const legacies = new Map(inventory.routes.map(item => [item.routeId, { legacyKey: routeReuseKey(contractSliceLegacy(item), l4Text), shape: contractShape(item) }]));
  // d1_476: the L4 revision of this round, and the one the answers kept from the round before were given on.
  const l4Read = await readL4Revision(project, moduleName);
  const l4Now = l4Read.revision;
  // The second part of a round in two (the round before stopped at `until=needs`) still compares with the L4 of before the first part: the revision of the answers kept is the one of that round.
  const fromRevision = previous?.until === 'needs' && previous.fromL4Revision ? previous.fromL4Revision : previous?.l4Revision ?? previous?.improve?.baseRevision ?? '';
  const sending = routes.filter(row => row.status === 'pending');
  // Step 3 of a run that resumes from a saved decision: one call per use case that is not a reuse.
  const toWrite = !only && !redecide && !sending.length && until !== 'decide' && previous?.decision?.status === 'accepted'
    ? new Set(previous.decision.decisions.filter(item => item.kind !== 'reuse').map(item => item.usecase)).size
    : 0;
  if (dry) return dryPlan(agent, context, moduleName, project, routes, sending.length, until, redecide, toWrite, await dryDirectLines(project, moduleName, previous, routes, l4Now, l4Read.reason, fromRevision, legacies));
  // The cap is the agent's own limit: a round that needs more calls than the cap stops here, with the reason, before any prompt.
  if (cap !== undefined && !only) {
    const needed = await firstCallNeeded(project, moduleName, routes, previous, until, redecide);
    if (needed && needed.count > cap) {
      const reason = `call cap reached: ${needed.what} needed a model call (cap ${cap}, round needs ${needed.count})`;
      const stopped: Fase3State = { generatedBy: 'agentDefsL1', moduleName, taskId: context.task?.PK || '', active: false, limit: cap, calls: 0, cap, stopped: reason, lastStep: 0, project, ...(previous ? { routes: previous.routes, ...(previous.decision ? { decision: previous.decision } : {}), ...(previous.usecases ? { usecases: previous.usecases } : {}) } : { routes }) };
      await writeState(stopped);
      return [opened(agent, context, moduleName, project), addStep(context, closedStep(JSON.stringify({ moduleName, project }), reason), true)];
    }
  }
  const state: Fase3State = {
    generatedBy: 'agentDefsL1',
    moduleName,
    taskId: context.task?.PK || '',
    active: true,
    limit: cap !== undefined ? cap : only ? 2 : named.size && until === 'needs' ? 2 * sending.length : 2 * routes.length + 2,
    calls: 0,
    ...(cap !== undefined ? { cap } : {}),
    ...(noImprove ? { noImprove: true } : {}),
    ...(lost.length ? { lost } : {}),
    ...(previous?.removed?.length ? { removed: previous.removed } : {}),
    ...(previous?.until === 'needs' && previous.notes?.length ? { notes: previous.notes } : {}),
    l4Revision: l4Now,
    ...(fromRevision ? { fromL4Revision: fromRevision } : {}),
    lastStep: 0,
    project,
    ...(only ? { only } : {}),
    ...(until ? { until } : {}),
    routes,
    decision: only || redecide ? undefined : carriedDecision(previous, routes.every(row => row.status === 'kept')),
  };
  await recordKeptRows(state);
  await writeState(state);
  // A new decision may name its use cases again: the units of the old one are not its answers.
  if (redecide) for (const name of new Set((previous?.decision?.decisions ?? []).map(item => item.usecase))) await writeUnit(project, moduleName, usecaseShort(name), emptyUnit());
  // A route whose prompt of an open round is still in flight keeps its unit: it is not reset and not asked again (its answer is not read here).
  const waitingRoutes: string[] = [];
  let keptUnits = 0;
  for (const row of routes) {
    if (row.status !== 'pending') continue;
    const unit = await readUnit(project, moduleName, routeShort(row.routeId));
    if (unit && inFlight(unit)) {
      waitingRoutes.push(row.routeId);
      continue;
    }
    if (lost.includes(row.routeId)) {
      // A route named to be redone, or whose contract changed, whose old call was lost: the old call was for another question, so the redo is a round of its own, with its own two calls.
      // A lost call of this same key (first wave of the round) keeps its count. What was paid stays in `cost` and `model`.
      if ((named.has(row.routeId) || unit?.key !== row.key) && unit) await writeUnit(project, moduleName, routeShort(row.routeId), { ...emptyUnit(), cost: unit.cost, ...(unit.model ? { model: unit.model } : {}), ...priorFor(previous, row.routeId, fromRevision, unit, legacies.get(row.routeId)) });
      continue;
    }
    // The answers of an earlier run of this same route key are read already (the host ran the join before them): they are kept, not asked again.
    if (row.reason === 'new' && unit && unit.key === row.key && unit.status !== 'pending' && unit.attempts > 0) {
      keptUnits += 1;
      continue;
    }
    await writeUnit(project, moduleName, routeShort(row.routeId), { ...emptyUnit(), ...priorFor(previous, row.routeId, fromRevision, unit, legacies.get(row.routeId)) });
  }
  if (keptUnits) {
    await mergeRouteFiles(state);
    recount(state);
    await writeState(state);
  }
  const pending = routes.filter(row => (row.status === 'pending' || (row.status === 'repair' && row.attempts < 2 && !waitingRoutes.includes(row.routeId))) && !waitingRoutes.includes(row.routeId)).map(row => row.routeId);
  const prompt = JSON.stringify({ moduleName, project });
  if (waitingRoutes.length && !pending.length) {
    const reason = waitingReason(waitingRoutes);
    state.stopped = reason;
    state.active = false;
    await writeState(state);
    return [opened(agent, context, moduleName, project), addStep(context, closedStep(prompt, reason), true)];
  }
  if (!pending.length) {
    await finish(state, inventory);
    if (!only && until !== 'needs') {
      const next = await resumeSteps(context, state, prompt);
      if (next) return [opened(agent, context, moduleName, project), ...next];
    }
    return [opened(agent, context, moduleName, project), addStep(context, closedStep(prompt, reportText(state)), true)];
  }
  const fan = addStep(context, fanoutStep(prompt, pending.length), true);
  return [
    opened(agent, context, moduleName, project),
    { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
    addStep(context, joinStep(prompt), true),
  ];
}

export async function beforeFase3(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const plan = step.planning?.planId || parentStep.planning?.planId || '';
  // The step that only reports (a dry, a stop, a waiting) must not run a join: its plan is its own (d1_475 s4; measured: the dry of 15/12 ran as a join and asked the decide).
  if (plan === 'fase3-closed') return [done(context, parentStep, step, hookSequential, 'completed', String(objectOrNull(step.prompt || '')?.kept ?? 'fase3 closed'))];
  if (plan === 'fase3-endpoints') return runEndpoints(context, parentStep, step, hookSequential);
  if (plan === 'fase3-join' || plan === 'fase3-join-again') return runJoin(context, parentStep, step, hookSequential);
  if (plan === 'fase3-decide') return beforeDecide(context, parentStep, step, hookSequential);
  if (plan === 'fase3-usecase' || plan === 'fase3-usecase-again') {
    // A child of a second wave reuses a finished child's step and its prompt is the plain use-case name, not JSON (measured 15/12: 2 of 12 children failed here).
    if (plan === 'fase3-usecase-again' || String(objectOrNull(step.prompt || '')?.join ?? '') === 'usecases') return runUsecaseJoin(context, parentStep, step, hookSequential);
    // The host runs each child as a clone of the fan-out step: it keeps `progress`, and `args` names the use case.
    return beforeUsecase(context, parentStep, step, hookSequential, args);
  }
  // The host runs each child as a clone of the fan-out step: it keeps `progress`, its `prompt` is the plain route id (not JSON) and `args` names it too.
  // The module and the project are in the fan-out step's prompt (`parentStep`).
  const body = childBody(parentStep, step, args);
  const routeId = String(body.routeId ?? body.arg ?? '');
  if (!routeId) return [done(context, parentStep, step, hookSequential, 'completed', 'fase3 fan-out queued')];
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const file = (await readUnit(project, moduleName, routeShort(routeId))) ?? emptyUnit();
  // One call plus one repair. The child refuses before the prompt so a late wave cannot spend another call. It counts the calls sent, not the
  // answers read: the host may run a repair wave's join before the answers of the wave are read (measured 15/12: 3 routes called 5 times).
  const asked = askUnit(file);
  if (!asked.ask) return [done(context, parentStep, step, hookSequential, 'completed', asked.why === 'waiting' ? `${routeId}: ${waitingReason([routeId])}` : `${routeId}: repair exhausted`)];
  const repair = (await readState(project, moduleName))?.routes.find(row => row.routeId === routeId);
  const errors = file.status === 'repair' && file.errors.length ? file.errors : repair?.status === 'repair' ? repair.errors : [];
  const cappedRoute = await capZeroReason(project, moduleName, `step 1 (${routeId})`);
  if (cappedRoute) return [done(context, parentStep, step, hookSequential, 'failed', cappedRoute)];
  file.calls += 1;
  if (repair?.key) file.key = repair.key;
  await writeUnit(project, moduleName, routeShort(routeId), file);
  const inventory = await readInventoryFromStor(project, moduleName);
  const ports = await readPorts(project, moduleName);
  const l4Text = renderL4Inventory(inventory);
  const human = renderNeedsPackage(inventory, routeId, l4Text, ports, await readHexagonal(), await readDerivedDefTexts(project, moduleName));
  const system = await readPrompt();
  const extra = errors.length ? `\n\nFix only these errors:\n${errors.join('\n')}` : '';
  // The host matches the prompt result to this hook by `args`: give back the argument it passed, not a new text.
  const childPrompt = (args || '').trim() || routeId;
  return [promptReady(context, parentStep, step, hookSequential, system, human + extra, childPrompt)];
}

export async function afterFase3(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  // A fan-out child reaches the hook without `planning`: its plan is the plan of the fan-out step (`parentStep`).
  const plan = step.planning?.planId || parentStep.planning?.planId || '';
  if (plan === 'fase3-decide') return afterDecide(context, parentStep, step, hookSequential);
  if (plan === 'fase3-usecase') {
    const body = childBody(parentStep, step);
    if (String(body.join ?? '') === 'usecases' || !String(body.usecase ?? body.arg ?? '')) {
      return [done(context, parentStep, step, hookSequential, 'completed', 'fase3 use-case step closed')];
    }
    return afterUsecase(context, parentStep, step, hookSequential);
  }
  const body = childBody(parentStep, step);
  if (plan !== 'fase3-route' || !String(body.routeId ?? body.arg ?? '')) {
    return [done(context, parentStep, step, hookSequential, 'completed', 'fase3 step closed')];
  }
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const routeId = String(body.routeId ?? body.arg ?? '');
  const file = (await readUnit(project, moduleName, routeShort(routeId))) ?? emptyUnit();
  const call = answeredCall(traceOf(step));
  if (call) {
    file.model = call.model;
    file.cost += call.cost;
  }
  try {
    const inventory = await readInventoryFromStor(project, moduleName);
    const found = findRoute(inventory, routeId);
    const ports = await readPorts(project, moduleName);
    const parsed = parseWriteNeeds(step.interaction && (step.interaction as { payload?: unknown }).payload);
    const facts = needsFacts(inventory, found, ports);
    const errors = checkNeeds(facts, parsed.needs, parsed.gaps);
    file.needs = parsed.needs;
    file.gaps = parsed.gaps.map(gap => stampGapCause(gap, facts.outputLeaves));
    // A new answer is settled against the earlier one again (d1_476).
    file.settled = false;
    file.attempts += 1;
    if (errors.length) {
      file.errors = errors;
      file.ready = false;
      if (file.attempts >= 2) {
        file.status = 'unavailable';
        file.unavailable = generationUnfinishedOf(errors.join('; '));
      } else {
        file.status = 'repair';
      }
    } else {
      file.status = 'accepted';
      file.errors = [];
      file.ready = false;
    }
  } catch (error) {
    file.attempts += 1;
    file.errors = [error instanceof Error ? error.message : String(error)];
    file.status = 'failed';
  }
  await writeUnit(project, moduleName, routeShort(routeId), file);
  const label = file.status === 'accepted' ? 'accepted' : file.errors.join('; ');
  const closed = done(context, parentStep, step, hookSequential, file.status === 'failed' ? 'failed' : 'completed', `${routeId}: ${file.status} ${label}`);
  const again = await joinAgain(context, project, moduleName, state => state.waves?.routes ?? 1, liveRouteUnits, prompt => joinAgainStep(prompt), parentStep.prompt || '');
  return again ? [again, closed] : [closed];
}

async function runJoin(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const body = readBody(step.prompt || '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  await mergeRouteFiles(state);
  recount(state);
  await writeCbCost(state);
  const wave = state.waves?.routes ?? 1;
  const plan = planWave(routeUnits(state), { wave, room: state.limit - state.calls });
  if (plan.kind === 'wait') {
    // A repair is in flight: the join leaves the round open and schedules nothing. The mark lets the last child ask for this join again.
    markWait(state, wave);
    await writeState(state);
    await writeCbCost(state);
    return [done(context, parentStep, step, hookSequential, 'completed', waitingReason(plan.waiting))];
  }
  clearWait(state);
  if (plan.kind === 'ceiling') {
    for (const name of plan.open) {
      const row = state.routes.find(item => item.routeId === name);
      if (row) await cutOpen(wave, message => cutRoute(state, row, message), () => cutRoute(state, row));
    }
  }
  if (plan.kind === 'repair') {
    for (const name of plan.cut) {
      const row = state.routes.find(item => item.routeId === name);
      if (row) await cutRoute(state, row);
    }
    if (plan.run.length) state.waves = { ...state.waves, routes: wave + 1 };
    await writeState(state);
    await writeCbCost(state);
    if (plan.run.length) {
      const prompt = step.prompt || '';
      const fan = addStep(context, fanoutStep(prompt, plan.run.length));
      return [
        { ...fan, executionMode: { type: 'parallel', args: plan.run, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
        addStep(context, joinStep(prompt)),
        done(context, parentStep, step, hookSequential, 'completed', `repair: ${plan.run.join(', ')}`),
      ];
    }
  }
  const inventory = await readInventoryFromStor(project, moduleName);
  const halted = state.routes.some(row => row.status === 'failed' || row.status === 'pending') || !state.active || state.only !== undefined || state.until === 'needs';
  await finish(state, inventory, halted);
  // The first part of a round in two (`until=needs`) reports what the answers said and what the phase 3 did not look at; the second part keeps those notes.
  if (state.until === 'needs') {
    state.notes = await roundNotes(state, inventory);
    await writeState(state);
  }
  if (halted) return [done(context, parentStep, step, hookSequential, state.routes.some(row => row.status === 'failed') ? 'failed' : 'completed', reportText(state))];
  return [
    addStep(context, decideStep(step.prompt || '')),
    done(context, parentStep, step, hookSequential, 'completed', reportText(state)),
  ];
}

async function beforeDecide(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const body = readBody(step.prompt || '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const earlier = await readState(project, moduleName);
  if (!earlier) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  // A saved decision holds while the needs of the routes without a gap are the ones it decided; with no such need there is nothing to decide (d1_475 s6).
  // Neither asks the model: the use cases still open and step 4 follow from here.
  const wanted = needsOf(earlier);
  if (!wanted.length || decisionHolds(earlier, wanted)) {
    if (earlier.decision?.status !== 'accepted') earlier.decision = decisionState('accepted', 0, [], [], [], null);
    earlier.decision.basis = basisOf(earlier);
    earlier.decision.basisV = 2;
    if (earlier.until === 'decide') earlier.active = false;
    await writeState(earlier);
    const next = await resumeSteps(context, earlier, step.prompt || '', true);
    return [...(next ?? []), done(context, parentStep, step, hookSequential, 'completed', wanted.length ? `decision kept: the ${wanted.length} needs of the routes without a gap are the ones it decided (no model call)` : 'nothing to decide: no route without a gap has a need (no model call)')];
  }
  const carried = earlier.decision?.status === 'accepted' && earlier.decision.basisV === 2 && earlier.decision.basis ? earlier.decision : undefined;
  if (carried) {
    // d1_476 s3: the decision is asked again only for the needs that are new or whose content changed; the others keep their decision.
    const changed = wanted.filter(need => carried.basis?.[`${need.endpoint}\n${need.needId}`] !== needHash(need) || !carried.decisions.some(item => item.endpoint === need.endpoint && item.needId === need.needId));
    earlier.reopen = { keys: changed.map(need => `${need.endpoint}\n${need.needId}`), attempts: earlier.reopen?.attempts ?? 0, errors: earlier.reopen?.errors ?? [] };
    await writeState(earlier);
  } else if (earlier.decision?.status === 'accepted') {
    // A decision made before the content was the basis does not hold: it is asked again, from zero attempts.
    earlier.decision = undefined;
    recount(earlier);
    await writeState(earlier);
  }
  const capped = await capZeroReason(project, moduleName, 'step 2 (decide)');
  if (capped) return [done(context, parentStep, step, hookSequential, 'failed', capped)];
  const stopped = await countCall(project, moduleName, context.task?.PK || '', step.stepId);
  if (stopped) return [done(context, parentStep, step, hookSequential, 'failed', `FASE3_CALL_LIMIT: stopped after ${stopped.limit} calls`)];
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  const ports = await readPorts(project, moduleName);
  const catalog = await readCatalog(project, moduleName);
  const gaps = gapsOf(state);
  // The needs the decision is asked for: all of them, or (d1_476 s3) only the new and changed ones; the use cases of the disk are the existing ones either way.
  const asked = state.reopen ? needsOf(state).filter(need => state.reopen?.keys.includes(`${need.endpoint}\n${need.needId}`)) : needsOf(state);
  const human = renderDecisionPackage(asked, catalog, ports, await readHexagonal(), gaps);
  const errorsOf = state.reopen ? state.reopen.errors : state.decision?.status === 'repair' ? state.decision.errors : [];
  const repair = errorsOf.length ? `\n\nFix only these errors:\n${errorsOf.join('\n')}` : '';
  const system = await readDecidePrompt();
  return [promptReady(context, parentStep, step, hookSequential, system, human + repair, step.prompt || '', WRITE_DECISION, decisionParameters(gaps))];
}

async function afterDecide(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const body = readBody(step.prompt || '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  const answered = answeredCall(traceOf(step));
  const partial = state.reopen;
  const priorAttempts = partial ? partial.attempts : state.decision?.attempts ?? 0;
  // The decision keeps the cost of all its calls, not of the last one only.
  const call = answered ? { ...answered, cost: answered.cost + (state.decision?.cost ?? 0) } : null;
  try {
    const catalog = await readCatalog(project, moduleName);
    const parsed = parseWriteDecision(step.interaction && (step.interaction as { payload?: unknown }).payload);
    const errors = checkDecision(partial ? needsOf(state).filter(need => partial.keys.includes(`${need.endpoint}\n${need.needId}`)) : needsOf(state), catalog, parsed.decisions, parsed.samePurposePairs, gapsOf(state), parsed.gapGroups);
    const attempts = priorAttempts + 1;
    if (errors.length) {
      const failed = attempts >= 2;
      if (partial) {
        // The decision of the other needs is kept, failed or not: only the ones asked are repaired, and a round that fails leaves them as they were (d1_476 s4b).
        if (failed) {
          state.reopen = undefined;
          state.stopped = `decision refused for the needs asked again: ${errors.join('; ')}`;
        } else {
          partial.attempts = attempts;
          partial.errors = errors;
        }
      } else {
        state.decision = decisionState(failed ? 'failed' : 'repair', attempts, errors, [], [], call);
        state.reopen = undefined;
      }
      if (failed) state.active = false;
      await writeState(state);
    await writeCbCost(state);
      if (!failed) {
        return [
          addStep(context, standalone(decideStep(step.prompt || ''))),
          done(context, parentStep, step, hookSequential, 'completed', `repair: ${errors.join('; ')}`),
        ];
      }
      return [done(context, parentStep, step, hookSequential, 'failed', errors.join('; '))];
    }
    // The rows of the needs asked again are replaced; the others stay as they were decided (d1_476 s3).
    const keep = partial && state.decision ? state.decision : null;
    const asked = new Set(partial?.keys ?? []);
    // A row of a need that no route has any more (its content changed and the model gave it another `needId`) goes out with the rest.
    const existing = new Set(state.routes.flatMap(row => (row.needs ?? []).map(need => `${row.routeId}\n${need.needId}`)));
    const rows = keep ? [...keep.decisions.filter(item => !asked.has(`${item.endpoint}\n${item.needId}`) && existing.has(`${item.endpoint}\n${item.needId}`)), ...parsed.decisions] : parsed.decisions;
    const pairs = keep ? [...keep.samePurposePairs, ...parsed.samePurposePairs] : parsed.samePurposePairs;
    state.decision = { ...decisionState('accepted', attempts, [], rows, pairs, call, parsed.gapGroups), basis: basisOf(state), basisV: 2 };
    state.reopen = undefined;
    const report = decisionReport(parsed.decisions, parsed.samePurposePairs, state.decision.model, state.decision.cost, parsed.gapGroups);
    if (keep) {
      // The use cases of the needs asked again start from zero (they are `new` or `extend`); the others stay as they are, and the use cases follow like a resumed round.
      for (const item of parsed.decisions) if (item.kind !== 'reuse' && item.usecase) await writeUnit(project, moduleName, usecaseShort(item.usecase), freshUnit(state, item.usecase));
      await writeState(state);
      await writeCbCost(state);
      const next = await resumeSteps(context, state, step.prompt || '', true);
      return [...(next ?? []), done(context, parentStep, step, hookSequential, 'completed', report)];
    }
    if (state.until === 'decide') {
      state.active = false;
      await writeState(state);
    await writeCbCost(state);
      return [done(context, parentStep, step, hookSequential, 'completed', report)];
    }
    const pending = await openUsecases(state);
    // `calls=<n>` is the cap of the round: step 3 needs one call per use case and the round has used `state.calls`. A round that needs more stops here, with the reason, before any prompt.
    if (state.cap !== undefined && pending.length > state.limit - state.calls) {
      const reason = `call cap reached: step 3 (${pending.join(', ')}) needs ${pending.length} model calls (cap ${state.cap}, the round has used ${state.calls})`;
      state.stopped = reason;
      state.active = false;
      await writeState(state);
      await writeCbCost(state);
      return [
        addStep(context, closedStep(JSON.stringify({ moduleName, project }), reason)),
        done(context, parentStep, step, hookSequential, 'completed', `${report}\n${reason}`),
      ];
    }
    for (const name of pending) await writeUnit(project, moduleName, usecaseShort(name), freshUnit(state, name));
    await writeState(state);
    await writeCbCost(state);
    if (!pending.length) {
      // A step is added BEFORE the step that adds it is closed: when the closing makes the root complete, the host refuses a step under it (HTTP 409, measured 15/12).
      return [
        addStep(context, endpointsStep(step.prompt || '')),
        done(context, parentStep, step, hookSequential, 'completed', report),
      ];
    }
    const prompt = step.prompt || '';
    const fan = addStep(context, usecaseFanoutStep(prompt, pending.length));
    return [
      { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
      addStep(context, usecaseJoinStep(prompt)),
      done(context, parentStep, step, hookSequential, 'completed', report),
    ];
  } catch (error) {
    const attempts = priorAttempts + 1;
    const message = error instanceof Error ? error.message : String(error);
    const failed = attempts >= 2;
    if (partial) {
      if (failed) {
        state.reopen = undefined;
        state.stopped = `decision refused for the needs asked again: ${message}`;
      } else {
        partial.attempts = attempts;
        partial.errors = [message];
      }
    } else {
      state.decision = decisionState(failed ? 'failed' : 'repair', attempts, [message], [], [], call);
      state.reopen = undefined;
    }
    if (failed) state.active = false;
    await writeState(state);
    await writeCbCost(state);
    if (!failed) {
      return [
        addStep(context, standalone(decideStep(step.prompt || ''))),
        done(context, parentStep, step, hookSequential, 'completed', `repair: ${message}`),
      ];
    }
    return [done(context, parentStep, step, hookSequential, 'failed', message)];
  }
}

async function beforeUsecase(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  args?: string,
): Promise<mls.msg.AgentIntent[]> {
  const body = childBody(parentStep, step, args);
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const name = String(body.usecase ?? body.arg ?? '');
  const file = (await readUnit(project, moduleName, usecaseShort(name))) ?? emptyUnit();
  const askedUse = askUnit(file);
  if (!askedUse.ask) return [done(context, parentStep, step, hookSequential, 'completed', askedUse.why === 'waiting' ? `${name}: ${waitingReason([name])}` : `${name}: repair exhausted`)];
  const state = await readState(project, moduleName);
  if (!state?.decision) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 decision is missing')];
  const row = state.usecases?.find(item => item.name === name);
  if (!row) return [done(context, parentStep, step, hookSequential, 'failed', `unknown use case ${name}`)];
  const cappedUse = await capZeroReason(project, moduleName, `step 3 (${name})`);
  if (cappedUse) return [done(context, parentStep, step, hookSequential, 'failed', cappedUse)];
  file.calls += 1;
  await writeUnit(project, moduleName, usecaseShort(name), file);
  const errors = file.status === 'repair' && file.errors.length ? file.errors : row.status === 'repair' ? row.errors : [];
  row.errors = errors;
  const inventory = await readInventoryFromStor(project, moduleName);
  const ports = await readPorts(project, moduleName);
  const needs = needsOf(state).filter(need => state.decision?.decisions.some(item => item.usecase === name && item.endpoint === need.endpoint && item.needId === need.needId));
  const current = row.reason === 'extend' ? await readUsecaseDef(project, moduleName, name) : null;
  const human = renderUsecasePackage(name, needs, renderL4Inventory(inventory), ports, await readHexagonal(), current);
  const extra = row.errors.length ? `\n\nFix only these errors:\n${row.errors.join('\n')}` : '';
  const childPrompt = (args || '').trim() || name;
  const system = await readUsecasePrompt();
  return [promptReady(context, parentStep, step, hookSequential, system, human + extra, childPrompt, WRITE_USECASE, WRITE_USECASE_PARAMETERS)];
}

async function afterUsecase(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const body = childBody(parentStep, step);
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const name = String(body.usecase ?? body.arg ?? '');
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  const row = state.usecases?.find(item => item.name === name);
  if (!row) return [done(context, parentStep, step, hookSequential, 'failed', `unknown use case ${name}`)];
  const file = (await readUnit(project, moduleName, usecaseShort(name))) ?? emptyUnit();
  const call = answeredCall(traceOf(step));
  if (call) {
    file.model = call.model;
    file.cost += call.cost;
  }
  try {
    const inventory = await readInventoryFromStor(project, moduleName);
    const ports = await readPorts(project, moduleName);
    const needs = needsOf(state).filter(need => state.decision?.decisions.some(item => item.usecase === name && item.endpoint === need.endpoint && item.needId === need.needId));
    const priorServes = row.reason === 'extend' ? (await readUsecaseDef(project, moduleName, name))?.serves ?? [] : [];
    const raw = parseWriteUsecase(step.interaction && (step.interaction as { payload?: unknown }).payload);
    const reviewed = reviewUsecase(name, { ...usecaseFacts(inventory, ports, await readDerivedDefTexts(project, moduleName)), needs, priorServes }, raw);
    file.attempts += 1;
    if (reviewed.errors.length || !reviewed.def) {
      file.answers = [...(file.answers ?? []), raw];
      file.errors = reviewed.errors.length ? reviewed.errors : ['use case was refused'];
      file.status = file.attempts >= 2 ? 'failed' : 'repair';
      file.def = undefined;
    } else {
      file.status = 'accepted';
      file.errors = [];
      file.def = reviewed.def;
      // d1_476: what this use case was made on, to ask it again only when that changes.
      file.slice = sliceOf(inventory, usecaseSliceInput(inventory, reviewed.def));
      file.l4Revision = state.l4Revision ?? '';
      file.served = Object.fromEntries(needs.map(need => [`${need.endpoint}\n${need.needId}`, needHash(need)]));
      file.shapes = servedShapes(inventory, reviewed.def);
    }
  } catch (error) {
    file.attempts += 1;
    file.errors = [error instanceof Error ? error.message : String(error)];
    file.status = file.attempts >= 2 ? 'failed' : 'repair';
    file.def = undefined;
  }
  await writeUnit(project, moduleName, usecaseShort(name), file);
  const label = file.status === 'accepted' ? 'accepted' : file.errors.join('; ');
  const closed = done(context, parentStep, step, hookSequential, file.status === 'failed' ? 'failed' : 'completed', `${name}: ${label}`);
  const again = await joinAgain(context, project, moduleName, state => state.waves?.usecases ?? 1, liveUsecaseUnits, prompt => usecaseJoinAgainStep(prompt), parentStep.prompt || '');
  return again ? [again, closed] : [closed];
}

async function runUsecaseJoin(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const body = readBody(step.prompt || '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  await mergeRouteFiles(state);
  await mergeUsecaseFiles(state);
  recount(state);
  await writeCbCost(state);
  const rows = state.usecases ?? [];
  // The host may run this join before it reads the answers of the repair wave (measured 15/12: three waves in a loop): a unit with a call in
  // flight is not asked again, and the round is not closed while one is.
  const wave = state.waves?.usecases ?? 1;
  const plan = planWave(usecaseUnits(state), { wave, room: state.limit - state.calls });
  if (plan.kind === 'wait') markWait(state, wave);
  else clearWait(state);
  if (plan.kind === 'ceiling') {
    for (const name of plan.open) {
      const row = rows.find(item => item.name === name);
      if (row) await cutOpen(wave, message => cutUsecase(state, row, message), () => cutUsecase(state, row));
    }
  }
  if (plan.kind === 'repair') {
    for (const name of plan.cut) {
      const row = rows.find(item => item.name === name);
      if (row) await cutUsecase(state, row);
    }
    if (plan.run.length) state.waves = { ...state.waves, usecases: wave + 1 };
    await writeState(state);
    await writeCbCost(state);
    if (plan.run.length) {
      const prompt = JSON.stringify({ moduleName, project });
      const fan = addStep(context, usecaseFanoutStep(prompt, plan.run.length));
      return [
        { ...fan, executionMode: { type: 'parallel', args: plan.run, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
        addStep(context, usecaseJoinStep(prompt)),
        done(context, parentStep, step, hookSequential, 'completed', `repair: ${plan.run.join(', ')}`),
      ];
    }
  }
  await writeUsecaseDefs(state);
  await writeState(state);
  const trace = [usecaseReport(rows), state.stopped].filter(Boolean).join('\n');
  const waiting = plan.kind === 'wait' || plan.kind === 'repair' || plan.kind === 'ceiling' ? plan.waiting : [];
  if (waiting.length) {
    // Step 4 waits: the answers arrive in the unit files and the next run joins them without a call (`resumeSteps`).
    return [done(context, parentStep, step, hookSequential, 'completed', `${trace}\n${waitingReason(waiting)}`)];
  }
  return [
    addStep(context, endpointsStep(step.prompt || '')),
    done(context, parentStep, step, hookSequential, 'completed', trace),
  ];
}

/** The `.defs.ts` of an accepted use case is in the stor. An `extend` whose callers are not all covered is not written on purpose. */
function usecaseArtifactRendered(state: Fase3State, name: string): boolean {
  const row = state.usecases?.find(item => item.name === name);
  if (!row || (row.reason === 'extend' && !callersCovered(state, row))) return true;
  const file = mls.stor.files[mls.stor.getKeyToFile({ project: state.project, level: 1, folder: `${state.moduleName}/layer_2_application/usecases`, shortName: name, extension: '.defs.ts' })] as StorFile | undefined;
  return Boolean(file) && file?.status !== 'deleted';
}

async function writeUsecaseDefs(state: Fase3State): Promise<void> {
  for (const row of state.usecases ?? []) {
    if (row.status !== 'accepted' || !row.def) continue;
    if (row.reason === 'extend' && !callersCovered(state, row)) continue;
    await writeText(
      { project: state.project, level: 1, folder: `${state.moduleName}/layer_2_application/usecases`, shortName: row.name, extension: '.defs.ts' },
      renderUsecase(row.def),
    );
  }
}

/** Step 4, by code. A conference failure sends the route back to step 1 once; the second time it is unavailable. */
async function runEndpoints(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
): Promise<mls.msg.AgentIntent[]> {
  const body = readBody(step.prompt || '');
  const project = Number(body.project);
  const moduleName = String(body.moduleName ?? '');
  const state = await readState(project, moduleName);
  if (!state) return [done(context, parentStep, step, hookSequential, 'failed', 'fase3 state is missing')];
  const inventory = await readInventoryFromStor(project, moduleName);
  const decided = new Map((state.decision?.decisions ?? []).map(row => [`${row.endpoint}\n${row.needId}`, row.usecase]));
  const loaded = new Map<string, L1UsecaseDef>();
  for (const name of new Set((state.decision?.decisions ?? []).map(row => row.usecase))) {
    const row = state.usecases?.find(item => item.name === name);
    const def = row?.def ?? await readUsecaseDef(project, moduleName, name);
    if (def) loaded.set(name, def);
  }
  // The gaps of the routes, grouped by what is missing (one per missing thing, whatever the route): each route names its group in the error it answers.
  // The names of the L4 come from the files the inventory reads (the root without the Improve, and `ontology/`): a name only in `tobe/`, `pool/` or another module is not the L4's.
  const names = l4NamesFrom(await readL4Texts(project, moduleName));
  // The family of each gap is read again from the contract of now (`l4Gap.` or `l2Contract.`): a state saved before the stamp knew the contract gets it here.
  for (const row of state.routes) {
    if ((row.status !== 'accepted' && row.status !== 'kept') || !row.gaps?.length) continue;
    const facts = needsFacts(inventory, findRoute(inventory, row.routeId), []);
    row.gaps = row.gaps.map(gap => stampGapCause(gap, facts.outputLeaves));
  }
  const kinds = l4KindsOf(inventory, names);
  const groups = groupGaps(state.routes.filter(item => item.status === 'accepted' || item.status === 'kept').flatMap(item => (item.gaps ?? []).map(gap => ({ route: item.routeId, gap }))), kinds);
  let failedNow = false;
  for (const row of state.routes) {
    if (row.status !== 'accepted' && row.status !== 'kept') continue;
    // A route with a gap (the L4 or the contract) is never closed: it answers the error that says what the definition lacks (d1_475 s6).
    if (hasGap(row)) {
      row.status = 'unavailable';
      row.ready = false;
      row.errors = [];
      row.calls = undefined;
      row.output = undefined;
      row.authority = undefined;
      row.unavailable = missingDefinitionOf((row.gaps ?? []).flatMap(gap => {
        const group = groupOf(groups, row.routeId, gap);
        return group ? [{ gap, group }] : [];
      }), names, l4WordsOf(inventory));
      continue;
    }
    const found = findRoute(inventory, row.routeId);
    const kind = found.route.kind === 'cmd' ? 'cmd' : found.route.kind === 'qry' ? 'qry' : '';
    if (!kind) {
      row.errors = [`route kind ${found.route.kind} is not qry or cmd`];
      row.ready = false;
      row.status = 'failed';
      state.active = false;
      failedNow = true;
      continue;
    }
    const facts = needsFacts(inventory, found, []);
    const reviewed = closeRoute({
      routeId: row.routeId,
      kind,
      actors: found.route.access.actors,
      needs: row.needs ?? [],
      gaps: row.gaps ?? [],
      outputLeaves: facts.outputLeaves,
      derived: facts.derived,
      derivedByEntity: usecaseFacts(inventory, []).derivedByEntity,
      moduleName,
      decided,
      usecases: [...loaded.values()],
    });
    if (reviewed.errors.length || !reviewed.def) {
      const errors = reviewed.errors.length ? reviewed.errors : ['step 4 did not close the route'];
      row.errors = errors;
      row.ready = false;
      if (reviewed.unfixable) {
        // The contract of the route and the use case disagree on the cardinality: step 1 cannot change that. Unavailable, for the L2.
        row.status = 'unavailable';
        const group: GapGroup4 = { cause: 'l2Contract.cardinality', name: 'cardinality', family: 'l2Contract', items: [], routes: [row.routeId], whats: [] };
        row.unavailable = missingDefinitionOf([{ gap: { what: errors.join('; '), basedOn: [], cause: group.cause }, group }], names, l4WordsOf(inventory));
        continue;
      }
      failedNow = true;
      if ((row.returns ?? 0) >= 1) {
        row.status = 'unavailable';
        row.unavailable = generationUnfinishedOf(errors.join('; '));
      } else {
        row.returns = (row.returns ?? 0) + 1;
        row.status = 'repair';
      }
    } else {
      row.status = 'accepted';
      row.ready = true;
      row.errors = [];
      row.calls = reviewed.def.calls;
      row.output = reviewed.def.output;
      row.authority = reviewed.def.authority;
    }
  }
  await writeState(state);
  const detail = state.routes.filter(row => row.errors.length).map(row => `${row.routeId}: ${row.errors.join('; ')}`).join('\n');
  if (state.routes.some(row => row.status === 'failed') || !state.active) {
    return [done(context, parentStep, step, hookSequential, 'failed', detail || 'fase3 stopped')];
  }
  const back = state.routes.filter(row => row.status === 'repair');
  if (back.length) {
    const prompt = JSON.stringify({ moduleName, project });
    const fan = addStep(context, fanoutStep(prompt, back.length));
    return [
      { ...fan, executionMode: { type: 'parallel', args: back.map(row => row.routeId), maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
      addStep(context, joinStep(prompt)),
      done(context, parentStep, step, hookSequential, 'failed', detail || 'step 4 returned the route to step 1'),
    ];
  }
  await finish(state, inventory, true);
  // A use case that no route `ready` calls any more goes out of the module (the mechanism of the `/publish`: only a def this agent wrote).
  // Only a use case whose every route answers `MODULE_DEFINITION_MISSING` goes: a route the generator did not close (`ROUTE_UNAVAILABLE`) is temporary, and its use case would be paid again.
  const definitionMissing = new Set(state.routes.filter(row => row.status === 'unavailable' && row.unavailable?.code === 'MODULE_DEFINITION_MISSING').map(row => row.routeId));
  const stays = (state.decision?.decisions ?? []).filter(item => !definitionMissing.has(item.endpoint)).map(item => item.usecase);
  const keep = [...new Set(state.routes.map(row => row.page)), ...new Set([...stays, ...state.routes.filter(row => row.ready).flatMap(row => (row.calls ?? []).map(call => call.usecase?.name ?? '').filter(Boolean))])];
  const stale = await removeStaleDefs(project, moduleName, [
    ...keep.filter(name => state.routes.some(row => row.page === name)).map(name => ({ folder: `${moduleName}/layer_2_application/endpoints`, shortName: name })),
    ...keep.filter(name => !state.routes.some(row => row.page === name)).map(name => ({ folder: `${moduleName}/layer_2_application/usecases`, shortName: name })),
  ]);
  const live = new Set(keep);
  const removed = (state.removed ?? []).filter(row => !live.has(row.name));
  for (const name of stale.map(item => item.split('/').pop() ?? item).filter(item => !state.routes.some(row => row.page === item))) {
    if (removed.some(row => row.name === name)) continue;
    const unit = await readUnit(project, moduleName, usecaseShort(name));
    removed.push({ name, cost: unit?.cost ?? 0, calls: unit?.calls ?? 0 });
  }
  state.removed = removed;
  recount(state);
  // The report of the round goes to the Improve of the L4 (the groups of the missing things, the readings), unless the round asked not to.
  state.improve = await reportToImprove({
    project,
    moduleName,
    groups,
    readings: state.routes.filter(row => row.status !== 'failed').map(row => ({ route: row.routeId, needs: row.needs ?? [] })),
    kinds,
    seenAt: new Date().toISOString(),
    write: !state.noImprove,
  });
  await writeState(state);
  await writeCbCost(state);
  // A written round that did not store the Improve fails with the reason (`improve.why`); `noimprove` asked not to write. d1_477 s1h3 proves it with the four cases of the spec.
  if (state.improve.why && !state.noImprove) failedNow = true;
  state.notes = await roundNotes(state, inventory);
  await writeState(state);
  const trace = [reportText(state), detail].filter(Boolean).join('\n');
  return [done(context, parentStep, step, hookSequential, failedNow ? 'failed' : 'completed', trace)];
}

/** An extended def is written only when every need that calls it was accepted. */
function callersCovered(state: Fase3State, row: Fase3UsecaseRow): boolean {
  const calls = liveDecisions(state).filter(item => item.usecase === row.name);
  if (!calls.length) return false;
  return calls.every(call => {
    const route = state.routes.find(item => item.routeId === call.endpoint);
    return route?.status === 'accepted' || route?.status === 'kept';
  });
}

/**
 * Every route is settled and the saved state may hold work for a later step: a run with nothing to ask in step 1 resumes there.
 * The decision first; then the use cases still open; then step 4. Returns null when nothing is left (or `until=decide` already has its decision).
 */
async function resumeSteps(context: mls.msg.ExecutionContext, state: Fase3State, prompt: string, live = false): Promise<mls.msg.AgentIntent[] | null> {
  if (state.decision?.status !== 'accepted') {
    if (state.routes.some(row => row.status === 'failed' || row.status === 'pending')) return null;
    return [addStep(context, standalone(decideStep(prompt)), !live)];
  }
  // A decision that is not the one of the needs of now (a need changed, the answer was settled) is asked again before anything else (d1_476 s3).
  const wanted = needsOf(state);
  if (!live && wanted.length && !decisionHolds(state, wanted)) return [addStep(context, standalone(decideStep(prompt)), true)];
  if (state.until === 'decide') return null;
  const pending: string[] = [];
  const waiting: string[] = [];
  let settled = 0;
  const ctx: SettleContext = { before: new Map() };
  const names = await openUsecases(state);
  // First, what the round would ask, read and counted before anything is written (d1_476 s4c): with a cap, a round that needs more stops here and changes nothing but `stopped`.
  const verdicts = new Map<string, Awaited<ReturnType<typeof usecaseRedoReason>> | null>();
  const units = new Map<string, Fase3UnitFile | null>();
  const wouldAsk: string[] = [];
  for (const name of names) {
    const unit = await readUnit(state.project, state.moduleName, usecaseShort(name));
    units.set(name, unit);
    // d1_476: an accepted use case is asked again, as an `extend`, when its direct slice of the L4 changed or when it no longer passes the conference of now.
    const verdict = unit?.status === 'accepted' ? await usecaseRedoReason(state, name, unit, ctx) : null;
    verdicts.set(name, verdict);
    const settledUnit = unit?.status === 'accepted' || unit?.status === 'failed';
    if ((unit && verdict?.redo) || (!settledUnit && !(unit && inFlight(unit)))) wouldAsk.push(name);
  }
  if (state.cap !== undefined && wouldAsk.length > state.limit - state.calls) {
    const reason = `call cap reached: step 3 (${wouldAsk.join(', ')}) needs ${wouldAsk.length} model calls (cap ${state.cap}, the round has used ${state.calls}); nothing was changed`;
    const stopped = (await readState(state.project, state.moduleName)) ?? state;
    stopped.stopped = reason;
    stopped.active = false;
    await writeState(stopped);
    return [addStep(context, closedStep(prompt, reason), !live)];
  }
  for (const name of names) {
    // A unit that is settled (accepted, or failed after two answers) is kept: it was paid for and a failure is not asked a third time.
    // A unit with a prompt in flight is kept too: it is not reset and not asked again. Anything else starts again.
    const unit = units.get(name) ?? null;
    const verdict = verdicts.get(name) ?? null;
    const redo = verdict?.redo ?? null;
    // A use case kept with no record of what it was made on (saved before the records): they are recorded now, so the next round compares.
    if (unit && verdict && !redo && (!unit.slice || !unit.shapes)) await writeUnit(state.project, state.moduleName, usecaseShort(name), { ...unit, ...verdict.record });
    if (unit && redo) {
      const row = state.usecases?.find(item => item.name === name);
      if (row) {
        row.reason = 'extend';
        row.redo = redo;
      }
      pending.push(name);
      await writeUnit(state.project, state.moduleName, usecaseShort(name), { ...emptyUnit(), cost: unit.cost, ...(unit.model ? { model: unit.model } : {}) });
      continue;
    }
    if (unit?.status === 'accepted' || unit?.status === 'failed') {
      settled += 1;
      const kept = state.usecases?.find(row => row.name === name);
      if (kept) kept.carried = true;
      continue;
    }
    if (unit && inFlight(unit)) {
      waiting.push(name);
      continue;
    }
    pending.push(name);
    // What was paid for the unit stays with it (a use case that came back, or one cut): paid is paid.
    if (!state.lost?.includes(name)) {
      const fresh = freshUnit(state, name);
      await writeUnit(state.project, state.moduleName, usecaseShort(name), { ...fresh, cost: (unit?.cost ?? 0) + fresh.cost, ...(unit?.model ? { model: unit.model } : {}) });
    }
  }
  await writeState(state);
  if (pending.length) {
    const fan = addStep(context, usecaseFanoutStep(prompt, pending.length), !live);
    return [
      { ...fan, executionMode: { type: 'parallel', args: pending, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
      addStep(context, usecaseJoinStep(prompt), !live),
    ];
  }
  if (waiting.length) {
    // The round is still open: nothing to ask, the answers are not read here, and step 4 is not scheduled.
    state.stopped = waitingReason(waiting);
    state.active = false;
    await writeState(state);
    return [addStep(context, closedStep(prompt, state.stopped), !live)];
  }
  if (settled) {
    // Every unit is settled: join them here. A join step of its own would end the run, and the step it adds is refused (HTTP 409: the parent is completed; measured 15/12).
    await mergeUsecaseFiles(state);
    recount(state);
    await writeCbCost(state);
    await writeUsecaseDefs(state);
    // An accepted use case whose artifact is not rendered is an error of the round, not a valid state (d1_474: the commit with the Ficha in `repair`).
    const round = roundSettled(usecaseUnits(state), name => usecaseArtifactRendered(state, name));
    if (round.withoutArtifact.length) {
      state.stopped = `accepted without artifact: ${round.withoutArtifact.join(', ')}`;
      state.active = false;
      await writeState(state);
      return [addStep(context, closedStep(prompt, state.stopped), !live)];
    }
    await writeState(state);
    return [addStep(context, standalone(endpointsStep(prompt)), !live)];
  }
  if (state.routes.some(row => (row.status === 'accepted' || row.status === 'kept') && !row.ready)) return [addStep(context, standalone(endpointsStep(prompt)), !live)];
  return null;
}

/**
 * d1_476, why an accepted use case is asked again although its decision holds; null when it stays. The direct slice of its L4 now against the one recorded
 * with it, or the one of the copy of the L4 of before; then the conference of now (`checkUsecase`) with the ports and the L4 of now, the net against keeping too much.
 */
async function usecaseRedoReason(state: Fase3State, name: string, unit: Fase3UnitFile, ctx: SettleContext): Promise<{ redo: string | null; record: Partial<Fase3UnitFile> }> {
  const def = unit.def;
  if (!def) return { redo: null, record: {} };
  const now = await inventoryNow(state, ctx);
  const nowSlice = sliceOf(now, usecaseSliceInput(now, def));
  const nowShapes = servedShapes(now, def);
  const record = { slice: nowSlice, shapes: nowShapes, l4Revision: state.l4Revision ?? '' };
  let beforeSlice: Slice | null = unit.slice ?? null;
  if (!beforeSlice) {
    const revision = unit.l4Revision ?? state.fromL4Revision ?? '';
    if (revision && revision === state.l4Revision) beforeSlice = nowSlice;
    else {
      const copy = await inventoryBefore(state, ctx, revision);
      if (copy) beforeSlice = sliceOf(copy, usecaseSliceInput(copy, def));
    }
  }
  const changes = sliceChanges(beforeSlice, nowSlice);
  // The form of the contract of each route it serves, against the one recorded with the use case when it was accepted (d1_476 s4b). A use case with no record is changed only
  // when the route was asked in this round and its settling says the form changed: a route that was kept carries the settling of an earlier round, which is not news.
  for (const serve of def.serves) {
    if (unit.shapes && serve.endpoint in unit.shapes) {
      if (unit.shapes[serve.endpoint] !== nowShapes[serve.endpoint]) changes.push(`contract:${serve.endpoint}`);
      continue;
    }
    const served = state.routes.find(item => item.routeId === serve.endpoint);
    if (served && served.reason !== 'kept' && served.settle?.directChanges.includes('contract:shape')) changes.push(`contract:${serve.endpoint}`);
  }
  if (changes.length) return { redo: `direct slice changed: ${changes.join(', ')}`, record };
  const ports = await readPorts(state.project, state.moduleName);
  const needs = needsOf(state).filter(need => state.decision?.decisions.some(item => item.usecase === name && item.endpoint === need.endpoint && item.needId === need.needId));
  const errors = checkUsecase({ ...usecaseFacts(now, ports, await readDerivedDefTexts(state.project, state.moduleName)), needs, priorServes: def.serves }, def);
  return { redo: errors.length ? `no longer passes the conference: ${errors[0]}` : null, record };
}

/** The form of the contract of each route a use case serves (`contractShape`), by endpoint. */
function servedShapes(inventory: ModuleInventory, def: L1UsecaseDef): Record<string, string> {
  const out: Record<string, string> = {};
  for (const serve of def.serves) {
    const route = inventory.routes.find(item => item.routeId === serve.endpoint);
    if (route) out[serve.endpoint] = contractShape(route);
  }
  return out;
}

/**
 * The use cases of the decision. A `reuse` stays a reuse (no call) when the use case already serves the need (`serves` of its def names the endpoint and the `needId`);
 * a `reuse` outside its `serves` is an `extend`, which is who writes the `serves` (d1_476 s4), keeping the ones it has.
 */
async function openUsecases(state: Fase3State): Promise<string[]> {
  const byName = new Map<string, DecisionRow[]>();
  for (const decision of liveDecisions(state)) {
    if (!decision.usecase) continue;
    byName.set(decision.usecase, [...(byName.get(decision.usecase) ?? []), decision]);
  }
  const rows: Fase3UsecaseRow[] = [];
  for (const [name, list] of byName) {
    if (list.every(item => item.kind === 'reuse')) {
      const def = await readUsecaseDef(state.project, state.moduleName, name);
      const outside = list.filter(item => !def?.serves.some(serve => serve.endpoint === item.endpoint && serve.needId === item.needId));
      rows.push(outside.length
        ? { name, reason: 'extend', status: 'pending', attempts: 0, errors: [], redo: `reuse outside its serves: ${outside.map(item => `${item.endpoint} ${item.needId}`).join(', ')}` }
        : { name, reason: 'kept', status: 'kept', attempts: 0, errors: [] });
    } else {
      rows.push({ name, reason: list.some(item => item.kind === 'extend') ? 'extend' : 'new', status: 'pending', attempts: 0, errors: [] });
    }
  }
  state.usecases = rows;
  const pending = rows.filter(row => row.status === 'pending').map(row => row.name);
  state.limit = state.cap !== undefined ? state.cap : 2 * state.routes.length + 2 + 2 * pending.length;
  // The round goes on to step 4 even when no use case is asked (every one is a reuse that closes): step 4 closes it.
  state.active = true;
  return pending;
}

/** Per-route and per-use-case files. A fan-out child writes only its own file; the join is the only writer of fase3.json. */
interface Fase3UnitFile {
  attempts: number;
  calls: number;
  errors: string[];
  status: string;
  cost: number;
  model?: string;
  needs?: L1Need[];
  gaps?: L1EndpointDef['gaps'];
  unavailable?: L1Unavailable;
  ready?: boolean;
  def?: L1UsecaseDef;
  /** The answers the conference refused (a use case), kept to read what the model got wrong. */
  answers?: unknown[];
  /** The route key the prompts of this unit were sent for (d1_475): a later run keeps the answers read for the same key instead of asking again. */
  key?: string;
  /** d1_476: the earlier answer, the direct slice and revision of the answer kept, how it was settled, and (a use case) what it served. */
  prior?: PriorAnswer;
  slice?: Slice;
  l4Revision?: string;
  shape?: string;
  settled?: boolean;
  settle?: RouteSettle;
  served?: Record<string, string>;
  /** A use case: the form of the contract of each route it serves, as it was when the use case was accepted (d1_476 s4b). */
  shapes?: Record<string, string>;
}

/**
 * The unit of a use case that starts again. A use case that went out of the module and comes back (a `new` with its old name) starts from zero: the old unit is not an answer.
 * What was paid for it goes with it: the cost moves from the list of the removed to the new unit, so it is counted once.
 */
function freshUnit(state: Fase3State, name: string): Fase3UnitFile {
  const gone = state.removed?.find(row => row.name === name);
  if (!gone) return emptyUnit();
  state.removed = (state.removed ?? []).filter(row => row.name !== name);
  return { ...emptyUnit(), cost: gone.cost };
}

function emptyUnit(): Fase3UnitFile {
  return { attempts: 0, calls: 0, errors: [], status: 'pending', cost: 0 };
}

function routeShort(routeId: string): string {
  return routeId.replaceAll('.', '--');
}

function usecaseShort(name: string): string {
  return `usecase-${name.replaceAll('.', '--')}`;
}

function unitInfo(project: number, moduleName: string, shortName: string) {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1/fase3`, shortName, extension: '.json' };
}

/** The `l1Derived` defs of the module, for the step-1 package. An empty file stops with its name. */
export async function readDerivedDefTexts(project: number, moduleName: string): Promise<Array<{ name: string; text: string }>> {
  const folder = `${moduleName}/layer_2_application/derived`;
  const files = (Object.values(mls.stor.files) as unknown as StorFile[])
    .filter(file => file && Number(file.project) === project && Number(file.level) === 1 && file.folder === folder && file.extension === '.defs.ts' && file.status !== 'deleted' && String(file.shortName).endsWith('Derived'));
  const out: Array<{ name: string; text: string }> = [];
  for (const file of files) {
    const name = `${file.shortName}${file.extension}`;
    const text = await readText(file);
    if (!text.trim()) throw new Error(`${name}: the derived def cannot be read`);
    out.push({ name, text });
  }
  return out;
}

async function readUnit(project: number, moduleName: string, shortName: string): Promise<Fase3UnitFile | null> {
  const file = mls.stor.files[mls.stor.getKeyToFile(unitInfo(project, moduleName, shortName))] as StorFile | undefined;
  if (!file || file.status === 'deleted') return null;
  const text = await readText(file);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const row = parsed as Fase3UnitFile;
  return {
    attempts: typeof row.attempts === 'number' ? row.attempts : 0,
    calls: typeof row.calls === 'number' ? row.calls : 0,
    errors: Array.isArray(row.errors) ? row.errors : [],
    status: typeof row.status === 'string' ? row.status : 'pending',
    cost: typeof row.cost === 'number' ? row.cost : 0,
    ...(row.model ? { model: row.model } : {}),
    ...(row.needs ? { needs: row.needs } : {}),
    ...(row.gaps ? { gaps: row.gaps } : {}),
    ...(row.unavailable ? { unavailable: row.unavailable } : {}),
    ...(row.ready !== undefined ? { ready: row.ready } : {}),
    ...(row.def ? { def: row.def } : {}),
    ...(Array.isArray(row.answers) ? { answers: row.answers } : {}),
    ...(typeof row.key === 'string' ? { key: row.key } : {}),
    ...(row.prior ? { prior: row.prior } : {}),
    ...(row.slice ? { slice: row.slice } : {}),
    ...(typeof row.l4Revision === 'string' ? { l4Revision: row.l4Revision } : {}),
    ...(typeof row.shape === 'string' ? { shape: row.shape } : {}),
    ...(row.settled ? { settled: true } : {}),
    ...(row.settle ? { settle: row.settle } : {}),
    ...(row.served ? { served: row.served } : {}),
    ...(row.shapes ? { shapes: row.shapes } : {}),
  };
}

async function writeUnit(project: number, moduleName: string, shortName: string, unit: Fase3UnitFile): Promise<void> {
  await writeText(unitInfo(project, moduleName, shortName), `${JSON.stringify(unit, null, 2)}\n`);
}

/** What the settling reads more than once in a join: the inventory of now and the one of each revision of before. */
interface SettleContext {
  now?: ModuleInventory;
  before: Map<string, ModuleInventory | null>;
}

async function inventoryNow(state: Fase3State, ctx: SettleContext): Promise<ModuleInventory> {
  ctx.now ??= await readInventoryFromStor(state.project, state.moduleName);
  return ctx.now;
}

async function inventoryBefore(state: Fase3State, ctx: SettleContext, revision: string): Promise<ModuleInventory | null> {
  if (!revision) return null;
  if (!ctx.before.has(revision)) ctx.before.set(revision, await readInventoryFromRelease(state.project, state.moduleName, revision));
  return ctx.before.get(revision) ?? null;
}

/** The use cases a route calls, by the decision of the round (their definitions are on the disk or in the round). */
async function usecasesOfRoute(state: Fase3State, routeId: string): Promise<L1UsecaseDef[]> {
  const out: L1UsecaseDef[] = [];
  for (const name of new Set((state.decision?.decisions ?? []).filter(item => item.endpoint === routeId).map(item => item.usecase))) {
    const def = state.usecases?.find(row => row.name === name)?.def ?? await readUsecaseDef(state.project, state.moduleName, name);
    if (def) out.push(def);
  }
  return out;
}

/**
 * d1_476: the answer of a route asked again, against the earlier one. The earlier answer stays, whole, when the content is the same, neither has a gap and the
 * direct slice of the L4 did not change; otherwise the new one enters, with the old `needId` where the content is the same. The slice of before is the one recorded
 * with the earlier answer, or else computed from the copy the New Release keeps of the L4 of that revision; with neither, everything counts as changed.
 */
async function settleRoute(state: Fase3State, row: Fase3RouteRow, file: Fase3UnitFile, ctx: SettleContext): Promise<void> {
  const prior = file.prior;
  if (!prior || !file.needs) return;
  const now = await inventoryNow(state, ctx);
  const usecases = await usecasesOfRoute(state, row.routeId);
  const answers = [{ needs: prior.needs, gaps: prior.gaps }, { needs: file.needs, gaps: file.gaps ?? [] }];
  // One set of names: what the two answers cite, read in the L4 of before and in the one of now. The model cites other names at each answer, and that is no change of the L4:
  // a name changed only when its hash is not the same in the two L4.
  const names = (inventory: ModuleInventory) => answers.map(answer => routeSliceInput(inventory, row.routeId, answer.needs, answer.gaps, usecases));
  let before: RouteSettle['before'] = 'missing';
  let changes: string[];
  if (prior.revision && prior.revision === state.l4Revision) {
    before = 'same L4';
    changes = [];
  } else {
    const copy = await inventoryBefore(state, ctx, prior.revision);
    if (copy) {
      // The copy has preference over the slice recorded: the recorded one has not the names that only the new answer cites.
      const union = unionInput([...names(now), ...names(copy)]);
      changes = sliceChanges(sliceOf(copy, union), sliceOf(now, union));
      before = 'copy';
    } else if (prior.slice) {
      // Only the slice recorded: a name it has no record of counts as changed.
      changes = sliceChanges(prior.slice, sliceOf(now, unionInput(names(now))));
      before = 'recorded';
    } else {
      changes = sliceChanges(null, {});
    }
  }
  // The form of the contract is direct too (d1_476 s2b); only its comment is not.
  const found = now.routes.find(item => item.routeId === row.routeId);
  const shape = found ? contractShape(found) : '';
  const newContractKey = (row.key ?? '').split(':')[0] ?? '';
  let contract: NonNullable<RouteSettle['contract']> = 'same';
  if (prior.shape) contract = prior.shape === shape ? 'same' : 'changed';
  else contract = prior.contractKey && prior.contractKey === newContractKey ? 'same' : 'unknown';
  if (contract !== 'same') changes = [...changes, 'contract:shape'];
  const contractText = contract === 'same' && Boolean(prior.contractKey) && prior.contractKey !== newContractKey;
  const result: SettleResult = settleAnswer({ oldNeeds: prior.needs, oldGaps: prior.gaps, newNeeds: file.needs, newGaps: file.gaps ?? [], directChanges: changes });
  const diff = describeChange(prior.needs, file.needs);
  file.needs = result.needs;
  file.gaps = result.gaps;
  file.slice = sliceOf(now, routeSliceInput(now, row.routeId, result.needs, result.gaps, usecases));
  file.shape = shape;
  file.l4Revision = state.l4Revision ?? '';
  file.settled = true;
  file.settle = { keep: result.keep, contentSame: result.contentSame, hadGap: result.hadGap, directChanges: result.directChanges, withoutDirectCause: result.withoutDirectCause, changedNeeds: result.changedNeeds, before, contract, ...(contractText ? { contractText: true } : {}), ...(diff.length ? { diff } : {}) };
  await writeUnit(state.project, state.moduleName, routeShort(row.routeId), file);
}

/** An answer with no earlier one to be settled against: the slice and the form of the contract it was given on are recorded, for the next round. */
async function recordRoute(state: Fase3State, row: Fase3RouteRow, file: Fase3UnitFile, ctx: SettleContext): Promise<void> {
  if (!file.needs) return;
  const now = await inventoryNow(state, ctx);
  const found = now.routes.find(item => item.routeId === row.routeId);
  file.slice = sliceOf(now, routeSliceInput(now, row.routeId, file.needs, file.gaps ?? [], await usecasesOfRoute(state, row.routeId)));
  file.shape = found ? contractShape(found) : '';
  file.l4Revision = state.l4Revision ?? '';
  file.settled = true;
  await writeUnit(state.project, state.moduleName, routeShort(row.routeId), file);
}

async function mergeRouteFiles(state: Fase3State): Promise<void> {
  const ctx: SettleContext = { before: new Map() };
  for (const row of state.routes) {
    if (row.reason === 'kept') continue;
    const file = await readUnit(state.project, state.moduleName, routeShort(row.routeId));
    if (!file) continue;
    if (file.status === 'accepted' && !file.settled) await (file.prior ? settleRoute(state, row, file, ctx) : recordRoute(state, row, file, ctx));
    row.attempts = file.attempts;
    row.modelCalls = file.calls;
    row.errors = file.errors;
    if (file.status === 'accepted' || file.status === 'repair' || file.status === 'failed' || file.status === 'unavailable') row.status = file.status;
    if (file.needs) row.needs = file.needs;
    if (file.gaps) row.gaps = file.gaps;
    if (file.model) row.model = file.model;
    row.cost = file.cost;
    if (file.unavailable) row.unavailable = file.unavailable;
    if (file.ready !== undefined) row.ready = file.ready;
    if (file.slice) row.slice = file.slice;
    if (file.shape) row.shape = file.shape;
    if (file.l4Revision) row.l4Revision = file.l4Revision;
    if (file.settle) row.settle = file.settle;
  }
}

async function mergeUsecaseFiles(state: Fase3State): Promise<void> {
  for (const row of state.usecases ?? []) {
    if (row.reason === 'kept') continue;
    const file = await readUnit(state.project, state.moduleName, usecaseShort(row.name));
    if (!file) continue;
    row.attempts = file.attempts;
    row.modelCalls = file.calls;
    row.errors = file.errors;
    if (file.status === 'accepted' || file.status === 'repair' || file.status === 'failed') row.status = file.status;
    if (file.model) row.model = file.model;
    row.cost = file.cost;
    if (file.status === 'accepted' && file.def) row.def = file.def;
    if (file.status !== 'accepted') row.def = file.def;
  }
}

function recount(state: Fase3State): void {
  const routes = state.routes.reduce((sum, row) => sum + (row.reason === 'kept' ? 0 : row.modelCalls ?? 0), 0);
  const decide = state.decision?.carried ? 0 : state.decision?.attempts ?? 0;
  const usecases = (state.usecases ?? []).reduce((sum, row) => sum + (row.reason === 'kept' || row.carried ? 0 : row.modelCalls ?? 0), 0);
  state.calls = routes + decide + usecases;
}

/** Every call paid for the module, kept and carried rows included, and the use cases that went out: the record of the money, not the cap of a round. */
function paidCalls(state: Fase3State): number {
  const routes = state.routes.reduce((sum, row) => sum + (row.modelCalls ?? 0), 0);
  const usecases = (state.usecases ?? []).reduce((sum, row) => sum + (row.modelCalls ?? 0), 0);
  const removed = (state.removed ?? []).reduce((sum, row) => sum + row.calls, 0);
  return routes + (state.decision?.attempts ?? 0) + usecases + removed;
}

function roundCost(state: Fase3State): number {
  const routes = state.routes.reduce((sum, row) => sum + (row.cost ?? 0), 0);
  const decide = state.decision?.cost ?? 0;
  const usecases = (state.usecases ?? []).reduce((sum, row) => sum + (row.cost ?? 0), 0);
  const removed = (state.removed ?? []).reduce((sum, row) => sum + row.cost, 0);
  return routes + decide + usecases + removed;
}

function markWait(state: Fase3State, wave: number): void {
  state.waves = { ...state.waves, joinWaited: wave };
}

function clearWait(state: Fase3State): void {
  if (state.waves?.joinWaited === undefined) return;
  const rest = { ...state.waves };
  delete rest.joinWaited;
  state.waves = rest;
}

/** Unit files, not the aggregate: the join that waited has not read these answers yet. */
async function liveRouteUnits(state: Fase3State): Promise<WaveUnit[]> {
  const units: WaveUnit[] = [];
  for (const row of state.routes) {
    const file = (await readUnit(state.project, state.moduleName, routeShort(row.routeId))) ?? emptyUnit();
    units.push({ name: row.routeId, status: file.status, calls: file.calls, attempts: file.attempts });
  }
  return units;
}

async function liveUsecaseUnits(state: Fase3State): Promise<WaveUnit[]> {
  const units: WaveUnit[] = [];
  for (const row of state.usecases ?? []) {
    const file = (await readUnit(state.project, state.moduleName, usecaseShort(row.name))) ?? emptyUnit();
    units.push({ name: row.name, status: file.status, calls: file.calls, attempts: file.attempts });
  }
  return units;
}

/** The last reader of a wave whose join waited: clear the mark and schedule that join. Anyone else returns null. */
async function joinAgain(
  context: mls.msg.ExecutionContext,
  project: number,
  moduleName: string,
  waveOf: (state: Fase3State) => number,
  unitsOf: (state: Fase3State) => Promise<WaveUnit[]>,
  stepOf: (prompt: string) => mls.msg.AIAgentStep,
  prompt: string,
): Promise<mls.msg.AgentIntent | null> {
  const state = await readState(project, moduleName);
  if (!state) return null;
  const units = await unitsOf(state);
  if (!wantsAgain(state.waves ?? {}, waveOf(state), units)) return null;
  clearWait(state);
  await writeState(state);
  return addStep(context, stepOf(prompt || JSON.stringify({ moduleName, project })));
}

/** The units of a wave as the auxiliary sees them: `calls` prompts sent, `attempts` answers read. */
function routeUnits(state: Fase3State): WaveUnit[] {
  return state.routes.map(row => ({ name: row.routeId, status: row.status, calls: row.modelCalls ?? 0, attempts: row.attempts }));
}

function usecaseUnits(state: Fase3State): WaveUnit[] {
  return (state.usecases ?? []).map(row => ({ name: row.name, status: row.status, calls: row.modelCalls ?? 0, attempts: row.attempts }));
}

/** A ceiling before `MAX_WAVES` is the call budget (`room` 0): the cut keeps its `FASE3_CALL_LIMIT` line. The wave cap names itself. */
async function cutOpen(wave: number, atCeiling: (message: string) => Promise<void>, atBudget: () => Promise<void>): Promise<void> {
  if (wave >= MAX_WAVES) await atCeiling(`FASE3_WAVE_CEILING: stopped after ${wave} waves`);
  else await atBudget();
}

async function cutRoute(state: Fase3State, row: Fase3RouteRow, because = `FASE3_CALL_LIMIT: stopped after ${state.limit} calls`): Promise<void> {
  const message = because;
  row.status = 'unavailable';
  row.errors = [message];
  row.ready = false;
  row.unavailable = generationUnfinishedOf(message);
  row.attempts = Math.max(row.attempts, 2);
  state.stopped = message;
  await writeUnit(state.project, state.moduleName, routeShort(row.routeId), {
    attempts: row.attempts,
    calls: row.modelCalls ?? 0,
    errors: row.errors,
    status: row.status,
    cost: row.cost ?? 0,
    ...(row.model ? { model: row.model } : {}),
    ...(row.needs ? { needs: row.needs } : {}),
    ...(row.gaps ? { gaps: row.gaps } : {}),
    unavailable: row.unavailable,
    ready: false,
  });
}

async function cutUsecase(state: Fase3State, row: Fase3UsecaseRow, because = `FASE3_CALL_LIMIT: stopped after ${state.limit} calls`): Promise<void> {
  const message = because;
  row.status = 'failed';
  row.errors = [message];
  row.attempts = Math.max(row.attempts, 2);
  row.def = undefined;
  state.stopped = message;
  await writeUnit(state.project, state.moduleName, usecaseShort(row.name), {
    attempts: row.attempts,
    calls: row.modelCalls ?? 0,
    errors: row.errors,
    status: row.status,
    cost: row.cost ?? 0,
    ...(row.model ? { model: row.model } : {}),
  });
}

/** The guard `--max-cost` reads this file. `cost` is the sum of the calls so far. */
async function writeCbCost(state: Fase3State): Promise<void> {
  // The record of what was paid keeps the calls of the use cases that went out of the module; the cap of a round counts only its own (`state.calls`).
  const body = { fase3: { cost: roundCost(state), calls: paidCalls(state) } };
  await writeText(
    { project: state.project, level: 1, folder: `${state.moduleName}/pipeline/agentDefsL1`, shortName: 'cb-cost', extension: '.json' },
    `${JSON.stringify(body, null, 2)}\n`,
  );
}

async function finish(state: Fase3State, inventory: ModuleInventory, close = true): Promise<void> {
  const byPage = new Map<string, Fase3RouteRow[]>();
  for (const row of state.routes) {
    const list = byPage.get(row.page) ?? [];
    list.push(row);
    byPage.set(row.page, list);
  }
  for (const [page, rows] of byPage) {
    const settled = (row: Fase3RouteRow) => row.status === 'accepted' || row.status === 'kept' || row.status === 'unavailable';
    if (rows.some(row => !settled(row))) continue;
    // A route kept that step 4 has not closed again (a route with a gap is kept by its needs and closed by step 4) is not written as it is: its def on the disk is the closed one (d1_476 s4c).
    if (rows.some(row => row.status === 'kept' && !row.ready)) continue;
    const routes = rows.map(row => toDef(inventory, row));
    const contract = `_${state.project}_/l2/${state.moduleName}/web/contracts/${page}.defs.ts`;
    const file = endpointFile(page, contract, routes);
    await writeText(
      { project: state.project, level: 1, folder: `${state.moduleName}/layer_2_application/endpoints`, shortName: page, extension: '.defs.ts' },
      renderEndpoint(file),
    );
  }
  await writeAssemblyDef(state, inventory);
  if (close) state.active = false;
  await writeState(state);
}

/**
 * d1_477 s1c: the def of the assembly of the module, by code: it points the adapter defs, the grants and the events (it repeats nothing of them). Written when the text changes,
 * so a round that changes nothing leaves the file alone. A module with no adapter def (the phase 2 did not run) has no assembly.
 */
export async function writeAssemblyDef(state: Pick<Fase3State, 'project' | 'moduleName'>, inventory: ModuleInventory): Promise<void> {
  const folder = `${state.moduleName}/layer_1_external/adapters`;
  const adapterDefs = (Object.values(mls.stor.files) as unknown as StorFile[])
    .filter(file => file && file.project === state.project && file.level === 1 && file.folder === folder && file.extension === '.defs.ts' && file.status !== 'deleted' && String(file.shortName).endsWith('Adapter'))
    .map(file => `${folder}/${file.shortName}.defs.ts`);
  if (!adapterDefs.length) return;
  const derivedFolder = `${state.moduleName}/layer_2_application/derived`;
  const derivedDefs = (Object.values(mls.stor.files) as unknown as StorFile[])
    .filter(file => file && file.project === state.project && file.level === 1 && file.folder === derivedFolder && file.extension === '.defs.ts' && file.status !== 'deleted' && String(file.shortName).endsWith('Derived'))
    .map(file => `${derivedFolder}/${file.shortName}.defs.ts`);
  const facts = { adapterDefs, grantIds: inventory.grants.map(grant => grant.grantId), eventIds: inventory.entities.flatMap(entity => entity.events.map(event => event.eventId)), derivedDefs };
  const def = buildAssemblyDef(state.moduleName, facts);
  const errors = checkAssemblyDef(def, state.moduleName, facts);
  if (errors.length) throw new Error(`the assembly def does not close: ${errors.join('; ')}`);
  const info = { project: state.project, level: 1, folder: `${state.moduleName}/layer_1_external`, shortName: 'assembly', extension: '.defs.ts' };
  const text = renderAssemblyDef(state.project, def);
  const current = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (current && current.status !== 'deleted' && await readText(current) === text) return;
  await writeText(info, text);
}

/** A gap of the L4 or of the contract: the route answers `MODULE_DEFINITION_MISSING`. An interpretation (`ambiguity.`) is not a gap and does not drop the route. */
function hasGap(row: Fase3RouteRow): boolean {
  return (row.gaps ?? []).some(gap => gapFamily(gap) !== '');
}

/** The decisions of the routes without a gap: the others call no use case. */
function liveDecisions(state: Fase3State): DecisionRow[] {
  const gapped = new Set(state.routes.filter(hasGap).map(row => row.routeId));
  return (state.decision?.decisions ?? []).filter(item => !gapped.has(item.endpoint));
}

/** The hash of what a decision was made on, per need. */
function basisOf(state: Fase3State): Record<string, string> {
  const basis: Record<string, string> = {};
  for (const need of needsOf(state)) basis[`${need.endpoint}\n${need.needId}`] = needHash(need);
  return basis;
}

// The hash of a need is its content (d1_476), never its purpose or its `needId`: the words of the model are not what the decision was made on.
function needHash(need: DecisionNeed): string {
  return needContent({ params: need.params, wants: need.wants, writes: need.writes, rules: need.rules, paging: null, computed: need.computed });
}

/** The saved decision goes into a round where a route is asked again: it is kept while the needs of the routes without a gap are the ones it decided. */
function carriedDecision(previous: Fase3State | null, everyRouteKept: boolean): Fase3Decision | undefined {
  if (!previous?.decision) return undefined;
  // With every route kept the decision goes on as it is (whatever its status); with a route asked again only an accepted one is kept.
  if (previous.decision.status !== 'accepted') return everyRouteKept ? { ...previous.decision, carried: true } : undefined;
  return { ...previous.decision, carried: true, basisV: 2, basis: previous.decision.basisV === 2 && previous.decision.basis ? previous.decision.basis : basisOf(previous) };
}

function decisionHolds(state: Fase3State, needs: readonly DecisionNeed[]): boolean {
  const decision = state.decision;
  if (!decision || decision.status !== 'accepted' || !decision.basis) return false;
  return needs.every(need => decision.basis?.[`${need.endpoint}\n${need.needId}`] === needHash(need)
    && decision.decisions.some(item => item.endpoint === need.endpoint && item.needId === need.needId));
}

function needsOf(state: Fase3State): DecisionNeed[] {
  const needs: DecisionNeed[] = [];
  for (const row of state.routes) {
    // A route with a gap answers `MODULE_DEFINITION_MISSING`: its needs go to no decision and to no use case (d1_475 s6).
    if ((row.status !== 'accepted' && row.status !== 'kept') || hasGap(row)) continue;
    for (const need of row.needs ?? []) {
      needs.push({
        endpoint: row.routeId,
        needId: need.needId,
        purpose: need.purpose,
        params: need.params,
        // A leaf a gap of the route names is held by the gap: it goes to no decision and to no use case (convention 37).
        wants: need.wants.filter(want => !isHeldLeaf(want, row.gaps ?? [], (need.computed ?? []).map(item => item.leaf))),
        writes: need.writes,
        rules: [...need.rules],
        ...(need.computed?.length ? { computed: need.computed.map(item => ({ ...item, rules: [...item.rules], from: [...item.from] })) } : {}),
        held: (row.gaps ?? []).map(gap => ({ what: gap.what, basedOn: [...gap.basedOn] })),
        heldLeaves: heldNames(need.wants, row.gaps ?? []),
      });
    }
  }
  return needs;
}

/** What a route's saved answer depends on besides its contract: the L4 and the port functions the model saw (with their UNAVAILABLE marks). A prompt change is not a reason. */
function reuseBasis(inventory: ModuleInventory, ports: readonly PortFunction[]): string {
  return `${renderL4Inventory(inventory)}\n${ports.map(port => `${port.port}.${port.name}(${port.input})->${port.output}: ${port.description}`).join('\n')}`;
}

/** The gaps of step 1 that go to the decision, route by route. */
function gapsOf(state: Fase3State): DecisionGap[] {
  const gaps: DecisionGap[] = [];
  for (const row of state.routes) {
    if ((row.status !== 'accepted' && row.status !== 'kept') || hasGap(row)) continue;
    for (const gap of row.gaps ?? []) gaps.push({ endpoint: row.routeId, what: gap.what, basedOn: [...gap.basedOn] });
  }
  return gaps;
}

function decisionState(
  status: Fase3Decision['status'],
  attempts: number,
  errors: string[],
  decisions: DecisionRow[],
  pairs: PurposePair[],
  call: { model: string; cost: number } | null,
  gapGroups: GapGroup[] = [],
): Fase3Decision {
  return {
    status,
    attempts,
    errors,
    decisions,
    samePurposePairs: pairs,
    gapGroups,
    ...(call ? { model: call.model, cost: call.cost } : {}),
  };
}

function toDef(inventory: ModuleInventory, row: Fase3RouteRow): L1EndpointDef {
  const found = findRoute(inventory, row.routeId);
  const needs = row.needs ?? [];
  if (row.status === 'unavailable') {
    return {
      route: row.routeId,
      kind: found.route.kind,
      status: 'unavailable',
      actors: found.route.access.actors,
      needs,
      calls: [],
      authority: [],
      gaps: row.gaps ?? [],
      unavailable: row.unavailable ?? generationUnfinishedOf(row.errors.join('; ') || 'the route was refused'),
    };
  }
  if (row.ready && row.calls && row.output) {
    return {
      route: row.routeId,
      kind: found.route.kind,
      status: 'ready',
      actors: found.route.access.actors,
      needs,
      calls: row.calls,
      output: row.output,
      authority: row.authority ?? [],
      gaps: row.gaps ?? [],
    };
  }
  return {
    route: row.routeId,
    kind: found.route.kind,
    status: 'needs',
    actors: found.route.access.actors,
    needs,
    calls: needs.map(need => ({ as: need.needId, needId: need.needId, usecase: null, args: {}, want: [...need.wants] })),
    authority: [],
    gaps: row.gaps ?? [],
  };
}

/**
 * `/fase3 ... dry`: the plan of the round, from the saved state and the current contracts. Sends nothing, writes nothing.
 * It names the routes the round would send, how many model calls that is (one each, one repair each at worst), the first wave and the
 * `--max-steps` the paid run must use (two steps of overhead per wave plus the calls: `2 * routes + 10`).
 */
function dryPlan(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  moduleName: string,
  project: number,
  routes: readonly Fase3RouteRow[],
  sending: number,
  until: 'needs' | 'decide' | undefined,
  redecide: boolean,
  toWrite: number,
  direct: readonly string[] = [],
): mls.msg.AgentIntent[] {
  const lines = [
    `dry ${moduleName}${until ? ` until=${until}` : ''}: no model is called and nothing is written`,
    ...routes.map(row => `${row.status === 'pending' ? 'SEND' : 'keep'} ${row.routeId} (${row.reason})`),
    `routes to send: ${sending} of ${routes.length}`,
    `model calls: ${sending} expected, ${2 * sending} at most (one repair each)`,
    `first wave: ${Math.min(sending, MAX_PARALLEL)} (max parallel ${MAX_PARALLEL})`,
    `round limit: ${2 * sending} calls; run with --max-steps ${2 * sending + 10}`,
    ...(redecide ? ['decision: asked again (1 call, 2 at most); run with --max-steps 12'] : []),
    ...(toWrite ? [`use cases to write: ${toWrite} (${toWrite} calls expected, ${2 * toWrite} at most); run with --max-steps ${2 * toWrite + 10}`] : []),
    ...direct,
  ];
  const prompt = JSON.stringify({ moduleName, project });
  return [opened(agent, context, moduleName, project), addStep(context, closedStep(prompt, lines.join('\n')), true)];
}

/**
 * `/fase3 usecases=<id>,<id>`: the named use cases are asked again (`extend`, `redo: target`). The others stay, even when the conference of now would refuse them.
 * The routes and the decision stay (step 1 and the decision are not asked). `dry` lists only the named ones as SEND. `calls=` counts only these requests.
 * A name that is not a use case of the saved decision stops the round, with the name, before any call.
 */
async function startNamedUsecases(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  moduleName: string,
  project: number,
  previous: Fase3State | null,
  usecasesArg: string,
  dry: boolean,
  cap: number | undefined,
  noImprove: boolean,
  lost: readonly string[],
): Promise<mls.msg.AgentIntent[]> {
  const named = [...new Set(usecasesArg.slice('usecases='.length).split(',').filter(Boolean))];
  if (!named.length) return refusalIntents(agent, context, 'usecases= names the use cases to redo.');
  const known = new Set((previous?.decision?.decisions ?? []).map(item => item.usecase).filter(Boolean));
  const missing = named.filter(name => !known.has(name));
  if (missing.length) return refusalIntents(agent, context, `Unknown use case: ${missing.join(', ')}`);
  const prompt = JSON.stringify({ moduleName, project });
  if (dry) {
    const lines = [
      `dry ${moduleName}: no model is called and nothing is written`,
      ...named.map(name => `SEND ${name} (extend, redo: target)`),
      `use cases to send: ${named.length}`,
      `model calls: ${named.length} expected, ${2 * named.length} at most (one repair each)`,
    ];
    return [opened(agent, context, moduleName, project), addStep(context, closedStep(prompt, lines.join('\n')), true)];
  }
  if (cap !== undefined && named.length > cap) {
    const reason = `call cap reached: step 3 (${named.join(', ')}) needs ${named.length} model calls (cap ${cap}, round needs ${named.length})`;
    const stopped: Fase3State = {
      ...(previous ?? { generatedBy: 'agentDefsL1', moduleName, routes: [], project }),
      taskId: context.task?.PK || '',
      active: false,
      limit: cap,
      calls: 0,
      cap,
      stopped: reason,
      lastStep: 0,
      project,
      moduleName,
    };
    await writeState(stopped);
    return [opened(agent, context, moduleName, project), addStep(context, closedStep(prompt, reason), true)];
  }
  const l4Read = await readL4Revision(project, moduleName);
  const knownRows = new Map((previous?.usecases ?? []).map(row => [row.name, row]));
  const rows: Fase3UsecaseRow[] = [...known].map(name => named.includes(name)
    ? { name, reason: 'extend', status: 'pending', attempts: 0, errors: [], redo: 'target' }
    : { ...(knownRows.get(name) ?? { name, reason: 'kept', status: 'kept', attempts: 0, errors: [] }), reason: 'kept', status: 'kept', errors: [], redo: undefined });
  const state: Fase3State = {
    generatedBy: 'agentDefsL1',
    moduleName,
    taskId: context.task?.PK || '',
    active: true,
    limit: cap !== undefined ? cap : 2 * named.length,
    calls: 0,
    ...(cap !== undefined ? { cap } : {}),
    ...(noImprove ? { noImprove: true } : {}),
    ...(lost.length ? { lost: [...lost] } : {}),
    ...(previous?.removed?.length ? { removed: previous.removed } : {}),
    l4Revision: l4Read.revision,
    ...(previous?.l4Revision ? { fromL4Revision: previous.l4Revision } : {}),
    lastStep: 0,
    project,
    routes: (previous?.routes ?? []).map(row => ({ ...row, reason: 'kept' })),
    ...(previous?.decision ? { decision: { ...previous.decision, carried: true } } : {}),
    usecases: rows,
  };
  for (const name of named) {
    const unit = await readUnit(project, moduleName, usecaseShort(name));
    await writeUnit(project, moduleName, usecaseShort(name), { ...emptyUnit(), cost: unit?.cost ?? 0, ...(unit?.model ? { model: unit.model } : {}) });
  }
  await writeState(state);
  const fan = addStep(context, usecaseFanoutStep(prompt, named.length), true);
  return [
    opened(agent, context, moduleName, project),
    { ...fan, executionMode: { type: 'parallel', args: named, maxParallel: MAX_PARALLEL } } as mls.msg.AgentIntent,
    addStep(context, usecaseJoinStep(prompt), true),
  ];
}

/**
 * `/fase3 replay`: no model. The answers the agent saved in `fase3.json` (the `needs` and `gaps` of each route, from an earlier round)
 * go through the current conference. A route that passes is accepted and written as a `needs` endpoint; one that does not is `unavailable`
 * with the errors. The round costs nothing and writes only through the agent's own code.
 */
async function replayRoutes(
  agent: IAgentMeta,
  context: mls.msg.ExecutionContext,
  inventory: ModuleInventory,
  previous: Fase3State | null,
  moduleName: string,
  project: number,
): Promise<mls.msg.AgentIntent[]> {
  if (!previous) return refusalIntents(agent, context, 'fase3 replay needs a saved fase3.json.');
  const ports = await readPorts(project, moduleName);
  const l4Text = reuseBasis(inventory, ports);
  const routes: Fase3RouteRow[] = [];
  for (const item of inventory.routes) {
    const saved = previous.routes.find(row => row.routeId === item.routeId);
    const row = routeRow(item.routeId, item.pageId, routeReuseKey(contractSlice(item), l4Text), null, false);
    row.reason = 'new';
    if (!saved?.needs) {
      row.status = 'unavailable';
      row.errors = ['no saved answer to replay'];
      row.unavailable = generationUnfinishedOf('no saved answer to replay');
    } else {
      // Answers saved before `paging` and `interpretations` were required carry neither: read them as not paged and with no reading.
      const needs = saved.needs.map(need => ({ ...need, interpretations: need.interpretations ?? [], paging: need.paging ?? null }));
      const errors = checkNeeds(needsFacts(inventory, item, ports), needs, saved.gaps ?? []);
      row.needs = needs;
      row.gaps = saved.gaps ?? [];
      row.attempts = saved.attempts;
      row.modelCalls = saved.modelCalls ?? 0;
      row.model = saved.model;
      row.cost = saved.cost ?? 0;
      row.errors = errors;
      row.ready = false;
      if (errors.length) {
        row.status = 'unavailable';
        row.unavailable = generationUnfinishedOf(errors.join('; '));
      } else {
        row.status = 'accepted';
      }
    }
    routes.push(row);
  }
  const state: Fase3State = {
    generatedBy: 'agentDefsL1',
    moduleName,
    taskId: context.task?.PK || '',
    active: false,
    limit: previous.limit,
    calls: 0,
    lastStep: 0,
    project,
    until: 'needs',
    routes,
  };
  await finish(state, inventory);
  const verdicts = routes.map(row => `replay ${row.routeId}: ${row.status}${row.errors.length ? ` (${row.errors.join('; ')})` : ''}`);
  const passed = routes.filter(row => row.status === 'accepted').length;
  const prompt = JSON.stringify({ moduleName, project });
  return [
    opened(agent, context, moduleName, project),
    addStep(context, closedStep(prompt, [`replay ${passed} of ${routes.length} routes pass the current conference`, ...verdicts].join('\n')), true),
  ];
}

/** `keep=<route>`: the earlier answer of the route, kept in its unit and in the state, is the answer again. Refuses a route that has none. */
async function keepEarlierAnswers(project: number, moduleName: string, names: readonly string[], previous: Fase3State | null): Promise<string | null> {
  if (!previous) return 'keep= needs a saved fase3.json.';
  for (const name of names) {
    const row = previous.routes.find(item => item.routeId === name);
    const unit = row ? await readUnit(project, moduleName, routeShort(name)) : null;
    if (!row || !unit?.prior) return `keep=${name}: no earlier answer of that route is kept.`;
    unit.needs = unit.prior.needs;
    unit.gaps = unit.prior.gaps;
    if (unit.prior.slice) unit.slice = unit.prior.slice;
    unit.settled = true;
    unit.settle = { keep: 'prior', contentSame: false, hadGap: false, directChanges: [], withoutDirectCause: false, changedNeeds: [], before: 'recorded', explicit: true };
    await writeUnit(project, moduleName, routeShort(name), unit);
    row.needs = unit.prior.needs;
    row.gaps = unit.prior.gaps;
    if (unit.prior.slice) row.slice = unit.prior.slice;
    row.settle = unit.settle;
  }
  await writeState(previous);
  return null;
}

/**
 * d1_476 s5, the `dry`: what the round would read of the L4 before it spends: the revision, the copy of before, the direct slice of each route it would ask (against the earlier answer)
 * and of each use case (would it be asked again, and why). No model is called and nothing is written.
 */
async function dryDirectLines(project: number, moduleName: string, previous: Fase3State | null, routes: readonly Fase3RouteRow[], l4Now: string, l4Reason: string, fromRevision: string, legacies: ReadonlyMap<string, LegacyKey>): Promise<string[]> {
  const lines = [`L4 revision of now: ${l4Now || `(unreadable: ${l4Reason})`}; the answers kept were given on: ${fromRevision || '(not recorded)'}`];
  if (!previous) return lines;
  const ctx: SettleContext = { before: new Map() };
  const like: Fase3State = { ...previous, l4Revision: l4Now, fromL4Revision: fromRevision };
  const same = Boolean(fromRevision) && fromRevision === l4Now;
  const copy = same ? null : await inventoryBefore(like, ctx, fromRevision);
  lines.push(same ? 'copy of the L4 of before: not needed (same revision)' : copy ? `copy of the L4 of ${fromRevision}: found` : `copy of the L4 of ${fromRevision || 'before'}: MISSING (everything counts as changed)`);
  const now = await inventoryNow(like, ctx);
  for (const row of routes.filter(item => item.status === 'pending')) {
    const old = previous.routes.find(item => item.routeId === row.routeId && item.needs?.length);
    if (!old?.needs) {
      lines.push(`direct slice of ${row.routeId}: no earlier answer`);
      continue;
    }
    const usecases = await usecasesOfRoute(like, row.routeId);
    const input = routeSliceInput(now, row.routeId, old.needs, old.gaps ?? [], usecases);
    let changes: string[];
    if (same) changes = [];
    else if (copy) changes = sliceChanges(sliceOf(copy, unionInput([routeSliceInput(copy, row.routeId, old.needs, old.gaps ?? [], usecases), input])), sliceOf(now, unionInput([routeSliceInput(copy, row.routeId, old.needs, old.gaps ?? [], usecases), input])));
    else changes = sliceChanges(old.slice ?? null, sliceOf(now, input));
    const found = now.routes.find(item => item.routeId === row.routeId);
    const legacy = legacies.get(row.routeId);
    const shape = old.shape ?? (legacy && old.key?.split(':')[0] === legacy.legacyKey.split(':')[0] ? legacy.shape : undefined);
    if (found && shape && shape !== contractShape(found)) changes.push('contract:shape');
    lines.push(`direct slice of ${row.routeId}: ${changes.length ? `changed (${changes.join(', ')})` : 'same'}`);
  }
  const names = [...new Set((previous.decision?.decisions ?? []).map(item => item.usecase).filter(Boolean))];
  for (const name of names) {
    const unit = await readUnit(project, moduleName, usecaseShort(name));
    if (unit?.status !== 'accepted') continue;
    const verdict = await usecaseRedoReason(like, name, unit, ctx);
    lines.push(`use case ${name}: ${verdict.redo ? `would be asked again (extend): ${verdict.redo}` : 'kept'}`);
  }
  return lines;
}

/** A route kept with no slice or form recorded (an answer saved before they were): they are recorded now, from the L4 of now, which is the one it was kept on. */
async function recordKeptRows(state: Fase3State): Promise<void> {
  const open = state.routes.filter(row => row.status === 'kept' && row.needs?.length && (!row.slice || !row.shape));
  if (!open.length) return;
  const ctx: SettleContext = { before: new Map() };
  const now = await inventoryNow(state, ctx);
  for (const row of open) {
    const found = now.routes.find(item => item.routeId === row.routeId);
    if (!row.shape && found) row.shape = contractShape(found);
    if (!row.slice) row.slice = sliceOf(now, routeSliceInput(now, row.routeId, row.needs ?? [], row.gaps ?? [], await usecasesOfRoute(state, row.routeId)));
    row.l4Revision = state.l4Revision ?? '';
  }
}

/**
 * d1_476 s5: what the report says about the round and not about one unit. What it could not tell (no copy of the L4 of before), what it kept with a warning (a use case that
 * returns a derived field of an entity linked to one that changed), and what it did not look at (journeys, workflows, `module.defs`).
 */
/** The use cases of the round that were not asked: kept from an earlier round, or reused. One made or extended in this round is not "kept". */
export function keptUsecases<T extends { reason: string; redo?: string; carried?: boolean; status: string }>(rows: readonly T[]): T[] {
  return rows.filter(row => !row.redo && row.status !== 'pending' && (row.carried === true || row.reason === 'kept'));
}

async function roundNotes(state: Fase3State, inventory: ModuleInventory): Promise<string[]> {
  const notes: string[] = [];
  const from = state.fromL4Revision ?? '';
  const missing = state.routes.filter(row => row.settle?.before === 'missing').length;
  if (missing) notes.push(`no copy of the L4 of ${from || 'before'} and no slice recorded: ${missing} routes counted everything as changed`);
  const changed = new Set<string>();
  for (const row of state.routes) for (const name of row.settle?.directChanges ?? []) if (name.startsWith('entity:')) changed.add(name.slice('entity:'.length));
  for (const row of state.usecases ?? []) for (const match of (row.redo ?? '').matchAll(/entity:([A-Za-z0-9_]+)/gu)) changed.add(match[1] ?? '');
  const kept: Array<{ name: string; def: L1UsecaseDef }> = [];
  for (const row of keptUsecases(state.usecases ?? [])) {
    const def = row.def ?? await readUsecaseDef(state.project, state.moduleName, row.name);
    if (def) kept.push({ name: row.name, def });
  }
  notes.push(...derivedWarnings(inventory, [...changed], kept));
  // d1_476 s7: a use case that serves a calculated value and does not write the calculation or read its data: a warning for the planner to read.
  const served: Array<{ name: string; def: L1UsecaseDef }> = [];
  for (const row of state.usecases ?? []) {
    const def = row.def ?? await readUsecaseDef(state.project, state.moduleName, row.name);
    if (def && row.status !== 'pending') served.push({ name: row.name, def });
  }
  notes.push(...computedWarnings(inventory, state.routes, served));
  if (from && state.l4Revision && from !== state.l4Revision) {
    const before = await readOutsideTexts(state.project, state.moduleName, from);
    if (!before) notes.push(`no copy of the L4 of ${from}: journeys, workflows and module.defs were not compared (the phase 3 does not read them)`);
    else {
      const now = (await readOutsideTexts(state.project, state.moduleName, null)) ?? new Map<string, string>();
      const moved = [...new Set([...before.keys(), ...now.keys()])].filter(path => before.get(path) !== now.get(path)).sort();
      if (moved.length) notes.push(`not looked at by the phase 3 (changed in the L4): ${moved.join(', ')}`);
    }
  }
  return notes;
}

/** The earlier answer of a route, from the round before or from the unit (a round that did not settle it): kept in the unit while the model is asked again. */
function priorFor(previous: Fase3State | null, routeId: string, fromRevision: string, unit: Fase3UnitFile | null, legacy?: LegacyKey): { prior?: PriorAnswer } {
  const row = previous?.routes.find(item => item.routeId === routeId && item.needs?.length);
  // An answer saved before the form was recorded: if the contract is the same in the old format, the form is the one of now.
  const shape = row?.shape ?? (legacy && row?.key?.split(':')[0] === legacy.legacyKey.split(':')[0] ? legacy.shape : undefined);
  if (row?.needs) return { prior: { needs: row.needs, gaps: row.gaps ?? [], ...(row.slice ? { slice: row.slice } : {}), ...(shape ? { shape } : {}), ...(row.key ? { contractKey: row.key.split(':')[0] } : {}), revision: row.l4Revision ?? fromRevision } };
  return unit?.prior ? { prior: unit.prior } : {};
}

/** The key of an answer saved before the form of the contract was in the key is compared in the old format: the same contract and the same L4 is the same answer, and gets the new key and the form. */
interface LegacyKey {
  legacyKey: string;
  shape: string;
}

function routeRow(routeId: string, page: string, key: string, previous: Fase3State | null, named: boolean, legacy?: LegacyKey): Fase3RouteRow {
  const same = (row: Fase3RouteRow): boolean => row.key === key || Boolean(legacy && !row.shape && row.key === legacy.legacyKey);
  const upgraded = <T extends Fase3RouteRow>(row: T): T => (row.key === key || !legacy ? row : { ...row, key, shape: legacy.shape });
  const prior = previous?.routes.find(row => row.routeId === routeId && (row.status === 'accepted' || row.status === 'kept'));
  if (prior && same(prior) && !named) return { ...upgraded(prior), reason: 'kept', status: 'kept', errors: [] };
  // A route that step 4 returned (`returns`) and whose answer was never read: step 4 is done again by code before step 1 is asked again.
  const returned = previous?.routes.find(row => row.routeId === routeId && row.status === 'repair' && (row.returns ?? 0) >= 1 && row.needs?.length);
  if (returned && same(returned) && !named) return { ...upgraded(returned), reason: 'kept', status: 'kept', errors: [] };
  // A route unavailable for a gap (the L4 or the contract of the L2) is not a step 1 problem: step 4 is done again for it, and it stays unavailable while the contract and the L4 do.
  const contract = previous?.routes.find(row => row.routeId === routeId && row.status === 'unavailable' && (row.unavailable?.code === 'MODULE_DEFINITION_MISSING' || row.unavailable?.improve.startsWith('l2Contract.')) && row.needs?.length);
  if (contract && same(contract) && !named) return { ...upgraded(contract), reason: 'kept', status: 'kept', errors: [], unavailable: undefined };
  const reason = named && prior && same(prior) ? 'redo: target' : prior ? 'redo: package changed' : 'new';
  return { routeId, page, key, reason, status: 'pending', attempts: 0, errors: [] };
}

/** The first phase of the round that needs the model, and how many calls it needs; null when nothing does. */
async function firstCallNeeded(
  project: number,
  moduleName: string,
  routes: readonly Fase3RouteRow[],
  previous: Fase3State | null,
  until: 'needs' | 'decide' | undefined,
  redecide: boolean,
): Promise<{ what: string; count: number } | null> {
  const sending = routes.filter(row => row.status === 'pending');
  if (sending.length) return { what: `step 1 (${sending[0]?.routeId})`, count: sending.length };
  if (until === 'needs') return null;
  if (redecide || previous?.decision?.status !== 'accepted') return { what: 'step 2 (decide)', count: 1 };
  if (until === 'decide') return null;
  const open: string[] = [];
  for (const name of new Set(previous.decision.decisions.filter(item => item.kind !== 'reuse').map(item => item.usecase))) {
    const unit = await readUnit(project, moduleName, usecaseShort(name));
    if (unit?.status !== 'accepted' && unit?.status !== 'failed') open.push(name);
  }
  return open.length ? { what: `step 3 (${open[0]})`, count: open.length } : null;
}

/**
 * `/fase3 lost=<unit>`: the answer of that unit's prompt will never be read (the task that held it is gone). The call stays counted, the lost
 * answer takes one attempt, and the unit is asked again within the `limit` if it has an attempt left. Returns the names freed, or the refusal.
 */
async function freeLostUnits(project: number, moduleName: string, names: readonly string[], inventory: ModuleInventory, previous: Fase3State | null): Promise<string[] | string> {
  const freed: string[] = [];
  for (const name of names) {
    const isRoute = inventory.routes.some(item => item.routeId === name);
    const isUsecase = (previous?.decision?.decisions ?? []).some(item => item.usecase === name);
    if (!isRoute && !isUsecase) return `lost=${name} is neither a route nor a use case of ${moduleName}.`;
    const short = isRoute ? routeShort(name) : usecaseShort(name);
    const unit = await readUnit(project, moduleName, short);
    if (!unit || !inFlight(unit)) return `lost=${name}: no call in flight (calls ${unit?.calls ?? 0}, answers read ${unit?.attempts ?? 0}).`;
    const attempts = unit.calls;
    const exhausted = attempts >= 2;
    await writeUnit(project, moduleName, short, {
      ...unit,
      attempts,
      status: exhausted ? (isRoute ? 'unavailable' : 'failed') : 'repair',
      errors: ['the answer of the previous call was lost; answer again'],
    });
    freed.push(name);
  }
  return freed;
}

/** With `calls=0` no hook sends a prompt, whatever step asked: the reason goes to the step result. */
async function capZeroReason(project: number, moduleName: string, what: string): Promise<string | null> {
  const state = await readState(project, moduleName);
  return state?.cap === 0 ? `call cap reached: ${what} needed a model call (cap 0)` : null;
}

async function countCall(project: number, moduleName: string, taskId: string, stepId: number): Promise<Fase3State | null> {
  const state = await readState(project, moduleName);
  if (!state || !state.active) return null;
  if (!state.taskId) state.taskId = taskId;
  if (state.taskId && taskId && state.taskId !== taskId) return null;
  state.calls += 1;
  state.lastStep = stepId;
  if (state.calls <= state.limit) {
    await writeState(state);
    return null;
  }
  state.active = false;
  state.calls -= 1;
  state.stopped = `FASE3_CALL_LIMIT: stopped after ${state.limit} calls`;
  await writeState(state);
  return state;
}

export function reportText(state: Fase3State): string {
  const lines = state.routes.map(row => {
    const call = row.model ? ` model ${row.model} cost ${row.cost ?? 0} calls ${row.modelCalls ?? 0}` : '';
    const closed = row.ready ? ' ready' : row.status === 'unavailable' ? ` unavailable ${row.unavailable?.improve ?? ''}` : '';
    const readings = (row.needs ?? []).flatMap(need => (need.interpretations ?? []).map(item => `${row.routeId} ${need.needId}: ${item.reading} (${item.cause})`));
    return [`${row.routeId}: ${row.reason}${call}${closed}`, ...(row.settle ? settleLines(row.settle) : []), ...readings, ...computedLines(`${row.routeId} calculated values`, row.needs ?? [])].join('\n');
  });
  if (state.decision?.status === 'accepted') {
    lines.push(decisionReport(state.decision.decisions, state.decision.samePurposePairs, state.decision.model, state.decision.cost, state.decision.gapGroups ?? []));
  }
  if (state.usecases?.length) lines.push(usecaseReport(state.usecases));
  // d1_476 s5: what the round did not look at, what it kept with a warning, and what it could not tell.
  for (const note of state.notes ?? []) lines.push(note);
  if (state.improve) {
    const improve = state.improve;
    lines.push(improve.written ? `improve: written on revision ${improve.baseRevision}` : `improve: NOT written (${improve.why ?? 'nothing to report'})`);
    for (const group of improve.groups) lines.push(`improve ${group.cause} (${group.routes.length} routes): ${group.proposedChange}`);
    for (const reading of improve.readings) lines.push(`improve ${reading.cause} (${reading.routes.length} routes)`);
    for (const reading of improve.readingsOutside) lines.push(`reading only in the report (cites nothing of the L4) ${reading.route}: ${reading.cause}`);
    for (const item of improve.contract) lines.push(`for the L2 ${item.cause} (${item.routes.join(', ')}): ${item.what.join(' ')}`);
  }
  if (state.removed?.length) lines.push(`removed use cases (no route ready calls them): ${state.removed.map(row => row.name).join(', ')}`);
  if (state.lost?.length) lines.push(`lost: ${state.lost.join(', ')} (the call of each is counted as paid; its answer is not read)`);
  if (state.stopped) lines.push(state.stopped);
  lines.push(`round calls ${state.calls} cost ${roundCost(state)}`);
  return lines.join('\n');
}

function fanoutStep(prompt: string, total: number): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: {
      input: [{ type: 'system', content: DEFS_FANOUT_CONTENT }],
      cost: 0,
      trace: [`queued ${total} routes with maxParallel=${MAX_PARALLEL}`],
      payload: null,
    },
    stepTitle: 'fase3 routes',
    status: 'in_progress',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: 'fase3 routes' },
    planning: { planId: 'fase3-route', dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

function usecaseFanoutStep(prompt: string, total: number): mls.msg.AIAgentStep {
  const body = readBody(prompt);
  return {
    type: 'agent',
    stepId: 0,
    interaction: {
      input: [{ type: 'system', content: DEFS_FANOUT_CONTENT }],
      cost: 0,
      trace: [`queued ${total} use cases with maxParallel=${MAX_PARALLEL}`],
      payload: null,
    },
    stepTitle: 'fase3 use cases',
    status: 'in_progress',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ moduleName: body.moduleName, project: body.project }),
    rags: [],
    onFailure: 'continue',
    progress: { total, completed: 0, failed: 0, templateTitle: 'fase3 use cases' },
    planning: { planId: 'fase3-usecase', dependsOn: [], executionMode: 'parallel_dynamic', executionHost: 'client' },
  } as unknown as mls.msg.AIAgentStep;
}

function usecaseJoinStep(prompt: string): mls.msg.AIAgentStep {
  const body = readBody(prompt);
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'fase3 use-case join',
    status: 'waiting_dependency',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ moduleName: body.moduleName, project: body.project, join: 'usecases' }),
    rags: [],
    planning: { planId: 'fase3-usecase', dependsOn: ['fase3-usecase'], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

/** A step with no dependency: a run that resumes at a later step has no earlier plan for it to wait on. */
function standalone(step: mls.msg.AIAgentStep): mls.msg.AIAgentStep {
  return {
    ...step,
    status: 'waiting_human_input',
    planning: { ...(step.planning as NonNullable<mls.msg.AIAgentStep['planning']>), dependsOn: [] },
  };
}

function decideStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'fase3 decide',
    status: 'waiting_dependency',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    planning: { planId: 'fase3-decide', dependsOn: ['fase3-join'], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function endpointsStep(prompt: string): mls.msg.AIAgentStep {
  const body = readBody(prompt);
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'fase3 endpoints',
    status: 'waiting_dependency',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ moduleName: body.moduleName, project: body.project, join: 'endpoints' }),
    rags: [],
    planning: { planId: 'fase3-endpoints', dependsOn: ['fase3-usecase'], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

function joinStep(prompt: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'fase3 join',
    status: 'waiting_dependency',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt,
    rags: [],
    planning: { planId: 'fase3-join', dependsOn: ['fase3-route'], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

/** The same join, asked by the last child after a join that already waited. No dependency: its fan-out is already finished. */
function joinAgainStep(prompt: string): mls.msg.AIAgentStep {
  const step = joinStep(prompt);
  step.status = 'waiting_human_input';
  step.planning = { planId: 'fase3-join-again', dependsOn: [], executionMode: 'sequential', executionHost: 'client' };
  return step;
}

function usecaseJoinAgainStep(prompt: string): mls.msg.AIAgentStep {
  const step = usecaseJoinStep(prompt);
  step.status = 'waiting_human_input';
  step.planning = { planId: 'fase3-usecase-again', dependsOn: [], executionMode: 'sequential', executionHost: 'client' };
  return step;
}

function closedStep(prompt: string, trace: string): mls.msg.AIAgentStep {
  return {
    type: 'agent',
    stepId: 0,
    interaction: null,
    stepTitle: 'fase3 kept',
    status: 'waiting_human_input',
    nextSteps: [],
    agentName: 'agentDefsL1',
    prompt: JSON.stringify({ ...JSON.parse(prompt), kept: trace }),
    rags: [],
    planning: { planId: 'fase3-closed', dependsOn: [], executionMode: 'sequential', executionHost: 'client' },
  } as mls.msg.AIAgentStep;
}

async function readLegacy(project: number, moduleName: string): Promise<string[]> {
  const named: L1NamedDef[] = [];
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 1 || file.extension !== '.defs.ts') continue;
    const folder = String(file.folder || '');
    const endpoints = folder === `${moduleName}/layer_2_application/endpoints`;
    const usecases = folder === `${moduleName}/layer_2_application/usecases`;
    if (!endpoints && !usecases) continue;
    const text = await readText(file);
    const parsed = parseDefs(text);
    named.push({ file: `${folder}/${file.shortName}.defs.ts`, def: parsed });
  }
  return legacyDefFiles(named);
}

/** `name: type, name2?: type2` from the params of a port function (an array of `{ name, type, optional? }` or a text). */
function portParams(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) return JSON.stringify(value ?? '');
  return value.map(item => {
    const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return `${String(row.name ?? '')}${row.optional === true ? '?' : ''}: ${String(row.type ?? '')}`;
  }).join(', ');
}

/** ` | UNAVAILABLE ...` when the accepted adapter of this port function only throws, read from the adapter body and the def's `missingFrom*`. */
async function portNote(project: number, moduleName: string, portName: string, fn: string, row: Record<string, unknown>): Promise<string> {
  const entity = portName.replace(/Port$/u, '');
  const infoBody = { project, level: 1, folder: `${moduleName}/pipeline/agentMaterializeL1/adapters/${entity}`, shortName: fn, extension: '.json' };
  const file = mls.stor.files[mls.stor.getKeyToFile(infoBody)] as StorFile | undefined;
  if (!file || file.status === 'deleted') return '';
  const text = await readText(file);
  if (!text) return '';
  const parsed: unknown = JSON.parse(text);
  const body = parsed && typeof parsed === 'object' ? String((parsed as { body?: unknown }).body ?? '') : '';
  const names = [...(Array.isArray(row.missingFromCatalog) ? row.missingFromCatalog : []), ...(Array.isArray(row.missingFromL4) ? row.missingFromL4 : [])].filter((item): item is string => typeof item === 'string');
  const note = unavailableNote(body, names);
  return note ? ` | ${note}` : '';
}

export async function readPorts(project: number, moduleName: string): Promise<PortFunction[]> {
  const found: PortFunction[] = [];
  const folder = `${moduleName}/layer_2_application/ports`;
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 1 || file.extension !== '.defs.ts' || String(file.folder || '') !== folder) continue;
    const text = await readText(file);
    const parsed = parseDefs(text);
    // The real port def keeps its functions under `data.functions` (an `l1Port` artifact); a bare `{ functions }` is the older shape.
    const root = parsed as { data?: { functions?: unknown }; functions?: unknown } | null;
    const listed = Array.isArray(root?.data?.functions) ? root?.data?.functions : root?.functions;
    const functions = Array.isArray(listed) ? listed : [];
    for (const item of functions) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const name = typeof row.function === 'string' ? row.function : '';
      if (!name) continue;
      found.push({
        port: String(file.shortName),
        name,
        input: portParams(row.params),
        output: typeof row.returns === 'string' ? row.returns : '',
        description: `${typeof row.capability === 'string' ? `[${row.capability}] ` : ''}${typeof row.description === 'string' ? row.description : ''}${await portNote(project, moduleName, String(file.shortName), name, row)}`.trim(),
      });
    }
  }
  found.sort((a, b) => `${a.port}.${a.name}`.localeCompare(`${b.port}.${b.name}`, 'en'));
  return found;
}

/** The contract slice of the key before the form of the contract entered it (d1_476 s2b): the answers saved with it are compared in this format too. */
export function contractSliceLegacy(item: InventoryRoute): string {
  return JSON.stringify({ input: item.route.input, output: item.route.output, jsdoc: item.route.jsdoc?.raw ?? '', rules: item.route.rules });
}

function contractSlice(item: InventoryRoute): string {
  // The interfaces the route names are part of what it asks (d1_476 s2b): a type that changes, or a field that turns optional, changes the key.
  return JSON.stringify({
    input: item.route.input,
    output: item.route.output,
    jsdoc: item.route.jsdoc?.raw ?? '',
    rules: item.route.rules,
    shape: contractShape(item),
  });
}

async function readCatalog(project: number, moduleName: string): Promise<CatalogUsecase[]> {
  const found: CatalogUsecase[] = [];
  const folder = `${moduleName}/layer_2_application/usecases`;
  for (const file of Object.values(mls.stor.files as Record<string, StorFile | undefined>)) {
    if (!file || Number(file.project) !== project || file.status === 'deleted') continue;
    if (Number(file.level) !== 1 || file.extension !== '.defs.ts' || String(file.folder || '') !== folder) continue;
    const parsed = parseDefs(await readText(file));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
    const row = parsed as Record<string, unknown>;
    if (row.artifactType !== 'l1Usecase' || row.schemaVersion !== L1_DEFS_SCHEMA_VERSION) continue;
    const name = typeof row.usecaseId === 'string' ? row.usecaseId : '';
    if (!name) continue;
    found.push({
      name,
      file: `${folder}/${file.shortName}.defs.ts`,
      purpose: typeof row.purpose === 'string' ? row.purpose : '',
      input: row.input ?? {},
      output: row.output ?? {},
    });
  }
  found.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return found;
}

async function readStepText(shortName: string, mustHave: string): Promise<string> {
  const info = { project: 102021, level: 2, folder: 'agentDefsL1/steps/fase3', shortName, extension: '.md' };
  const file = mls.stor.files[mls.stor.getKeyToFile(info)] as StorFile | undefined;
  if (!file || file.status === 'deleted') throw new Error(`fase3 text ${shortName}.md is missing in agentDefsL1/steps/fase3`);
  const text = await readText(file);
  if (!text.includes(mustHave)) throw new Error(`fase3 text ${shortName}.md does not contain ${mustHave}`);
  return text;
}

async function readDecidePrompt(): Promise<string> {
  return readStepText('promptDecide', 'x-tool-strict');
}

async function readUsecasePrompt(): Promise<string> {
  return readStepText('promptUsecase', 'x-tool-strict');
}

async function readUsecaseDef(project: number, moduleName: string, name: string): Promise<L1UsecaseDef | null> {
  const folder = `${moduleName}/layer_2_application/usecases`;
  const file = mls.stor.files[mls.stor.getKeyToFile({ project, level: 1, folder, shortName: name, extension: '.defs.ts' })] as StorFile | undefined;
  if (!file || file.status === 'deleted') return null;
  const parsed = parseDefs(await readText(file));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const row = parsed as L1UsecaseDef;
  if (row.artifactType !== 'l1Usecase' || row.schemaVersion !== L1_DEFS_SCHEMA_VERSION) return null;
  return { ...row, serves: Array.isArray(row.serves) ? row.serves : [] };
}

async function readPrompt(): Promise<string> {
  return readStepText('prompt', 'x-tool-strict');
}

/** The hexagonal text the three steps read (design section 3 and the authority decision). */
async function readHexagonal(): Promise<string> {
  return readStepText('hexagonal', 'hexagonal architecture');
}

function stateInfo(project: number, moduleName: string) {
  return { project, level: 1, folder: `${moduleName}/pipeline/agentDefsL1`, shortName: 'fase3', extension: '.json' };
}

export async function readState(project: number, moduleName: string): Promise<Fase3State | null> {
  const file = mls.stor.files[mls.stor.getKeyToFile(stateInfo(project, moduleName))] as StorFile | undefined;
  if (!file || file.status === 'deleted') return null;
  const text = await readText(file);
  if (!text) return null;
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as Fase3State;
}

async function writeState(state: Fase3State): Promise<void> {
  await writeText(stateInfo(state.project, state.moduleName), `${JSON.stringify(state, null, 2)}\n`);
}

function parseDefs(text: string): unknown {
  const start = text.indexOf('= ');
  if (start < 0) return null;
  const end = text.indexOf(' as const', start);
  if (end < 0) return null;
  return JSON.parse(text.slice(start + 2, end));
}

/**
 * The body of a fan-out child. The host clones the fan-out step for each argument: the child's `prompt` can be the plain
 * argument (a route id or a use-case name, not JSON), and the module and the project stay in the fan-out step's prompt.
 * A prompt that is not an object is that plain argument, named `arg`.
 */
function childBody(parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, args?: string): Record<string, unknown> {
  const parent = objectOrNull(parentStep.prompt || '') ?? {};
  const own = objectOrNull(step.prompt || '');
  const plain = (args || '').trim() || (own ? '' : (step.prompt || '').trim());
  return { ...parent, ...(own ?? {}), ...(plain ? { arg: plain } : {}) };
}

/** The object a prompt holds, or null when the prompt is not JSON (a plain argument). */
function objectOrNull(prompt: string): Record<string, unknown> | null {
  const text = prompt.trim();
  if (!text.startsWith('{')) return null;
  return readBody(text);
}

function readBody(prompt: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(prompt || '{}');
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
}

function traceOf(step: mls.msg.AIAgentStep): string[] {
  const interaction = step.interaction as { trace?: unknown } | null;
  if (!interaction || !Array.isArray(interaction.trace)) return [];
  return interaction.trace.filter((item): item is string => typeof item === 'string');
}

function tokenize(value: string): string[] {
  return String(value || '').replace(/@@agentDefsL1/giu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
}

function opened(agent: IAgentMeta, context: mls.msg.ExecutionContext, moduleName: string, project: number): mls.msg.AgentIntentAddMessageAI {
  return {
    type: 'add-message-ai',
    skipRootLLM: true,
    request: {
      action: 'addMessageAI',
      agentName: agent.agentName,
      inputAI: [
        { type: 'system', content: 'agentDefsL1 deterministic bootstrap. The root LLM is skipped.' },
        { type: 'human', content: `${moduleName} /fase3` },
      ],
      taskTitle: `defs ${moduleName} /fase3`,
      threadId: context.message.threadId,
      userMessage: context.message.content,
      longTermMemory: {
        taskName: 'agentDefsL1',
        flowName: 'agentDefsL1',
        moduleName,
        project: String(project),
        command: 'fase3',
      },
    },
  } as mls.msg.AgentIntentAddMessageAI;
}

export function addStep(context: mls.msg.ExecutionContext, step: mls.msg.AIAgentStep, bootstrap = false): mls.msg.AgentIntentAddStep {
  return {
    type: 'add-step',
    messageId: bootstrap ? '' : context.message.orderAt,
    threadId: context.message.threadId,
    taskId: bootstrap ? '' : (context.task?.PK || ''),
    // The root step of a task opened by add-message-ai is step 1; the hooks add their steps under it (measured: parentStep.stepId is 1).
    parentStepId: 1,
    step,
  };
}

function promptReady(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  systemPromptText: string,
  humanPromptText: string,
  args: string,
  toolName: string = WRITE_NEEDS,
  parameters: unknown = WRITE_NEEDS_PARAMETERS,
): mls.msg.AgentIntentPromptReady {
  requireDefsSystemPrompt(step.agentName || 'agentDefsL1', systemPromptText);
  const description = toolName === WRITE_DECISION
    ? 'Submit reuse, create or extend for every need, and any same-purpose pair.'
    : toolName === WRITE_USECASE
      ? 'Submit the use-case def for the needs grouped under this name.'
      : 'Submit the needs and the gaps of this route.';
  return {
    type: 'prompt_ready',
    args,
    messageId: context.message.orderAt,
    threadId: context.message.threadId,
    taskId: context.task?.PK || '',
    hookSequential,
    parentStepId: parentStep.stepId,
    systemPrompt: systemPromptText,
    humanPrompt: humanPromptText,
    tools: [{ type: 'function', function: { name: toolName, description, parameters } }],
    toolChoice: { type: 'function', function: { name: toolName } },
  } as mls.msg.AgentIntentPromptReady;
}

export function done(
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
    traceMsg,
  };
}

export async function writeText(info: { project: number; level: number; folder: string; shortName: string; extension: string }, text: string): Promise<void> {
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

export const FASE3_MARK = MARK;
