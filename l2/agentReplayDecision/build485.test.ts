/// <mls fileReference="_102021_/l2/agentReplayDecision/build485.test.ts" enhancement="_blank"/>

// l1_d1_485 s1 r1: 4 x 17 questions (R1, R2, R2b, R3). R2b copies R2 except the split sentence.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildReplay485, readFase3FromGit, type Replay485File } from '/_102021_/l2/agentReplayDecision/build485.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAVED = JSON.parse(readFileSync(path.join(HERE, 'replay485.json'), 'utf8')) as Replay485File;
const BUILT = buildReplay485(readFase3FromGit());
const ID = /^[A-Za-z0-9_-]{1,64}$/u;

void test('four rounds, 17 questions each, options in range, and the key points at a real option', () => {
  assert.deepEqual(SAVED, BUILT);
  assert.equal(SAVED.schemaVersion, '485');
  assert.deepEqual(SAVED.packs.map(pack => pack.round), ['R1', 'R2', 'R2b', 'R3']);
  assert.equal(SAVED.packs.length, 4);
  const ids = new Set<string>();
  for (const pack of SAVED.packs) {
    assert.equal(pack.questions.length, 17);
    assert.deepEqual(Object.keys(JSON.parse(JSON.stringify({ state: pack.state, questions: pack.questions }))), ['state', 'questions']);
    for (const question of pack.questions) {
      assert.match(question.id, ID);
      assert.equal(ids.has(question.id), false);
      ids.add(question.id);
      assert.ok(question.options.length >= 2 && question.options.length <= 20, question.id);
      assert.ok(question.instructions.includes('Need '), question.id);
    }
  }
  assert.equal(SAVED.key.length, 68);
  const questions = new Map(SAVED.packs.flatMap(pack => pack.questions.map(question => [question.id, question])));
  for (const item of SAVED.key) {
    const question = questions.get(item.id);
    assert.ok(question, item.id);
    assert.ok(item.accepted.length >= 1, item.id);
    assert.equal(item.goldIndex, item.accepted[0], item.id);
    for (const index of item.accepted) assert.equal(typeof question.options[index], 'string', item.id);
    const sent = JSON.stringify({ state: SAVED.packs.find(pack => pack.round === item.round)!.state, questions: SAVED.packs.find(pack => pack.round === item.round)!.questions });
    assert.equal(sent.includes('goldIndex'), false);
    assert.equal(sent.includes('"accepted"'), false);
  }
});

void test('each need field in state is the fase3 value, and the entity comes from the gabarito', () => {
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
      assert.ok(need.entity.length > 0);
    });
  }
  const ficha = SAVED.packs[0].state.needs.find(need => need.key.endsWith('#fichaManutencaoVeiculo'));
  assert.equal(ficha?.entity, 'Veiculo');
});

void test('r2b copies r2 options and the answer key, and drops the split sentence', () => {
  const forbidden = 'The actor, paging or the fields shown are not a reason to split.';
  const r2 = SAVED.packs.find(pack => pack.round === 'R2');
  const r2b = SAVED.packs.find(pack => pack.round === 'R2b');
  assert.ok(r2 && r2b);
  assert.deepEqual(r2b.state, r2.state);
  assert.equal(r2.questions.length, 17);
  for (let index = 0; index < r2.questions.length; index += 1) {
    const left = r2.questions[index];
    const right = r2b.questions[index];
    assert.equal(right.id, `r2b_${index}`);
    assert.deepEqual(right.options, left.options);
    assert.equal(right.instructions.includes(forbidden), false);
    assert.equal(right.instructions, left.instructions.replace(` ${forbidden}`, ''));
    assert.equal(right.instructions.endsWith(' '), false);
    const leftKey = SAVED.key.find(item => item.id === left.id);
    const rightKey = SAVED.key.find(item => item.id === right.id);
    assert.ok(leftKey && rightKey);
    assert.equal(rightKey.round, 'R2b');
    assert.equal(rightKey.needKey, leftKey.needKey);
    assert.equal(rightKey.group, leftKey.group);
    assert.equal(rightKey.goldIndex, leftKey.goldIndex);
    assert.deepEqual(rightKey.accepted, leftKey.accepted);
  }
});
