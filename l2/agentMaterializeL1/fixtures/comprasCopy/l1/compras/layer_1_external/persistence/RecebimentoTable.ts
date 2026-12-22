/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/RecebimentoTable.ts" enhancement="_blank"/>
import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';

export const tableDefinition = {
  "moduleId": "compras",
  "repositoryName": "recebimento",
  "tableName": "compras_recebimento",
  "purpose": "transacao",
  "description": "compras_recebimento",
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
      "name": "pedidoCompraId",
      "postgresType": "TEXT"
    },
    {
      "name": "dataRecebimento",
      "postgresType": "TIMESTAMPTZ"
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
      "name": "recebimento_pedidoCompraId",
      "columns": [
        "pedidoCompraId"
      ]
    },
    {
      "name": "recebimento_dataRecebimento",
      "columns": [
        "dataRecebimento"
      ]
    }
  ],
  "version": 1
} satisfies TableDefinition;
