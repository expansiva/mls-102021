/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/solicitacoes_comprador.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "solicitacoes_comprador",
  "contract": "_102047_/l2/compras/web/contracts/solicitacoes_comprador.defs.ts",
  "routes": [
    {
      "route": "compras.solicitacoes_comprador.solicitacoes",
      "function": "compras_solicitacoes_comprador_solicitacoes",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_comprador.defs.ts",
      "needs": [
        "Given input.solicitacaoCompra.produtoId, input.solicitacaoCompra.status and input.id as filters, and input.dataNecessariaInicio with input.dataNecessariaFim as the dataNecessaria period, with input.page and input.pageSize for paging, I get back the page of solicitacoes, each with id, version, numero, status, produtoId and dataNecessaria, and the page envelope with page, pageSize and hasMore.",
        "For each listed solicitacao, I need the product name, so I read the produto master record by the row's produtoId and get back produto.details.identification.name.",
        "For each listed solicitacao, I need the supplier name, so I read the chosen supplier option by the row's opcaoEscolhidaId and then the fornecedor master record by that option's fornecedorId, and get back fornecedor.details.identification.name."
      ],
      "usecases": [
        "listRequests"
      ]
    },
    {
      "route": "compras.solicitacoes_comprador.produtoPorId",
      "function": "compras_solicitacoes_comprador_produtoPorId",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_comprador.defs.ts",
      "needs": [
        "I need the product read by the id from input.id, and it comes back with its id, details.identification.name and details.product.unitOfMeasure."
      ],
      "usecases": [
        "viewProduct"
      ]
    },
    {
      "route": "compras.solicitacoes_comprador.solicitacaoPorId",
      "function": "compras_solicitacoes_comprador_solicitacaoPorId",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_comprador.defs.ts",
      "needs": [
        "The id comes from input.id; I need the SolicitacaoCompra record read by that id, coming back with numero, status, produtoId, dataNecessaria, quantidade, justificativa and motivoRejeicao.",
        "After reading the solicitacao, I need the product name for its produtoId, resolving details.identification.name from the Produto master record.",
        "After reading the solicitacao, I need the PedidoCompra whose solicitacaoCompraId is the solicitacao id, and its numero, when that generated order exists."
      ],
      "usecases": [
        "viewRequest"
      ]
    },
    {
      "route": "compras.solicitacoes_comprador.criarSolicitacao",
      "function": "compras_solicitacoes_comprador_criarSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_comprador.defs.ts",
      "needs": [
        "I take input.produtoId, input.details.quantidade, input.details.justificativa and input.dataNecessaria to create the SolicitacaoCompra in the rascunho status.",
        "I take the next numero from the module sequence for the new solicitation.",
        "After the write, I read the created record by its id.",
        "I resolve the product name from the created solicitation's produtoId and return it with the solicitation.",
        "I return the solicitation with id, version, numero, status, product name, empty fornecedor name and dataNecessaria."
      ],
      "usecases": [
        "createRequest"
      ]
    },
    {
      "route": "compras.solicitacoes_comprador.enviarSolicitacao",
      "function": "compras_solicitacoes_comprador_enviarSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/solicitacoes_comprador.defs.ts",
      "needs": [
        "I need the solicitacao identified by input.id at input.version, to read its current status, numero, produtoId and dataNecessaria.",
        "I refuse to send when the solicitacao is not complete, per the rule solicitacaoCompletaParaEnvio.",
        "After the solicitacao passes solicitacaoCompletaParaEnvio, I write the transition of the solicitacao from rascunho to aguardandoAutorizacao.",
        "After the write, I need the produto name for the solicitacao's produtoId and the fornecedor name of the solicitacao.",
        "I return the solicitacao with numero, status aguardandoAutorizacao, produto name, fornecedor name and dataNecessaria."
      ],
      "usecases": [
        "sendRequest"
      ]
    }
  ]
} as const;
