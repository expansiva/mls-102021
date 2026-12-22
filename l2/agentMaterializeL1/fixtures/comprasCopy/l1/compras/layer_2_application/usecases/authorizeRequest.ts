/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/authorizeRequest.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/compras/layer_2_application/ports/Ports.js';
import type { SolicitacaoCompra } from '/_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.js';

export interface authorizeRequestInput {
  id: string;
  version: number;
  opcaoEscolhidaId?: string;
  actor: SessionActor;
}

export interface authorizeRequestOutput {
  solicitacao: SolicitacaoCompra;
}

export async function authorizeRequest(input: authorizeRequestInput, ports: Ports): Promise<authorizeRequestOutput> {
/**
 * Authorizes a purchase request and writes its purchase order; it is not a read-only operation.
 * Applies autorizacaoExigeOpcao and pedidoGeradoDeSolicitacaoAutorizada.
 */
if (!input.actor.roles.includes("gerenteCompras")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

return ports.transaction(async tx => {
  const solicitacao = await tx.solicitacaoCompra.read_byId(input.id);
  if (!solicitacao) {
    throw Object.assign(new Error("Purchase request not found."), { code: "solicitacaoNaoEncontrada" });
  }
  if (solicitacao.version !== input.version) {
    throw Object.assign(new Error("The purchase request version does not match the current record."), { code: "versionMismatch" });
  }

  const opcoes = await tx.opcaoFornecedor.listByForeignKey("solicitacaoCompraId", input.id);
  if (!input.opcaoEscolhidaId || !opcoes.some(opcao => opcao.id === input.opcaoEscolhidaId)) {
    throw Object.assign(new Error("Choose a researched supplier option to authorize the purchase request."), { code: "autorizacaoExigeOpcao" });
  }
  const opcao = await tx.opcaoFornecedor.read_byId(input.opcaoEscolhidaId);
  if (!opcao) {
    throw Object.assign(new Error("The chosen supplier option was not found."), { code: "opcaoNaoEncontrada" });
  }
  if (solicitacao.status !== "aguardandoAutorizacao") {
    throw Object.assign(new Error("Only a purchase request awaiting authorization can be authorized."), { code: "statusInvalidoParaAutorizar" });
  }

  await tx.produto.read_byId(solicitacao.produtoId);
  await tx.fornecedor.read_byId(opcao.fornecedorId);
  const numero = await tx.pedidoCompra.sequence_next("PedidoCompra");
  const dataEmissao = new Date().toISOString().slice(0, 10);

  await tx.solicitacaoCompra.update(input.id, input.version, { opcaoEscolhidaId: input.opcaoEscolhidaId });
  const autorizada = await tx.solicitacaoCompra.transition(input.id, "autorizada");
  await tx.pedidoCompra.create({
    dataEmissao,
    dataPrevistaEntrega: opcao.details.prazoEntrega,
    details: {
      moeda: opcao.details.moeda,
      precoUnitario: opcao.details.precoUnitario,
      quantidade: autorizada.details.quantidade
    },
    fornecedorId: opcao.fornecedorId,
    numero,
    produtoId: autorizada.produtoId,
    solicitacaoCompraId: autorizada.id,
    status: "open"
  });
  return { solicitacao: autorizada };
});
}
