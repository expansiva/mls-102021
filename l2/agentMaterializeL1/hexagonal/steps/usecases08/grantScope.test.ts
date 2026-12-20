/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/grantScope.test.ts" enhancement="_blank"/>

// d1_518: the data scope of a grant narrower than the organization is applied by the use case itself, with `input.actor`.
// The test imports the generated `.ts` of the module that has such a grant (the file, not a copy of its logic) and runs it on fake ports.

import assert from 'node:assert/strict';
import test from 'node:test';

import { listAssignedVehicles } from '/_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAssignedVehicles.js';

interface FakeVehicle { id: string; details: { manutencaoFrota: { motoristaId: string } } }

const vehicles: FakeVehicle[] = [
  { id: 'v-mine', details: { manutencaoFrota: { motoristaId: 'driver-1' } } },
  { id: 'v-other', details: { manutencaoFrota: { motoristaId: 'driver-2' } } },
];

const ports = {
  veiculo: { locate_byRole: async () => vehicles },
  abastecimento: { listByForeignKey: async () => [] },
};

const actor = (mdmId: string | null) => ({ actorId: 'motorista', userId: 'u-1', mdmId }) as never;

void test('d1_518 m0 a: a driver sees only the vehicles assigned to them', async () => {
  const out = await listAssignedVehicles({ actor: actor('driver-1') }, ports as never);
  assert.deepEqual(out.vehicles.map(vehicle => vehicle.id), ['v-mine']);
});

void test('d1_518 m0 a: an actor with no mdmId sees no vehicle', async () => {
  const out = await listAssignedVehicles({ actor: actor(null) }, ports as never);
  assert.deepEqual(out.vehicles, []);
});
