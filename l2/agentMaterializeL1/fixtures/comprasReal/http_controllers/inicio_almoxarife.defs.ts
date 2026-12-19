/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/inicio_almoxarife.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "inicio_almoxarife",
  "contract": "_102047_/l2/compras/web/contracts/inicio_almoxarife.defs.ts",
  "routes": [
    {
      "route": "compras.inicio_almoxarife.listarAlertas",
      "function": "compras_inicio_almoxarife_listarAlertas",
      "contract": "_102047_/l2/compras/web/contracts/inicio_almoxarife.defs.ts",
      "needs": [
        "I need the open purchase orders whose dataPrevistaEntrega is on or before today's date, where today's date comes from the server.",
        "I need each returned order's id, numero and dataPrevistaEntrega read directly from the order.",
        "I need each returned order's atrasado computed by the pedidoAtrasado rule.",
        "I need each returned order's quantidadeRecebida read from the order, already summed from its receipts."
      ],
      "usecases": [
        "listDelayedOrders"
      ]
    }
  ]
} as const;
