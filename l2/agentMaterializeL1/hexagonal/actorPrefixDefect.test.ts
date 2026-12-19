/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/actorPrefixDefect.test.ts" enhancement="_blank"/>

// d1_511 s1: the generated route is imported, not copied. The holder of the role still gets FORBIDDEN_ACTOR.

import assert from 'node:assert/strict';
import test from 'node:test';

import { AppError, type IRequestEnvelope } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { compras_painel_compras_autorizarSolicitacao } from '/_102047_/l1/compras/layer_1_external/http_controllers/painel_compras.js';
import { manutencaoFrota_cadastro_veiculos_cadastrarVeiculo } from '/_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/cadastro_veiculos.js';

function envelope(authorities: string[], params: Record<string, unknown>, scope: string[] = authorities): IRequestEnvelope {
  const runtime = {
    moduleData: { getTable: async () => ({}) },
    runInTransaction: async (cb: (data: unknown) => Promise<unknown>) => cb(runtime),
  };
  return {
    request: {
      routine: 'test',
      params,
      meta: { source: 'test', verifiedAuthorities: authorities },
    },
    ctx: {
      data: runtime,
      sessionContext: {
        actorScope: scope,
        businessContext: {},
      },
    },
  } as unknown as IRequestEnvelope;
}

test('d1_511 s1: Compras authorizeRequest refuses the holder of gerenteCompras', async () => {
  // d1_511 s1: defeito de hoje; o conserto do item 39 vira este esperado (a chamada passa do FORBIDDEN e falha adiante, na solicitação inexistente)
  await assert.rejects(
    () => compras_painel_compras_autorizarSolicitacao(envelope(
      ['compras:gerenteCompras'],
      { id: 'sol-1', version: 1, opcaoEscolhidaId: 'op-1' },
    )),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'FORBIDDEN_ACTOR');
      return true;
    },
  );
});

test('d1_511 s1: Frota registerVehicle refuses the holder of gestor', async () => {
  // d1_511 s1: defeito de hoje; o conserto do item 39 vira este esperado (a chamada passa do FORBIDDEN e falha adiante, na solicitação inexistente)
  await assert.rejects(
    () => manutencaoFrota_cadastro_veiculos_cadastrarVeiculo(envelope(
      ['manutencaoFrota:gestor'],
      { details: { identification: { name: 'Van' }, assetVehicle: { plate: 'ABC1D23', model: 'Van', year: 2020 } } },
    )),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'FORBIDDEN_ACTOR');
      return true;
    },
  );
});

test('d1_511 s1: a role the route does not list stops at ACTOR_NOT_ALLOWED', async () => {
  await assert.rejects(
    () => compras_painel_compras_autorizarSolicitacao(envelope(
      ['compras:comprador'],
      { id: 'sol-1', version: 1, opcaoEscolhidaId: 'op-1' },
    )),
    (error: unknown) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'ACTOR_NOT_ALLOWED');
      assert.equal(error.statusCode, 403);
      return true;
    },
  );
});

test('d1_511 s1: the cause is the prefix: with the same verified role and an unprefixed scope, the call gets past FORBIDDEN_ACTOR', async () => {
  // The route verifies `compras:gerenteCompras` and the use case reads `ctx.sessionContext.actorScope` as is. Only the scope changes here.
  await assert.rejects(
    () => compras_painel_compras_autorizarSolicitacao(envelope(
      ['compras:gerenteCompras'],
      { id: 'sol-1', version: 1, opcaoEscolhidaId: 'op-1' },
      ['gerenteCompras'],
    )),
    (error: unknown) => {
      assert.notEqual((error as { code?: string }).code, 'FORBIDDEN_ACTOR');
      return true;
    },
  );
});
