/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/viewVehicleMaintenance.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { OrdemManutencao } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.js';
import type { PlanoManutencao } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/PlanoManutencao.js';

export interface viewVehicleMaintenanceInput {
  actor: SessionActor;
  veiculoId: string;
}

export interface viewVehicleMaintenanceOutput {
  id: string;
  plate: string;
  model: string;
  year: number;
  quilometragemAtual?: number;
  avisoPreventiva: PlanoManutencao[];
  planos: PlanoManutencao[];
  ordens: OrdemManutencao[];
}

export async function viewVehicleMaintenance(input: viewVehicleMaintenanceInput, ports: Ports): Promise<viewVehicleMaintenanceOutput> {
/**
 * Reads a vehicle's maintenance plans, orders and preventive warnings; it does not write data.
 * Applies quilometragemAtualIgualKmPainelAbastecimentoMaisRecente and veiculoAlemKmProximaPreventiva.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

const veiculo = await ports.veiculo.read_byId(input.veiculoId);
if (!veiculo) {
  throw Object.assign(new Error("Vehicle not found."), { code: "vehicleNotFound" });
}

const [planos, ordens, abastecimentos] = await Promise.all([
  ports.planoManutencao.listByForeignKey("veiculoId", input.veiculoId),
  ports.ordemManutencao.listByForeignKey("veiculoId", input.veiculoId),
  ports.abastecimento.listByForeignKey("veiculoId", input.veiculoId),
]);

const maisRecente = abastecimentos.reduce<(typeof abastecimentos)[number] | undefined>(
  (maisRecente, abastecimento) =>
    !maisRecente || abastecimento.data > maisRecente.data ? abastecimento : maisRecente,
  undefined,
);
const quilometragemAtual = maisRecente?.details.kmPainel;
const avisoPreventiva = planos.filter((plano) =>
  quilometragemAtual !== undefined &&
  plano.details.periodicidade.tipo === "km" &&
  plano.details.kmProximaPreventiva != null &&
  quilometragemAtual > plano.details.kmProximaPreventiva
);

return {
  id: veiculo.id,
  plate: veiculo.details.assetVehicle!.plate,
  model: veiculo.details.assetVehicle!.model,
  year: veiculo.details.assetVehicle!.year,
  ...(quilometragemAtual !== undefined ? { quilometragemAtual } : {}),
  avisoPreventiva,
  planos,
  ordens,
};
}
