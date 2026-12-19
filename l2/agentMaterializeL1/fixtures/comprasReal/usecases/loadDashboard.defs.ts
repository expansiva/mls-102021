/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/loadDashboard.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "loadDashboard",
  "description": "Load the purchasing dashboard with pending requests, open orders and totals per supplier.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/OpcaoFornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/SolicitacaoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/OpcaoFornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/SolicitacaoCompra.defs.ts",
    "_102047_/l4/compras/access.defs.ts",
    "_102047_/l4/compras/rules.defs.ts"
  ],
  "input": [],
  "output": [
    {
      "name": "solicitacoesPendentes",
      "type": "SolicitacaoCompra[]",
      "required": true
    },
    {
      "name": "opcoes",
      "type": "OpcaoFornecedor[]",
      "required": true
    },
    {
      "name": "pedidosAbertos",
      "type": "PedidoCompra[]",
      "required": true
    },
    {
      "name": "totalPorFornecedor",
      "type": "Fornecedor[]",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "SolicitacaoCompraPort",
      "function": "locate_byColumn",
      "args": [
        "{ status: 'aguardandoAutorizacao' }"
      ]
    },
    {
      "port": "SolicitacaoCompraPort",
      "function": "read_mdmRecord",
      "args": [
        "produtoId"
      ]
    },
    {
      "port": "OpcaoFornecedorPort",
      "function": "listByForeignKey",
      "args": [
        "\"solicitacaoCompraId\"",
        "id"
      ]
    },
    {
      "port": "OpcaoFornecedorPort",
      "function": "read_mdmRecord",
      "args": [
        "fornecedorId"
      ]
    },
    {
      "port": "PedidoCompraPort",
      "function": "locate_byColumn",
      "args": [
        "{ status: 'open' }"
      ]
    },
    {
      "port": "PedidoCompraPort",
      "function": "read_mdmRecord",
      "args": [
        "\"fornecedorId\"",
        "fornecedorId"
      ]
    }
  ],
  "writes": [],
  "rules": [
    {
      "rule": "pedidoAtrasado",
      "how": "For each open PedidoCompra returned in pedidosAbertos, the use case sets details.atrasado to true when the order status is 'open' and dataPrevistaEntrega is before the current date."
    }
  ],
  "access": [
    {
      "actor": "gerenteCompras",
      "how": "The gerenteCompras may load the purchasing dashboard: read pending solicitations with their product names, researched supplier options with supplier names, open purchase orders with supplier names and delay flags, and the total purchased per supplier in the month."
    }
  ],
  "gaps": [
    {
      "name": "l4Gap.totalPorFornecedor",
      "text": "The L4 does not define how to calculate the total purchased in the current month per supplier: no rule sums details.quantidade times details.precoUnitario of PedidoCompra emitted in the month grouped by fornecedor, and Fornecedor has no such total field."
    }
  ],
  "errors": [
    {
      "code": "l4Gap.totalPorFornecedor",
      "category": "unavailable",
      "defaultTextEn": "The total purchased in the month per supplier is not defined by the L4.",
      "i18nKey": "compras.errors.l4Gap.totalPorFornecedor"
    }
  ],
  "events": [],
  "transaction": false
} as const;

export default definition;
