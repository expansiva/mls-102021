/// <mls fileReference="_102021_/l2/agentDefsL1/steps/fase3/settle.ts" enhancement="_blank"/>

import type { L1Gap, L1Need } from '/_102021_/l2/helpers/l1Defs/l1DefsTypes.js';
import { packageHash } from '/_102021_/l2/agentDefsL1/steps/design/runRoute.js';

/**
 * d1_476: what the answer of a route says, apart from how it says it. The content of a need is its parameters (where they come from), the fields it wants,
 * the write, the rules and the paging; never the purpose, the name of a parameter, the readings or the `needId`, which the model varies on its own.
 */
export function needContent(need: Pick<L1Need, 'params' | 'wants' | 'writes' | 'rules' | 'paging' | 'computed'>): string {
  return packageHash(JSON.stringify({
    params: need.params.map(param => fromContent(param.from)).sort(),
    wants: [...need.wants].sort(),
    writes: need.writes,
    rules: [...need.rules].sort(),
    paging: need.paging ? { page: need.paging.page, pageSize: need.paging.pageSize, leaves: [...need.paging.leaves].sort() } : null,
    // d1_476 s7: what a calculated value is worked out from is content; the words of `how` are not. Without any, the content is the one it always was.
    ...(need.computed?.length ? { computed: need.computed.map(item => ({ leaf: item.leaf, rules: [...item.rules].sort(), from: [...item.from].sort() })).sort((a, b) => a.leaf.localeCompare(b.leaf)) } : {}),
  }));
}

/** Where a parameter comes from: the input and the session as they are; the result of another need by its path only (the `needId` of that need is not content). */
function fromContent(from: string): string {
  const dot = from.indexOf('.');
  const head = dot > 0 ? from.slice(0, dot) : from;
  return head === 'input' || head === 'session' || dot < 0 ? from : `need${from.slice(dot)}`;
}

/** A gap by what it cites and its family, never by its text. */
export function gapKey(gap: Pick<L1Gap, 'basedOn' | 'cause'>): string {
  const family = gap.cause.startsWith('l2Contract.') ? 'l2Contract' : 'l4Gap';
  return `${family}:${[...gap.basedOn].map(name => name.replaceAll('[]', '')).sort().join(',')}`;
}

export interface NeedMatch {
  /** The needs of the new answer, with the `needId` of the old answer where the content is the same. */
  needs: L1Need[];
  /** Every need of the old answer has a need of the new one with the same content, and the other way round. */
  sameContent: boolean;
  /** The ids of the needs of the new answer that have no old need with the same content. */
  changed: string[];
}

/** Matches the needs of the new answer to those of the old one by content (the same `needId` first), and gives the old `needId` to the ones that match. */
export function matchNeeds(oldNeeds: readonly L1Need[], newNeeds: readonly L1Need[]): NeedMatch {
  const free = oldNeeds.map(need => ({ need, content: needContent(need), taken: false }));
  const idMap = new Map<string, string>();
  const changed: string[] = [];
  const pick = (need: L1Need, content: string): (typeof free)[number] | undefined =>
    free.find(item => !item.taken && item.content === content && item.need.needId === need.needId) ?? free.find(item => !item.taken && item.content === content);
  const matched = newNeeds.map(need => {
    const found = pick(need, needContent(need));
    if (found) {
      found.taken = true;
      idMap.set(need.needId, found.need.needId);
    } else changed.push(need.needId);
    return need;
  });
  const taken = new Set(idMap.values());
  // A need that matched nothing keeps its id unless an old need that matched another content already holds it.
  const needs = matched.map(need => {
    const id = idMap.get(need.needId) ?? (taken.has(need.needId) ? `${need.needId}2` : need.needId);
    const remapped = need.params.map(param => {
      const dot = param.from.indexOf('.');
      const head = dot > 0 ? param.from.slice(0, dot) : '';
      const target = head ? idMap.get(head) : undefined;
      return target && head !== 'input' && head !== 'session' ? { ...param, from: `${target}${param.from.slice(dot)}` } : param;
    });
    return { ...need, needId: id, params: remapped };
  });
  return { needs, sameContent: !changed.length && newNeeds.length === oldNeeds.length, changed };
}

export interface SettleInput {
  oldNeeds: readonly L1Need[];
  oldGaps: readonly L1Gap[];
  newNeeds: readonly L1Need[];
  newGaps: readonly L1Gap[];
  /** The names of the direct slice that changed between before and now (`sliceChanges`). */
  directChanges: readonly string[];
}

export interface SettleResult {
  /** `prior`: the old answer stays, whole. `new`: the new answer enters (with the old `needId` where the content is the same). */
  keep: 'prior' | 'new';
  needs: L1Need[];
  gaps: L1Gap[];
  contentSame: boolean;
  gapsSame: boolean;
  hadGap: boolean;
  directChanges: string[];
  /** The content changed and nothing the route uses directly did: it may be the model's variation; the report separates these (and `keep=<route>` gives the old answer back). */
  withoutDirectCause: boolean;
  changedNeeds: string[];
}

/**
 * The old answer stays, whole, when the content is the same, neither answer has a gap and the direct slice did not change. Otherwise the new answer enters.
 * A route with a gap always receives the new answer: a gap is the L4 saying what is missing, and it may have been answered since.
 */
export function settleAnswer(input: SettleInput): SettleResult {
  const match = matchNeeds(input.oldNeeds, input.newNeeds);
  const oldGaps = input.oldGaps.map(gapKey).sort();
  const newGaps = input.newGaps.map(gapKey).sort();
  const gapsSame = JSON.stringify(oldGaps) === JSON.stringify(newGaps);
  const hadGap = input.oldGaps.length > 0 || input.newGaps.length > 0;
  const contentSame = match.sameContent && gapsSame;
  const keep = contentSame && !hadGap && input.directChanges.length === 0;
  return {
    keep: keep ? 'prior' : 'new',
    needs: keep ? [...input.oldNeeds] : match.needs,
    gaps: keep ? [...input.oldGaps] : [...input.newGaps],
    contentSame,
    gapsSame,
    hadGap,
    directChanges: [...input.directChanges],
    withoutDirectCause: !contentSame && input.directChanges.length === 0,
    changedNeeds: match.changed,
  };
}

/** What moved in the calculated values of a need: a leaf that came or went, or the rules or the data it is worked out from. Empty when nothing moved. */
function computedMoved(old: L1Need, need: L1Need): string {
  const rows = (item: L1Need): Map<string, string> => new Map((item.computed ?? []).map(row => [row.leaf, `${[...row.rules].sort().join('+')}<-${[...row.from].sort().join('+')}`]));
  const before = rows(old);
  const after = rows(need);
  const moved = [...after.keys()].filter(leaf => before.get(leaf) !== after.get(leaf)).map(leaf => `${before.has(leaf) ? '~' : '+'}${leaf}`);
  return [...moved, ...[...before.keys()].filter(leaf => !after.has(leaf)).map(leaf => `-${leaf}`)].join(' ');
}

/** What changed in the answer of a route, in words for the report: the needs that are new, gone or changed, and what moved in each. */
export function describeChange(oldNeeds: readonly L1Need[], newNeeds: readonly L1Need[]): string[] {
  const lines: string[] = [];
  const list = (before: readonly string[], after: readonly string[]): string => {
    const added = after.filter(item => !before.includes(item));
    const removed = before.filter(item => !after.includes(item));
    return [...(added.length ? [`+${added.join(',')}`] : []), ...(removed.length ? [`-${removed.join(',')}`] : [])].join(' ');
  };
  for (const needId of matchNeeds(oldNeeds, newNeeds).changed) {
    const need = newNeeds.find(item => item.needId === needId);
    if (!need) continue;
    const old = oldNeeds.find(item => item.needId === needId);
    if (!old) {
      lines.push(`need ${needId} is new (wants ${need.wants.join(', ') || 'nothing'})`);
      continue;
    }
    const params = list(old.params.map(param => param.from), need.params.map(param => param.from));
    const parts = [
      list(old.wants, need.wants) && `wants ${list(old.wants, need.wants)}`,
      list(old.rules, need.rules) && `rules ${list(old.rules, need.rules)}`,
      computedMoved(old, need) && `computed ${computedMoved(old, need)}`,
      old.writes !== need.writes ? `writes ${old.writes} -> ${need.writes}` : '',
      params && `params ${params}`,
      JSON.stringify(old.paging ?? null) !== JSON.stringify(need.paging ?? null) ? 'paging changed' : '',
    ].filter(Boolean);
    lines.push(`need ${needId}: ${parts.join('; ') || 'changed'}`);
  }
  for (const needId of matchNeeds(newNeeds, oldNeeds).changed) if (!newNeeds.some(item => item.needId === needId)) lines.push(`need ${needId} is gone`);
  return lines;
}
