/// <mls fileReference="_102021_/l2/agentReplayDecision/compareReplay.ts" enhancement="_blank"/>

// l1_d1_420 s3: the comparator of the replay. For each family it compares the answers of the alias `decision` with the choice the reasoning model recorded, and says which of the three
// conditions of the rule (decision 127, corrected) fail. It writes nothing and calls nothing; the answers come from the raw replies of the sends (s2).
//
// The rule: a family changes to `decision` only if (1) zero flips of "none" to a value; (2) agreement >= 95% in total; (3) >= 95% right on the class of the cases the reasoning
// answered with a value (a weak answer, a refusal or an error counts as wrong there). A family with fewer than 5 cases with a value has no sample and no verdict.

import { decisionAnswers } from '/_102021_/l2/agentProvaDecision/decisionProof.js';
import type { ReplayFile, ReplayKey } from '/_102021_/l2/agentReplayDecision/replayPack.js';

export const NONE = 'none';
export const MIN_VALUE_SAMPLE = 5;
export const MIN_RATE = 0.95;

/** One answer of the alias, as `{ id, index, confidence, probabilities }` (or refused / error). */
export interface DecisionAnswer {
  id: string;
  index: number | null;
  confidence?: number;
  probabilities?: number[];
  refused?: boolean;
  error?: string;
}

export interface CompareOptions {
  /** A chosen option whose probability (`probabilities[index]`, else `confidence`) is below this is weak. The threshold comes out of this measure: 0 means no answer is weak. */
  weakBelow: number;
}

export type Outcome = 'right' | 'weak-right' | 'wrong' | 'flip-none-to-value' | 'flip-value-to-none' | 'refused' | 'error' | 'missing';

export interface ClassStats { choice: string; total: number; right: number; weak: number; refusedOrError: number; accuracy: number }
export interface FamilyReport {
  family: string;
  total: number;
  valueCases: number;
  noneCases: number;
  /** Same option as the recorded one, weak or not (condition 2). */
  agreement: number;
  /** Same option, not weak, not refused, no error (what condition 3 counts as right). */
  effective: number;
  flipsNoneToValue: number;
  flipsValueToNone: number;
  weak: number;
  refused: number;
  errors: number;
  missing: number;
  valueRight: number;
  valueAccuracy: number | null;
  /** Mean probability of the chosen option, for the agreements and for the disagreements. */
  confidenceAgree: number | null;
  confidenceDisagree: number | null;
  classes: ClassStats[];
  /** Strict reading of condition 3: the values that are by themselves under 95% (informational; the condition is the class "with a value"). */
  valuesUnder: string[];
  verdict: 'switch' | 'stay' | 'no sample';
  failed: Array<1 | 2 | 3>;
}

/** The answers of one raw reply of a send: `{ answers: [...] }` wherever the orchestrator put it. */
export function answersOfRaw(raw: unknown): DecisionAnswer[] {
  const list = decisionAnswers(raw) ?? [];
  const out: DecisionAnswer[] = [];
  for (const item of list) {
    if (typeof item.id !== 'string') continue;
    out.push({
      id: item.id,
      index: typeof item.index === 'number' ? item.index : null,
      ...(typeof item.confidence === 'number' ? { confidence: item.confidence } : {}),
      ...(Array.isArray(item.probabilities) ? { probabilities: item.probabilities.filter((value): value is number => typeof value === 'number') } : {}),
      ...(item.refused === true ? { refused: true } : {}),
      ...(typeof item.error === 'string' ? { error: item.error } : {}),
    });
  }
  return out;
}

/** The probability of the chosen option; the confidence of the provider when it sends no probabilities. */
export function chosenProbability(answer: DecisionAnswer): number | null {
  if (answer.index === null) return null;
  const probability = answer.probabilities?.[answer.index];
  if (typeof probability === 'number') return probability;
  return typeof answer.confidence === 'number' ? answer.confidence : null;
}

export function isWeak(answer: DecisionAnswer, weakBelow: number): boolean {
  const probability = chosenProbability(answer);
  return probability !== null && probability < weakBelow;
}

/** What one answer is, against the recorded choice (`goldIndex` is the index of the recorded choice in the options). */
export function outcomeOf(item: ReplayKey, options: readonly string[], answer: DecisionAnswer | undefined, weakBelow: number): Outcome {
  if (!answer) return 'missing';
  if (answer.refused) return 'refused';
  if (answer.error !== undefined || answer.index === null || answer.index < 0 || answer.index >= options.length) return 'error';
  if (answer.index === item.goldIndex) return isWeak(answer, weakBelow) ? 'weak-right' : 'right';
  if (item.recorded === NONE) return 'flip-none-to-value';
  if (options[answer.index] === NONE) return 'flip-value-to-none';
  return 'wrong';
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function compareReplay(replay: ReplayFile, answers: ReadonlyMap<string, DecisionAnswer>, options: CompareOptions): FamilyReport[] {
  const optionsOf = new Map(replay.packs.flatMap(pack => pack.questions.map(question => [question.id, question.options] as const)));
  const families = [...new Set(replay.key.map(item => item.family))].sort();
  return families.map(family => {
    const items = replay.key.filter(item => item.family === family);
    const rows = items.map(item => {
      const answer = answers.get(item.id);
      return { item, answer, outcome: outcomeOf(item, optionsOf.get(item.id) ?? [], answer, options.weakBelow) };
    });
    const valueRows = rows.filter(row => row.item.recorded !== NONE);
    const count = (outcomes: Outcome[], from = rows) => from.filter(row => outcomes.includes(row.outcome)).length;
    const agreement = count(['right', 'weak-right']);
    const effective = count(['right']);
    const classes = [...new Set(rows.map(row => row.item.recorded))].sort().map((choice): ClassStats => {
      const of = rows.filter(row => row.item.recorded === choice);
      const right = count(['right'], of);
      return { choice, total: of.length, right, weak: count(['weak-right'], of), refusedOrError: count(['refused', 'error', 'missing'], of), accuracy: of.length ? right / of.length : 0 };
    });
    const valueRight = count(['right'], valueRows);
    const valueAccuracy = valueRows.length ? valueRight / valueRows.length : null;
    const probabilityOf = (row: (typeof rows)[number]): number[] => { const p = row.answer ? chosenProbability(row.answer) : null; return p === null ? [] : [p]; };
    const flipsNoneToValue = count(['flip-none-to-value']);
    const failed: Array<1 | 2 | 3> = [];
    if (flipsNoneToValue > 0) failed.push(1);
    if (rows.length === 0 || agreement / rows.length < MIN_RATE) failed.push(2);
    if (valueAccuracy === null || valueAccuracy < MIN_RATE) failed.push(3);
    const noSample = valueRows.length < MIN_VALUE_SAMPLE;
    return {
      family,
      total: rows.length,
      valueCases: valueRows.length,
      noneCases: rows.length - valueRows.length,
      agreement,
      effective,
      flipsNoneToValue,
      flipsValueToNone: count(['flip-value-to-none']),
      weak: count(['weak-right']),
      refused: count(['refused']),
      errors: count(['error']),
      missing: count(['missing']),
      valueRight,
      valueAccuracy,
      confidenceAgree: mean(rows.filter(row => row.outcome === 'right' || row.outcome === 'weak-right').flatMap(probabilityOf)),
      confidenceDisagree: mean(rows.filter(row => ['wrong', 'flip-none-to-value', 'flip-value-to-none'].includes(row.outcome)).flatMap(probabilityOf)),
      classes,
      valuesUnder: classes.filter(entry => entry.choice !== NONE && entry.accuracy < MIN_RATE).map(entry => entry.choice),
      verdict: noSample ? 'no sample' : failed.length ? 'stay' : 'switch',
      failed: noSample ? [] : failed,
    };
  });
}

const pct = (value: number | null): string => (value === null ? '-' : `${(value * 100).toFixed(1)}%`);
const fixed = (value: number | null): string => (value === null ? '-' : value.toFixed(2));

/** The table of the REVIEW: one line per family, then the classes, and which condition fails. */
export function formatReport(reports: readonly FamilyReport[]): string {
  const lines = ['family | cases (value/none) | agreement | right on value | none->value | value->none | weak | refused/error/missing | confidence agree/disagree | verdict'];
  for (const report of reports) {
    const verdict = report.verdict === 'no sample' ? 'no sample (fewer than 5 cases with a value)' : report.verdict === 'switch' ? 'switch to decision' : `stay with reasoning (fails ${report.failed.join(', ')})`;
    lines.push(`${report.family} | ${report.total} (${report.valueCases}/${report.noneCases}) | ${pct(report.agreement / (report.total || 1))} | ${pct(report.valueAccuracy)} (${report.valueRight}/${report.valueCases}) | ${report.flipsNoneToValue} | ${report.flipsValueToNone} | ${report.weak} | ${report.refused}/${report.errors}/${report.missing} | ${fixed(report.confidenceAgree)}/${fixed(report.confidenceDisagree)} | ${verdict}`);
    for (const entry of report.classes) lines.push(`  class ${entry.choice}: ${entry.right}/${entry.total} right (${pct(entry.accuracy)}), ${entry.weak} weak, ${entry.refusedOrError} refused/error/missing`);
    if (report.valuesUnder.length) lines.push(`  values under 95% by themselves: ${report.valuesUnder.join(', ')}`);
  }
  return lines.join('\n');
}

/** The answers of the sends as a map by question id. `replies` are the raw replies, one per pack. */
export function answersById(replies: readonly unknown[]): Map<string, DecisionAnswer> {
  const out = new Map<string, DecisionAnswer>();
  for (const reply of replies) for (const answer of answersOfRaw(reply)) out.set(answer.id, answer);
  return out;
}
