/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/filter4.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { BusinessUsecase } from '/_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.js';
import { candidatesFrom, FILTER_INSTRUCTIONS, FILTER_NONE, filterQuestions } from '/_102021_/l2/agentDefsL1/steps/stages/decide/filter4.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

interface ReplayCatalogItem { name: string; entity: string; kind: string; purpose: string; input: string; output: string }
interface ReplayPack { round: string; state: { needs: Array<{ key: string; entity: string }>; catalog: ReplayCatalogItem[] }; questions: Array<{ options: string[] }> }
interface ReplayFile { packs: ReplayPack[] }

void test('no business use case means no question and no candidates', () => {
  const requests = [{ key: 'home.open#list:Item', entity: 'Item' }];
  const pack = filterQuestions(requests, []);
  assert.deepEqual(pack.questions, []);
  const picked = candidatesFrom([], pack.questions);
  assert.deepEqual(picked.candidates, {});
  assert.deepEqual(picked.notes, []);
});

void test('the reference catalog asks one question per need, without the internals', () => {
  const replay = JSON.parse(readFileSync(path.join(HERE, 'fixtures/replay486.json'), 'utf8')) as ReplayFile;
  const round = replay.packs.find(item => item.round === 'R3');
  assert.ok(round);
  const internals = new Set(round.state.catalog.filter(item => item.kind === 'scope' || item.kind === 'rule').map(item => item.name));
  const catalog: BusinessUsecase[] = round.state.catalog.filter(item => item.kind === 'business').map(item => ({
    name: item.name,
    origin: [],
    purpose: item.purpose,
    input: item.input,
    output: item.output,
    entity: item.entity,
  }));
  const pack = filterQuestions(round.state.needs, catalog);
  assert.equal(pack.questions.length, round.questions.length);
  pack.questions.forEach((question, index) => {
    const need = round.state.needs[index];
    assert.equal(question.id, need?.key);
    assert.equal(question.instructions, FILTER_INSTRUCTIONS);
    assert.deepEqual(question.options, round.questions[index]?.options.filter(name => !internals.has(name)));
    assert.equal(question.options.at(-1), FILTER_NONE);
    assert.equal(question.options.some(name => internals.has(name)), false);
  });
});

void test('a case that already serves the request is left out of its options', () => {
  const catalog: BusinessUsecase[] = [
    { name: 'listItems', origin: ['home.open#list:Item'], purpose: '', input: '', output: '', entity: 'Item' },
    { name: 'getItem', origin: [], purpose: '', input: '', output: '', entity: 'Item' },
  ];
  const pack = filterQuestions([{ key: 'home.open#list:Item', entity: 'Item' }], catalog);
  assert.deepEqual(pack.questions[0]?.options, ['getItem', FILTER_NONE]);
});

void test('more than 20 options keeps the same entity first and always keeps none', () => {
  const catalog: BusinessUsecase[] = [];
  for (let index = 0; index < 25; index += 1) {
    catalog.push({ name: `case${index}`, origin: [], purpose: '', input: '', output: '', entity: index < 3 ? 'Item' : 'Other' });
  }
  const pack = filterQuestions([{ key: 'home.open#list:Item', entity: 'Item' }], catalog);
  const options = pack.questions[0]?.options ?? [];
  assert.equal(options.length, 20);
  assert.equal(options.at(-1), FILTER_NONE);
  assert.deepEqual(options.slice(0, 3), ['case0', 'case1', 'case2']);
});

void test('candidates are the three highest probabilities and a refusal is a note', () => {
  const questions = [{ id: 'home.open#list:Item', instructions: FILTER_INSTRUCTIONS, options: ['listItems', 'getItem', 'saveItem', FILTER_NONE] }];
  const picked = candidatesFrom([{ id: questions[0]?.id, index: 2, probabilities: [0.1, 0.2, 0.7, 0.9] }], questions);
  assert.deepEqual(picked.candidates['home.open#list:Item'], ['saveItem', 'getItem', 'listItems']);
  assert.deepEqual(picked.notes, []);
  const refused = candidatesFrom([{ id: questions[0]?.id, index: null, error: 'timeout' }], questions);
  assert.deepEqual(refused.candidates['home.open#list:Item'], []);
  assert.deepEqual(refused.notes, ['question home.open#list:Item was refused']);
});
