/// <mls fileReference="_102021_/l2/agentReplayDecision/compare487.test.ts" enhancement="_blank"/>

// l1_d1_487 s3: an invented shelf domain. Two list needs are right only together.
// One count need is a group of one. A card need is the ficha and stays out of the score.

import assert from 'node:assert/strict';
import test from 'node:test';

import type { Replay486File } from '/_102021_/l2/agentReplayDecision/build486.js';
import type { Replay487File } from '/_102021_/l2/agentReplayDecision/build487.js';
import { applyFormToR3, buildReport487, markErrors487, score487, type Decision487 } from '/_102021_/l2/agentReplayDecision/compare487.js';

const LIST = ['shelf.list', 'shelf.read'];
const COUNT = 'bin.one';
const FICHA = 'card.main';

const replay486: Replay486File = {
  schemaVersion: '486',
  source: 'invented',
  packs: [{
    round: 'R3',
    pack: 1,
    state: {
      needs: [],
      catalog: [{ name: 'onlyMine', entity: 'Shelf', kind: 'scope', purpose: 'keep rows of the actor', input: 'records', output: 'visible' }],
    },
    questions: [],
  }],
  key: [
    { id: 's1', round: 'R3', needKey: 'shelf.list', group: 'S', accepted: [] },
    { id: 's2', round: 'R3', needKey: 'shelf.read', group: 'S', accepted: [] },
    { id: 'b1', round: 'R3', needKey: COUNT, group: 'B', accepted: [] },
    { id: 'f1', round: 'R3', needKey: FICHA, group: 'ficha', accepted: [] },
  ],
  needs: [],
  groups: {
    S: { members: LIST, partitions: [[LIST]] },
    B: { members: [COUNT], partitions: [[[COUNT]]] },
    ficha: { members: [FICHA], partitions: [[[FICHA]]] },
  },
};

function request(key: string, entity: string, mustCall: string[]) {
  return { key, entity, purpose: 'need', params: null, wants: null, writes: null, rules: null, mustCall };
}

const replay487: Replay487File = {
  schemaVersion: '487',
  source: 'invented',
  requests: [
    request('shelf.list', 'Shelf', ['onlyMine']),
    request('shelf.read', 'Shelf', []),
    request(COUNT, 'Bin', []),
    request(FICHA, 'Card', []),
  ],
  internals: [
    { name: 'onlyMine', entity: 'Shelf', kind: 'scope', purpose: 'keep rows of the actor', input: 'records', output: 'visible' },
    { name: 'onlyBin', entity: 'Bin', kind: 'scope', purpose: 'keep bins of the actor', input: 'records', output: 'visible' },
  ],
};

function decision(key: string, usecase: string, extra?: Partial<Decision487>): Decision487 {
  return { key, kind: 'new', usecase, calls: [], reason: 'same work', ...extra };
}

function rawOf(rows: Decision487[]) {
  return { send: 'shelf', cost: 0.01, payload: [{ result: { arguments: { decisions: rows } } }] };
}

void test('score487 counts every present need, and one present need against the block cut down to it', () => {
  const all = [
    decision('shelf.list', 'listShelves', { calls: ['onlyMine'] }),
    decision('shelf.read', 'listShelves'),
    decision(COUNT, 'countBins'),
  ];
  const full = score487(replay486, replay487, all);
  assert.equal(full.right, 3);
  assert.equal(full.present, 3);
  assert.deepEqual(full.absent, []);
  const one = score487(replay486, replay487, [decision('shelf.list', 'listShelves', { calls: ['onlyMine'] })]);
  assert.equal(one.right, 1);
  assert.equal(one.present, 1);
  assert.deepEqual(one.absent, ['shelf.read', COUNT]);
});

void test('a partition miss is read-only and a form miss is caught by code with its rule', () => {
  const decisions = [
    decision('shelf.list', 'onlyMine', { kind: 'reuse', calls: ['onlyMine'], reason: 'filters by the actor' }),
    decision('shelf.read', 'readShelf'),
    decision(COUNT, 'countBins', { reason: 'the actor sees them' }),
  ];
  const marks = markErrors487(replay486, replay487, decisions);
  const partition = marks.filter(mark => mark.mark === 'só na leitura' && mark.message.startsWith('obtained'));
  assert.equal(partition.length, 2);
  assert.ok(partition.every(mark => LIST.includes(mark.key)));
  const form = marks.find(mark => mark.key === 'shelf.list' && mark.mark === 'pego pelo código');
  assert.equal(form?.rule, 'i');
  const actor = marks.find(mark => mark.key === COUNT && mark.message === 'actorFilterCandidate');
  assert.equal(actor?.mark, 'só na leitura');
});

void test('applyFormToR3 reports a reuse of an internal and says rule ii does not apply', () => {
  const raw = rawOf([decision('shelf.list', 'onlyMine', { kind: 'reuse', reason: 'same' })]);
  const result = applyFormToR3(replay487, [raw]);
  assert.equal(result.note, '(ii) não aplicável: a R3 não tinha `calls`');
  assert.equal(result.errors.some(error => error.key === 'shelf.list' && error.rule === 'i'), true);
  assert.equal(result.errors.some(error => error.rule === 'ii'), false);
});

void test('buildReport487 lists the needs that had no reply', () => {
  const report = buildReport487({
    replay486,
    replay487,
    sends: [{ entity: 'Shelf', send: 'Shelf', cost: 0.02, raw: rawOf([decision('shelf.list', 'listShelves', { calls: ['onlyMine'] })]) }],
    r3Raws: [],
  });
  assert.match(report, /## Ausentes\nshelf\.read, bin\.one/);
  assert.match(report, /1 vez/);
  assert.match(report, /sem reparo/);
});
