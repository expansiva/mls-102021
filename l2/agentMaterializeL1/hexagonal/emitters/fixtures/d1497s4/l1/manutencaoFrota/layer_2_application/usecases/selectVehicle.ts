/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/selectVehicle.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';

export interface selectVehicleInput {
  actor: SessionActor;
}

export interface selectVehicleOutput {
  veiculos: Veiculo[];
}

export async function selectVehicle(input: selectVehicleInput, ports: Ports): Promise<selectVehicleOutput> {
/**
 * Lists fleet vehicles without writing data. Applies motoristaVeApenasVeiculosAtribuidos:
 * managers see the fleet, while drivers see only vehicles assigned to them.
 */
const actor = input.actor;
const isGestor = actor.roles.includes("gestor");
const isMotorista = actor.roles.includes("motorista");

if (!isGestor && !isMotorista) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

const veiculos = await ports.veiculo.locate_byRole();
if (isGestor) {
  return { veiculos };
}

return {
  veiculos: veiculos.filter(
    (veiculo) => actor.mdmId !== null && veiculo.details.manutencaoFrota?.motoristaId === actor.mdmId
  )
};
}
