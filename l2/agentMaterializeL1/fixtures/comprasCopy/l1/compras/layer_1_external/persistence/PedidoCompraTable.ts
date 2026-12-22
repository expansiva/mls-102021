/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/PedidoCompraTable.ts" enhancement="_blank"/>
import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';

export const tableDefinition = {
  "moduleId": "compras",
  "repositoryName": "pedidoCompra",
  "tableName": "compras_pedidocompra",
  "purpose": "transacao",
  "description": "compras_pedidocompra",
  "backupHot": false,
  "storageProfile": "postgres",
  "writeMode": "sync",
  "columns": [
    {
      "name": "id",
      "postgresType": "TEXT"
    },
    {
      "name": "version",
      "postgresType": "INTEGER",
      "defaultSql": "1"
    },
    {
      "name": "numero",
      "postgresType": "TEXT"
    },
    {
      "name": "solicitacaoCompraId",
      "postgresType": "TEXT"
    },
    {
      "name": "produtoId",
      "postgresType": "TEXT"
    },
    {
      "name": "fornecedorId",
      "postgresType": "TEXT"
    },
    {
      "name": "status",
      "postgresType": "TEXT"
    },
    {
      "name": "dataEmissao",
      "postgresType": "TEXT"
    },
    {
      "name": "dataPrevistaEntrega",
      "postgresType": "TEXT"
    },
    {
      "name": "details",
      "postgresType": "JSONB"
    }
  ],
  "primaryKey": [
    "id"
  ],
  "indexes": [
    {
      "name": "pedidoCompra_numero",
      "columns": [
        "numero"
      ]
    },
    {
      "name": "pedidoCompra_solicitacaoCompraId",
      "columns": [
        "solicitacaoCompraId"
      ]
    },
    {
      "name": "pedidoCompra_produtoId",
      "columns": [
        "produtoId"
      ]
    },
    {
      "name": "pedidoCompra_fornecedorId",
      "columns": [
        "fornecedorId"
      ]
    },
    {
      "name": "pedidoCompra_status",
      "columns": [
        "status"
      ]
    },
    {
      "name": "pedidoCompra_dataEmissao",
      "columns": [
        "dataEmissao"
      ]
    },
    {
      "name": "pedidoCompra_dataPrevistaEntrega",
      "columns": [
        "dataPrevistaEntrega"
      ]
    },
    {
      "name": "pedidoCompra_numero_uk",
      "columns": [
        "numero"
      ],
      "unique": true
    }
  ],
  "version": 1
} satisfies TableDefinition;
