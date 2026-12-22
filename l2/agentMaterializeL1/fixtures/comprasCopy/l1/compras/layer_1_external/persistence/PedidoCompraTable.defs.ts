/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/PedidoCompraTable.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Table",
  "artifactId": "PedidoCompraTable",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "PedidoCompra",
    "source": "_102047_/l4/compras/ontology/PedidoCompra.defs.ts",
    "tableName": "compras_pedidocompra",
    "columns": [
      {
        "name": "id",
        "type": "uuid",
        "required": true
      },
      {
        "name": "version",
        "type": "integer",
        "required": true,
        "default": 1
      },
      {
        "name": "numero",
        "type": "string",
        "required": true,
        "maxLength": 60
      },
      {
        "name": "solicitacaoCompraId",
        "type": "record",
        "required": true
      },
      {
        "name": "produtoId",
        "type": "record",
        "required": true
      },
      {
        "name": "fornecedorId",
        "type": "record",
        "required": true
      },
      {
        "name": "status",
        "type": "enum",
        "required": true,
        "enum": [
          "open",
          "received"
        ]
      },
      {
        "name": "dataEmissao",
        "type": "date",
        "required": true
      },
      {
        "name": "dataPrevistaEntrega",
        "type": "date",
        "required": true
      },
      {
        "name": "details",
        "type": "object",
        "required": true
      }
    ],
    "primaryKey": [
      "id"
    ],
    "foreignKeys": [
      {
        "column": "solicitacaoCompraId",
        "to": "SolicitacaoCompra",
        "indexed": true
      },
      {
        "column": "produtoId",
        "to": "Produto",
        "indexed": true
      },
      {
        "column": "fornecedorId",
        "to": "Fornecedor",
        "indexed": true
      }
    ],
    "indexes": [
      "numero",
      "solicitacaoCompraId",
      "produtoId",
      "fornecedorId",
      "status",
      "dataEmissao",
      "dataPrevistaEntrega"
    ],
    "uniqueKeys": [
      {
        "columns": [
          "numero"
        ]
      }
    ],
    "state": {
      "column": "status",
      "values": [
        "open",
        "received"
      ]
    },
    "missingFromL4": [
      "foreignKey:pedidoCompraId"
    ]
  }
} as const;

export default definition;
