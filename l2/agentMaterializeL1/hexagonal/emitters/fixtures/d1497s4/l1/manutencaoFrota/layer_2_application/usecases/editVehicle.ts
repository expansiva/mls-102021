/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/editVehicle.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { Motorista } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';

export interface editVehicleInput {
  actor: SessionActor;
  id: string;
  version: number;
  details: {
    identification: {
      name: string;
    };
    assetVehicle: {
      plate: string;
      model: string;
      year: number;
    };
    manutencaoFrota?: {
      motoristaId?: Motorista;
    };
  };
}

export interface editVehicleOutput {
  veiculo: Veiculo;
  preventivaVencida?: boolean;
}

export async function editVehicle(input: editVehicleInput, ports: Ports): Promise<editVehicleOutput> {
/**
 * Updates a fleet vehicle and returns its current mileage and preventive warning
 * when mileage can be derived. This is a write, not a read-only operation.
 * Applies quilometragemAtualIgualKmPainelAbastecimentoMaisRecente and
 * veiculoAlemKmProximaPreventiva. There are no declared gaps.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

return ports.transaction(async (tx) => {
  const current = await tx.veiculo.read_byId(input.id);
  if (!current) {
    throw Object.assign(new Error("Vehicle not found."), { code: "vehicleNotFound" });
  }
  if (current.version !== input.version) {
    throw Object.assign(new Error("The vehicle was modified by another user. Reload and try again."), {
      code: "vehicleVersionConflict"
    });
  }

  const abastecimentos = await tx.abastecimento.listByForeignKey("veiculoId", input.id);
  const planos = await tx.planoManutencao.listByForeignKey("veiculoId", input.id);
  const maisRecente = abastecimentos.reduce<(typeof abastecimentos)[number] | undefined>(
    (latest, item) => !latest || item.data > latest.data ? item : latest,
    undefined
  );

  let veiculo = await tx.veiculo.edit_platformFields(input.id, {
    identification: { name: input.details.identification.name },
    assetVehicle: {
      plate: input.details.assetVehicle.plate,
      model: input.details.assetVehicle.model,
      year: input.details.assetVehicle.year
    }
  });

  const motorista = input.details.manutencaoFrota?.motoristaId;
  if (motorista !== undefined) {
    veiculo = await tx.veiculo.edit_moduleNamespace(input.id, {
      details: { manutencaoFrota: { motoristaId: motorista === null ? null : motorista.id } }
    });
  }

  if (!maisRecente) {
    const namespace = veiculo.details.manutencaoFrota;
    if (namespace) {
      const { quilometragemAtual: _quilometragemAtual, ...remaining } = namespace;
      veiculo = { ...veiculo, details: { ...veiculo.details, manutencaoFrota: remaining } };
    }
    return { veiculo };
  }

  const quilometragemAtual = maisRecente.details.kmPainel;
  veiculo = {
    ...veiculo,
    details: {
      ...veiculo.details,
      manutencaoFrota: { ...veiculo.details.manutencaoFrota, quilometragemAtual }
    }
  };
  const preventivaVencida = planos.some((plano) =>
    plano.details.periodicidade.tipo === "km" &&
    plano.details.kmProximaPreventiva != null &&
    quilometragemAtual > plano.details.kmProximaPreventiva
  );
  return { veiculo, preventivaVencida };
});
}
