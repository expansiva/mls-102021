/// <mls fileReference="_102021_/l2/agentReplayReasoning/agentReplayReasoning.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { candidatesFromAnswers, type CandidateRaw } from '/_102021_/l2/agentReplayReasoning/candidates486.js';
import { candidatesFromAnswers488 } from '/_102021_/l2/agentReplayReasoning/candidates488.js';
import { parseReasoningRequest } from '/_102021_/l2/agentReplayReasoning/agentReplayReasoning.js';
import { checkCandidates488, checkDecisionForm, formCall, checkDecisions, reasoningMessage, reasoningState, waveCall, writeDecisionParameters, type FormReplay, type FormRequest, type ReasoningReplay, type ReasoningState } from '/_102021_/l2/agentReplayReasoning/reasoningPack.js';
import type { Replay488File } from '/_102021_/l2/agentReplayDecision/build488.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPLAY = JSON.parse(readFileSync(path.join(HERE, '../agentReplayDecision/replay486.json'), 'utf8')) as ReasoningReplay;

function probabilities(options: string[], high: string[]): number[] {
  return options.map(name => (high.includes(name) ? 0.2 : name === 'none' ? 0.9 : 0.01));
}

void test('the three best names leave none out, and a touched entity outside those three is added when it has a catalog entry', () => {
  const pack = REPLAY.packs.find(item => item.round === 'R3');
  assert.ok(pack);
  const sheet = REPLAY.needs.find(item => item.touches.length === 3);
  assert.ok(sheet);
  const index = pack.state.needs.findIndex(need => need.key === sheet.needKey);
  const question = pack.questions[index];
  const plan = pack.state.catalog.find(item => item.entity === 'PlanoManutencao');
  assert.ok(plan);
  const vehicle = question.options.filter(name => pack.state.catalog.some(item => item.name === name && item.entity === 'Veiculo')).slice(0, 3);
  assert.ok(!vehicle.includes(plan.name));
  const raw: CandidateRaw = {
    answers: pack.questions.map(item => ({
      id: item.id,
      probabilities: item.id === question.id ? probabilities(item.options, vehicle) : probabilities(item.options, item.options.slice(0, 3)),
    })),
  };
  const sheetProb = raw.answers?.find(item => item.id === question.id);
  const planAt = question.options.indexOf(plan.name);
  if (sheetProb?.probabilities) sheetProb.probabilities[planAt] = 0.05;
  const names = candidatesFromAnswers(REPLAY, raw, 'R3')[sheet.needKey];
  assert.deepEqual(names.slice(0, 3), vehicle);
  assert.equal(names.includes('none'), false);
  assert.equal(names.includes(plan.name), true);
  assert.equal(names.some(name => pack.state.catalog.find(item => item.name === name)?.entity === 'OrdemManutencao'), false);
});

void test('a vehicle call carries only that entity, only the catalog entries its candidates name, and none of the answer key', () => {
  const pack = REPLAY.packs.find(item => item.round === 'R3');
  assert.ok(pack);
  const candidates: Record<string, string[]> = {};
  for (const need of pack.state.needs) {
    if (need.entity !== 'Veiculo') continue;
    const named = pack.state.catalog.find(item => item.entity === need.entity);
    assert.ok(named);
    candidates[need.key] = [named.name];
  }
  const state = reasoningState(REPLAY, candidates, 'R3', 'Veiculo');
  assert.ok(state.requests.length > 0);
  assert.ok(state.requests.every(item => item.entity === 'Veiculo'));
  assert.equal(state.requests.length, pack.state.needs.filter(need => need.entity === 'Veiculo').length);
  const named = new Set(state.requests.flatMap(item => item.candidates));
  assert.deepEqual(state.catalog.map(item => item.name), pack.state.catalog.filter(item => named.has(item.name)).map(item => item.name));
  const sent = JSON.parse(reasoningMessage(state)) as Record<string, unknown>;
  assert.deepEqual(Object.keys(sent), ['requests', 'catalog']);
  assert.equal('groups' in sent, false);
  assert.equal('accepted' in sent, false);
  assert.equal(JSON.stringify(sent).includes('"accepted"'), false);
});

void test('the sheet request names candidates from every touched entity that has a catalog entry', () => {
  const pack = REPLAY.packs.find(item => item.round === 'R3');
  assert.ok(pack);
  const sheet = REPLAY.needs.find(item => item.touches.length === 3);
  assert.ok(sheet);
  const byEntity = new Map<string, string>();
  for (const entity of sheet.touches) {
    const found = pack.state.catalog.find(item => item.entity === entity);
    if (found) byEntity.set(entity, found.name);
  }
  assert.deepEqual([...byEntity.keys()].sort(), ['PlanoManutencao', 'Veiculo']);
  const sheetNeed = pack.state.needs.find(item => item.key === sheet.needKey);
  assert.ok(sheetNeed);
  const state = reasoningState(REPLAY, { [sheet.needKey]: [...byEntity.values()] }, 'R3', sheetNeed.entity);
  const request = state.requests.find(item => item.key === sheet.needKey);
  assert.ok(request);
  const entities = request.candidates.map(name => state.catalog.find(item => item.name === name)?.entity);
  assert.deepEqual(entities.sort(), ['PlanoManutencao', 'Veiculo']);
});

void test('checkDecisions reports a missing key, a reuse that is not a candidate, and a new name taken from the candidates', () => {
  const request: ReasoningState = {
    requests: [
      { key: 'a', entity: 'Asset', purpose: '', params: [], wants: [], writes: false, rules: [], candidates: ['listAssets'] },
      { key: 'b', entity: 'Asset', purpose: '', params: [], wants: [], writes: false, rules: [], candidates: ['getAsset'] },
    ],
    catalog: [
      { name: 'listAssets', entity: 'Asset', kind: 'business', purpose: '', input: '', output: '' },
      { name: 'getAsset', entity: 'Asset', kind: 'business', purpose: '', input: '', output: '' },
    ],
  };
  const errors = checkDecisions(request, {
    decisions: [
      { key: 'a', kind: 'reuse', usecase: 'other', reason: 'because' },
      { key: 'a', kind: 'new', usecase: 'listAssets', reason: 'because' },
    ],
  });
  assert.ok(errors.some(item => item.includes('not a candidate')));
  assert.ok(errors.some(item => item.includes('repeated')));
  assert.ok(errors.some(item => item.includes('already a candidate') || item.includes('catalog')));
  assert.ok(errors.some(item => item.startsWith('b:') && item.includes('missing')));
});

void test('the invocation rejects an unknown round and an unknown entity', () => {
  assert.deepEqual(parseReasoningRequest('@@agentReplayReasoning R3 Veiculo'), { round: 'R3', entity: 'Veiculo' });
  assert.deepEqual(parseReasoningRequest('487 Veiculo'), { round: '487', entity: 'Veiculo' });
  assert.deepEqual(parseReasoningRequest('@@agentReplayReasoning 488 Veiculo'), { round: '488', entity: 'Veiculo' });
  assert.throws(() => parseReasoningRequest('@@agentReplayReasoning R2 Veiculo'), /@@agentReplayReasoning <R1\|R3>/u);
  assert.throws(() => parseReasoningRequest('@@agentReplayReasoning R1 Pessoa'), /@@agentReplayReasoning <R1\|R3>/u);
  assert.throws(() => parseReasoningRequest('@@agentReplayReasoning R3'), /@@agentReplayReasoning <R1\|R3>/u);
  assert.throws(() => parseReasoningRequest('487'), /@@agentReplayReasoning <R1\|R3>/u);
  assert.throws(() => parseReasoningRequest('487 Foo'), /@@agentReplayReasoning <R1\|R3>/u);
});

const ASSET: FormRequest[] = [
  {
    key: 'home.openList#one',
    entity: 'Asset',
    purpose: 'list',
    params: [],
    wants: [],
    writes: false,
    rules: [],
    mustCall: ['keepOwn'],
    callableInternals: [
      { name: 'keepOwn', kind: 'scope', purpose: 'keep the actor rows', input: 'records', output: 'visible' },
      { name: 'keepOther', kind: 'scope', purpose: 'keep another set', input: 'records', output: 'visible' },
    ],
  },
  {
    key: 'home.openOne#two',
    entity: 'Asset',
    purpose: 'read',
    params: [],
    wants: [],
    writes: false,
    rules: [],
    mustCall: [],
    callableInternals: [
      { name: 'keepOwn', kind: 'scope', purpose: 'keep the actor rows', input: 'records', output: 'visible' },
      { name: 'keepOther', kind: 'scope', purpose: 'keep another set', input: 'records', output: 'visible' },
    ],
  },
];

void test('checkDecisionForm marks a reused internal, a missing scope, an extra scope, and a new name off the form', () => {
  const errors = checkDecisionForm(ASSET, [
    { key: 'home.openList#one', kind: 'reuse', usecase: 'keepOwn', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openOne#two', kind: 'extend', usecase: 'keepOther', calls: [], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: [], reason: 'because' },
    { key: 'home.openOne#two', kind: 'new', usecase: 'listItems', calls: ['keepOther'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'list items', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'ListItems', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'home', calls: ['keepOwn'], reason: 'because' },
    { key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls: ['keepOwn'], reason: 'because' },
  ]);
  assert.equal(errors.filter(item => item.rule === 'i').length, 2);
  assert.ok(errors.some(item => item.rule === 'ii' && item.message.includes('missing')));
  assert.ok(errors.some(item => item.rule === 'ii' && item.message.includes('keepOther')));
  assert.ok(errors.some(item => item.rule === 'iii' && item.message.includes('list items')));
  assert.ok(errors.some(item => item.rule === 'iii' && item.message.includes('ListItems')));
  assert.ok(errors.some(item => item.rule === 'iii' && item.message.includes('home')));
  assert.equal(errors.some(item => item.rule === 'iii' && item.message.includes('listItems')), false);
});

function schemaNode(schema: Record<string, unknown>, value: unknown): boolean {
  if (schema.enum && !(schema.enum as unknown[]).includes(value)) return false;
  if (schema.type === 'string') return typeof value === 'string';
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return false;
    const items = schema.items as Record<string, unknown>;
    return value.every(item => schemaNode(items, item));
  }
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    const properties = schema.properties as Record<string, Record<string, unknown>>;
    if (schema.additionalProperties === false && Object.keys(record).some(key => !properties[key])) return false;
    for (const name of schema.required as string[]) if (!(name in record)) return false;
    return Object.entries(record).every(([key, item]) => !properties[key] || schemaNode(properties[key], item));
  }
  return true;
}

void test('writeDecision rejects a calls name that is not an internal of the call', () => {
  const schema = writeDecisionParameters(['home.openList#one'], ['keepOwn']) as Record<string, unknown>;
  const row = (calls: string[]) => ({ decisions: [{ key: 'home.openList#one', kind: 'new', usecase: 'listItems', calls, reason: 'because' }] });
  assert.equal(schemaNode(schema, row(['keepOwn'])), true);
  assert.equal(schemaNode(schema, row(['keepOther'])), false);
  assert.equal(schemaNode(schema, row([])), true);
});

void test('a 487 call carries one entity, its internals, and none of the answer key', () => {
  const replay = JSON.parse(readFileSync(path.join(HERE, '../agentReplayDecision/replay487.json'), 'utf8')) as FormReplay;
  const state = formCall(replay, 'Veiculo');
  assert.ok(state.requests.length > 0);
  assert.ok(state.requests.every(item => item.entity === 'Veiculo'));
  assert.equal(state.requests.length, replay.requests.filter(item => item.entity === 'Veiculo').length);
  const own = new Set(replay.internals.filter(item => item.entity === 'Veiculo').map(item => item.name));
  for (const request of state.requests) {
    assert.deepEqual(request.callableInternals.map(item => item.name), [...own]);
    assert.equal(request.callableInternals.every(item => !('entity' in item)), true);
  }
  const sent = JSON.parse(reasoningMessage(state)) as Record<string, unknown>;
  assert.deepEqual(Object.keys(sent), ['requests']);
  assert.equal('groups' in sent, false);
  assert.equal('accepted' in sent, false);
  assert.equal('key' in sent, false);
  assert.equal(JSON.stringify(sent).includes('gabarito'), false);
});

void test('candidates are the own case plus the three highest options of that question, never none', () => {
  const replay = JSON.parse(readFileSync(path.join(HERE, '../agentReplayDecision/replay488.json'), 'utf8')) as Replay488File;
  const questions = replay.packs[0].questions;
  const expected = new Map<string, string[]>();
  const raw = {
    answers: questions.map((question, request) => {
      const choices = question.options.filter(name => name !== 'none');
      const start = request % (choices.length - 2);
      const top = [choices[start], choices[start + 1], choices[start + 2]];
      const probabilities = question.options.map(name => {
        const rank = top.indexOf(name);
        return rank === -1 ? 0.01 : 0.9 - rank * 0.1;
      });
      if (request === 0) probabilities[1] = probabilities[0];
      const row = replay.cases[request];
      const tied = request === 0 ? [row.ownCase, question.options[0], question.options[1], question.options[2]] : [row.ownCase, ...top];
      expected.set(row.key, tied);
      return { id: question.id, probabilities };
    }),
  };
  const candidates = candidatesFromAnswers488(replay, raw);
  for (const [key, names] of Object.entries(candidates)) {
    assert.deepEqual(names, expected.get(key));
    assert.equal(names.includes('none'), false);
  }
});

void test('a second-wave call keeps one entity and only its candidates', () => {
  const replay = JSON.parse(readFileSync(path.join(HERE, '../agentReplayDecision/replay488.json'), 'utf8')) as Replay488File;
  const form = JSON.parse(readFileSync(path.join(HERE, '../agentReplayDecision/replay487.json'), 'utf8')) as FormReplay;
  const candidates = Object.fromEntries(replay.cases.map(item => [item.key, [item.ownCase]]));
  const state = waveCall(form, replay.packs[0].state.catalog, candidates, 'Veiculo');
  assert.ok(state.requests.length > 0);
  assert.ok(state.requests.every(item => item.entity === 'Veiculo'));
  assert.equal(state.requests.length, form.requests.filter(item => item.entity === 'Veiculo').length);
  const named = new Set(state.requests.flatMap(item => item.candidates));
  assert.deepEqual(state.catalog.map(item => item.name), replay.packs[0].state.catalog.filter(item => named.has(item.name)).map(item => item.name));
  const sent = reasoningMessage(state);
  assert.equal(sent.includes('groupCases'), false);
  assert.equal(sent.includes('ownCase'), false);
  assert.equal(sent.includes('recall'), false);
  const row = state.requests[0];
  const errors = checkCandidates488(state.requests, [
    { key: row.key, kind: 'reuse', usecase: 'not-a-candidate', reason: 'because' },
    { key: row.key, kind: 'extend', usecase: row.candidates[0], reason: 'because' },
  ]);
  assert.equal(errors.filter(item => item.rule === 'iv').length, 1);
});

void test('module name and route ids stay in the replay file', () => {
  const moduleName = String(REPLAY.source ?? '').split(':')[1]?.split('/')[1] ?? '';
  const routes = [...new Set(REPLAY.needs.map(item => item.needKey.split('#')[0]).filter(item => item.includes('.')))];
  assert.ok(moduleName.length > 2, 'module name');
  assert.ok(routes.length > 2, 'routes');
  const banned = [moduleName, ...routes];
  const hits: string[] = [];
  for (const name of readdirSync(HERE)) {
    if (name.endsWith('.test.ts') || name.endsWith('.html') || name.endsWith('.defs.ts') || name.endsWith('.json')) continue;
    const text = readFileSync(path.join(HERE, name), 'utf8');
    for (const token of banned) if (text.includes(token)) hits.push(`${name}: ${token}`);
  }
  assert.deepEqual(hits, []);
});
