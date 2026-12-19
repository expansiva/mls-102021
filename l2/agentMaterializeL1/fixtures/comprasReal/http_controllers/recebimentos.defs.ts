/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/recebimentos.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "recebimentos",
  "contract": "_102047_/l2/compras/web/contracts/recebimentos.defs.ts",
  "routes": [
    {
      "route": "compras.recebimentos.listRecebimentos",
      "function": "compras_recebimentos_listRecebimentos",
      "contract": "_102047_/l2/compras/web/contracts/recebimentos.defs.ts",
      "needs": [
        "I need the recebimentos of the whole organization, ordered by dataRecebimento from the most recent to the oldest, paged by input.page and input.pageSize, returning id, dataRecebimento, details.quantidadeRecebida and pedidoCompraId of each row.",
        "After listing the recebimentos, I need each purchase order by its pedidoCompraId to read the requested quantity and the received sum.",
        "I need the details.tipoRecebimento of each recebimento from the rule recebimentoCompletaPedido: total when the received sum of the purchase order reaches the requested quantity, parcial when it stays below."
      ],
      "usecases": [
        "listReceipts"
      ]
    },
    {
      "route": "compras.recebimentos.getPedidoParaRecebimento",
      "function": "compras_recebimentos_getPedidoParaRecebimento",
      "contract": "_102047_/l2/compras/web/contracts/recebimentos.defs.ts",
      "needs": [
        "I need the PedidoCompra for input.id, read by id.",
        "After the order, I need the related Produto name for the order produtoId.",
        "I need the delay situation of the order computed by the L4 rule pedidoAtrasado.",
        "I need the received quantity as the sum of details.quantidadeRecebida of the Recebimento rows of the order.",
        "I return the pedido with numero, delay situation, received quantity and the product name."
      ],
      "usecases": [
        "viewOrder"
      ]
    },
    {
      "route": "compras.recebimentos.calcularTipoRecebimento",
      "function": "compras_recebimentos_calcularTipoRecebimento",
      "contract": "_102047_/l2/compras/web/contracts/recebimentos.defs.ts",
      "needs": [
        "I need to read the purchase order by input.id, to get back its ordered quantity and its already received quantity.",
        "I need the quantity being informed from input.recebimento.details.quantidadeRecebida.",
        "I need rule recebimentoCompletaPedido to decide total or parcial from the ordered quantity, the already received quantity and the informed quantity.",
        "I need to return tipoRecebimento with the result of rule recebimentoCompletaPedido."
      ],
      "usecases": [
        "calculateReceiptType"
      ]
    },
    {
      "route": "compras.recebimentos.criarRecebimento",
      "function": "compras_recebimentos_criarRecebimento",
      "contract": "_102047_/l2/compras/web/contracts/recebimentos.defs.ts",
      "needs": [
        "I read the PedidoCompra by input.pedidoCompraId to get its ordered quantity and current status.",
        "I list the existing Recebimentos by input.pedidoCompraId to get the quantity already received for the pedido.",
        "Before creating, I refuse by recebimentoNaoExcedePedido when the quantity already received plus input.details.quantidadeRecebida exceeds the ordered quantity of the PedidoCompra.",
        "I create the Recebimento with input.pedidoCompraId, input.dataRecebimento and input.details.quantidadeRecebida.",
        "When the total received reaches the ordered quantity, I mark the PedidoCompra as received by recebimentoCompletaPedido.",
        "After the write, I need the created Recebimento by the created id to return its new state with dataRecebimento, quantidadeRecebida, tipoRecebimento and pedidoCompraId."
      ],
      "usecases": [
        "createReceipt"
      ]
    },
    {
      "route": "compras.recebimentos.listPedidoCompra",
      "function": "compras_recebimentos_listPedidoCompra",
      "contract": "_102047_/l2/compras/web/contracts/recebimentos.defs.ts",
      "needs": [
        "There is no request input; I read the PedidoCompra list through PedidoCompraPort.locate_byColumn.",
        "I return the options with the id and the numero of each PedidoCompra."
      ],
      "usecases": [
        "listOrders"
      ]
    }
  ]
} as const;
