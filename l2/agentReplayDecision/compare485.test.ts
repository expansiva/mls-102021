/// <mls fileReference="_102021_/l2/agentReplayDecision/compare485.test.ts" enhancement="_blank"/>

// l1_d1_485 s3: a made-up domain, not the Frota file.
// Scored needs (16): v1..v4 group VL; o1,o2 group OUT; s1 group S; j1,j2 group JN; t0..t6 each alone.
// Plus the ficha, which is not scored.
// R2 by hand: v1→v2 and v3↔v4 give {v1,v2} and {v3,v4}, neither equal to VL, so 0 of 4.
// o1↔o2 equals OUT, so 2. s1 alone equals S, so 1. j1 answers `no other option` and j2 answers
// `none: alone`, so they stay apart and both miss JN. t0..t6 alone equal their groups, so 7.
// R2 score: 2+1+7 = 10 de 16. The ficha pointing at v1 adds no edge.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { Replay485File, Replay485Round } from '/_102021_/l2/agentReplayDecision/build485.js';
import { buildReport485, FICHA_NEED, partitionComponents, score485 } from '/_102021_/l2/agentReplayDecision/compare485.js';

const FICHA = FICHA_NEED;
const VL = ['v1', 'v2', 'v3', 'v4'];
const ALONE = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const SCORED = [...VL, 'o1', 'o2', 's1', 'j1', 'j2', ...ALONE];

function question(round: Replay485Round, index: number, needKey: string, options: string[], acceptedNames: string[]) {
  const id = `${round.toLowerCase()}_${index}`;
  const accepted = acceptedNames.map(name => options.indexOf(name));
  return {
    question: { id, instructions: `Need ${needKey}`, options },
    key: { id, round, needKey, group: groupOf(needKey), goldIndex: accepted[0], accepted },
  };
}

function groupOf(needKey: string): string {
  if (needKey === FICHA) return 'ficha';
  if (VL.includes(needKey)) return 'VL';
  if (needKey === 'o1' || needKey === 'o2') return 'OUT';
  if (needKey === 's1') return 'S';
  if (needKey === 'j1' || needKey === 'j2') return 'JN';
  return needKey;
}

function pack(round: Replay485Round, rows: ReturnType<typeof question>[]) {
  return { round, pack: 0, state: { needs: [], catalog: [] }, questions: rows.map(row => row.question) };
}

const r2Options = (needKey: string): string[] => {
  if (needKey === 'j1') return ['no other option', 'j2'];
  if (needKey === 'j2') return ['none: alone', 'j1'];
  if (needKey === 'o1') return ['none: alone', 'o2'];
  if (needKey === 'o2') return ['none: alone', 'o1'];
  if (needKey === FICHA) return ['none: alone', 'v1'];
  if (VL.includes(needKey)) return ['none: alone', ...VL.filter(key => key !== needKey)];
  return ['none: alone', 'v1'];
};

const r2Choice: Record<string, string> = {
  v1: 'v2', v2: 'none: alone', v3: 'v4', v4: 'v3',
  o1: 'o2', o2: 'o1', s1: 'none: alone',
  j1: 'no other option', j2: 'none: alone',
  [FICHA]: 'v1',
};
for (const key of ALONE) r2Choice[key] = 'none: alone';

function rowsOf(round: Replay485Round): ReturnType<typeof question>[] {
  const keys = [...SCORED, FICHA];
  return keys.map((needKey, index) => {
    if (round === 'R1') return question(round, index, needKey, ['create new', 'keep'], ['create new']);
    if (round === 'R3') return question(round, index, needKey, [groupOf(needKey), 'other'], [groupOf(needKey)]);
    const options = r2Options(needKey);
    const accepted = needKey === FICHA ? ['none: alone'] : options.filter(option => groupOf(option) === groupOf(needKey));
    return question(round, index, needKey, options, accepted.length ? accepted : ['none: alone']);
  });
}

const ROUNDS: Replay485Round[] = ['R1', 'R2', 'R2b', 'R3'];
const REPLAY: Replay485File = {
  schemaVersion: '485',
  source: 'invented',
  packs: ROUNDS.map(round => pack(round, rowsOf(round))),
  key: ROUNDS.flatMap(round => rowsOf(round).map(row => row.key)),
};

function answer(id: string, options: string[], name: string, probability: number) {
  const index = options.indexOf(name);
  const probabilities = options.map((_option, position) => (position === index ? probability : 0));
  return { id, index, confidence: probability, probabilities };
}

function rawFor(round: Replay485Round, pick: (needKey: string, options: string[]) => string, probability = 0.8) {
  const packItem = REPLAY.packs.find(item => item.round === round)!;
  const keyOf = new Map(REPLAY.key.filter(item => item.round === round).map(item => [item.id, item.needKey]));
  return {
    answers: packItem.questions.map(questionItem => answer(questionItem.id, questionItem.options, pick(keyOf.get(questionItem.id)!, questionItem.options), probability)),
  };
}

const RAWS_A = {
  a_r1: rawFor('R1', () => 'create new', 0.91),
  a_r2: rawFor('R2', needKey => r2Choice[needKey], 0.7),
  a_r2b: rawFor('R2b', needKey => r2Choice[needKey], 0.7),
  a_r3: rawFor('R3', needKey => (needKey === 'v1' ? 'other' : groupOf(needKey)), 0.6),
};

void test('no other option does not join, and a ficha edge is ignored', () => {
  const components = partitionComponents(['j1', 'j2', 'v1', FICHA], new Map([
    ['j1', 'no other option'],
    ['j2', 'none: alone'],
    ['v1', FICHA],
    [FICHA, 'v1'],
  ]));
  assert.deepEqual(components, [['j1'], ['j2'], ['v1']]);
});

void test('the invented partition scores 10 of 16, and R1 scores 16 of 16 when every scored need is create new', () => {
  const rounds = score485(REPLAY, RAWS_A);
  const r1 = rounds.find(row => row.round === 'R1')!;
  const r2 = rounds.find(row => row.round === 'R2')!;
  assert.equal(r1.right, 16);
  assert.equal(r1.scored, 16);
  assert.equal(r1.needs.find(need => need.needKey === FICHA)!.scored, false);
  assert.equal(r2.right, 10);
  assert.equal(r2.scored, 16);
  assert.deepEqual(r2.components.filter(component => component.some(key => VL.includes(key))), [['v1', 'v2'], ['v3', 'v4']]);
  for (const key of VL) assert.equal(r2.needs.find(need => need.needKey === key)!.correct, false, key);
  for (const key of ['o1', 'o2', 's1', ...ALONE]) assert.equal(r2.needs.find(need => need.needKey === key)!.correct, true, key);
  for (const key of ['j1', 'j2']) assert.equal(r2.needs.find(need => need.needKey === key)!.correct, false, key);
  const r3 = rounds.find(row => row.round === 'R3')!;
  assert.equal(r3.right, 15);
  assert.deepEqual(r3.byChoice.find(group => group.choice === 'other')!.needKeys, ['v1']);
});

void test('the report names each miss, the ficha, the changes, the cost and the v2a line', () => {
  const raws = {
    ...RAWS_A,
    b_r1: rawFor('R1', needKey => (needKey === 's1' ? 'keep' : 'create new'), 0.4),
    b_r2: rawFor('R2', needKey => (needKey === 'v1' ? 'v3' : r2Choice[needKey]), 0.2),
    b_r2b: RAWS_A.a_r2b,
    b_r3: RAWS_A.a_r3,
  };
  const report = buildReport485(REPLAY, raws, { a_r1: 0.01, b_r3: 0.02 });
  assert.match(report, /\| R1 \| 16 de 16 \| 15 de 16 \|/);
  assert.match(report, /\| R2 \| 10 de 16 \|/);
  assert.match(report, /v1: escolhida `other`, probabilidade 0\.6, certa grupo VL; aceita VL/);
  assert.match(report, /criar novo/);
  assert.match(report, /### R2 \(1\)/);
  assert.match(report, /v1: `v2` → `v3`/);
  assert.match(report, /Total de mudanças: 2/);
  assert.match(report, /- a_r1: 0\.01/);
  assert.match(report, /- a_r2: —/);
  assert.match(report, /v2a reasoning: 7 de 16/);
  const s1 = score485(REPLAY, raws).find(row => row.run === 'b' && row.round === 'R1')!.needs.find(need => need.needKey === 's1')!;
  assert.equal(s1.probability, 0.4);
  assert.equal(s1.correct, false);
});
