/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/viewVehicle.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { PlanoManutencao } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/PlanoManutencao.js';

export interface viewVehicleInput {
  actor: SessionActor;
  id: string;
}

export interface viewVehicleOutput {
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
      motoristaId?: string;
      quilometragemAtual?: number;
    };
  };
  preventivaVencida: PlanoManutencao[];
}

export async function viewVehicle(input: viewVehicleInput, ports: Ports): Promise<viewVehicleOutput> {
/**
 * Reads a vehicle and its overdue kilometre-based maintenance plans; does not write.
 * Applies quilometragemAtualIgualKmPainelAbastecimentoMaisRecente,
 * veiculoAlemKmProximaPreventiva, and motoristaVeApenasVeiculosAtribuidos.
 */
const vehicle = await ports.veiculo.read_byId(input.id);
if (!vehicle) {
  throw Object.assign(new Error("Vehicle not found."), { code: "vehicleNotFound" });
}

const actor = input.actor;
const motoristaId = vehicle.details.manutencaoFrota?.motoristaId;
if (!actor.roles.includes("gestor")) {
  if (!actor.roles.includes("motorista")) {
    throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
  }
  if (actor.mdmId === null || motoristaId == null || motoristaId !== actor.mdmId) {
    throw Object.assign(new Error("The driver may view only vehicles assigned to them."), {
      code: "vehicleNotAssignedToDriver"
    });
  }
}

const [abastecimentos, planos] = await Promise.all([
  ports.abastecimento.listByForeignKey("veiculoId", input.id),
  ports.planoManutencao.listByForeignKey("veiculoId", input.id)
]);
const latest = abastecimentos.reduce<(typeof abastecimentos)[number] | undefined>(
  (current, item) => !current || item.data > current.data ? item : current,
  undefined
);
const quilometragemAtual = latest?.details.kmPainel;
const preventivaVencida = planos.filter(plan =>
  quilometragemAtual !== undefined &&
  plan.details.periodicidade.tipo === "km" &&
  plan.details.kmProximaPreventiva != null &&
  quilometragemAtual > plan.details.kmProximaPreventiva
);

return {
  id: vehicle.id,
  version: vehicle.version,
  details: {
    identification: { name: vehicle.details.identification!.name },
    assetVehicle: {
      plate: vehicle.details.assetVehicle!.plate,
      model: vehicle.details.assetVehicle!.model,
      year: vehicle.details.assetVehicle!.year
    },
    ...((motoristaId != null || quilometragemAtual !== undefined) ? {
      manutencaoFrota: {
        ...(motoristaId != null ? { motoristaId } : {}),
        ...(quilometragemAtual !== undefined ? { quilometragemAtual } : {})
      }
    } : {})
  },
  preventivaVencida
};
}
