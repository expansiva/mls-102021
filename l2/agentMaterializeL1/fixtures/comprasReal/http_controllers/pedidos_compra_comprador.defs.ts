/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/pedidos_compra_comprador.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "pedidos_compra_comprador",
  "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_comprador.defs.ts",
  "routes": [
    {
      "route": "compras.pedidos_compra_comprador.listPedidos",
      "function": "compras_pedidos_compra_comprador_listPedidos",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_comprador.defs.ts",
      "needs": [
        "I need the purchase orders (PedidoCompra) of the whole organization, filtered by input.produtoId when it is provided, by input.fornecedorId when it is provided, by input.status when it is provided, and by the emission date interval between input.dataEmissaoInicio and input.dataEmissaoFim when they are provided, returning for each order its id, numero, status, produtoId, fornecedorId, dataEmissao and dataPrevistaEntrega.",
        "After filtering, I need the page defined by input.page and input.pageSize, returning the current page of pedidos.items and the hasMore flag.",
        "For each order in the page, I need the product name from the record pointed at by produtoId and the supplier name from the record pointed at by fornecedorId."
      ],
      "usecases": [
        "listOrders"
      ]
    },
    {
      "route": "compras.pedidos_compra_comprador.getPedido",
      "function": "compras_pedidos_compra_comprador_getPedido",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_comprador.defs.ts",
      "needs": [
        "From input.id I need the PedidoCompra record with its id, numero, status, produtoId, fornecedorId, dataEmissao, dataPrevistaEntrega, quantity, unit price and currency.",
        "After reading the PedidoCompra, from its produtoId I need the Produto record and its name.",
        "After reading the PedidoCompra, from its fornecedorId I need the Fornecedor record and its name."
      ],
      "usecases": [
        "viewOrder"
      ]
    },
    {
      "route": "compras.pedidos_compra_comprador.resumoPedidos",
      "function": "compras_pedidos_compra_comprador_resumoPedidos",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_comprador.defs.ts",
      "needs": [
        "From ctx, I need the list of the organization's open purchase orders.",
        "For each open purchase order, I need the delayed indicator computed by the rule pedidoAtrasado.",
        "For each open purchase order, I need the received quantity from its receipts, pending in Improve.",
        "I need only the delayed purchase orders, each returning its id, number, delayed indicator, and received quantity."
      ],
      "usecases": [
        "listDelayedOrders"
      ]
    }
  ]
} as const;
