/// <mls fileReference="_102047_/l1/compras/layer_2_application/usecases/listOrders.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-17-l1-usecase-v2",
  "artifactType": "l1Usecase",
  "name": "listOrders",
  "description": "List the purchase orders with filters and pagination.",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/FornecedorPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/PedidoCompraPort.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/Ports.defs.ts",
    "_102047_/l1/compras/layer_2_application/ports/ProdutoPort.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Fornecedor.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/PedidoCompra.defs.ts",
    "_102047_/l1/compras/layer_3_domain/entities/Produto.defs.ts",
    "_102047_/l4/compras/access.defs.ts",
    "_102047_/l4/compras/rules.defs.ts"
  ],
  "input": [
    {
      "name": "produtoId",
      "type": "string",
      "required": false
    },
    {
      "name": "fornecedorId",
      "type": "string",
      "required": false
    },
    {
      "name": "status",
      "type": "string",
      "required": false
    },
    {
      "name": "dataEmissaoDe",
      "type": "string",
      "required": false
    },
    {
      "name": "dataEmissaoAte",
      "type": "string",
      "required": false
    }
  ],
  "output": [
    {
      "name": "items",
      "type": "PedidoCompra[]",
      "required": true
    },
    {
      "name": "items.produto",
      "type": "Produto",
      "required": true
    },
    {
      "name": "items.fornecedor",
      "type": "Fornecedor",
      "required": false
    },
    {
      "name": "page",
      "type": "number",
      "required": true
    },
    {
      "name": "pageSize",
      "type": "number",
      "required": true
    },
    {
      "name": "hasMore",
      "type": "boolean",
      "required": true
    },
    {
      "name": "atrasados",
      "type": "PedidoCompra[]",
      "required": true
    }
  ],
  "reads": [
    {
      "port": "PedidoCompraPort",
      "function": "locate_byColumn",
      "args": [
        "{}"
      ]
    },
    {
      "port": "ProdutoPort",
      "function": "read_byId",
      "args": [
        "produtoId"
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
      "how": "For each PedidoCompra listed, details.atrasado is true when status is 'open' and dataPrevistaEntrega is before the current date; the atrasados list contains the organization's orders for which this flag is true, regardless of the filters and pagination applied to items."
    }
  ],
  "access": [
    {
      "actor": "comprador",
      "how": "Lists the purchase orders of the whole organization with filters and pagination and reads the product and supplier name of each order."
    },
    {
      "actor": "gerenteCompras",
      "how": "Lists the purchase orders of the whole organization with filters and pagination, reads the product and supplier name of each order, computes the atrasado flag and lists the overdue orders."
    },
    {
      "actor": "almoxarife",
      "how": "Lists the purchase orders of the whole organization with filters and pagination and reads the product name of each order."
    }
  ],
  "gaps": [],
  "errors": [],
  "events": [],
  "transaction": false
} as const;

export default definition;
