/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/listFleetVehicles.ts" enhancement="_blank"/>

import type { Ports } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';

export interface listFleetVehiclesInput {
  busca?: string;
}

export interface listFleetVehiclesOutput {
  vehicles: Veiculo[];
}

export async function listFleetVehicles(input: listFleetVehiclesInput, ports: Ports): Promise<listFleetVehiclesOutput> {
/**
 * Lists fleet vehicles, optionally filtering by plate or model, and derives their
 * current mileage and preventive-maintenance flag. This is a read and does not
 * write records. Applies quilometragemAtualIgualKmPainelAbastecimentoMaisRecente
 * and veiculoAlemKmProximaPreventiva.
 */
const listed = await ports.veiculo.locate_byRole();
const matching = input.busca === undefined
  ? listed
  : listed.filter((vehicle) =>
      vehicle.details.assetVehicle?.plate.includes(input.busca!) ||
      vehicle.details.assetVehicle?.model.includes(input.busca!)
    );

const vehicles = await Promise.all(matching.map(async (vehicle) => {
  const [abastecimentos, planos] = await Promise.all([
    ports.abastecimento.listByForeignKey("veiculoId", vehicle.id),
    ports.planoManutencao.listByForeignKey("veiculoId", vehicle.id)
  ]);
  const latest = abastecimentos.reduce<(typeof abastecimentos)[number] | undefined>(
    (current, item) => !current || item.data > current.data ? item : current,
    undefined
  );
  const quilometragemAtual = latest?.details.kmPainel;
  const preventivaVencida = quilometragemAtual !== undefined && planos.some((plano) =>
    plano.details.periodicidade.tipo === "km" &&
    plano.details.kmProximaPreventiva !== undefined &&
    quilometragemAtual > plano.details.kmProximaPreventiva
  );

  const details = { ...vehicle.details };
  if (details.manutencaoFrota || latest) {
    const manutencaoFrota = { ...details.manutencaoFrota };
    delete manutencaoFrota.quilometragemAtual;
    if (quilometragemAtual !== undefined) {
      manutencaoFrota.quilometragemAtual = quilometragemAtual;
    }
    details.manutencaoFrota = manutencaoFrota;
  }
  return { ...vehicle, details, preventivaVencida };
}));

return { vehicles };
}
