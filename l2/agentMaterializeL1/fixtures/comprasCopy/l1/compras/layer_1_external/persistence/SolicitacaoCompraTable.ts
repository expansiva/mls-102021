/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/SolicitacaoCompraTable.ts" enhancement="_blank"/>
import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';

export const tableDefinition = {
  "moduleId": "compras",
  "repositoryName": "solicitacaoCompra",
  "tableName": "compras_solicitacaocompra",
  "purpose": "transacao",
  "description": "compras_solicitacaocompra",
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
      "name": "status",
      "postgresType": "TEXT"
    },
    {
      "name": "produtoId",
      "postgresType": "TEXT"
    },
    {
      "name": "opcaoEscolhidaId",
      "postgresType": "TEXT",
      "nullable": true
    },
    {
      "name": "dataNecessaria",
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
      "name": "solicitacaoCompra_numero",
      "columns": [
        "numero"
      ]
    },
    {
      "name": "solicitacaoCompra_status",
      "columns": [
        "status"
      ]
    },
    {
      "name": "solicitacaoCompra_produtoId",
      "columns": [
        "produtoId"
      ]
    },
    {
      "name": "solicitacaoCompra_opcaoEscolhidaId",
      "columns": [
        "opcaoEscolhidaId"
      ]
    },
    {
      "name": "solicitacaoCompra_dataNecessaria",
      "columns": [
        "dataNecessaria"
      ]
    },
    {
      "name": "solicitacaoCompra_numero_uk",
      "columns": [
        "numero"
      ],
      "unique": true
    }
  ],
  "version": 1
} satisfies TableDefinition;
