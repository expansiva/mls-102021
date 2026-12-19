/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/produtos.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "produtos",
  "contract": "_102047_/l2/compras/web/contracts/produtos.defs.ts",
  "routes": [
    {
      "route": "compras.produtos.listarProdutos",
      "function": "compras_produtos_listarProdutos",
      "contract": "_102047_/l2/compras/web/contracts/produtos.defs.ts",
      "needs": [
        "I need the products visible to the buyer in the organization, each with id, name, SKU and unit of measure.",
        "When input.nome is provided, I need to keep only the products whose name contains that text, using locate.byName on the Produto port.",
        "I need to return the page requested by input.page and input.pageSize, with page, pageSize and hasMore."
      ],
      "usecases": [
        "listProducts"
      ]
    },
    {
      "route": "compras.produtos.criarSolicitacao",
      "function": "compras_produtos_criarSolicitacao",
      "contract": "_102047_/l2/compras/web/contracts/produtos.defs.ts",
      "needs": [
        "From the request input.produto.id, I need the chosen product set as produtoId on the new purchase request.",
        "From the request input.dataNecessaria, I need the necessary date written as dataNecessaria on the purchase request.",
        "From the request input.details.quantidade, I need the quantity written as details.quantidade on the purchase request.",
        "From the request input.details.justificativa, I need the justification written as details.justificativa on the purchase request.",
        "I need the next purchase request number from the module sequence via sequence_next to set as numero.",
        "The purchase request status starts as rascunho, so I need the created request with status rascunho.",
        "After the write, I need the created purchase request by the new id, returning id and version filled by the platform plus numero, status, produtoId, dataNecessaria, details.quantidade and details.justificativa."
      ],
      "usecases": [
        "createRequest"
      ]
    }
  ]
} as const;
