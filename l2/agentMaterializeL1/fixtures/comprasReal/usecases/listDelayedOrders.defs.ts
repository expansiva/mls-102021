/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/listDelayedOrders.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "listDelayedOrders",
  "description": "List the overdue purchase orders with their delay and received quantity.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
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
    }
  ],
  "reads": [
    {
      "port": "PedidoCompraPort",
      "function": "locate_byColumn",
      "args": [
        "{ status: \"open\" }"
      ]
    }
  ],
  "writes": [],
  "rules": [
    {
      "rule": "pedidoAtrasado",
      "how": "For each open purchase order read, compute atrasado as true when dataPrevistaEntrega is before today's date (server date); keep only those delayed orders."
    }
  ],
  "access": [
    {
      "actor": "almoxarife",
      "how": "Reads the organization's open purchase orders and returns the delayed ones with their number, expected delivery date and delayed flag."
    }
  ],
  "gaps": [],
  "errors": [],
  "events": [],
  "transaction": false
} as const;

export default definition;
