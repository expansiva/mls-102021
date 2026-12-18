/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAssignedVehicles.ts" enhancement="_blank"/>

import type { Ports } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';

export interface listAssignedVehiclesInput {
}

export interface listAssignedVehiclesOutput {
  vehicles: Veiculo[];
}

export async function listAssignedVehicles(input: listAssignedVehiclesInput, ports: Ports): Promise<listAssignedVehiclesOutput> {
/**
 * Reads vehicles assigned to the driver and derives their current mileage; does not write data.
 * Applies motoristaVeApenasVeiculosAtribuidos and
 * quilometragemAtualIgualKmPainelAbastecimentoMaisRecente.
 */
const assigned = await ports.veiculo.locate_byRole();
const vehicles = await Promise.all(assigned.map(async (vehicle) => {
  const refuelings = await ports.abastecimento.listByForeignKey("veiculoId", vehicle.id);
  const latest = refuelings.reduce<(typeof refuelings)[number] | undefined>(
    (current, row) => !current || row.data > current.data ? row : current,
    undefined
  );

  if (!latest && !vehicle.details.manutencaoFrota) return vehicle;

  const fleetDetails = { ...vehicle.details.manutencaoFrota };
  delete fleetDetails.quilometragemAtual;
  if (latest) fleetDetails.quilometragemAtual = latest.details.kmPainel;

  return {
    ...vehicle,
    details: { ...vehicle.details, manutencaoFrota: fleetDetails }
  };
}));
return { vehicles };
}
