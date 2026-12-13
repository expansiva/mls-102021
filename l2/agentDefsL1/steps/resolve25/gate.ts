/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/gate.ts" enhancement="_blank"/>

import { D1_RECORD_TARGET_ROUTE_PREFIX, D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX, D1_ARRIVAL_VALUE_ROUTE_PREFIX, D1_DERIVED_ROUTE_PREFIX, D1_FIELD_ORIGIN_ROUTE_PREFIX, D1_GAP_NONE, D1_MDM_ARGUMENT_ROUTE_PREFIX, D1_PROCESS_OPENER_ROUTE_PREFIX, D1_REQUEST_SOURCES_ROUTE_PREFIX, D1_REQUEST_VALUE_ROUTE_PREFIX, type D1ArrivalNotFoundGap, type D1RecordTargetGap, type D1ArrivalValueGap, type D1CallInputGap, type D1DerivedSourcesGap, type D1FieldOriginGap, type D1InputArtifacts, type D1MdmArgumentGap, type D1RequestGapAnswer, type D1RequestSourcesGap, type D1SourceDigest } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { ARRIVAL_NOT_FOUND_PATH, arrivalNotFoundRoute } from '/_102021_/l2/agentDefsL1/steps/input20/arrivalNotFound.js';
import { RECORD_TARGET_PATH, recordTargetRoute } from '/_102021_/l2/agentDefsL1/steps/input20/recordTarget.js';
import { ARRIVAL_VALUE_PATH, arrivalValueConforms, arrivalValueRoute } from '/_102021_/l2/agentDefsL1/steps/input20/arrivalValue.js';
import { derivedSourcePath, derivedSourcesRoute } from '/_102021_/l2/agentDefsL1/steps/input20/derivedSources.js';
import { fieldOriginKey, fieldOriginRoute } from '/_102021_/l2/agentDefsL1/steps/input20/fieldOrigins.js';
import { mdmArgumentKey, mdmArgumentRoute } from '/_102021_/l2/agentDefsL1/steps/input20/mdmArguments.js';
import { requestSourcePath, requestSourcesAnswerRoute } from '/_102021_/l2/agentDefsL1/steps/input20/requestSources.js';
import { applyResolutions, deriveRequest } from '/_102021_/l2/agentDefsL1/steps/input20/deriveRequest.js';
import { readContractV2 } from '/_102021_/l2/agentDefsL1/steps/input20/gate.js';
import {
  D1_RESOLVE_VERSION,
  type D1ResolveAnswer,
  type D1ResolveAttempt,
  type D1ResolveGap,
  type D1ResolveReceipt,
  type D1ResolveUnit,
  type D1ResolveWork,
} from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';

/**
 * resolve25 (d1_62). The gaps are the ones the input20 derivation leaves (`deriveRequest`), from the same sources
 * input20 sealed. One unit per route with a gap. The model answers each gap with one of its candidates; the gate
 * accepts only a candidate, and the receipt keeps route, path, choice and call.
 */

/** Paths whose digest differs between the snapshot and what is read now. Empty means the same sources. */
export function sourcesDrift(sealed: readonly D1SourceDigest[], now: readonly D1SourceDigest[]): string[] {
  const before = new Map(sealed.map(item => [item.path, item.sha256]));
  const after = new Map(now.map(item => [item.path, item.sha256]));
  const drift: string[] = [];
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(path) !== after.get(path)) drift.push(path);
  }
  return drift.sort();
}

/** The unit of a usecase's call is named `usecase:<usecaseId>` in the receipt, so it never meets the name of a route (d1_269). */
export const CALL_UNIT_PAGE = 'usecase';

export function isCallUnit(unit: Pick<D1ResolveUnit, 'route'>): boolean {
  return unit.route.startsWith('usecase:');
}

/** d1_396 s2: the unit of a `ddm` read is named `derivedRead:<entityId>`; it has no route either. */
export const DERIVED_UNIT_PAGE = 'derivedRead';

export function isDerivedUnit(unit: Pick<D1ResolveUnit, 'route'>): boolean {
  return unit.route.startsWith(D1_DERIVED_ROUTE_PREFIX);
}

/** d1_399 s2: a calculated-field source has no route. `requestSources:<entityId>` or `requestValue:<route>`. */
export const REQUEST_SOURCES_PAGE = 'requestSources';
export const REQUEST_VALUE_PAGE = 'requestValue';

export function isRequestSourcesUnit(unit: Pick<D1ResolveUnit, 'route'>): boolean {
  return unit.route.startsWith(D1_REQUEST_SOURCES_ROUTE_PREFIX) || unit.route.startsWith(D1_REQUEST_VALUE_ROUTE_PREFIX);
}

/** d1_413 s2: one field origin, `fieldOrigin:<Entity>.<field>`. It has no contract route. */
export const FIELD_ORIGIN_PAGE = 'fieldOrigin';

export function isFieldOriginUnit(unit: Pick<D1ResolveUnit, 'route'>): boolean {
  return unit.route.startsWith(D1_FIELD_ORIGIN_ROUTE_PREFIX);
}

/** d1_414 s2a: one MDM argument, `mdmArgument:<route>.<field>`. It has no contract route. Asked after a `resolve:*` answer. */
export const MDM_ARGUMENT_PAGE = 'mdmArgument';

export function isMdmArgumentUnit(unit: Pick<D1ResolveUnit, 'route'>): boolean {
  return unit.route.startsWith(D1_MDM_ARGUMENT_ROUTE_PREFIX);
}

/** One unit per route field. One gap, the candidates the code closed, `none` last. */
export function mdmArgumentUnits(gaps: readonly D1MdmArgumentGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [...gaps].sort((left, right) => mdmArgumentRoute(left.route, left.field).localeCompare(mdmArgumentRoute(right.route, right.field))).map(gap => ({
    route: mdmArgumentRoute(gap.route, gap.field),
    pageId: MDM_ARGUMENT_PAGE,
    gaps: [{
      gapId: 'g0',
      path: mdmArgumentKey(gap.route, gap.field),
      kind: 'mdmArgument' as const,
      reason: gap.description,
      candidates: [...gap.candidates],
    }],
  }));
}

/** d1_418 s1: which function of a process opens it, `processOpener:<processId>`. It has no contract route. Asked on any receipt that has no row for it. */
/** d1_425: one fixed value of an arrival, `arrivalValue:<publisher>.<event>:<field>`. It has no contract route. */
export const ARRIVAL_VALUE_PAGE = 'arrivalValue';

/** A unit of an arrival with no contract route: a fixed value (d1_425) or what to do when the person of a role is not found (d1_429). They are asked, kept and checked the same way. */
export function isArrivalValueUnit(unit: Pick<D1ResolveUnit, 'route'>): boolean {
  return unit.route.startsWith(D1_ARRIVAL_VALUE_ROUTE_PREFIX) || unit.route.startsWith(D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX) || unit.route.startsWith(D1_RECORD_TARGET_ROUTE_PREFIX);
}

export const RECORD_TARGET_PAGE = 'recordTarget';

/** d1_436: one unit per `record` field that names no target. One gap: an entity among the candidates, or `none`. Listed by the derivation, so a receipt that answers it keeps it by its `gapKey`. */
export function recordTargetUnits(gaps: readonly D1RecordTargetGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [...gaps].sort((left, right) => recordTargetRoute(left.entityId, left.path).localeCompare(recordTargetRoute(right.entityId, right.path))).map(gap => ({
    route: recordTargetRoute(gap.entityId, gap.path),
    pageId: RECORD_TARGET_PAGE,
    gaps: [{
      gapId: 'g0',
      path: RECORD_TARGET_PATH,
      kind: 'recordTarget' as const,
      reason: gap.reason,
      candidates: [...gap.candidates, D1_GAP_NONE],
    }],
  }));
}

export const ARRIVAL_NOT_FOUND_PAGE = 'arrivalNotFound';

/** One unit per entry that finds a role of the MDM by the id of the map. One gap: refuse, skip, create, or `none`. */
export function arrivalNotFoundUnits(gaps: readonly D1ArrivalNotFoundGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [...gaps].sort((left, right) => arrivalNotFoundRoute(left.consumes, left.entityId).localeCompare(arrivalNotFoundRoute(right.consumes, right.entityId))).map(gap => ({
    route: arrivalNotFoundRoute(gap.consumes, gap.entityId),
    pageId: ARRIVAL_NOT_FOUND_PAGE,
    gaps: [{
      gapId: 'g0',
      path: ARRIVAL_NOT_FOUND_PATH,
      kind: 'arrivalNotFound' as const,
      reason: gap.reason,
      candidates: [...gap.candidates, D1_GAP_NONE],
    }],
  }));
}

/** One unit per empty row of an arrival map. One gap: the value (an enum value, or free text for a text field), or `none`. */
export function arrivalValueUnits(gaps: readonly D1ArrivalValueGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [...gaps].sort((left, right) => arrivalValueRoute(left.consumes, left.field).localeCompare(arrivalValueRoute(right.consumes, right.field))).map(gap => ({
    route: arrivalValueRoute(gap.consumes, gap.field),
    pageId: ARRIVAL_VALUE_PAGE,
    gaps: [{
      gapId: 'g0',
      path: ARRIVAL_VALUE_PATH,
      kind: 'arrivalValue' as const,
      reason: gap.reason,
      candidates: [...gap.candidates, D1_GAP_NONE],
      ...(gap.kind === 'text' ? { free: true, verbatim: gap.verbatim } : {}),
    }],
  }));
}

export const PROCESS_OPENER_PAGE = 'processOpener';

export function isProcessOpenerUnit(unit: Pick<D1ResolveUnit, 'route'>): boolean {
  return unit.route.startsWith(D1_PROCESS_OPENER_ROUTE_PREFIX);
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function listOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

/** d1_431: the entity and the transition a process starts on, when its trigger is an event that is a transition of an entity of this same module (`<Entity>.<transition>` on the ontology). `null` for any other trigger. */
export function ownTransitionOf(process: Record<string, unknown>, entities: Record<string, unknown>): { entityId: string; transitionId: string } | null {
  const trigger = isRecord(process.trigger) ? process.trigger : {};
  const event = trigger.kind === 'event' ? textOf(trigger.event) : '';
  const dot = event.indexOf('.');
  if (dot <= 0) return null;
  const entityId = event.slice(0, dot);
  const transitionId = event.slice(dot + 1);
  const entity = entities[entityId];
  const transition = isRecord(entity) ? listOf(entity.transitions).find(item => textOf(item.transitionId) === transitionId) : undefined;
  return transition ? { entityId, transitionId } : null;
}

/**
 * One unit per process of the L4 whose trigger is an event that is a transition of an entity of this same module (`<Entity>.<transition>` on the ontology; an arrival from another module is not).
 * One gap: the `functionId` of the process that opens it, or `none`. The reason carries the whole process (title, description, tasks, functions with their description) and the transition.
 * A process with no function has nothing to choose and no unit.
 */
export function processOpenerUnits(artifacts: { workflows?: unknown; entities: Record<string, unknown> }): Array<Omit<D1ResolveUnit, 'unitId'>> {
  const units: Array<Omit<D1ResolveUnit, 'unitId'>> = [];
  const workflows = isRecord(artifacts.workflows) ? artifacts.workflows : {};
  for (const process of listOf(workflows.processes)) {
    const processId = textOf(process.processId);
    const trigger = isRecord(process.trigger) ? process.trigger : {};
    const event = trigger.kind === 'event' ? textOf(trigger.event) : '';
    const dot = event.indexOf('.');
    if (!processId || dot <= 0) continue;
    const entityId = event.slice(0, dot);
    const transitionId = event.slice(dot + 1);
    const entity = artifacts.entities[entityId];
    const transition = isRecord(entity) ? listOf(entity.transitions).find(item => textOf(item.transitionId) === transitionId) : undefined;
    if (!transition) continue;
    const functions = listOf(process.functions).filter(item => textOf(item.functionId));
    if (!functions.length) continue;
    const from = Array.isArray(transition.from) ? transition.from.filter(item => typeof item === 'string').join(', ') : textOf(transition.from);
    const lines = [
      `Process ${processId}${textOf(process.title) ? ` (${textOf(process.title)})` : ''}: ${textOf(process.description)}`,
      `It starts when ${event} fires (${from} -> ${textOf(transition.to)}): ${textOf(transition.description)}`,
      'Tasks:',
      ...listOf(process.tasks).map(task => `- ${textOf(task.taskId)} (${textOf(task.kind)}): ${textOf(task.description)}`),
      'Functions:',
      ...functions.map(item => `- ${textOf(item.functionId)}: ${textOf(item.description)}`),
      'Which function opens an occurrence of the process when the event fires? Choose its functionId. none when no function does.',
    ];
    units.push({
      route: `${D1_PROCESS_OPENER_ROUTE_PREFIX}${processId}`,
      pageId: PROCESS_OPENER_PAGE,
      gaps: [{
        gapId: 'g0',
        path: processId,
        kind: 'processOpener' as const,
        reason: lines.join('\n'),
        candidates: [...new Set(functions.map(item => textOf(item.functionId)))].sort().concat(D1_GAP_NONE),
      }],
    });
  }
  return units.sort((left, right) => left.route.localeCompare(right.route));
}

/** One unit per field. One gap, the candidates the code closed, and no `none`. */
export function fieldOriginUnits(gaps: readonly D1FieldOriginGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [...gaps].sort((left, right) => fieldOriginRoute(left.entityId, left.field).localeCompare(fieldOriginRoute(right.entityId, right.field))).map(gap => ({
    route: fieldOriginRoute(gap.entityId, gap.field),
    pageId: FIELD_ORIGIN_PAGE,
    gaps: [{
      gapId: 'g0',
      path: fieldOriginKey(gap.entityId, gap.field),
      kind: 'fieldOrigin' as const,
      reason: gap.description,
      candidates: [...gap.candidates],
    }],
  }));
}

/**
 * d1_399 s2: one unit per entity with a calculated field, and one per qry whose output is a value.
 * One gap per candidate, `<candidate>` or `none`. The reason carries the field descriptions (or the route processing),
 * the candidate title and relationship, and that `none` means the value comes from the record itself.
 */
export function requestSourcesUnits(gaps: readonly D1RequestSourcesGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [...gaps].sort((left, right) => requestSourcesAnswerRoute(left).localeCompare(requestSourcesAnswerRoute(right))).map(gap => ({
    route: requestSourcesAnswerRoute(gap),
    pageId: gap.entityId ? REQUEST_SOURCES_PAGE : REQUEST_VALUE_PAGE,
    gaps: gap.candidates.map((candidate, index) => ({
      gapId: `g${index}`,
      path: requestSourcePath(candidate.entityId),
      kind: 'derivedSource' as const,
      reason: requestSourceReason(gap, candidate),
      candidates: [candidate.entityId, D1_GAP_NONE],
    })),
  }));
}

function requestSourceReason(gap: D1RequestSourcesGap, candidate: D1RequestSourcesGap['candidates'][number]): string {
  const subject = gap.entityId
    ? `A request that returns a calculated field of ${gap.entityId} may need the list of another entity.`
    : `The read ${gap.route ?? ''} returns a value that may be computed from the list of another entity.`;
  const text = gap.entityId
    ? (gap.description ? `Calculated fields: ${gap.description}` : 'It has no field description.')
    : (gap.description ? `Processing: ${gap.description}` : 'It has no processing text.');
  const relation = candidate.relationship ? `, related as ${candidate.relationship}` : '';
  return [
    subject,
    text,
    `${candidate.entityId} (${candidate.title}${relation}).`,
    `Answer ${candidate.entityId} when that list is a source. Answer none when the value comes from the record itself.`,
  ].join(' ');
}

/**
 * d1_396 s2: one unit per `ddm` read. One gap per candidate, `<candidate>` or `none`, so the model may choose several. The reason carries the L4 description of
 * the aggregate entity, which is what says what it is computed from.
 */
export function derivedSourcesUnits(gaps: readonly D1DerivedSourcesGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [...gaps].sort((left, right) => left.entityId.localeCompare(right.entityId)).map(gap => ({
    route: derivedSourcesRoute(gap.entityId),
    pageId: DERIVED_UNIT_PAGE,
    gaps: [
      ...gap.candidates.map((candidate, index) => ({
        gapId: `g${index}`,
        path: derivedSourcePath(candidate),
        kind: 'derivedSource' as const,
        reason: [
          `The read of ${gap.entityId} is computed when it is read, from the lists of other entities of the module.`,
          gap.description ? `Its description in L4: ${gap.description}` : 'It has no description in L4.',
          `Is ${candidate} one of the entities it is computed from?`,
        ].join(' '),
        candidates: [candidate, D1_GAP_NONE],
      })),
      // d1_424 s1: how it is computed. One gap per question, after the sources; the ids go on from the last source.
      ...(gap.asks ?? []).map((ask, index) => ({
        gapId: `g${gap.candidates.length + index}`,
        path: ask.path,
        kind: ask.kind,
        reason: ask.reason,
        candidates: [...ask.candidates, D1_GAP_NONE],
      })),
    ],
  }));
}

/** One unit per usecase whose call has a required field with no source by name: the gaps are the fields, the candidates the sources the code closed. */
export function callInputUnits(gaps: readonly D1CallInputGap[]): Array<Omit<D1ResolveUnit, 'unitId'>> {
  const byUsecase = new Map<string, D1CallInputGap[]>();
  for (const gap of gaps) byUsecase.set(gap.usecaseId, [...(byUsecase.get(gap.usecaseId) ?? []), gap]);
  return [...byUsecase.keys()].sort().map(usecaseId => ({
    route: `usecase:${usecaseId}`,
    pageId: CALL_UNIT_PAGE,
    gaps: (byUsecase.get(usecaseId) ?? []).map((gap, index) => ({
      gapId: `g${index}`,
      path: `${gap.call}.${gap.field}`,
      kind: 'callInput' as const,
      reason: gap.reason,
      candidates: [...gap.candidates, D1_GAP_NONE],
    })),
  }));
}

/** One unit per contract route the derivation leaves with a gap, in route order; then one per usecase call with a field no name gives (d1_269); then one per `ddm` read (d1_396 s2); then one per calculated-field source (d1_399 s2). */
export function resolveUnits(
  artifacts: Pick<D1InputArtifacts, 'contractTexts' | 'entities'> & Partial<Pick<D1InputArtifacts, 'workflows'>>,
  callGaps: readonly D1CallInputGap[] = [],
  derivedGaps: readonly D1DerivedSourcesGap[] = [],
  requestGaps: readonly D1RequestSourcesGap[] = [],
  originGaps: readonly D1FieldOriginGap[] = [],
  argumentGaps: readonly D1MdmArgumentGap[] = [],
  valueGaps: readonly D1ArrivalValueGap[] = [],
  notFoundGaps: readonly D1ArrivalNotFoundGap[] = [],
  recordGaps: readonly D1RecordTargetGap[] = [],
): D1ResolveUnit[] {
  const routes: Array<Omit<D1ResolveUnit, 'unitId'>> = [];
  for (const [pageId, definition] of readContractV2(artifacts.contractTexts)) {
    for (const route of definition.routes) {
      const derived = deriveRequest(route, definition, artifacts.entities);
      if (!derived.unresolved.length) continue;
      routes.push({
        route: route.route,
        pageId,
        gaps: derived.unresolved.map((gap, index) => ({
          gapId: `g${index}`,
          path: gap.path,
          kind: gap.kind,
          reason: gap.reason,
          candidates: [...gap.candidates],
        })),
      });
    }
  }
  routes.sort((left, right) => left.route.localeCompare(right.route));
  routes.push(...selectionAskedUnits({
    callInputGaps: callGaps,
    derivedSourcesGaps: derivedGaps,
    requestSourcesGaps: requestGaps,
    fieldOriginGaps: originGaps,
    mdmArgumentGaps: argumentGaps,
    arrivalValueGaps: valueGaps,
    arrivalNotFoundGaps: notFoundGaps,
    recordTargetGaps: recordGaps,
  }));
  // d1_418 s1: the process-opener units come from the L4 itself, not from the input20 selection.
  routes.push(...processOpenerUnits(artifacts));
  return routes.map((item, index) => ({ unitId: `r${index}`, ...item }));
}

/** Units a settled inventory asks: the same list the second round appends after `assembleD1Input`. */
export function selectionAskedUnits(selection: {
  callInputGaps?: ReadonlyArray<D1CallInputGap>;
  derivedSourcesGaps?: ReadonlyArray<D1DerivedSourcesGap>;
  requestSourcesGaps?: ReadonlyArray<D1RequestSourcesGap>;
  fieldOriginGaps?: ReadonlyArray<D1FieldOriginGap>;
  mdmArgumentGaps?: ReadonlyArray<D1MdmArgumentGap>;
  arrivalValueGaps?: ReadonlyArray<D1ArrivalValueGap>;
  arrivalNotFoundGaps?: ReadonlyArray<D1ArrivalNotFoundGap>;
  recordTargetGaps?: ReadonlyArray<D1RecordTargetGap>;
}): Array<Omit<D1ResolveUnit, 'unitId'>> {
  return [
    ...callInputUnits(selection.callInputGaps ?? []),
    ...derivedSourcesUnits(selection.derivedSourcesGaps ?? []),
    ...requestSourcesUnits(selection.requestSourcesGaps ?? []),
    ...fieldOriginUnits(selection.fieldOriginGaps ?? []),
    ...mdmArgumentUnits(selection.mdmArgumentGaps ?? []),
    ...arrivalValueUnits(selection.arrivalValueGaps ?? []),
    ...arrivalNotFoundUnits(selection.arrivalNotFoundGaps ?? []),
    ...recordTargetUnits(selection.recordTargetGaps ?? []),
  ];
}

export interface D1ResolveCheck {
  /** Accepted choices by gap id. */
  answers: Record<string, string>;
  /** One line per gap without an accepted choice. Empty is a pass. */
  problems: string[];
}

/** The reply `{ answers: { g0: '...', ... } }`. Every gap needs one of its candidates; `none` is a candidate. */
export function checkResolveReply(unit: D1ResolveUnit, reply: unknown): D1ResolveCheck {
  const answers: Record<string, string> = {};
  const problems: string[] = [];
  const given = isRecord(reply) && isRecord(reply.answers) ? reply.answers : null;
  if (!given) return { answers, problems: [`The reply has no answers object for route ${unit.route}.`] };
  for (const key of Object.keys(given)) {
    if (!unit.gaps.some(gap => gap.gapId === key)) problems.push(`${key} is not a gap of route ${unit.route}.`);
  }
  for (const gap of unit.gaps) {
    const choice = given[gap.gapId];
    if (typeof choice !== 'string') {
      problems.push(`${gap.gapId} (${gap.path}) has no answer. Choose one of: ${gap.candidates.join(', ')}.`);
      continue;
    }
    if (gap.free) {
      // d1_425: a free text answer is checked by code against the description of the field: a value that is not written there is `none`, with no repair.
      answers[gap.gapId] = arrivalValueConforms({ kind: 'text', candidates: [], verbatim: gap.verbatim ?? '' }, choice) || D1_GAP_NONE;
      continue;
    }
    if (!gap.candidates.includes(choice)) {
      problems.push(`${gap.gapId} (${gap.path}) answered '${choice}', which is not a candidate. Choose one of: ${gap.candidates.join(', ')}.`);
      continue;
    }
    answers[gap.gapId] = choice;
  }
  return { answers, problems };
}

/**
 * The receipt from the last attempt of each unit. An accepted choice keeps the plan id of its call. A gap with no
 * accepted choice after the repair, or of a unit that failed operationally, is `none` with an empty call.
 */
export function buildResolveReceipt(work: D1ResolveWork, attempts: readonly D1ResolveAttempt[]): D1ResolveReceipt {
  let llmCalls = 0;
  const grouped: Array<{ route: string; pageId: string; units: D1ResolveUnit[] }> = [];
  for (const unit of work.units) {
    llmCalls += attempts.find(item => item.unitId === unit.unitId)?.calls || 0;
    const row = grouped.find(item => item.route === unit.route);
    if (row) row.units.push(unit);
    else grouped.push({ route: unit.route, pageId: unit.pageId, units: [unit] });
  }
  const routes = grouped.map(row => {
    const answers: D1ResolveAnswer[] = row.units.flatMap(unit => {
      const attempt = attempts.find(item => item.unitId === unit.unitId);
      return unit.gaps.map(gap => {
        const choice = attempt?.answers?.[gap.gapId];
        const accepted = typeof choice === 'string' && gapAccepts(gap, choice);
        return {
          path: gap.path,
          kind: gap.kind,
          choice: accepted ? choice : D1_GAP_NONE,
          call: accepted && attempt ? attempt.planId : '',
          gapKey: resolveGapKey(unit.route, gap),
        };
      });
    });
    return { route: row.route, pageId: row.pageId, answers };
  });
  return {
    schemaVersion: D1_RESOLVE_VERSION,
    project: work.project,
    moduleName: work.moduleName,
    sourceKey: work.sourceKey,
    llmCalls,
    routes,
  };
}

/**
 * Routes whose every gap still has an answer on the receipt with the same route and the same `gapKey`.
 * The value is the previous choices by gap id. A route with any new or changed gap is left out.
 */
export function keptRoutes(receipt: D1ResolveReceipt, units: readonly D1ResolveUnit[]): Map<string, Record<string, string>> {
  const kept = new Map<string, Record<string, string>>();
  for (const unit of units) {
    const row = receipt.routes.find(item => item.route === unit.route);
    if (!row) continue;
    const answers: Record<string, string> = {};
    let all = true;
    for (const gap of unit.gaps) {
      const match = row.answers.find(answer => answer.gapKey === resolveGapKey(unit.route, gap));
      if (!match) {
        all = false;
        break;
      }
      answers[gap.gapId] = match.choice;
    }
    if (all) kept.set(unit.unitId, answers);
  }
  return kept;
}

/** The trace of an attempt a route got from the previous receipt (no worker ran). */
export const KEPT_TRACE = 'Kept from the previous resolve25 receipt. No model was called.';
/** d1_417 s1: the trace of a calculated-field unit no worker takes because the receipt predates those units. */
export const RECEIPT_PREDATES_TRACE = 'The receipt predates the calculated-field units. No worker was opened for this unit.';

/**
 * d1_263: a route kept from the previous receipt keeps every answer it had. The kept attempt carries the first-round gaps only; the paths the choices
 * opened after them (the second round of the run that asked) are on the previous receipt, and dropping them made the next run on the same sources
 * ask the whole module again.
 */
export function withKeptAnswers(built: D1ResolveReceipt, previous: D1ResolveReceipt | null, keptRouteNames: ReadonlySet<string>): D1ResolveReceipt {
  if (!previous || !keptRouteNames.size) return built;
  const routes = built.routes.map(row => {
    const before = keptRouteNames.has(row.route) ? previous.routes.find(item => item.route === row.route) : undefined;
    if (!before) return row;
    const have = new Set(row.answers.map(item => item.path));
    return { ...row, answers: [...row.answers, ...before.answers.filter(item => !have.has(item.path))] };
  });
  return { ...built, routes };
}

/**
 * True when the receipt answers every gap of every unit that has no route (a usecase call, a `ddm` read) by its gap key: a unit it has no answer for must be asked.
 * d1_399 s2b: a calculated-field source (`requestSources:` / `requestValue:`) does not decide this. A receipt saved before those units existed stays kept.
 */
export function callUnitsAnswered(receipt: D1ResolveReceipt, units: ReadonlyArray<Pick<D1ResolveUnit, 'route' | 'gaps'>>): boolean {
  return units.filter(unit => isCallUnit(unit) || isDerivedUnit(unit) || isFieldOriginUnit(unit) || isMdmArgumentUnit(unit) || isProcessOpenerUnit(unit) || isArrivalValueUnit(unit)).every(unit => {
    const row = receipt.routes.find(item => item.route === unit.route);
    return !!row && unit.gaps.every(gap => row.answers.some(answer => answer.gapKey === resolveGapKey(unit.route, gap)));
  });
}

/**
 * d1_414 s2e: the receipt stays only when it also answers the units its own answers open
 * (`fieldOrigin` → `mdmArgument`, and the other call units of that inventory).
 */
export function receiptStillValid(input: {
  kept: D1ResolveReceipt | null;
  sourceKey: string;
  artifacts: Pick<D1InputArtifacts, 'contractTexts' | 'entities'>;
  units: ReadonlyArray<D1ResolveUnit>;
  openedByAnswers: ReadonlyArray<Pick<D1ResolveUnit, 'route' | 'gaps'>>;
}): boolean {
  const { kept, sourceKey, artifacts, units, openedByAnswers } = input;
  return !!kept
    && kept.sourceKey === sourceKey
    && receiptAnswersDerived(kept, artifacts)
    && callUnitsAnswered(kept, [...units, ...openedByAnswers])
    && calculatedFieldRowsPresent(kept, units);
}

/**
 * d1_417 s1: a receipt with no calculated-field row (`requestSources:`/`requestValue:`) predates those units, and a missing row does not open a worker.
 * A receipt with any such row is of the new era: the unit it lacks is a new question, so the receipt does not stay.
 */
export function calculatedFieldRowsPresent(receipt: D1ResolveReceipt, units: ReadonlyArray<Pick<D1ResolveUnit, 'route'>>): boolean {
  if (!receipt.routes.some(isRequestSourcesUnit)) return true;
  return units.filter(isRequestSourcesUnit).every(unit => receipt.routes.some(row => row.route === unit.route));
}

/** An answer the gap takes: one of its candidates, or (d1_425) a free text that passes the check of its description, or `none`. */
function gapAccepts(gap: Pick<D1ResolveGap, 'candidates' | 'free' | 'verbatim'>, choice: string): boolean {
  if (!gap.free) return gap.candidates.includes(choice);
  return choice === D1_GAP_NONE || arrivalValueConforms({ kind: 'text', candidates: [], verbatim: gap.verbatim ?? '' }, choice) !== '';
}

/** Identity of one gap. Synchronous, not a hash. */
function resolveGapKey(route: string, gap: Pick<D1ResolveGap, 'path' | 'kind' | 'reason' | 'candidates'>): string {
  return JSON.stringify([route, gap.path, gap.kind, gap.reason, [...gap.candidates].sort()]);
}

/**
 * Choices the gate already settled, one list per route, as `applyResolutions` takes them.
 * A gap with no accepted candidate is `none`.
 */
export function settledGapAnswers(work: D1ResolveWork, attempts: readonly D1ResolveAttempt[]): Map<string, D1RequestGapAnswer[]> {
  const byRoute = new Map<string, D1RequestGapAnswer[]>();
  for (const unit of work.units) {
    const attempt = attempts.find(item => item.unitId === unit.unitId);
    const list = byRoute.get(unit.route) || [];
    for (const gap of unit.gaps) {
      const choice = attempt?.answers?.[gap.gapId];
      const accepted = typeof choice === 'string' && gapAccepts(gap, choice);
      list.push({ path: gap.path, choice: accepted ? choice : D1_GAP_NONE, kind: gap.kind });
    }
    byRoute.set(unit.route, list);
  }
  return byRoute;
}

/**
 * Gaps `applyResolutions` opens on routes already asked, whose path was not asked yet.
 * A repeated path stays with the choice it has. The caller asks a new path at most once more (d1_91 s2b).
 */
export function unaskedGaps(
  artifacts: Pick<D1InputArtifacts, 'contractTexts' | 'entities'>,
  settled: ReadonlyMap<string, readonly D1RequestGapAnswer[]>,
  askedPaths: ReadonlyMap<string, ReadonlySet<string>>,
): Array<{ route: string; pageId: string; gaps: Array<Omit<D1ResolveGap, 'gapId'>> }> {
  const out: Array<{ route: string; pageId: string; gaps: Array<Omit<D1ResolveGap, 'gapId'>> }> = [];
  for (const [pageId, definition] of readContractV2(artifacts.contractTexts)) {
    for (const route of definition.routes) {
      if (!askedPaths.has(route.route)) continue;
      const derived = applyResolutions(
        { route, definition, entities: artifacts.entities },
        settled.get(route.route) || [],
      );
      const asked = askedPaths.get(route.route) || new Set<string>();
      const gaps = derived.unresolved.filter(gap => !asked.has(gap.path)).map(gap => ({
        path: gap.path,
        kind: gap.kind,
        reason: gap.reason,
        candidates: [...gap.candidates],
      }));
      if (gaps.length) out.push({ route: route.route, pageId, gaps });
    }
  }
  return out;
}

/**
 * True when every gap `applyResolutions` still opens, with this receipt's choices, is already on the receipt.
 * A choice that closed its gap may stay on the receipt. A new path the choices opened is not covered.
 */
/**
 * d1_466: a stored `value` answer does not cover the field, entity or rule question that replaced it.
 * Any other answer on the same path still covers the gap it left open, as it did before.
 */
function answerCoversGap(gap: { path: string; kind: string }, item: { path: string; kind?: string }): boolean {
  if (item.path !== gap.path) return false;
  if (item.kind === undefined || item.kind === gap.kind) return true;
  return item.kind !== 'value';
}

export function receiptAnswersDerived(
  receipt: D1ResolveReceipt,
  artifacts: Pick<D1InputArtifacts, 'contractTexts' | 'entities'>,
): boolean {
  const byRoute = new Map(receipt.routes.map(row => [row.route, row.answers]));
  for (const [, definition] of readContractV2(artifacts.contractTexts)) {
    for (const route of definition.routes) {
      const answers = byRoute.get(route.route) || [];
      const derived = applyResolutions(
        { route, definition, entities: artifacts.entities },
        answers.map(item => ({ path: item.path, choice: item.choice, kind: item.kind })),
      );
      if (derived.unresolved.some(gap => !answers.some(item => answerCoversGap(gap, item)))) return false;
    }
  }
  return true;
}

/** The answers of one route, as `applyResolutions` takes them. No receipt or no route gives none. */
export function resolveAnswers(receipt: D1ResolveReceipt | null, route: string): D1RequestGapAnswer[] {
  const row = receipt?.routes.find(item => item.route === route);
  return row ? row.answers.map(item => ({ path: item.path, choice: item.choice, kind: item.kind })) : [];
}

/** Every route's answers, as `buildD1InputSnapshot` takes them. No receipt gives no answer. */
export function answersByRoute(receipt: D1ResolveReceipt | null): Map<string, D1RequestGapAnswer[]> {
  return new Map((receipt?.routes || []).map(row => [row.route, resolveAnswers(receipt, row.route)]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * d1_430: the net against a silent loss. A route the receipt the step started from had answered, that the final inventory still asks (it is in `selection`), and whose answers are fewer in the final receipt
 * than they were: `{ route, before, after }`. An answered route that no longer exists in the selection (the L4 stopped asking) is not here: that is a question that went away, not an answer that did.
 */
export function answersDropped(
  previous: ReadonlyArray<{ route: string; answers: number }> | undefined,
  receipt: Pick<D1ResolveReceipt, 'routes'>,
  selection: Parameters<typeof selectionAskedUnits>[0],
): Array<{ route: string; before: number; after: number }> {
  if (!previous?.length) return [];
  const asked = new Set(selectionAskedUnits(selection).map(unit => unit.route));
  const now = new Map(receipt.routes.map(row => [row.route, row.answers.length]));
  return previous
    .filter(item => item.answers > 0 && asked.has(item.route) && (now.get(item.route) ?? 0) < item.answers)
    .map(item => ({ route: item.route, before: item.answers, after: now.get(item.route) ?? 0 }))
    .sort((left, right) => left.route.localeCompare(right.route));
}

/** d1_430: what the receipt of the start of a run had, for the net (`work.previous`). */
export function previousOf(receipt: Pick<D1ResolveReceipt, 'routes'> | null): Array<{ route: string; answers: number }> | undefined {
  return receipt ? receipt.routes.filter(row => row.answers.length > 0).map(row => ({ route: row.route, answers: row.answers.length })) : undefined;
}

/**
 * d1_430: the units a run asks: the `listed` ones, and the ones the answers of the receipt open (`openedByAnswers`) when the receipt still answers what the derivation lists. A new `sourceKey` (the L4 changed) does not drop them:
 * `keptRoutes` keeps each by its `gapKey` when the receipt has it equal, and the rest is asked. A receipt that does not cover the listed units reopens the listed ones only.
 */
export function unitsToAsk(input: {
  listed: readonly D1ResolveUnit[];
  openedByAnswers: readonly D1ResolveUnit[];
  kept: D1ResolveReceipt | null;
  artifacts: Pick<D1InputArtifacts, 'contractTexts' | 'entities'>;
}): D1ResolveUnit[] {
  const { listed, openedByAnswers, kept, artifacts } = input;
  const covered = !!kept && receiptAnswersDerived(kept, artifacts) && callUnitsAnswered(kept, listed);
  return covered
    ? [...listed, ...openedByAnswers.filter(unit => isCallUnit(unit) || isDerivedUnit(unit) || isFieldOriginUnit(unit) || isMdmArgumentUnit(unit) || isArrivalValueUnit(unit))]
    : [...listed];
}
