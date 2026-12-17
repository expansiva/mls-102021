/// <mls fileReference="_102021_/l2/agentReplayDecision/compare486.ts" enhancement="_blank"/>

// l1_d1_486 s3: recall of the decision filter and the partition score of the reasoning choice.
// Writes nothing. The ficha need is reported and left out of the score.
// `create new` and `none` are a group of one need. A neighbor round uses partitionComponents.

import { partitionComponents } from '/_102021_/l2/agentReplayDecision/compare485.js';
import { answersOfRaw } from '/_102021_/l2/agentReplayDecision/compareReplay.js';
import type { CatalogItem } from '/_102021_/l2/agentReplayDecision/build485.js';
import type { Replay486File, Replay486Key, Replay486Round } from '/_102021_/l2/agentReplayDecision/build486.js';

const NONE = 'none';
const ALONE = new Set(['create new', 'none']);
const ACTOR_WORD = /\b(actor|assigned|authenticated|driver)\b/i;
const IDENTIFIER = /^[a-z][A-Za-z0-9]+$/;
const PAGE_WORD = /[a-z0-9]{4,}/g;

export interface RecallNeed486 {
  id: string;
  needKey: string;
  rank: number | null;
  top3: string[];
}

export interface Recall486 {
  round: Replay486Round;
  scored: number;
  at1: number;
  at2: number;
  at3: number;
  needs: RecallNeed486[];
}

export interface NamedDecision {
  key: string;
  kind: string;
  usecase: string;
  reason: string;
}

export interface PartitionError486 {
  needKey: string;
  obtained: string[];
  accepted: string[][];
}

export interface PartitionScore486 {
  right: number;
  scored: number;
  errors: PartitionError486[];
}

export interface Finding486 {
  key: string;
  kind: string;
  usecase: string;
  reason: string;
  actorFilterCandidate: boolean;
  pageLike: boolean;
  notIdentifier: boolean;
}

export interface Findings486 {
  rows: Finding486[];
  newNames: string[];
}

export interface SendCost486 { send: string; usd: number | null }

export interface Report486Input {
  replay: Replay486File;
  costs: readonly SendCost486[];
  decision: readonly { run: number; round: Replay486Round; raw: unknown }[];
  reasoning: readonly { run: number; round: Replay486Round; raw: unknown }[];
  v2a: readonly { key: string; kind: string; usecase: string; reason?: string }[];
  /** R2 and R2b name a neighbor need. R3 names a use case, `create new` or `none`. */
  prior: {
    R2?: Readonly<Record<string, string>>;
    R2b?: Readonly<Record<string, string>>;
    R3?: Readonly<Record<string, string>>;
  };
}

function fichaKeys(replay: Replay486File): Set<string> {
  const keys = new Set<string>(replay.groups.ficha?.members ?? []);
  for (const item of replay.key) if (item.group === 'ficha') keys.add(item.needKey);
  return keys;
}

function noteItems(replay: Replay486File, round: Replay486Round): Replay486Key[] {
  const ficha = fichaKeys(replay);
  const seen = new Set<string>();
  const items: Replay486Key[] = [];
  for (const item of replay.key) {
    if (item.round !== round || ficha.has(item.needKey) || seen.has(item.needKey)) continue;
    seen.add(item.needKey);
    items.push(item);
  }
  return items;
}

function noteKeys(replay: Replay486File): string[] {
  const ficha = fichaKeys(replay);
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const [name, group] of Object.entries(replay.groups)) {
    if (name === 'ficha') continue;
    for (const key of group.members) {
      if (ficha.has(key) || seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

function asGroups(groups: ReadonlyMap<string, readonly string[]> | Readonly<Record<string, readonly string[]>>): Map<string, string[]> {
  if (groups instanceof Map) return new Map([...groups].map(([name, keys]) => [name, [...keys]]));
  return new Map(Object.entries(groups).map(([name, keys]) => [name, [...keys]]));
}

function sameSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((key, index) => key === b[index]);
}

function goldOf(replay: Replay486File, needKey: string): { blocks: string[][] } | null {
  for (const [name, group] of Object.entries(replay.groups)) {
    if (name === 'ficha' || !group.members.includes(needKey)) continue;
    const blocks = group.partitions.flat().filter(block => block.includes(needKey)).map(block => [...block]);
    return { blocks };
  }
  return null;
}

function rankedNames(options: readonly string[], probabilities: readonly number[]): string[] {
  return options
    .map((name, index) => ({ name, probability: probabilities[index] ?? 0, index }))
    .filter(item => item.name !== NONE)
    .sort((left, right) => right.probability - left.probability || left.index - right.index)
    .map(item => item.name);
}

/** Rank of an accepted name by probability, skipping `none`. Ties keep option order. */
export function recall486(replay: Replay486File, raw: unknown, round: Replay486Round): Recall486 {
  const pack = replay.packs.find(item => item.round === round);
  const questions = new Map((pack?.questions ?? []).map(question => [question.id, question]));
  const answers = new Map(answersOfRaw(raw).map(answer => [answer.id, answer]));
  const pool = noteItems(replay, round).filter(item => round !== 'R1' || item.accepted.length > 0);
  const needs: RecallNeed486[] = pool.map(item => {
    const question = questions.get(item.id);
    const options = question?.options ?? [];
    const answer = answers.get(item.id);
    const order = rankedNames(options, answer?.probabilities ?? []);
    const rankIndex = order.findIndex(name => item.accepted.includes(name));
    return { id: item.id, needKey: item.needKey, rank: rankIndex < 0 ? null : rankIndex + 1, top3: order.slice(0, 3) };
  });
  const count = (limit: number) => needs.filter(need => need.rank !== null && need.rank <= limit).length;
  return { round, scored: needs.length, at1: count(1), at2: count(2), at3: count(3), needs };
}

/** One group per chosen name. `reuse`, `extend` and `new` with the same name share the group. */
export function groupsByName(decisions: readonly Pick<NamedDecision, 'key' | 'usecase'>[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const decision of decisions) {
    const list = groups.get(decision.usecase) ?? [];
    if (!list.includes(decision.key)) list.push(decision.key);
    groups.set(decision.usecase, list);
  }
  return groups;
}

function scoreGroups(replay: Replay486File, groups: Map<string, string[]>): PartitionScore486 {
  const ficha = fichaKeys(replay);
  const cleaned = new Map<string, string[]>();
  for (const [name, keys] of groups) {
    const list = keys.filter(key => !ficha.has(key));
    if (list.length) cleaned.set(name, list);
  }
  const errors: PartitionError486[] = [];
  let right = 0;
  const keys = noteKeys(replay);
  for (const needKey of keys) {
    let obtained = [needKey];
    for (const list of cleaned.values()) {
      if (list.includes(needKey)) { obtained = list; break; }
    }
    const gold = goldOf(replay, needKey);
    const accepted = gold?.blocks ?? [];
    if (accepted.some(block => sameSet(block, obtained))) right += 1;
    else errors.push({ needKey, obtained: [...obtained].sort(), accepted: accepted.map(block => [...block].sort()) });
  }
  return { right, scored: keys.length, errors };
}

/** A scored need is right when its obtained group equals one accepted block that contains it. */
export function partitionScore486(
  replay: Replay486File,
  groups: ReadonlyMap<string, readonly string[]> | Readonly<Record<string, readonly string[]>>,
): PartitionScore486 {
  return scoreGroups(replay, asGroups(groups));
}

function isNeighborChoice(replay: Replay486File, choices: ReadonlyMap<string, string>): boolean {
  const scored = new Set([...noteKeys(replay), ...fichaKeys(replay)]);
  const marks = new Set(['none: alone', 'no other option']);
  if (choices.size === 0) return false;
  for (const choice of choices.values()) {
    if (marks.has(choice) || scored.has(choice)) continue;
    return false;
  }
  return true;
}

function groupsFromNames(choices: ReadonlyMap<string, string>, ficha: ReadonlySet<string>): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const [needKey, choice] of choices) {
    if (ficha.has(needKey)) continue;
    const name = ALONE.has(choice) ? `${choice}#${needKey}` : choice;
    const list = groups.get(name) ?? [];
    list.push(needKey);
    groups.set(name, list);
  }
  return groups;
}

/** Name choices share a group. `create new` and `none` stay alone. A neighbor round uses pair components. */
export function partitionFromChoices486(replay: Replay486File, choices: ReadonlyMap<string, string> | Readonly<Record<string, string>>): PartitionScore486 {
  const map = choices instanceof Map ? choices : new Map(Object.entries(choices));
  const ficha = fichaKeys(replay);
  if (!isNeighborChoice(replay, map)) return scoreGroups(replay, groupsFromNames(map, ficha));
  const scored = noteKeys(replay).filter(key => !ficha.has(key));
  const components = partitionComponents(scored, map);
  const groups = new Map(components.map((component, index) => [`component:${index}`, component]));
  return scoreGroups(replay, groups);
}

function catalogsOf(replay: Replay486File): CatalogItem[] {
  const seen = new Set<string>();
  const items: CatalogItem[] = [];
  for (const pack of replay.packs) {
    for (const item of pack.state.catalog) {
      if (seen.has(item.name)) continue;
      seen.add(item.name);
      items.push(item);
    }
  }
  return items;
}

function pageWords(replay: Replay486File): string[] {
  const words = new Set<string>();
  for (const item of replay.key) {
    const page = item.needKey.split('.')[0] ?? '';
    for (const match of page.toLowerCase().match(PAGE_WORD) ?? []) words.add(match);
  }
  return [...words];
}

function isDecision(value: unknown): value is { key: string; kind: string; usecase: string; reason?: string } {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.key === 'string' && typeof row.kind === 'string' && typeof row.usecase === 'string';
}

/** Decisions of one reasoning reply: `payload[0].result.arguments.decisions`. */
export function decisionsOfReasoning(raw: unknown): NamedDecision[] {
  const root = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const payload = Array.isArray(root.payload) ? root.payload : [];
  const first = payload[0] && typeof payload[0] === 'object' ? payload[0] as { result?: { arguments?: { decisions?: unknown } } } : null;
  const nested = first?.result?.arguments?.decisions;
  const list = Array.isArray(nested) ? nested : Array.isArray(root.decisions) ? root.decisions : [];
  return list.filter(isDecision).map(row => ({ key: row.key, kind: row.kind, usecase: row.usecase, reason: typeof row.reason === 'string' ? row.reason : '' }));
}

/** Marks are hints. `pageLike` is a page word of a need key inside the use case name. */
export function reasoningFindings486(decisions: readonly NamedDecision[], replay: Replay486File): Findings486 {
  const scopes = catalogsOf(replay).filter(item => item.kind === 'scope').map(item => item.name);
  const pages = pageWords(replay);
  const rows: Finding486[] = decisions.map(decision => {
    const reason = decision.reason;
    const citesScope = scopes.some(name => reason.toLowerCase().includes(name.toLowerCase()));
    const isScope = scopes.some(name => name === decision.usecase);
    return {
      key: decision.key,
      kind: decision.kind,
      usecase: decision.usecase,
      reason,
      actorFilterCandidate: !isScope && ACTOR_WORD.test(reason) && !citesScope,
      pageLike: pages.some(word => decision.usecase.toLowerCase().includes(word)),
      notIdentifier: !IDENTIFIER.test(decision.usecase),
    };
  });
  const newNames = [...new Set(decisions.filter(decision => decision.kind === 'new').map(decision => decision.usecase))];
  return { rows, newNames };
}

function chosenName(replay: Replay486File, round: Replay486Round, raw: unknown): Map<string, string> {
  const pack = replay.packs.find(item => item.round === round);
  const questions = new Map((pack?.questions ?? []).map(question => [question.id, question]));
  const choices = new Map<string, string>();
  const answers = new Map(answersOfRaw(raw).map(answer => [answer.id, answer]));
  for (const item of replay.key) {
    if (item.round !== round) continue;
    const options = questions.get(item.id)?.options ?? [];
    const answer = answers.get(item.id);
    const index = answer?.index;
    if (typeof index === 'number' && index >= 0 && index < options.length) choices.set(item.needKey, options[index]);
  }
  return choices;
}

function lineOf(label: string, score: PartitionScore486 | null): string {
  return score ? `- ${label}: ${score.right} de ${score.scored}` : `- ${label}: sem resposta`;
}

function recordOf(value: Readonly<Record<string, string>> | undefined): Map<string, string> {
  return new Map(Object.entries(value ?? {}));
}

function top3Of(replay: Replay486File, round: Replay486Round, raw: unknown, needKey: string): string[] {
  const recall = recall486(replay, raw, round);
  return recall.needs.find(need => need.needKey === needKey)?.top3
    ?? rankedNames(
      replay.packs.find(pack => pack.round === round)?.questions.find(question => replay.key.some(item => item.id === question.id && item.needKey === needKey && item.round === round))?.options ?? [],
      answersOfRaw(raw).find(answer => replay.key.some(item => item.round === round && item.needKey === needKey && item.id === answer.id))?.probabilities ?? [],
    ).slice(0, 3);
}

/** Markdown report. The prose is Portuguese. One reasoning pass is the measured limit. */
export function buildReport486(input: Report486Input): string {
  const { replay } = input;
  const runs = [...new Set([...input.decision, ...input.reasoning].map(item => item.run))].sort((left, right) => left - right);
  const recallLines: string[] = [];
  for (const round of ['R3', 'R1'] as const) {
    for (const run of runs) {
      const send = input.decision.find(item => item.run === run && item.round === round);
      if (!send) continue;
      const recall = recall486(replay, send.raw, round);
      const title = round === 'R1' ? 'escopo nas listas com aceite' : 'recall';
      recallLines.push(`### ${round} vez ${run}`, `${title}: @1 ${recall.at1} de ${recall.scored}; @2 ${recall.at2} de ${recall.scored}; @3 ${recall.at3} de ${recall.scored}`);
      for (const need of recall.needs) recallLines.push(`- ${need.needKey}: rank ${need.rank ?? '—'}; primeiros ${need.top3.join(', ') || '—'}`);
    }
  }
  const pass = runs[0];
  const reasoningOf = (round: Replay486Round): NamedDecision[] => input.reasoning
    .filter(item => item.run === pass && item.round === round)
    .flatMap(item => decisionsOfReasoning(item.raw));
  const findings = reasoningFindings486([...reasoningOf('R3'), ...reasoningOf('R1')], replay);
  const reasonOf = new Map(findings.rows.map(row => [row.key, row.reason]));
  const partitionLines: string[] = [];
  for (const round of ['R3', 'R1'] as const) {
    const decisions = reasoningOf(round);
    const score = decisions.length ? partitionScore486(replay, groupsByName(decisions)) : null;
    partitionLines.push(`### ${round}`, lineOf('nota', score).slice(2));
    for (const error of score?.errors ?? []) {
      const accepted = error.accepted.map(block => block.join(', ')).join(' | ') || '—';
      partitionLines.push(`- ${error.needKey}: grupo obtido ${error.obtained.join(', ')}; aceito ${accepted}; motivo: ${reasonOf.get(error.needKey) || 'sem motivo'}`);
    }
  }
  const ficha = [...fichaKeys(replay)];
  const fichaLines: string[] = [];
  for (const round of ['R3', 'R1'] as const) {
    const decision = input.decision.find(item => item.run === pass && item.round === round);
    const rows = reasoningOf(round);
    fichaLines.push(`### ${round}`);
    if (!ficha.length) { fichaLines.push('- sem ficha'); continue; }
    for (const needKey of ficha) {
      const candidates = decision ? top3Of(replay, round, decision.raw, needKey) : [];
      const row = rows.find(item => item.key === needKey);
      fichaLines.push(`- ${needKey}: candidatos ${candidates.join(', ') || '—'}; decisão ${row ? `${row.kind} ${row.usecase} — ${row.reason || 'sem motivo'}` : 'sem decisão'}`);
    }
  }
  const decisionScore = (round: Replay486Round): PartitionScore486 | null => {
    const send = input.decision.find(item => item.run === pass && item.round === round);
    if (!send) return null;
    return partitionFromChoices486(replay, chosenName(replay, round, send.raw));
  };
  const priorScore = (record: Readonly<Record<string, string>> | undefined): PartitionScore486 | null => {
    if (!record || !Object.keys(record).length) return null;
    return partitionFromChoices486(replay, recordOf(record));
  };
  const v2aScore = input.v2a.length ? partitionFromChoices486(replay, new Map(input.v2a.map(row => [row.key, row.usecase]))) : null;
  const reasoningScore = (round: Replay486Round): PartitionScore486 | null => {
    const decisions = reasoningOf(round);
    return decisions.length ? partitionScore486(replay, groupsByName(decisions)) : null;
  };
  const total = input.costs.reduce((sum, item) => sum + (item.usd ?? 0), 0);
  const marks = findings.rows.filter(row => row.actorFilterCandidate || row.pageLike || row.notIdentifier);
  return [
    '# Ensaio 486',
    '',
    '## Custo',
    ...input.costs.map(item => `- ${item.send}: ${item.usd === null ? '—' : item.usd}`),
    `- Total: ${total}`,
    '',
    '## (a) Recall',
    ...recallLines,
    '',
    '## (b) Partição',
    ...partitionLines,
    '',
    '## Nomes novos',
    ...(findings.newNames.length ? findings.newNames.map(name => `- ${name}`) : ['- nenhum']),
    '',
    '## Marcas',
    ...(marks.length ? marks.map(row => `- ${row.key}: ${[row.actorFilterCandidate ? 'actorFilterCandidate' : '', row.pageLike ? 'pageLike' : '', row.notIdentifier ? 'notIdentifier' : ''].filter(Boolean).join(', ')} (${row.usecase})`) : ['- nenhuma']),
    '',
    '## Ficha',
    ...fichaLines,
    '',
    '## Comparação',
    lineOf('v2a', v2aScore),
    lineOf('decision d1_485 R2', priorScore(input.prior.R2)),
    lineOf('decision d1_485 R2b', priorScore(input.prior.R2b)),
    lineOf('decision d1_485 R3', priorScore(input.prior.R3)),
    lineOf('decision desta rodada R3', decisionScore('R3')),
    lineOf('decision desta rodada R1', decisionScore('R1')),
    lineOf('reasoning desta rodada R3', reasoningScore('R3')),
    lineOf('reasoning desta rodada R1', reasoningScore('R1')),
    '',
    '## Limites',
    '- O (b) tem 1 vez.',
    '- `create new` conta como grupo sozinho.',
    '- O R3 Motorista custou muito, sem causa medida.',
    '',
  ].join('\n');
}
