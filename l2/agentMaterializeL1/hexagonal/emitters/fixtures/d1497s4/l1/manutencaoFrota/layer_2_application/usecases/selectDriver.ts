/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/selectDriver.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { Motorista } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.js';

export interface selectDriverInput {
  actor: SessionActor;
}

export interface selectDriverOutput {
  drivers: Motorista[];
}

export async function selectDriver(input: selectDriverInput, ports: Ports): Promise<selectDriverOutput> {
/**
 * Lists active drivers in the organization for a manager. This is a read and does not write records.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

const drivers: Motorista[] = [];
let cursor: string | undefined;
do {
  const page = await ports.motorista.locate_users("", "Active", "manutencaoFrota.Motorista", "with", undefined, cursor);
  drivers.push(...page.items);
  cursor = page.nextCursor;
} while (cursor !== undefined);

return { drivers };
}
