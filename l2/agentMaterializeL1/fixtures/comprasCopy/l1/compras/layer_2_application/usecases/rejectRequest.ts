/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/rejectRequest.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/compras/layer_2_application/ports/Ports.js';
import type { SolicitacaoCompra } from '/_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.js';

export interface rejectRequestInput {
  id: string;
  version: number;
  details?: {
    motivoRejeicao?: string;
  };
  actor: SessionActor;
}

export interface rejectRequestOutput {
  solicitacao: SolicitacaoCompra;
}

export async function rejectRequest(input: rejectRequestInput, ports: Ports): Promise<rejectRequestOutput> {
/**
 * Rejects a purchase request and records its reason under rejeicaoExigeMotivo.
 * This is a write, not a read-only operation.
 */
return ports.transaction(async tx => {
  if (!input.actor.roles.includes("gerenteCompras")) {
    throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
  }

  const current = await tx.solicitacaoCompra.read_byId(input.id);
  if (!current) {
    throw Object.assign(new Error("Purchase request not found."), { code: "solicitacaoNotFound" });
  }
  if (current.version !== input.version) {
    throw Object.assign(new Error("The purchase request was changed by someone else; reload and try again."), { code: "versionConflict" });
  }
  if (current.status !== "aguardandoAutorizacao") {
    throw Object.assign(new Error("The purchase request is not awaiting authorization and cannot be rejected."), { code: "invalidState" });
  }
  const motivo = input.details?.motivoRejeicao;
  if (!motivo || !motivo.trim()) {
    throw Object.assign(new Error("A purchase request can only be rejected when the manager informs the reason."), { code: "rejeicaoExigeMotivo" });
  }

  const solicitacao = await tx.solicitacaoCompra.update(input.id, input.version, {
    status: "rejeitada",
    details: { motivoRejeicao: motivo }
  });
  return { solicitacao };
});
}
