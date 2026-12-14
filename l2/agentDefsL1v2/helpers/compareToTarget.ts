/// <mls fileReference="_102021_/l2/agentDefsL1v2/helpers/compareToTarget.ts" enhancement="_blank"/>

import type { EndpointRoute, RouteAnswer, UsecaseCheck, UsecaseDef, UsecaseRead } from '/_102021_/l2/agentDefsL1v2/helpers/defsTypes.js';

/** One structural difference. `item` names the leaf (rule, read, `unavailable`, output key). */
export interface TargetDiff {
  item: string;
}

interface UseBag {
  def: UsecaseDef;
  identity: string[];
}

/** Structural compare. Names, `as`, key order, item order and prose may differ. */
export function compareToTarget(actual: RouteAnswer, target: RouteAnswer): TargetDiff[] {
  const diffs: TargetDiff[] = [];
  diffs.push(...unavailableDiff(actual.endpoint, target.endpoint));
  diffs.push(...outputDiff(actual.endpoint, target.endpoint));
  diffs.push(...usecaseDiffs(actual.usecases, target.usecases));
  return diffs;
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
  const left = new Set(Object.keys(actual.output ?? {}));
  const right = new Set(Object.keys(target.output ?? {}));
  return bagDiff([...left], [...right], key => `output:${key}`);
}

function usecaseDiffs(actual: UsecaseDef[], target: UsecaseDef[]): TargetDiff[] {
  const left = actual.map(toBag);
  const right = target.map(toBag);
  const diffs: TargetDiff[] = [];
  const pairs = pairBags(left, right);
  for (const pair of pairs) {
    if (!pair.left || !pair.right) {
      const bag = pair.left ?? pair.right;
      if (bag) diffs.push({ item: `usecase:${bag.identity.join('+') || bag.def.usecaseId}` });
      continue;
    }
    diffs.push(...bagDiff(checkKeys(pair.left.def), checkKeys(pair.right.def), key => `check:${key}`));
    diffs.push(...bagDiff(readKeys(pair.left.def), readKeys(pair.right.def), key => `read:${key}`));
    diffs.push(...bagDiff(writeKeys(pair.left.def), writeKeys(pair.right.def), key => `write:${key}`));
    diffs.push(...bagDiff(eventKeys(pair.left.def), eventKeys(pair.right.def), key => `event:${key}`));
    if ((pair.left.def.transaction ?? '') !== (pair.right.def.transaction ?? '')) diffs.push({ item: 'transaction' });
    diffs.push(...bagDiff(unavailableWhenKeys(pair.left.def), unavailableWhenKeys(pair.right.def), key => `unavailableWhen:${key}`));
    diffs.push(...bagDiff(interpretationKeys(pair.left.def), interpretationKeys(pair.right.def), key => `interpretation:${key}`));
  }
  return diffs;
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

function interpretationKeys(def: UsecaseDef): string[] {
  const fromChecks = def.checks.map(check => check.interpretation).filter(item => item);
  const fromComputes = (def.computes ?? []).map(compute => compute.interpretation).filter(item => item);
  return [...fromChecks, ...fromComputes].map(item => {
    const basedOn = [...(item?.basedOn ?? [])].sort().join(',');
    return `${item?.improve ?? ''}|${basedOn}`;
  });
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
