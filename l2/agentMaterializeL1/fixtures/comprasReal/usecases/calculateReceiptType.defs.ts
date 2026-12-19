/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/calculateReceiptType.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "calculateReceiptType",
  "description": "Calculate whether a receipt is total or partial for a purchase order.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.defs.ts",
    "_102047_/l4/compras/access.defs.ts",
    "_102047_/l4/compras/rules.defs.ts"
  ],
  "input": [
    {
      "name": "id",
      "type": "string",
      "required": true
    },
    {
      "name": "recebimento.details.quantidadeRecebida",
      "type": "number",
      "required": true
    }
  ],
  "output": [
    {
      "name": "tipoRecebimento",
      "type": "string",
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
    }
  ],
  "writes": [],
  "rules": [
    {
      "rule": "recebimentoCompletaPedido",
      "how": "Decide total when the sum of the already received quantity of the order and the informed quantity reaches the ordered quantity, and parcial when that sum stays below the ordered quantity."
    }
  ],
  "access": [
    {
      "actor": "almoxarife",
      "how": "The almoxarife calculates whether the receipt being registered is total or partial for the purchase order."
    }
  ],
  "gaps": [
    {
      "name": "l4Gap.pedidoQuantidadeRecebida",
      "text": "The L4 does not define how to compute PedidoCompra.details.quantidadeRecebida (the already received quantity) as the sum of the order's receipts; rule recebimentoCompletaPedido needs it to decide total or parcial."
    }
  ],
  "errors": [
    {
      "code": "pedidoNaoEncontrado",
      "category": "notFound",
      "defaultTextEn": "Purchase order not found.",
      "i18nKey": "compras.errors.pedidoNaoEncontrado"
    },
    {
      "code": "l4Gap.pedidoQuantidadeRecebida",
      "category": "unavailable",
      "defaultTextEn": "The L4 does not define how to compute the already received quantity of the purchase order.",
      "i18nKey": "compras.errors.l4Gap.pedidoQuantidadeRecebida"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
