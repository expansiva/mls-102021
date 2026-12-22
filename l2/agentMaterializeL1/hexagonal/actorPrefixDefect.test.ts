/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/actorPrefixDefect.test.ts" enhancement="_blank"/>

// d1_511: the generated route runs as written; one of the two modules is read from a frozen copy (fixtures/comprasCopy). The route passes the actor it verified (input.actor), so the holder of the role gets past the role check of the use case.

import assert from 'node:assert/strict';
import test from 'node:test';

import { AppError, type IRequestEnvelope } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import { compras_painel_compras_autorizarSolicitacao } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/http_controllers/painel_compras.js';
import { manutencaoFrota_cadastro_veiculos_cadastrarVeiculo } from '/_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/cadastro_veiculos.js';

function envelope(authorities: string[], params: Record<string, unknown>): IRequestEnvelope {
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
        actorScope: authorities,
        businessContext: {},
      },
    },
  } as unknown as IRequestEnvelope;
}

test('d1_511 s5: Compras authorizeRequest lets the holder of gerenteCompras past the role check', async () => {
  await assert.rejects(
    () => compras_painel_compras_autorizarSolicitacao(envelope(
      ['compras:gerenteCompras'],
      { id: 'sol-1', version: 1, opcaoEscolhidaId: 'op-1' },
    )),
    (error: unknown) => {
      // The call fails later on the fake transaction; what matters is that the role check did not refuse the holder.
      assert.notEqual((error as { code?: string }).code, 'FORBIDDEN_ACTOR');
      return true;
    },
  );
});

test('d1_511 s5: Frota registerVehicle lets the holder of gestor past the role check', async () => {
  await assert.rejects(
    () => manutencaoFrota_cadastro_veiculos_cadastrarVeiculo(envelope(
      ['manutencaoFrota:gestor'],
      { details: { identification: { name: 'Van' }, assetVehicle: { plate: 'ABC1D23', model: 'Van', year: 2020 } } },
    )),
    (error: unknown) => {
      // The call fails later on the fake transaction; what matters is that the role check did not refuse the holder.
      assert.notEqual((error as { code?: string }).code, 'FORBIDDEN_ACTOR');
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
