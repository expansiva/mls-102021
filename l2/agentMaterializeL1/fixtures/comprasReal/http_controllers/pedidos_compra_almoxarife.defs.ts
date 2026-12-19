/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/pedidos_compra_almoxarife.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "pedidos_compra_almoxarife",
  "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_almoxarife.defs.ts",
  "routes": [
    {
      "route": "compras.pedidos_compra_almoxarife.pedidos",
      "function": "compras_pedidos_compra_almoxarife_pedidos",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_almoxarife.defs.ts",
      "needs": [
        "From input.produtoId, input.fornecedorId, input.status, input.dataEmissaoDe, input.dataEmissaoAte, input.page and input.pageSize, I need the paged list of PedidoCompra records of the whole organization, filtered by product, supplier, status and emission period, and each item back with id, numero, produtoId, fornecedorId, status, dataEmissao and dataPrevistaEntrega.",
        "For each listed PedidoCompra, from its produtoId, I need the product name read from Produto.details.identification.name in the shared catalog, and it comes back as produto.details.identification.name.",
        "The page comes back as { items, page, pageSize, hasMore }, with hasMore telling whether another page exists beyond the returned page."
      ],
      "usecases": [
        "listOrders"
      ]
    },
    {
      "route": "compras.pedidos_compra_almoxarife.pedidoDetalhe",
      "function": "compras_pedidos_compra_almoxarife_pedidoDetalhe",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_almoxarife.defs.ts",
      "needs": [
        "From input.id I need the PedidoCompra record read by its id.",
        "From the PedidoCompra record's produtoId I need the product name, returning pedido.produto.details.identification.name.",
        "From the PedidoCompra record's id I need its receipts, returning pedido.recebimentos with dataRecebimento and details.quantidadeRecebida.",
        "From the pedido and its receipts I need pedido.details.quantidadeRecebida via the rule recebimentoCompletaPedido.",
        "From each receipt I need details.tipoRecebimento via the rule recebimentoNaoExcedePedido."
      ],
      "usecases": [
        "viewOrder"
      ]
    },
    {
      "route": "compras.pedidos_compra_almoxarife.destaquesPedidos",
      "function": "compras_pedidos_compra_almoxarife_destaquesPedidos",
      "contract": "_102047_/l2/compras/web/contracts/pedidos_compra_almoxarife.defs.ts",
      "needs": [
        "I need the purchase orders of the signed-in warehouse clerk's organization from the session, so I can return the delayed orders of that organization.",
        "For each open purchase order in those orders, I need the atrasado given by the rule pedidoAtrasado and the quantidadeRecebida given by the rule recebimentoCompletaPedido, so the delayed orders come back with numero, status, dataPrevistaEntrega, atrasado and quantidadeRecebida.",
        "From the list of delayed purchase orders, I need the count, so the response returns atrasados."
      ],
      "usecases": [
        "listDelayedOrders"
      ]
    }
  ]
} as const;
