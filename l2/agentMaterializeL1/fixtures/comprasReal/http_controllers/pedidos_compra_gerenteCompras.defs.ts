/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/pedidos_compra_gerenteCompras.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "pedidos_compra_gerenteCompras",
  "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_gerenteCompras.defs.ts",
  "routes": [
    {
      "route": "compras.pedidos_compra_gerenteCompras.listarPedidos",
      "function": "compras_pedidos_compra_gerenteCompras_listarPedidos",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_gerenteCompras.defs.ts",
      "needs": [
        "I need the page of purchase orders filtered by input.produtoId, input.fornecedorId, input.status and the emission date period from input.dataInicio to input.dataFim, paged by input.page and input.pageSize, and it comes back as pedidos with items, page, pageSize and hasMore.",
        "For each order in pedidos.items I need the product name and the supplier name filled from the product and supplier records the order points at.",
        "For each order in pedidos.items I need the derived atrasado flag computed by the rule pedidoAtrasado.",
        "Regardless of the filters and pagination of pedidos, I need the overdue purchase orders, each with numero, the atrasado flag computed by the rule pedidoAtrasado and the quantidadeRecebida computed by the rule recebimentoCompletaPedido from the receipts that point at the order, back as the atrasados list."
      ],
      "usecases": [
        "listOrders",
        "listDelayedOrders"
      ]
    },
    {
      "route": "compras.pedidos_compra_gerenteCompras.lerPedido",
      "function": "compras_pedidos_compra_gerenteCompras_lerPedido",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_gerenteCompras.defs.ts",
      "needs": [
        "I read the purchase order identified by the id from input.pedidoId and get back its numero, status, dataEmissao, dataPrevistaEntrega, quantidade, precoUnitario and moeda.",
        "After reading the order, I need the product name by the order's produtoId and get it back.",
        "After reading the order, I need the supplier name by the order's fornecedorId and get it back.",
        "The atrasado flag comes back from the rule pedidoAtrasado.",
        "After reading the order, I need its receipts to get the quantidadeRecebida back from the rule recebimentoCompletaPedido."
      ],
      "usecases": [
        "viewOrder"
      ]
    }
  ]
} as const;
