/// <mls fileReference="_102021_/l2/agentReplayDecision/build486.test.ts" enhancement="_blank"/>

// l1_d1_486 s1a: two packs (R1, R3), 17 questions each. The answer key, the touches and the partitions stay out of the request.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildReplay486, type Replay486File } from '/_102021_/l2/agentReplayDecision/build486.js';
import { readFase3FromGit } from '/_102021_/l2/agentReplayDecision/build485.js';
import { packMessage, parseReplayRequest } from '/_102021_/l2/agentReplayDecision/replayPack.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAVED = JSON.parse(readFileSync(path.join(HERE, 'replay486.json'), 'utf8')) as Replay486File;
const BUILT = buildReplay486(readFase3FromGit());

void test('two rounds, 17 questions each, and every accepted name is an option or a catalog name', () => {
  assert.deepEqual(SAVED, BUILT);
  assert.equal(SAVED.schemaVersion, '486');
  assert.deepEqual(SAVED.packs.map(pack => [pack.round, pack.pack]), [['R1', 1], ['R3', 2]]);
  assert.equal(SAVED.key.length, 34);
  const questions = new Map(SAVED.packs.flatMap(pack => pack.questions.map(question => [question.id, question])));
  for (const pack of SAVED.packs) {
    assert.equal(pack.questions.length, 17);
    const names = pack.state.catalog.map(item => item.name);
    for (const question of pack.questions) {
      assert.equal(question.instructions, `Need ${pack.state.needs[pack.questions.indexOf(question)].key}. Which available use case is closest to this request?`);
      assert.deepEqual(question.options, [...names, 'none']);
      assert.ok(question.options.length >= 2 && question.options.length <= 20, question.id);
    }
  }
  assert.equal(SAVED.packs[0].questions[0].options.length, 4);
  assert.equal(SAVED.packs[1].questions[0].options.length, 12);
  for (const item of SAVED.key) {
    const question = questions.get(item.id);
    assert.ok(question, item.id);
    const known = item.round === 'R1' ? SAVED.packs[0].state.catalog.map(entry => entry.name) : question.options;
    for (const name of item.accepted) assert.ok(known.includes(name), item.id);
  }
});

void test('each need field in state is the fase3 value, and the sheet touches three entities', () => {
  const raw = readFase3FromGit();
  const fromFile: Array<{ key: string; purpose: unknown; params: unknown; wants: unknown; writes: unknown; rules: unknown }> = [];
  for (const route of raw.routes ?? []) {
    if (route.status !== 'accepted') continue;
    for (const need of route.needs ?? []) {
      const routeName = String(route.routeId ?? '').split('.').pop();
      fromFile.push({ key: `${route.page}.${routeName}#${String(need.needId)}`, purpose: need.purpose, params: need.params, wants: need.wants, writes: need.writes, rules: need.rules });
    }
  }
  for (const pack of SAVED.packs) {
    assert.equal(pack.state.needs.length, fromFile.length);
    pack.state.needs.forEach((need, index) => {
      const source = fromFile[index];
      assert.equal(need.key, source.key);
      assert.equal(JSON.stringify(need.purpose), JSON.stringify(source.purpose));
      assert.equal(JSON.stringify(need.params), JSON.stringify(source.params));
      assert.equal(JSON.stringify(need.wants), JSON.stringify(source.wants));
      assert.equal(JSON.stringify(need.writes), JSON.stringify(source.writes));
      assert.equal(JSON.stringify(need.rules), JSON.stringify(source.rules));
    });
  }
  const ficha = SAVED.needs.find(need => need.needKey.endsWith('#fichaManutencaoVeiculo'));
  assert.deepEqual(ficha?.touches, ['Veiculo', 'PlanoManutencao', 'OrdemManutencao']);
  for (const need of SAVED.needs) {
    if (need === ficha) continue;
    assert.deepEqual(need.touches, [need.entity], need.needKey);
  }
});

void test('accepted partitions of VL cover the 7 lists and those of VR cover the 2', () => {
  const flat = (parts: string[][][]): string[][] => parts.map(part => part.flat().sort());
  const vl = SAVED.groups.VL;
  const vr = SAVED.groups.VR;
  assert.equal(vl.members.length, 7);
  assert.equal(vl.partitions.length, 2);
  assert.deepEqual(flat(vl.partitions)[0], [...vl.members].sort());
  assert.equal(vl.partitions[1].length, 2);
  assert.deepEqual(vl.partitions[1].flat().sort(), [...vl.members].sort());
  assert.deepEqual(vl.partitions[1].map(cluster => cluster.length).sort(), [3, 4]);
  assert.equal(vr.members.length, 2);
  assert.equal(vr.partitions.length, 2);
  assert.deepEqual(flat(vr.partitions)[0], [...vr.members].sort());
  assert.deepEqual(vr.partitions[1].map(cluster => cluster.length), [1, 1]);
  for (const [name, group] of Object.entries(SAVED.groups)) {
    if (name === 'VL' || name === 'VR') continue;
    assert.equal(group.partitions.length, 1, name);
  }
  const driver = SAVED.key.filter(item => item.round === 'R1' && item.accepted.length > 0);
  assert.equal(driver.length, 3);
  assert.deepEqual(driver.map(item => item.accepted), [['consultarVeiculosAtribuidos'], ['consultarVeiculosAtribuidos'], ['consultarVeiculosAtribuidos']]);
});

void test('486 <n> selects replay486, and the request omits the key, the touches and the partitions', () => {
  const counts = { replay420: 4, replay485: 4, replay486: 2 };
  assert.deepEqual(parseReplayRequest('486 2', counts), { file: 'replay486', pack: 2 });
  assert.deepEqual(parseReplayRequest('@@agentReplayDecision 486 2', counts), { file: 'replay486', pack: 2 });
  for (const text of ['486', '486 0', '486 3']) assert.throws(() => parseReplayRequest(text, counts), /486 <pack>/u);
  for (const pack of SAVED.packs) {
    const sent = JSON.parse(packMessage(pack)) as Record<string, unknown>;
    assert.equal('key' in sent, false);
    assert.equal('needs' in sent, false);
    assert.equal('groups' in sent, false);
    assert.equal(JSON.stringify(sent).includes('touches'), false);
    assert.equal(JSON.stringify(sent).includes('partitions'), false);
    assert.equal(JSON.stringify(sent).includes('"accepted"'), false);
  }
});
