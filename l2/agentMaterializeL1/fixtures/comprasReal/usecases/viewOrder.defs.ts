/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/viewOrder.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "viewOrder",
  "description": "Read one purchase order with its product, supplier and receipts.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/RecebimentoPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Recebimento.defs.ts",
    "_102047_/l4/compras/access.defs.ts",
    "_102047_/l4/compras/rules.defs.ts"
  ],
  "input": [
    {
      "name": "id",
      "type": "string",
      "required": true
    }
  ],
  "output": [
    {
      "name": "pedido",
      "type": "PedidoCompra",
      "required": true
    },
    {
      "name": "produto",
      "type": "Produto",
      "required": true
    },
    {
      "name": "fornecedor",
      "type": "Fornecedor",
      "required": true
    },
    {
      "name": "recebimentos",
      "type": "Recebimento[]",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "PedidoCompraPort",
      "function": "read_byId",
      "args": [
        "id"
      ]
    },
    {
      "port": "PedidoCompraPort",
      "function": "read_mdmRecord",
      "args": [
        "\"produtoId\"",
        "pedido.produtoId"
      ]
    },
    {
      "port": "PedidoCompraPort",
      "function": "read_mdmRecord",
      "args": [
        "\"fornecedorId\"",
        "pedido.fornecedorId"
      ]
    },
    {
      "port": "RecebimentoPort",
      "function": "listByForeignKey",
      "args": [
        "\"pedidoCompraId\"",
        "pedido.id"
      ]
    }
  ],
  "writes": [],
  "rules": [
    {
      "rule": "pedidoAtrasado",
      "how": "Computes pedido.details.atrasado as true when the order status is open and dataPrevistaEntrega is before the current date, and false otherwise."
    },
    {
      "rule": "recebimentoCompletaPedido",
      "how": "Computes pedido.details.quantidadeRecebida as the sum of details.quantidadeRecebida of the order's receipts."
    },
    {
      "rule": "recebimentoNaoExcedePedido",
      "how": "Computes each receipt's details.tipoRecebimento as total when the received quantity summed up to and including that receipt reaches pedido.details.quantidade, and as parcial when it remains below."
    }
  ],
  "access": [
    {
      "actor": "almoxarife",
      "how": "Reads the full purchase order, its product and supplier and the receipt history to confer the order before registering a receipt."
    },
    {
      "actor": "comprador",
      "how": "Reads the purchase order with its product and supplier names to examine an order found; only the aggregate received quantity of receipts is disclosed."
    },
    {
      "actor": "gerenteCompras",
      "how": "Reads the purchase order with its product and supplier names, the delay flag and the aggregate received quantity to monitor the order."
    }
  ],
  "gaps": [],
  "errors": [
    {
      "code": "pedidoCompraNotFound",
      "category": "notFound",
      "defaultTextEn": "Purchase order not found.",
      "i18nKey": "compras.errors.pedidoCompraNotFound"
    },
    {
      "code": "produtoNotFound",
      "category": "notFound",
      "defaultTextEn": "Product of the purchase order not found.",
      "i18nKey": "compras.errors.produtoNotFound"
    },
    {
      "code": "fornecedorNotFound",
      "category": "notFound",
      "defaultTextEn": "Supplier of the purchase order not found.",
      "i18nKey": "compras.errors.fornecedorNotFound"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
