/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/painel_compras.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "painel_compras",
  "contract": "_102047_/l2/compras/web/contracts/painel_compras.defs.ts",
  "routes": [
    {
      "route": "compras.painel_compras.carregarPainel",
      "function": "compras_painel_compras_carregarPainel",
      "contract": "_102047_/l2/compras/web/contracts/painel_compras.defs.ts",
      "needs": [
        "From input.page and input.pageSize, I need the solicitations in status aguardandoAutorizacao, paginated, back as solicitacoesPendentes.items with page, pageSize and hasMore, each with the produto name.",
        "After the solicitations list, I need the researched opcoes of each solicitation, each opcao with the fornecedor name.",
        "I need the pedidos in status open back as pedidosAbertos, each with the fornecedor name, details.atrasado by the rule pedidoAtrasado, and details.quantidadeRecebida.",
        "I need totalPorFornecedor: for each fornecedor, the total purchased in the month back as total, with the fornecedor name."
      ],
      "usecases": [
        "loadDashboard"
      ]
    },
    {
      "route": "compras.painel_compras.listarSolicitacoesPendentes",
      "function": "compras_painel_compras_listarSolicitacoesPendentes",
      "contract": "_102047_/l2/compras/web/contracts/painel_compras.defs.ts",
      "needs": [
        "From input.page and input.pageSize, list the SolicitacaoCompra rows whose status is aguardandoAutorizacao and return the requested page as solicitacoesPendentes.items with page, pageSize and hasMore.",
        "After listing the solicitacoes, for each SolicitacaoCompra list its OpcaoFornecedor rows by solicitacaoCompraId to fill solicitacoesPendentes.items[].opcoes.",
        "For each opcao, read the Fornecedor by fornecedorId to fill solicitacoesPendentes.items[].opcoes[].fornecedor.details.identification.name.",
        "For each solicitacao, read the Produto by produtoId to fill solicitacoesPendentes.items[].produto.details.identification.name."
      ],
      "usecases": [
        "listRequests"
      ]
    },
    {
      "route": "compras.painel_compras.carregarResumo",
      "function": "compras_painel_compras_carregarResumo",
      "contract": "_102047_/l2/compras/web/contracts/painel_compras.defs.ts",
      "needs": [
        "The month is the current month and the route receives no request input.",
        "Return the list of PedidoCompra rows whose status is open, with numero, status, dataEmissao, dataPrevistaEntrega, fornecedorId, details.quantidade and details.precoUnitario.",
        "For each open order, the atrasado field is computed by the rule pedidoAtrasado.",
        "For each open order, the derived quantidadeRecebida has no L4 rule computing it, pending in Improve.",
        "For each open order, read the Fornecedor by fornecedorId and return details.identification.name.",
        "From the PedidoCompra rows issued in the current month, return the total purchased per supplier, each with fornecedorId, the supplier name from the Fornecedor record, and the total."
      ],
      "usecases": [
        "loadSummary"
      ]
    },
    {
      "route": "compras.painel_compras.autorizarSolicitacao",
      "function": "compras_painel_compras_autorizarSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/painel_compras.defs.ts",
      "needs": [
        "I need the SolicitacaoCompra identified by input.id and input.version back, with its status and current opcaoEscolhidaId, to authorize it.",
        "input.opcaoEscolhidaId is the chosen supplier option to record; I refuse the authorization when it is absent, per autorizacaoExigeOpcao.",
        "I need the chosen OpcaoFornecedor by input.opcaoEscolhidaId to read its precoUnitario for the generated order.",
        "I apply the autorizar transition and write input.opcaoEscolhidaId into the solicitation, so it becomes autorizada with the chosen option recorded.",
        "After the solicitation is authorized, I generate the PedidoCompra with the solicitation's product and quantity and the chosen option's price, per pedidoGeradoDeSolicitacaoAutorizada.",
        "I return the solicitation in state autorizada with opcaoEscolhidaId recorded."
      ],
      "usecases": [
        "authorizeRequest"
      ]
    },
    {
      "route": "compras.painel_compras.rejeitarSolicitacao",
      "function": "compras_painel_compras_rejeitarSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/painel_compras.defs.ts",
      "needs": [
        "I need the solicitacao by input.id and input.version.",
        "I need to refuse the operation when input.details.motivoRejeicao is not informed, applying the rule rejeicaoExigeMotivo.",
        "After reading the solicitacao, I need to apply the rejeitar transition to status rejeitada and record details.motivoRejeicao from input.details.motivoRejeicao.",
        "I need to return the solicitacao in the new rejeitada state with the motivo recorded."
      ],
      "usecases": [
        "rejectRequest"
      ]
    }
  ]
} as const;
