/// <mls fileReference="_102021_/l2/agentReplayDecision/build488.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildReplay488, type FirstWaveFile, type Replay488File } from '/_102021_/l2/agentReplayDecision/build488.js';
import type { Replay486File } from '/_102021_/l2/agentReplayDecision/build486.js';
import type { Replay487File } from '/_102021_/l2/agentReplayDecision/build487.js';
import { packMessage, parseReplayRequest, replayFileIn } from '/_102021_/l2/agentReplayDecision/replayPack.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WAVE = JSON.parse(readFileSync(path.join(HERE, 'firstWave488.json'), 'utf8')) as FirstWaveFile;
const REPLAY486 = JSON.parse(readFileSync(path.join(HERE, 'replay486.json'), 'utf8')) as Replay486File;
const REPLAY487 = JSON.parse(readFileSync(path.join(HERE, 'replay487.json'), 'utf8')) as Replay487File;
const BUILT = buildReplay488(WAVE, REPLAY486, REPLAY487);
const SAVED = JSON.parse(readFileSync(path.join(HERE, 'replay488.json'), 'utf8')) as Replay488File;

const GESTOR = ['listFleetVehicles', 'listFleetVehiclesSummary', 'listVehicleOptions', 'listFleetVehiclesForMaintenance'];
const DRIVER = ['listAssignedVehicles', 'listAssignedVehicleOptions'];
const VR = ['getVehicleForEdit', 'getAssignedVehicleForRefueling'];
const ML = ['listDriversEligibleForAssignment', 'listFleetDrivers'];

void test('the catalog is the sixteen first-wave cases, and each purpose is that first reason', () => {
  assert.deepEqual(BUILT, SAVED);
  const first = new Map<string, string>();
  for (const row of WAVE.rows) if (!first.has(row.usecase)) first.set(row.usecase, row.reason);
  const catalog = BUILT.packs[0].state.catalog;
  assert.equal(catalog.length, 16);
  assert.deepEqual(catalog.map(item => item.name), [...first.keys()]);
  for (const item of catalog) assert.equal(item.purpose, first.get(item.name));
  const shared = catalog.find(item => item.name === 'listAssignedVehicles');
  assert.equal(shared?.serves.length, 2);
  assert.equal(shared?.kind, 'business');
});

void test('each request is one question of the other fifteen cases plus none, and the recall matches the groups', () => {
  const pack = BUILT.packs[0];
  assert.equal(pack.state.requests.length, 17);
  assert.equal(pack.questions.length, 17);
  const names = pack.state.catalog.map(item => item.name);
  const ask = 'Which use case, other than the one this request already has, is closest to this request?';
  pack.questions.forEach((question, index) => {
    const own = BUILT.cases[index].ownCase;
    assert.equal(question.options.length, 16);
    assert.equal(question.options.includes(own), false);
    assert.deepEqual(question.options, [...names.filter(name => name !== own), 'none']);
    assert.equal(question.instructions.endsWith(ask), true);
  });
  assert.deepEqual(pack.questions.map(item => item.id), pack.state.requests.map((_item, index) => `r4_${index}`));
  const byCase = new Map(BUILT.cases.map(item => [item.key, item.ownCase]));
  const recall = new Map(BUILT.recall.map(item => [item.key, item]));
  const grouped = [...REPLAY486.groups.VL.members, ...REPLAY486.groups.VR.members, ...REPLAY486.groups.ML.members];
  assert.deepEqual([...recall.keys()], grouped);
  for (const key of grouped) assert.equal(recall.get(key)?.ownCase, byCase.get(key));
  for (const item of BUILT.recall) {
    const own = item.ownCase;
    const expected = own === VR[0] || own === VR[1] ? VR : own === ML[0] || own === ML[1] ? ML : [...GESTOR, ...DRIVER];
    assert.deepEqual([...item.groupCases].sort(), expected.filter(name => name !== own).sort());
  }
  const sent = packMessage(pack);
  assert.equal(sent.includes('groupCases'), false);
  assert.equal(sent.includes('ownCase'), false);
  assert.equal(sent.includes('recall'), false);
});

void test('488 1 is the only pack, and a bare 488 or a pack outside 1 is refused', () => {
  const counts = { replay420: 4, replay485: 4, replay486: 2, replay488: 1 };
  assert.equal(replayFileIn('@@agentReplayDecision 488 1'), 'replay488');
  assert.deepEqual(parseReplayRequest('488 1', counts), { file: 'replay488', pack: 1 });
  assert.deepEqual(parseReplayRequest('@@agentReplayDecision 488 1', counts), { file: 'replay488', pack: 1 });
  for (const text of ['488', '488 0', '488 2']) assert.throws(() => parseReplayRequest(text, counts), /488 <pack>/u);
  assert.deepEqual(parseReplayRequest('486 1', counts), { file: 'replay486', pack: 1 });
});
