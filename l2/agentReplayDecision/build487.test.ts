/// <mls fileReference="_102021_/l2/agentReplayDecision/build487.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { Replay486File } from '/_102021_/l2/agentReplayDecision/build486.js';
import { buildReplay487, readContract, type Replay487File } from '/_102021_/l2/agentReplayDecision/build487.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPLAY486 = JSON.parse(readFileSync(path.join(HERE, 'replay486.json'), 'utf8')) as Replay486File;
const SAVED = JSON.parse(readFileSync(path.join(HERE, 'replay487.json'), 'utf8')) as Replay487File;
const BUILT = buildReplay487(REPLAY486, page => readContract(REPLAY486.source, page));

const MUST: Record<string, string[]> = {
  'inicio_motorista.listarVeiculosAtribuidos#veiculosAtribuidos': ['consultarVeiculosAtribuidos'],
  'meus_veiculos_selecao.listarVeiculosAtribuidos#veiculosAtribuidos': ['consultarVeiculosAtribuidos'],
  'veiculo_atribuido.listVeiculo#opcoesVeiculosAtribuidos': ['consultarVeiculosAtribuidos'],
  'veiculo_atribuido.carregarVeiculoAtribuido#conferenciaVeiculoAtribuido': ['consultarVeiculosAtribuidos'],
  'veiculo_atribuido.salvarAbastecimento#registroAbastecimento': ['registrarAbastecimento'],
};

void test('the seventeen needs keep their text and mustCall is the scope of that entity', () => {
  assert.deepEqual(SAVED, BUILT);
  assert.equal(SAVED.requests.length, 17);
  const needs = REPLAY486.packs.find(item => item.round === 'R1')?.state.needs ?? [];
  assert.equal(needs.length, 17);
  SAVED.requests.forEach((request, index) => {
    const { mustCall, ...text } = request;
    assert.equal(JSON.stringify(text), JSON.stringify(needs[index]));
    assert.deepEqual(mustCall, MUST[request.key] ?? []);
  });
  const named = new Set(SAVED.internals.map(item => item.name));
  for (const request of SAVED.requests) for (const name of request.mustCall) assert.equal(named.has(name), true);
  assert.equal('groups' in SAVED, false);
  assert.equal('accepted' in SAVED, false);
  assert.equal('key' in SAVED, false);
});
