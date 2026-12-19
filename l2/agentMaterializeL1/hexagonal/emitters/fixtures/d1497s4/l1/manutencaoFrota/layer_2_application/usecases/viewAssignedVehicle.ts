/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/viewAssignedVehicle.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';

export interface viewAssignedVehicleInput {
  actor: SessionActor;
  veiculoId: string;
}

export interface viewAssignedVehicleOutput {
  details: {
    assetVehicle: {
      plate: string;
      model: string;
      year: number;
    };
    manutencaoFrota?: {
      quilometragemAtual?: number;
    };
  };
}

export async function viewAssignedVehicle(input: viewAssignedVehicleInput, ports: Ports): Promise<viewAssignedVehicleOutput> {
/**
 * Reads an assigned vehicle and derives its current mileage without writing data.
 * Applies motoristaVeApenasVeiculosAtribuidos and
 * quilometragemAtualIgualKmPainelAbastecimentoMaisRecente. There are no declared gaps.
 */
const veiculo = await ports.veiculo.read_byId(input.veiculoId);
if (!veiculo) {
  throw Object.assign(new Error("Vehicle not found."), { code: "veiculoNaoEncontrado" });
}

if (input.actor.mdmId === null || veiculo.details.manutencaoFrota?.motoristaId !== input.actor.mdmId) {
  throw Object.assign(new Error("The vehicle is not assigned to the authenticated driver."), { code: "veiculoNaoAtribuidoAoMotorista" });
}

const abastecimentos = await ports.abastecimento.listByForeignKey("veiculoId", input.veiculoId);
let maisRecente: (typeof abastecimentos)[number] | undefined;
for (const abastecimento of abastecimentos) {
  if (!maisRecente || abastecimento.data > maisRecente.data) {
    maisRecente = abastecimento;
  }
}

return {
  details: {
    assetVehicle: {
      plate: veiculo.details.assetVehicle!.plate,
      model: veiculo.details.assetVehicle!.model,
      year: veiculo.details.assetVehicle!.year,
    },
    ...(maisRecente ? { manutencaoFrota: { quilometragemAtual: maisRecente.details.kmPainel } } : {}),
  },
};
}
