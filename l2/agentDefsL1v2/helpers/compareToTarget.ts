/// <mls fileReference="_102021_/l2/agentDefsL1v2/helpers/compareToTarget.ts" enhancement="_blank"/>

import { interpretationCause, type EndpointRoute, type Interpretation, type RouteAnswer, type UsecaseCheck, type UsecaseDef, type UsecaseRead } from '/_102021_/l2/agentDefsL1v2/helpers/defsTypes.js';

/** One structural difference. `item` names the leaf (rule, read, `unavailable`, output key). */
export interface TargetDiff {
  item: string;
}

/** A difference the comparator records but does not fail the route on. */
export interface CompareReport {
  diffs: TargetDiff[];
  notes: TargetDiff[];
}

interface UseBag {
  def: UsecaseDef;
  identity: string[];
}

/** Structural compare. Names, `as`, key order, item order and prose may differ. */
export function compareToTarget(actual: RouteAnswer, target: RouteAnswer): TargetDiff[] {
  return compareToTargetReport(actual, target).diffs;
}

/** Diffs plus notes: a different `basedOn`, and contract issues the other side does not have. */
export function compareToTargetReport(actual: RouteAnswer, target: RouteAnswer): CompareReport {
  const diffs: TargetDiff[] = [];
  const notes: TargetDiff[] = [];
  diffs.push(...unavailableDiff(actual.endpoint, target.endpoint));
  diffs.push(...outputDiff(actual.endpoint, target.endpoint));
  const usecases = usecaseReport(actual.usecases, target.usecases);
  diffs.push(...usecases.diffs);
  notes.push(...usecases.notes);
  notes.push(...contractIssueNotes(actual.contractIssues, target.contractIssues));
  return { diffs, notes };
}

function unavailableDiff(actual: EndpointRoute, target: EndpointRoute): TargetDiff[] {
  const left = cause(actual.unavailable);
  const right = cause(target.unavailable);
  if (left === right) return [];
  return [{ item: 'unavailable' }];
}

function cause(value: EndpointRoute['unavailable']): string {
  if (!value) return '';
  return `${value.code}|${value.status}|${value.improve}`;
}

function outputDiff(actual: EndpointRoute, target: EndpointRoute): TargetDiff[] {
  const left = leafOutputKeys(Object.keys(actual.output ?? {}));
  const right = leafOutputKeys(Object.keys(target.output ?? {}));
  return bagDiff(left, right, key => `output:${key}`);
}

/** The root of an array (`rows`) next to its leaves (`rows[].id`) says nothing the leaves do not say. */
function leafOutputKeys(keys: string[]): string[] {
  return keys.filter(key => !keys.some(other => other.startsWith(`${key}[]`)));
}

function usecaseReport(actual: UsecaseDef[], target: UsecaseDef[]): CompareReport {
  const left = actual.map(toBag);
  const right = target.map(toBag);
  const diffs: TargetDiff[] = [];
  const notes: TargetDiff[] = [];
  const pairs = pairBags(left, right);
  for (const pair of pairs) {
    if (!pair.left || !pair.right) {
      const bag = pair.left ?? pair.right;
      if (bag) diffs.push({ item: `usecase:${bag.identity.join('+') || bag.def.usecaseId}` });
      continue;
    }
    const checks = collapseVariants(checkKeys(pair.left.def), checkKeys(pair.right.def));
    diffs.push(...bagDiff(checks.left, checks.right, key => `check:${key}`));
    diffs.push(...bagDiff(readKeys(pair.left.def), readKeys(pair.right.def), key => `read:${key}`));
    diffs.push(...bagDiff(writeKeys(pair.left.def), writeKeys(pair.right.def), key => `write:${key}`));
    diffs.push(...bagDiff(eventKeys(pair.left.def), eventKeys(pair.right.def), key => `event:${key}`));
    if (transactionWord(pair.left.def.transaction) !== transactionWord(pair.right.def.transaction)) diffs.push({ item: 'transaction' });
    diffs.push(...bagDiff(unavailableWhenKeys(pair.left.def), unavailableWhenKeys(pair.right.def), key => `unavailableWhen:${key}`));
    const interpreted = interpretationReport(pair.left.def, pair.right.def);
    diffs.push(...interpreted.diffs);
    notes.push(...interpreted.notes);
  }
  return { diffs, notes };
}

/** The value is `single` or `none`; a note after the word is prose (convention 14). */
function transactionWord(value: string | undefined): string {
  return (value ?? '').trim().split(/\s+/u)[0] ?? '';
}

/** One side has a rule as a single check and the other splits that rule into variants: the same coverage, so the variants count as that one check. */
function collapseVariants(left: string[], right: string[]): { left: string[]; right: string[] } {
  const ruleOf = (key: string) => key.split('#')[0];
  const collapse = (own: string[], other: string[]): string[] => {
    const out: string[] = [];
    const done = new Set<string>();
    for (const key of own) {
      const rule = ruleOf(key);
      const split = key.includes('#') && other.includes(rule) && !own.includes(rule);
      if (!split) out.push(key);
      else if (!done.has(rule)) {
        done.add(rule);
        out.push(rule);
      }
    }
    return out;
  };
  return { left: collapse(left, right), right: collapse(right, left) };
}

function toBag(def: UsecaseDef): UseBag {
  return { def, identity: [...readIds(def), ...writeIds(def)].sort() };
}

function pairBags(left: UseBag[], right: UseBag[]): Array<{ left?: UseBag; right?: UseBag }> {
  const usedRight = new Set<number>();
  const pairs: Array<{ left?: UseBag; right?: UseBag }> = [];
  const pending: UseBag[] = [];
  for (const bag of left) {
    const index = right.findIndex((other, at) => !usedRight.has(at) && sameIdentity(bag, other));
    if (index < 0) pending.push(bag);
    else {
      usedRight.add(index);
      pairs.push({ left: bag, right: right[index] });
    }
  }
  const pendingRight = right.filter((_, at) => !usedRight.has(at));
  const usedPendingRight = new Set<number>();
  for (const bag of pending) {
    let best = -1;
    let bestScore = 0;
    pendingRight.forEach((other, at) => {
      if (usedPendingRight.has(at)) return;
      const score = overlap(bag.identity, other.identity);
      if (score > bestScore) {
        best = at;
        bestScore = score;
      }
    });
    if (best < 0) pairs.push({ left: bag });
    else {
      usedPendingRight.add(best);
      pairs.push({ left: bag, right: pendingRight[best] });
    }
  }
  pendingRight.forEach((bag, at) => {
    if (!usedPendingRight.has(at)) pairs.push({ right: bag });
  });
  return pairs;
}

function sameIdentity(left: UseBag, right: UseBag): boolean {
  return left.identity.join('\n') === right.identity.join('\n');
}

function overlap(left: string[], right: string[]): number {
  const have = new Set(right);
  return left.filter(item => have.has(item)).length;
}

function readIds(def: UsecaseDef): string[] {
  return def.reads.map(read => `${read.entity}.${read.capability}`);
}

function writeIds(def: UsecaseDef): string[] {
  return def.writes.map(write => `${write.entity}.${write.operation}`);
}

function checkKeys(def: UsecaseDef): string[] {
  return def.checks.map(check => check.variant ? `${check.ruleId ?? ''}#${check.variant}` : (check.ruleId ?? ''));
}

function readKeys(def: UsecaseDef): string[] {
  return def.reads.map(read => `${read.entity}.${read.capability}|${read.store}|${aggregateKey(read)}|${fieldKey(read)}`);
}

function aggregateKey(read: UsecaseRead): string {
  const aggregate = (read as UsecaseRead & { aggregate?: Record<string, unknown> }).aggregate;
  if (!aggregate) return '';
  return Object.keys(aggregate).sort().map(key => `${key}=${String(aggregate[key])}`).join(',');
}

function fieldKey(read: UsecaseRead): string {
  const field = (read as UsecaseRead & { field?: unknown }).field;
  return typeof field === 'string' ? field : '';
}

function writeKeys(def: UsecaseDef): string[] {
  return def.writes.map(write => `${write.entity}.${write.operation}`);
}

function eventKeys(def: UsecaseDef): string[] {
  return def.events.map(event => event.eventId);
}

function unavailableWhenKeys(def: UsecaseDef): string[] {
  return def.checks.filter(check => check.unavailableWhen).map(check => `${label(check)}|${check.unavailableWhen}`);
}

interface InterpItem { key: string; cause: string; basedOn: string }

function interpretationReport(left: UsecaseDef, right: UsecaseDef): CompareReport {
  const diffs: TargetDiff[] = [];
  const notes: TargetDiff[] = [];
  const rightItems = interpItems(right);
  const used = new Set<number>();
  for (const item of interpItems(left)) {
    const at = rightItems.findIndex((other, index) => !used.has(index) && other.key === item.key);
    if (at < 0) {
      diffs.push({ item: `interpretation:${item.key}` });
      continue;
    }
    used.add(at);
    const other = rightItems[at];
    if (item.cause !== other.cause) diffs.push({ item: `interpretation:${item.key}` });
    if (item.basedOn !== other.basedOn) notes.push({ item: `basedOn:${item.key}` });
  }
  rightItems.forEach((item, index) => {
    if (!used.has(index)) diffs.push({ item: `interpretation:${item.key}` });
  });
  return { diffs, notes };
}

function interpItems(def: UsecaseDef): InterpItem[] {
  const checks = def.checks.filter(check => check.interpretation).map(check => interpItem(`check:${checkKey(check)}`, check.ruleId, check.interpretation));
  const computes = (def.computes ?? []).filter(compute => compute.interpretation).map(compute => interpItem(`compute:${compute.ruleId || compute.field || ''}`, compute.ruleId, compute.interpretation));
  return [...checks, ...computes];
}

function interpItem(key: string, ruleId: string | undefined, item: Interpretation | undefined): InterpItem {
  const basedOn = [...(item?.basedOn ?? [])];
  return { key, cause: interpretationCause(ruleId, basedOn), basedOn: basedOn.slice().sort().join(',') };
}

function checkKey(check: UsecaseCheck): string {
  if (check.ruleId) return label(check);
  return check.kind ?? '';
}

function contractIssueNotes(actual: RouteAnswer['contractIssues'], target: RouteAnswer['contractIssues']): TargetDiff[] {
  const key = (issue: RouteAnswer['contractIssues'][number]) => `${issue.kind ?? ''}|${issue.what ?? ''}|${issue.effect ?? ''}`;
  return bagDiff(
    (actual ?? []).map(key),
    (target ?? []).map(key),
    name => `contractIssue:${name}`,
  );
}

function label(check: UsecaseCheck): string {
  return check.variant ? `${check.ruleId ?? ''}#${check.variant}` : (check.ruleId ?? '');
}

function bagDiff(left: string[], right: string[], name: (key: string) => string): TargetDiff[] {
  const rest = [...right];
  const diffs: TargetDiff[] = [];
  for (const key of left) {
    const at = rest.indexOf(key);
    if (at < 0) diffs.push({ item: name(key) });
    else rest.splice(at, 1);
  }
  for (const key of rest) diffs.push({ item: name(key) });
  return diffs;
}
