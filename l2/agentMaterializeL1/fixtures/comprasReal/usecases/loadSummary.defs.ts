/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/loadSummary.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "loadSummary",
  "description": "Load the open order summary with delayed flags and monthly totals per supplier.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/FornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Fornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.defs.ts",
    "_102047_/l4/compras/access.defs.ts",
    "_102047_/l4/compras/rules.defs.ts"
  ],
  "input": [],
  "output": [
    {
      "name": "pedidos",
      "type": "PedidoCompra[]",
      "required": true
    },
    {
      "name": "fornecedores",
      "type": "Fornecedor[]",
      "required": true
    },
    {
      "name": "totaisPorFornecedor",
      "type": "Fornecedor[]",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "PedidoCompraPort",
      "function": "locate_byColumn",
      "args": [
        "{\"status\":\"open\"}"
      ]
    },
    {
      "port": "FornecedorPort",
      "function": "read_byId",
      "args": [
        "fornecedorId"
      ]
    }
  ],
  "writes": [],
  "rules": [
    {
      "rule": "pedidoAtrasado",
      "how": "For each open PedidoCompra, set details.atrasado to true when dataPrevistaEntrega is before the current date."
    }
  ],
  "access": [
    {
      "actor": "gerenteCompras",
      "how": "Loads the open purchase order summary with delayed flags and per-supplier monthly totals for the organization."
    }
  ],
  "gaps": [
    {
      "name": "l4Gap.theL4DoesNotDefineHowToCalculateTheTotalPurchasedInTheCurrentMonthPerSupplier",
      "text": "The L4 does not define how to calculate the total purchased in the current month per supplier: no rule sums details.quantidade times details.precoUnitario of PedidoCompra emitted in the month grouped by fornecedor, and Fornecedor has no such total field."
    }
  ],
  "errors": [
    {
      "code": "l4Gap.theL4DoesNotDefineHowToCalculateTheTotalPurchasedInTheCurrentMonthPerSupplier",
      "category": "unavailable",
      "defaultTextEn": "The L4 does not define how to calculate the total purchased in the current month per supplier: no rule sums details.quantidade times details.precoUnitario of PedidoCompra emitted in the month grouped by fornecedor, and Fornecedor has no such total field.",
      "i18nKey": "compras.errors.l4Gap.theL4DoesNotDefineHowToCalculateTheTotalPurchasedInTheCurrentMonthPerSupplier"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
