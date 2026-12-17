/// <mls fileReference="_102021_/l2/agentReplayReasoning/agentReplayReasoning.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { candidatesFromAnswers, type CandidateRaw } from '/_102021_/l2/agentReplayReasoning/candidates486.js';
import { parseReasoningRequest } from '/_102021_/l2/agentReplayReasoning/agentReplayReasoning.js';
import { checkDecisions, reasoningMessage, reasoningState, type ReasoningReplay, type ReasoningState } from '/_102021_/l2/agentReplayReasoning/reasoningPack.js';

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
  const state = reasoningState(REPLAY, { [sheet.needKey]: [...byEntity.values()] }, 'R3', sheet.entity);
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
  assert.throws(() => parseReasoningRequest('@@agentReplayReasoning R2 Veiculo'), /@@agentReplayReasoning <R1\|R3>/u);
  assert.throws(() => parseReasoningRequest('@@agentReplayReasoning R1 Pessoa'), /@@agentReplayReasoning <R1\|R3>/u);
  assert.throws(() => parseReasoningRequest('@@agentReplayReasoning R3'), /@@agentReplayReasoning <R1\|R3>/u);
});

void test('module name and route ids stay in the replay file', () => {
  const moduleName = String(REPLAY.source ?? '').split(':')[1]?.split('/')[1] ?? '';
  const routes = [...new Set(REPLAY.needs.map(item => item.needKey.split('#')[0]).filter(item => item.includes('.')))];
  assert.ok(moduleName.length > 2, 'module name');
  assert.ok(routes.length > 2, 'routes');
  const banned = [moduleName, ...routes];
  const hits: string[] = [];
  for (const name of readdirSync(HERE)) {
    if (name.endsWith('.test.ts') || name.endsWith('.html') || name.endsWith('.defs.ts')) continue;
    const text = readFileSync(path.join(HERE, name), 'utf8');
    for (const token of banned) if (text.includes(token)) hits.push(`${name}: ${token}`);
  }
  assert.deepEqual(hits, []);
});
