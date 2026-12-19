/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/solicitacoes_gerente.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "solicitacoes_gerente",
  "contract": "_102047_/l2/compras/web/contracts/solicitacoes_gerente.defs.ts",
  "routes": [
    {
      "route": "compras.solicitacoes_gerente.listarSolicitacoes",
      "function": "compras_solicitacoes_gerente_listarSolicitacoes",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_gerente.defs.ts",
      "needs": [
        "input.produtoId, input.periodoInicio and input.periodoFim filter the solicitations of the organization, and I get back those that match, each with id, numero, status, produtoId, dataNecessaria and quantidade.",
        "input.status filters the solicitations, and I get back those with that status, or the ones awaiting authorization when it is absent.",
        "input.fornecedorId filters the solicitations, and I get back only those that have an option from that supplier.",
        "After the list, for each returned solicitation I need the product name, read from its produtoId.",
        "After the list, for each returned solicitation I need its options, each with the supplier id and the supplier name."
      ],
      "usecases": [
        "listRequests"
      ]
    },
    {
      "route": "compras.solicitacoes_gerente.obterSolicitacao",
      "function": "compras_solicitacoes_gerente_obterSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_gerente.defs.ts",
      "needs": [
        "The solicitação id comes from input.solicitacaoId; I read the solicitação by that id and return the solicitação record with its number, status, product, required date, quantity, justification, rejection reason and chosen option.",
        "After the read, I need the supplier options that point at the solicitação, read by the solicitação id, each with its supplier id, unit price, currency, delivery deadline, source and research date.",
        "For each option I need the supplier master record by its supplier id, to return the supplier name.",
        "For the solicitação I need the product master record by its product id, to return the product name."
      ],
      "usecases": [
        "viewRequest"
      ]
    },
    {
      "route": "compras.solicitacoes_gerente.autorizarSolicitacao",
      "function": "compras_solicitacoes_gerente_autorizarSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_gerente.defs.ts",
      "needs": [
        "Read the purchase request identified by input.id and require input.version to match its current version, returning the request status, number, product, required date, quantity, justification, rejection reason and chosen option for the authorization.",
        "Load the supplier options linked to that request and the referenced product and supplier records, returning option ids, supplier ids and names, unit prices, currencies, delivery dates, sources and research dates, plus the product name.",
        "Apply autorizacaoExigeOpcao to input.opcaoEscolhidaId and the loaded options, then save that chosen option on the request and transition it to autorizada, returning the updated request and its new version.",
        "After the authorization write, create the purchase order with pedidoGeradoDeSolicitacaoAutorizada from the authorized request and chosen option, returning the created order so the route completes only after the order exists.",
        "After the write and order creation, reload the request by input.id and return it as solicitacao with its detail fields and hydrated supplier options."
      ],
      "usecases": [
        "authorizeRequest"
      ]
    },
    {
      "route": "compras.solicitacoes_gerente.rejeitarSolicitacao",
      "function": "compras_solicitacoes_gerente_rejeitarSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_gerente.defs.ts",
      "needs": [
        "Using input.id, input.version and input.details.motivoRejeicao, I need the purchase requisition rejected with the rejection reason recorded, applying rejeicaoExigeMotivo, and the updated requisition returned.",
        "After the write, I need the requisition detail by input.id, including its current status, rejection reason, product name, chosen option and all supplier options with their supplier names and commercial details, returned as solicitacao."
      ],
      "usecases": [
        "rejectRequest"
      ]
    }
  ]
} as const;
