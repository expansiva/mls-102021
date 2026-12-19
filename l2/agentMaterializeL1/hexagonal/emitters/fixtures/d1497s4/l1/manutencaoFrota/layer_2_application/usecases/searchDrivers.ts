/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/searchDrivers.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { Motorista } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.js';

export interface searchDriversInput {
  actor: SessionActor;
  nome?: string;
}

export interface searchDriversOutput {
  motoristas: Motorista[];
  hasMore: boolean;
}

export async function searchDrivers(input: searchDriversInput, ports: Ports): Promise<searchDriversOutput> {
/**
 * Searches the organization's drivers and their login emails; this is a read and does not write records.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

const result = await ports.motorista.locate_users(input.nome, "all", "manutencaoFrota.Motorista", "with");
return { motoristas: result.items, hasMore: result.nextCursor !== undefined };
}
