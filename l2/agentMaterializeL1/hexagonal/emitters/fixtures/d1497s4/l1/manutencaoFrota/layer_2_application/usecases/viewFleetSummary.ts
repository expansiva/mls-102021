/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/viewFleetSummary.ts" enhancement="_blank"/>

import type { Ports } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { Motorista } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';

export interface viewFleetSummaryInput {
}

export interface viewFleetSummaryOutput {
  veiculos: Veiculo[];
  motoristas: Motorista[];
}

export async function viewFleetSummary(input: viewFleetSummaryInput, ports: Ports): Promise<viewFleetSummaryOutput> {
/**
 * Reads the fleet summary without writing any records. Applies
 * quilometragemAtualIgualKmPainelAbastecimentoMaisRecente to each vehicle.
 */
const fleet = await ports.veiculo.locate_byRole();
const veiculos = await Promise.all(fleet.map(async (veiculo) => {
  const abastecimentos = await ports.abastecimento.listByForeignKey("veiculoId", veiculo.id);
  const maisRecente = abastecimentos.reduce<(typeof abastecimentos)[number] | undefined>(
    (latest, abastecimento) => !latest || abastecimento.data > latest.data ? abastecimento : latest,
    undefined
  );
  if (!maisRecente) return veiculo;
  return {
    ...veiculo,
    details: {
      ...veiculo.details,
      manutencaoFrota: {
        ...veiculo.details.manutencaoFrota,
        quilometragemAtual: maisRecente.details.kmPainel
      }
    }
  };
}));

const motoristas: Motorista[] = [];
let cursor: string | undefined;
do {
  const page = await ports.motorista.locate_users("", "all", "manutencaoFrota.Motorista", "with", undefined, cursor);
  motoristas.push(...page.items);
  cursor = page.nextCursor;
} while (cursor !== undefined);

return { veiculos, motoristas };
}
