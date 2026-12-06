/// <mls fileReference="_102021_/l2/agentReplayDecision/compareReplay.test.ts" enhancement="_blank"/>

// l1_d1_420 s3: the comparator against synthetic answers over the real replay file: one that is right everywhere, one that says none everywhere (it must fail condition 3),
// one with weak answers, and the flips, the refusals and the families without a sample.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { answersById, answersOfRaw, compareReplay, formatReport, type DecisionAnswer, type FamilyReport } from '/_102021_/l2/agentReplayDecision/compareReplay.js';
import { parseReplayFile } from '/_102021_/l2/agentReplayDecision/replayPack.js';

const REPLAY = parseReplayFile(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'replay420.json'), 'utf8'));
const OPTIONS = new Map(REPLAY.packs.flatMap(pack => pack.questions.map(question => [question.id, question.options] as const)));

function probabilities(options: number, index: number, value: number): number[] {
  const rest = (1 - value) / (options - 1);
  return Array.from({ length: options }, (_item, position) => (position === index ? value : rest));
}

/** One answer per question, built by `pick(item)`: the index to answer, or null for a refusal. */
function answers(pick: (item: (typeof REPLAY.key)[number], options: string[]) => { index: number | null; probability?: number; extra?: Partial<DecisionAnswer> }): Map<string, DecisionAnswer> {
  const out = new Map<string, DecisionAnswer>();
  for (const item of REPLAY.key) {
    const options = OPTIONS.get(item.id)!;
    const chosen = pick(item, options);
    out.set(item.id, chosen.index === null
      ? { id: item.id, index: null, ...(chosen.extra ?? {}) }
      : { id: item.id, index: chosen.index, confidence: 1, probabilities: probabilities(options.length, chosen.index, chosen.probability ?? 1), ...(chosen.extra ?? {}) });
  }
  return out;
}

const byFamily = (reports: FamilyReport[]): Record<string, FamilyReport> => Object.fromEntries(reports.map(report => [report.family, report]));
const NO_WEAK = { weakBelow: 0 };

void test('an answer right everywhere switches every family that has a sample, and the others have no verdict', () => {
  const reports = byFamily(compareReplay(REPLAY, answers(item => ({ index: item.goldIndex })), NO_WEAK));
  for (const family of ['requestSources', 'requestValue', 'fieldOrigin']) {
    assert.equal(reports[family].verdict, 'switch', family);
    assert.deepEqual(reports[family].failed, []);
    assert.equal(reports[family].agreement, reports[family].total);
    assert.equal(reports[family].valueAccuracy, 1);
    assert.equal(reports[family].flipsNoneToValue, 0);
    assert.deepEqual(reports[family].valuesUnder, []);
  }
  for (const family of ['derivedRead', 'mdmArgument', 'processOpener']) {
    assert.equal(reports[family].verdict, 'no sample', family);
    assert.ok(reports[family].valueCases < 5);
    assert.deepEqual(reports[family].failed, []);
  }
  assert.equal(reports.requestValue.valueCases, 20);
  assert.equal(reports.requestSources.valueCases, 13);
  assert.equal(reports.fieldOrigin.noneCases, 0);
});

void test('an answer that says none everywhere fails condition 3, with no flip of none to value', () => {
  const noneOf = (options: string[]): number | null => (options.includes('none') ? options.indexOf('none') : null);
  const reports = byFamily(compareReplay(REPLAY, answers((_item, options) => ({ index: noneOf(options) })), NO_WEAK));
  for (const family of ['requestSources', 'requestValue']) {
    const report = reports[family];
    assert.equal(report.verdict, 'stay', family);
    assert.equal(report.flipsNoneToValue, 0, 'condition 1 holds');
    assert.ok(report.failed.includes(3), 'condition 3 fails');
    assert.equal(report.valueAccuracy, 0);
    assert.equal(report.flipsValueToNone, report.valueCases);
  }
  // fieldOrigin has no none option: the "none" answer is a refusal there and every case is an error.
  assert.equal(reports.fieldOrigin.verdict, 'stay');
  assert.ok(reports.fieldOrigin.failed.includes(3));
});

void test('a family that loses the whole rare class is caught by condition 3 (the furrow of the What replay: conditions 1 and 2 pass alone when the value is rare)', () => {
  // Here the value class is requestSources, 13 of 55.
  const rare = answers((item, options) => (item.family === 'requestSources' && item.recorded !== 'none' ? { index: options.indexOf('none') } : { index: item.goldIndex }));
  const report = byFamily(compareReplay(REPLAY, rare, NO_WEAK)).requestSources;
  assert.equal(report.flipsNoneToValue, 0);
  assert.ok(report.agreement / report.total >= 0.7 && report.agreement / report.total < 0.95);
  assert.ok(report.failed.includes(3), 'condition 3 is reported on the rare class');
});

void test('weak answers count as wrong in the class of the values and not in the total agreement', () => {
  const weakValues = answers(item => ({ index: item.goldIndex, probability: item.family === 'requestValue' && item.recorded !== 'none' ? 0.5 : 1 }));
  const loose = byFamily(compareReplay(REPLAY, weakValues, { weakBelow: 0.8 })).requestValue;
  assert.equal(loose.weak, 20);
  assert.equal(loose.agreement, loose.total, 'same option: condition 2 holds');
  assert.equal(loose.valueAccuracy, 0, 'every value is weak: condition 3 fails');
  assert.deepEqual(loose.failed, [3]);
  assert.equal(loose.verdict, 'stay');
  const strict = byFamily(compareReplay(REPLAY, weakValues, NO_WEAK)).requestValue;
  assert.equal(strict.weak, 0);
  assert.equal(strict.verdict, 'switch');
  // A weak none does not touch condition 3.
  const weakNone = answers(item => ({ index: item.goldIndex, probability: item.recorded === 'none' ? 0.4 : 1 }));
  const report = byFamily(compareReplay(REPLAY, weakNone, { weakBelow: 0.8 })).requestValue;
  assert.equal(report.valueAccuracy, 1);
  assert.equal(report.verdict, 'switch');
  assert.ok(report.weak > 0);
});

void test('a flip of none to a value fails condition 1, and refused, error and missing count as wrong values', () => {
  const target = REPLAY.key.find(item => item.family === 'requestValue' && item.recorded === 'none')!;
  const flipped = answers(item => ({ index: item.id === target.id ? 0 : item.goldIndex }));
  const report = byFamily(compareReplay(REPLAY, flipped, NO_WEAK)).requestValue;
  assert.equal(report.flipsNoneToValue, 1);
  assert.deepEqual(report.failed.includes(1), true);
  assert.equal(report.verdict, 'stay');

  const values = REPLAY.key.filter(item => item.family === 'requestValue' && item.recorded !== 'none');
  const broken = answers(item => {
    if (item.id === values[0].id) return { index: null, extra: { refused: true } };
    if (item.id === values[1].id) return { index: null, extra: { error: 'timeout' } };
    return { index: item.goldIndex };
  });
  broken.delete(values[2].id);
  const second = byFamily(compareReplay(REPLAY, broken, NO_WEAK)).requestValue;
  assert.equal(second.refused, 1);
  assert.equal(second.errors, 1);
  assert.equal(second.missing, 1);
  assert.equal(second.valueRight, values.length - 3);
  assert.ok(second.failed.includes(3), `${values.length - 3} of ${values.length} is under 95%`);
});

void test('the raw replies are read, the table says which condition fails, and the classes are listed', () => {
  const first = REPLAY.packs[0].questions[0].id;
  assert.deepEqual(answersOfRaw({ type: 'result', answers: [{ id: first, index: 1, confidence: 0.9, probabilities: [0.1, 0.9] }, { id: 'x', index: null, refused: true }, { nothing: true }] }), [
    { id: first, index: 1, confidence: 0.9, probabilities: [0.1, 0.9] },
    { id: 'x', index: null, refused: true },
  ]);
  assert.equal(answersById([{ answers: [{ id: 'a', index: 0 }] }, JSON.stringify({ answers: [{ id: 'b', index: 1 }] })]).size, 2);
  const text = formatReport(compareReplay(REPLAY, answers((_item, options) => ({ index: options.includes('none') ? options.indexOf('none') : 0 })), NO_WEAK));
  assert.match(text, /^family \| cases/u);
  assert.match(text, /requestValue \| 58 \(20\/38\) \| .* \| stay with reasoning \(fails [^)]*3[^)]*\)/u);
  assert.match(text, /derivedRead .*no sample \(fewer than 5 cases with a value\)/u);
  assert.match(text, /\n {2}class none: /u);
});
