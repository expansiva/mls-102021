/// <mls fileReference="_102021_/l2/agentReplayDecision/compare486.test.ts" enhancement="_blank"/>

// l1_d1_486 s3: an invented desk domain. Seven list needs split by actor (4 + 3) or kept together.
// Two read needs are right together or each alone. Nine other needs are groups of one.
// Pagination 2 + 2 + 3 matches no accepted block, so those seven miss and the nine stand: 9 of 16.
// `create new` on the three actor lists misses; the four desk lists with one name are right: 4 and 3.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { CatalogItem } from '/_102021_/l2/agentReplayDecision/build485.js';
import type { Replay486File, Replay486Round } from '/_102021_/l2/agentReplayDecision/build486.js';
import { buildReport486, groupsByName, partitionFromChoices486, partitionScore486, reasoningFindings486, recall486 } from '/_102021_/l2/agentReplayDecision/compare486.js';

const GESTOR = ['g1', 'g2', 'g3', 'g4'];
const ACTOR = ['d1', 'd2', 'd3'];
const LISTS = [...GESTOR, ...ACTOR];
const READS = ['r1', 'r2'];
const ALONE = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'];
const SCORED = [...LISTS, ...READS, ...ALONE];
const FICHA = 'sheet.main#card';
const OPTIONS = ['listDesks', 'readDesk', 'onlyAssigned', 'none'];

const catalog: CatalogItem[] = [
  { name: 'listDesks', entity: 'Desk', kind: 'business', purpose: 'list desks', input: '—', output: 'rows' },
  { name: 'readDesk', entity: 'Desk', kind: 'business', purpose: 'read one desk', input: 'id', output: 'desk' },
  { name: 'onlyAssigned', entity: 'Desk', kind: 'scope', purpose: 'keep desks assigned to the actor', input: 'records', output: 'visible' },
];

function groupOf(needKey: string): string {
  if (needKey === FICHA) return 'ficha';
  if (LISTS.includes(needKey)) return 'VL';
  if (READS.includes(needKey)) return 'VR';
  return needKey;
}

function acceptedOf(round: Replay486Round, needKey: string): string[] {
  if (needKey === FICHA) return ['readDesk', 'listDesks', 'none'];
  if (round === 'R1') return ACTOR.includes(needKey) ? ['onlyAssigned'] : [];
  if (LISTS.includes(needKey)) return ['listDesks'];
  if (READS.includes(needKey)) return ['readDesk'];
  return [needKey];
}

function pack(round: Replay486Round) {
  const keys = [...SCORED, FICHA];
  return {
    round,
    pack: round === 'R1' ? 1 : 2,
    state: { needs: [], catalog },
    questions: keys.map((needKey, index) => ({ id: `${round.toLowerCase()}_${index}`, instructions: `Need ${needKey}`, options: OPTIONS })),
  };
}

const keys = (['R1', 'R3'] as const).flatMap(round => [...SCORED, FICHA].map((needKey, index) => ({
  id: `${round.toLowerCase()}_${index}`,
  round,
  needKey,
  group: groupOf(needKey),
  accepted: acceptedOf(round, needKey),
})));

const REPLAY: Replay486File = {
  schemaVersion: '486',
  source: 'invented',
  packs: [pack('R1'), pack('R3')],
  key: keys,
  needs: [],
  groups: {
    VL: { members: LISTS, partitions: [[LISTS], [GESTOR, ACTOR]] },
    VR: { members: READS, partitions: [[READS], READS.map(key => [key])] },
    ...Object.fromEntries(ALONE.map(key => [key, { members: [key], partitions: [[[key]]] }])),
    ficha: { members: [FICHA], partitions: [[[FICHA]]] },
  },
};

function answer(id: string, name: string, probability: number, second?: { name: string; probability: number }) {
  const probabilities = OPTIONS.map(option => {
    if (option === name) return probability;
    if (second && option === second.name) return second.probability;
    return 0;
  });
  return { id, index: OPTIONS.indexOf(name), confidence: probability, probabilities };
}

void test('recall skips none and counts an accepted name inside the first three', () => {
  const answers = REPLAY.key.filter(item => item.round === 'R3').map(item => {
    if (item.needKey === 'g1') return answer(item.id, 'none', 0.7, { name: 'listDesks', probability: 0.2 });
    if (item.needKey === 'g2') return answer(item.id, 'readDesk', 0.5, { name: 'listDesks', probability: 0.4 });
    if (item.needKey === 'g3') return answer(item.id, 'onlyAssigned', 0.5, { name: 'readDesk', probability: 0.3 });
    if (item.needKey === FICHA) return answer(item.id, 'none', 0.9);
    return answer(item.id, item.accepted[0] ?? 'listDesks', 0.8);
  });
  const recall = recall486(REPLAY, { answers }, 'R3');
  assert.equal(recall.scored, 16);
  assert.equal(recall.needs.some(need => need.needKey === FICHA), false);
  const g1 = recall.needs.find(need => need.needKey === 'g1')!;
  assert.equal(g1.rank, 1);
  assert.deepEqual(g1.top3[0], 'listDesks');
  assert.equal(recall.needs.find(need => need.needKey === 'g2')!.rank, 2);
  assert.equal(recall.needs.find(need => need.needKey === 'g3')!.rank, 3);
  assert.equal(recall.at1, 7);
  assert.equal(recall.at2, 8);
  assert.equal(recall.at3, 9);
  const r1 = recall486(REPLAY, {
    answers: REPLAY.key.filter(item => item.round === 'R1').map(item => answer(item.id, 'onlyAssigned', 0.6)),
  }, 'R1');
  assert.equal(r1.scored, 3);
  assert.equal(r1.at1, 3);
});

function decisions(names: Record<string, string>) {
  return Object.entries(names).map(([key, usecase]) => ({ key, kind: usecase === 'onlyAssigned' ? 'reuse' : 'new', usecase, reason: '' }));
}

void test('an actor split and the whole list both score 7, and a page split scores 9 of 16', () => {
  const actor = decisions({ ...Object.fromEntries(GESTOR.map(key => [key, 'listDesks'])), ...Object.fromEntries(ACTOR.map(key => [key, 'onlyAssigned'])), ...Object.fromEntries(READS.map(key => [key, 'readDesk'])), ...Object.fromEntries(ALONE.map(key => [key, key])) });
  const together = decisions({ ...Object.fromEntries(LISTS.map(key => [key, 'listDesks'])), ...Object.fromEntries(READS.map(key => [key, 'readDesk'])), ...Object.fromEntries(ALONE.map(key => [key, key])) });
  const pages = decisions({
    g1: 'pageA', g2: 'pageA', g3: 'pageB', d1: 'pageB', g4: 'pageC', d2: 'pageC', d3: 'pageC',
    ...Object.fromEntries(READS.map(key => [key, 'readDesk'])),
    ...Object.fromEntries(ALONE.map(key => [key, key])),
  });
  assert.equal(partitionScore486(REPLAY, groupsByName(actor)).right, 16);
  assert.equal(partitionScore486(REPLAY, groupsByName(together)).right, 16);
  const paged = partitionScore486(REPLAY, groupsByName(pages));
  assert.equal(paged.right, 9);
  assert.equal(paged.scored, 16);
  assert.equal(paged.errors.filter(error => LISTS.includes(error.needKey)).length, 7);
});

void test('two reads are right together and each alone', () => {
  const base = { ...Object.fromEntries(LISTS.map(key => [key, 'listDesks'])), ...Object.fromEntries(ALONE.map(key => [key, key])) };
  const joined = partitionScore486(REPLAY, groupsByName(decisions({ ...base, r1: 'readDesk', r2: 'readDesk' })));
  const apart = partitionScore486(REPLAY, groupsByName(decisions({ ...base, r1: 'readOne', r2: 'readTwo' })));
  for (const key of READS) {
    assert.equal(joined.errors.some(error => error.needKey === key), false, key);
    assert.equal(apart.errors.some(error => error.needKey === key), false, key);
  }
});

void test('reuse and new with the same name share one group', () => {
  const groups = groupsByName([
    { key: 'g1', usecase: 'listDesks' },
    { key: 'g2', usecase: 'listDesks' },
  ]);
  assert.deepEqual(groups.get('listDesks')?.sort(), ['g1', 'g2']);
});

void test('create new on the actor lists misses and the desk lists stay right', () => {
  const choices = new Map<string, string>([
    ...GESTOR.map(key => [key, 'listDesks'] as const),
    ...ACTOR.map(key => [key, 'create new'] as const),
    ...READS.map(key => [key, 'readDesk'] as const),
    ...ALONE.map(key => [key, key] as const),
  ]);
  const score = partitionFromChoices486(REPLAY, choices);
  for (const key of GESTOR) assert.equal(score.errors.some(error => error.needKey === key), false, key);
  for (const key of ACTOR) assert.equal(score.errors.some(error => error.needKey === key), true, key);
  assert.equal(score.right, 13);
});

void test('a neighbor round where one need names the sheet still joins by pairs', () => {
  const choices = new Map<string, string>([
    ...GESTOR.map(key => [key, GESTOR[(GESTOR.indexOf(key) + 1) % GESTOR.length]] as const),
    ...ACTOR.map(key => [key, ACTOR[(ACTOR.indexOf(key) + 1) % ACTOR.length]] as const),
    ...READS.map(key => [key, READS[(READS.indexOf(key) + 1) % READS.length]] as const),
    ...ALONE.map(key => [key, 'none: alone'] as const),
  ]);
  choices.set('a1', FICHA);
  const score = partitionFromChoices486(REPLAY, choices);
  assert.equal(score.right, 16);
});

void test('a reason about the assigned driver is a candidate when it cites no scope', () => {
  const findings = reasoningFindings486([
    { key: 'd1', kind: 'new', usecase: 'listDesks', reason: 'assigned to the driver' },
    { key: 'd2', kind: 'reuse', usecase: 'onlyAssigned', reason: 'assigned to the driver' },
  ], REPLAY);
  assert.equal(findings.rows[0].actorFilterCandidate, true);
  assert.equal(findings.rows[1].actorFilterCandidate, false);
  assert.deepEqual(findings.newNames, ['listDesks']);
});

void test('the report keeps the measured limits', () => {
  const report = buildReport486({
    replay: REPLAY,
    costs: [{ send: 'r3-desk', usd: 0.02 }],
    decision: [],
    reasoning: [],
    v2a: [],
    prior: {},
  });
  assert.match(report, /O \(b\) tem 1 vez/);
  assert.match(report, /create new` conta como grupo sozinho/);
  assert.match(report, /O R3 Motorista custou muito, sem causa medida/);
  assert.match(report, /r3-desk: 0\.02/);
});
