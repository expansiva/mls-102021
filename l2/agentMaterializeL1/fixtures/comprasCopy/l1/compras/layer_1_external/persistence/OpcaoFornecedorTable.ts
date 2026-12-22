/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/OpcaoFornecedorTable.ts" enhancement="_blank"/>
import type { TableDefinition } from '/_102034_/l1/server/layer_1_external/persistence/contracts.js';

export const tableDefinition = {
  "moduleId": "compras",
  "repositoryName": "opcaoFornecedor",
  "tableName": "compras_opcaofornecedor",
  "purpose": "transacao",
  "description": "compras_opcaofornecedor",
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
      "name": "solicitacaoCompraId",
      "postgresType": "TEXT"
    },
    {
      "name": "fornecedorId",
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
      "name": "opcaoFornecedor_solicitacaoCompraId",
      "columns": [
        "solicitacaoCompraId"
      ]
    },
    {
      "name": "opcaoFornecedor_fornecedorId",
      "columns": [
        "fornecedorId"
      ]
    }
  ],
  "version": 1
} satisfies TableDefinition;
