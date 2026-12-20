/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/derivedRule.test.ts" enhancement="_blank"/>

// d1_519: a field marked derived whose rule is in the L4 does not come in the port record; the use case that returns it applies the rule.
// The test imports the generated `.ts` of the module that has such a field (the file, not a copy of its logic) and runs it on fake ports.

import assert from 'node:assert/strict';
import test from 'node:test';

import { viewVehicleMaintenance } from '/_102047_/l1/manutencaoFrota/layer_2_application/usecases/viewVehicleMaintenance.js';

const vehicle = { id: 'v-1', version: 1, details: { manutencaoFrota: { motoristaId: 'driver-1' } } };
const refuelings = [
  { id: 'a-1', veiculoId: 'v-1', data: '2026-01-01', details: { kmPainel: 80 } },
  { id: 'a-2', veiculoId: 'v-1', data: '2026-02-01', details: { kmPainel: 100 } },
];
const plans = [{ id: 'p-1', details: { periodicidade: { tipo: 'km' }, kmProximaPreventiva: 50 } }];

const ports = {
  veiculo: { read_byId: async () => vehicle },
  planoManutencao: { listByForeignKey: async () => plans },
  ordemManutencao: { listByForeignKey: async () => [] },
  abastecimento: { listByForeignKey: async () => refuelings },
};

const actor = { actorId: 'gestor', userId: 'u-1', mdmId: null, roles: ['gestor'] } as never;

void test('d1_519 m0 a: the current mileage is the panel mileage of the most recent refueling', async () => {
  const out = await viewVehicleMaintenance({ veiculoId: 'v-1', actor }, ports as never);
  assert.equal(out.veiculo.details.manutencaoFrota?.quilometragemAtual, 100);
});

void test('d1_519 m0 a: the km plan past its next preventive km is in the warning', async () => {
  const out = await viewVehicleMaintenance({ veiculoId: 'v-1', actor }, ports as never);
  assert.equal(out.avisoPreventiva.length, 1);
});
