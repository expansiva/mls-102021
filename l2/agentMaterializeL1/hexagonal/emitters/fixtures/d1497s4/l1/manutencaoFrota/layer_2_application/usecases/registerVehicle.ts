/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/registerVehicle.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';

export interface registerVehicleInput {
  actor: SessionActor;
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
    };
  };
}

export interface registerVehicleOutput {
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
  preventivaVencida: boolean;
}

export async function registerVehicle(input: registerVehicleInput, ports: Ports): Promise<registerVehicleOutput> {
/**
 * Registers a vehicle in the fleet and optionally assigns its driver; this is a write, not a read-only operation.
 * Applies quilometragemAtualIgualKmPainelAbastecimentoMaisRecente and veiculoAlemKmProximaPreventiva for a newly registered vehicle.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

return ports.transaction(async (tx) => {
  let vehicle = await tx.veiculo.register_createOrAttach(
    input.details.assetVehicle,
    { name: input.details.identification.name, countryCode: "US" }
  );

  const motoristaId = input.details.manutencaoFrota?.motoristaId;
  if (motoristaId !== undefined) {
    vehicle = await tx.veiculo.edit_moduleNamespace(vehicle.id, {
      details: { manutencaoFrota: { motoristaId } }
    });
  }

  const assignedDriver = vehicle.details.manutencaoFrota?.motoristaId;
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
      ...(assignedDriver !== undefined
        ? { manutencaoFrota: { motoristaId: assignedDriver } }
        : {})
    },
    preventivaVencida: false
  };
});
}
