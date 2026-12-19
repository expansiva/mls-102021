/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/viewDriver.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';

export interface viewDriverInput {
  actor: SessionActor;
  id: string;
}

export interface viewDriverOutput {
  id: string;
  version: number;
  details: {
    identification: {
      subtype: string;
      name: string;
      status: string;
    };
    manutencaoFrota?: {
      loginEmail?: string;
    };
  };
}

export async function viewDriver(input: viewDriverInput, ports: Ports): Promise<viewDriverOutput> {
/**
 * Reads a driver's details for a gestor; it does not write any records.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

const driver = await ports.motorista.read_byId(input.id);
if (!driver) {
  throw Object.assign(new Error("The driver was not found."), { code: "driverNotFound" });
}

return {
  id: driver.id,
  version: driver.version,
  details: {
    identification: driver.details.identification!,
    ...(driver.details.manutencaoFrota !== undefined
      ? { manutencaoFrota: driver.details.manutencaoFrota }
      : {}),
  },
};
}
